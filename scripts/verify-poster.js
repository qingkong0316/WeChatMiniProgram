/**
 * 校验三套高定星图海报主题、智能黄金视口、批量绘制性能与状态平衡
 * 运行: node scripts/verify-poster.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const posterRenderer = require('../miniprogram/utils/posterRenderer.js');
const { schematicLines, schematicStations } = require('../miniprogram/data/metroSchematic.js');
const { allLines } = require('../miniprogram/data/lines.js');

function ok(msg) {
  console.log('OK:', msg);
}

function makeMockCtx() {
  const counts = { save: 0, restore: 0, beginPath: 0, fill: 0, stroke: 0, fillText: 0, drawImage: 0 };
  const ctx = new Proxy({
    measureText: (txt) => ({ width: String(txt || '').length * 10 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    setLineDash() {},
    setTransform() {},
    clearRect() {}
  }, {
    get(target, key) {
      if (key in target) return target[key];
      return () => {
        if (key in counts) counts[key] += 1;
      };
    }
  });
  return { ctx, counts };
}

const downtownRecords = schematicStations.slice(0, 56).map((s, idx) => ({
  stationName: s.name,
  line: s.lines[0],
  visitCount: idx === 0 ? 5 : 1,
  checkInTime: Date.now() - idx * 3600000
}));

const suburbNames = ['人民广场', '滴水湖', '西岑', '花桥'];
const suburbRecords = suburbNames.map((name, idx) => {
  const st = schematicStations.find(s => s.name === name);
  return { stationName: st.name, line: st.lines[0], visitCount: idx === 0 ? 4 : 1, checkInTime: Date.now() - idx * 1000 };
});

const scenarios = [
  { name: '空打卡新手', records: [] },
  { name: '市区56站', records: downtownRecords },
  { name: '远郊跨城4站', records: suburbRecords }
];

assert.strictEqual(posterRenderer.POSTER_TOTAL_STEPS, 5, '海报应分为 5 步');
assert.strictEqual(posterRenderer.POSTER_THEMES.length, 3, '应提供 3 套高定主题');

posterRenderer.POSTER_THEMES.forEach(({ key }) => {
  scenarios.forEach(sc => {
    const { ctx, counts } = makeMockCtx();
    const visitCountMap = {};
    sc.records.forEach(r => { visitCountMap[r.stationName] = r.visitCount || 1; });

    const t0 = Date.now();
    const state = posterRenderer.preparePosterState({
      theme: key,
      records: sc.records,
      allLines,
      schematicLines,
      schematicStations,
      unlockedCount: 8,
      quizPassedCount: 5,
      visitCountMap,
      dateText: '2026.12.11 · 上海轨道交通'
    });
    for (let s = 1; s <= posterRenderer.POSTER_TOTAL_STEPS; s += 1) {
      posterRenderer.drawPosterStep(ctx, s, state);
    }
    const elapsed = Date.now() - t0;

    assert.strictEqual(counts.save, counts.restore, `${key}/${sc.name} save/restore 不平衡`);
    assert.ok(elapsed < 120, `${key}/${sc.name} 纯 JS 绘制过慢: ${elapsed}ms`);

    // 校验所有已点亮站点均在智能黄金视口内
    sc.records.forEach(r => {
      const st = schematicStations.find(x => x.name === r.stationName);
      const px = st.x * state.scale + state.ox;
      const py = st.y * state.scale + state.oy;
      assert.ok(px >= state.box.x && px <= state.box.x + state.box.w, `${key}/${sc.name} 站点 ${st.name} X 越界`);
      assert.ok(py >= state.box.y && py <= state.box.y + state.box.h, `${key}/${sc.name} 站点 ${st.name} Y 越界`);
    });
    ok(`[${key}] ${sc.name}: ${elapsed}ms, save=${counts.save}, spectrum=${state.lineSegments.length}线, callouts=${state.calloutStations.length}`);
  });

  // 校验传入小程序码图片时绘制圆形静音区徽章
  const { ctx: qrCtx, counts: qrCounts } = makeMockCtx();
  const qrState = posterRenderer.preparePosterState({
    theme: key,
    records: downtownRecords,
    allLines,
    schematicLines,
    schematicStations,
    unlockedCount: 8,
    quizPassedCount: 5,
    mpCodeImg: { width: 280, height: 280 },
    dateText: '2026.12.11 · 上海轨道交通'
  });
  for (let s = 1; s <= posterRenderer.POSTER_TOTAL_STEPS; s += 1) {
    posterRenderer.drawPosterStep(qrCtx, s, qrState);
  }
  assert.strictEqual(qrCounts.save, qrCounts.restore, `${key} 小程序码模式 save/restore 不平衡`);
  assert.ok(qrCounts.drawImage >= 1, `${key} 小程序码模式应调用 drawImage`);
  ok(`[${key}] 小程序码徽章模式通过 (drawImage=${qrCounts.drawImage})`);
});

const mpCodePath = path.join(__dirname, '..', 'miniprogram', 'images', 'mp-code.jpg');
assert.ok(fs.existsSync(mpCodePath), '小程序码资源 miniprogram/images/mp-code.jpg 应存在');
const mpCodeKb = Math.round(fs.statSync(mpCodePath).size / 1024);
assert.ok(mpCodeKb > 5 && mpCodeKb <= 120, `小程序码体积应在合理范围（实际 ${mpCodeKb} KB）`);
ok(`小程序码资源就绪 (${mpCodeKb} KB)`);

console.log('\n全部验证通过（3套高定主题 × 3场景绘制、小程序码徽章、视口包容与性能基准）');
