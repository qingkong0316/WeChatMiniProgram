const renderer = require('./metroMapRenderer.js');
const stationGraph = require('./stationGraph.js');
const starGrowth = require('./starGrowth.js');
const { LINE_COLORS, formatLineLabel } = require('./lineLabels.js');
const decor = require('./posterDecor.js');

const POSTER_WIDTH = 750;
const POSTER_HEIGHT = 1200;
const POSTER_EXPORT_SCALE = 0.8;
const POSTER_TOTAL_STEPS = 5;
const POSTER_THEMES = [
  { key: 'celestial', label: '天文星盘' },
  { key: 'gallery', label: '美术馆藏' },
  { key: 'ticket', label: '限定票根' }
];

const CORE_BOUNDS = { minX: 1960, maxX: 3140, minY: 2340, maxY: 3260 };

const POSTER_BG_STARS = (() => {
  const stars = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 90; i += 1) {
    stars.push({
      x: rand(),
      y: rand() * 0.92,
      r: rand() * 1.15 + 0.35,
      bright: i % 3 === 0
    });
  }
  return stars;
})();

function getExplorerTitle(checkedCount, totalCount) {
  const ratio = totalCount > 0 ? checkedCount / totalCount : 0;
  if (checkedCount === 0) return '星图初启者';
  if (checkedCount < 20) return '都市寻星人';
  if (checkedCount < 80) return '轨交漫游者';
  if (checkedCount < 180) return '魔都星轨猎手';
  if (ratio < 0.85) return '申城夜空织梦人';
  return '上海地铁全星大师';
}

function getPoeticTagline(checkedCount, touchedLines) {
  if (checkedCount === 0) return '城市沉睡在夜色里，第一颗星正等你启程。';
  if (checkedCount < 20) return '在地下穿行的每一个黄昏，都在地面织成星轨。';
  if (checkedCount < 80) return `脚步穿过 ${Math.max(1, touchedLines)} 条轨线，上海正在你脚下亮起。`;
  if (checkedCount < 180) return '从外滩的风到远郊的灯，你已收藏半座城的星夜。';
  return '这座城市的每一次脉动，都与你的星轨共振。';
}

function computeSmartBounds(stations, checkedSet) {
  let { minX, maxX, minY, maxY } = CORE_BOUNDS;
  let allMinX = Infinity, allMaxX = -Infinity, allMinY = Infinity, allMaxY = -Infinity;
  stations.forEach(s => {
    if (s.x < allMinX) allMinX = s.x;
    if (s.x > allMaxX) allMaxX = s.x;
    if (s.y < allMinY) allMinY = s.y;
    if (s.y > allMaxY) allMaxY = s.y;
    if (checkedSet && checkedSet.has(s.name)) {
      if (s.x - 160 < minX) minX = s.x - 160;
      if (s.x + 160 > maxX) maxX = s.x + 160;
      if (s.y - 160 < minY) minY = s.y - 160;
      if (s.y + 160 > maxY) maxY = s.y + 160;
    }
  });
  return {
    minX: Math.max(allMinX - 80, minX),
    maxX: Math.min(allMaxX + 80, maxX),
    minY: Math.max(allMinY - 80, minY),
    maxY: Math.min(allMaxY + 80, maxY)
  };
}

function drawNightBackdrop(ctx, w, h) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#040814');
  grad.addColorStop(0.5, '#09132B');
  grad.addColorStop(1, '#050916');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const nebula1 = ctx.createRadialGradient(w * 0.22, h * 0.16, 10, w * 0.22, h * 0.16, 360);
  nebula1.addColorStop(0, 'rgba(54, 104, 198, 0.2)');
  nebula1.addColorStop(1, 'rgba(54, 104, 198, 0)');
  ctx.fillStyle = nebula1;
  ctx.fillRect(0, 0, w, h * 0.6);

  const nebula2 = ctx.createRadialGradient(w * 0.78, h * 0.48, 10, w * 0.78, h * 0.48, 340);
  nebula2.addColorStop(0, 'rgba(232, 186, 98, 0.09)');
  nebula2.addColorStop(1, 'rgba(232, 186, 98, 0)');
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.fillStyle = '#E8EEFF';
  [false, true].forEach(isBright => {
    ctx.globalAlpha = isBright ? 0.52 : 0.25;
    ctx.beginPath();
    for (let i = 0; i < POSTER_BG_STARS.length; i += 1) {
      const st = POSTER_BG_STARS[i];
      if (st.bright !== isBright) continue;
      const sx = st.x * w;
      const sy = st.y * h;
      ctx.moveTo(sx + st.r, sy);
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
    }
    ctx.fill();
  });
  ctx.restore();
}

function drawBatchedUnlitLines(ctx, schematicLines) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = '#8EA0C6';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  for (let i = 0; i < schematicLines.length; i += 1) {
    const pts = schematicLines[i].points;
    if (!pts || pts.length < 2) continue;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j += 1) ctx.lineTo(pts[j][0], pts[j][1]);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBatchedDarkStations(ctx, stations, checkedSet) {
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = '#92A2C2';
  ctx.beginPath();
  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    if (checkedSet.has(st.name) || (st.lines && st.lines.length > 1)) continue;
    ctx.moveTo(st.x + 3.2, st.y);
    ctx.arc(st.x, st.y, 3.2, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = '#A0B0CF';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    if (checkedSet.has(st.name) || !st.lines || st.lines.length <= 1) continue;
    ctx.moveTo(st.x + 5.2, st.y);
    ctx.arc(st.x, st.y, 5.2, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

function preparePosterState(options) {
  const {
    theme = 'celestial',
    width = POSTER_WIDTH,
    height = POSTER_HEIGHT,
    records = [],
    allLines,
    schematicLines,
    schematicStations,
    unlockedCount = 0,
    quizPassedCount = 0,
    dateText = '',
    visitCountMap = {},
    quizPassedSet = null,
    litSegments = null,
    terrainCanvas = null,
    fogCanvas = null,
    mpCodeImg = null,
    worldBounds = null,
    fogBounds = null
  } = options;

  const validTheme = POSTER_THEMES.some(t => t.key === theme) ? theme : 'celestial';
  const checkedSet = new Set(records.map(r => r.stationName));
  const stationByName = {};
  schematicStations.forEach(s => { stationByName[s.name] = s; });

  const totalStations = Object.keys(stationByName).length;
  const checkedCount = checkedSet.size;
  const pct = totalStations > 0 ? Math.round((checkedCount / totalStations) * 100) : 0;
  const completeLines = stationGraph.countCompleteLines(checkedSet, allLines);
  const starSummary = starGrowth.summarizeStarLevels(records);
  const title = getExplorerTitle(checkedCount, totalStations);

  // 线路光谱统计
  const lineSegments = [];
  Object.keys(allLines || {}).forEach(lineKey => {
    const uniq = new Set((allLines[lineKey] || []).map(s => s.name));
    let hit = 0;
    uniq.forEach(n => { if (checkedSet.has(n)) hit += 1; });
    if (hit > 0) {
      lineSegments.push({
        line: lineKey,
        label: formatLineLabel(lineKey),
        color: LINE_COLORS[lineKey] || '#FFE9A8',
        count: hit
      });
    }
  });
  lineSegments.sort((a, b) => b.count - a.count);

  // 本命站 & 最近点亮站
  let favoriteStation = null;
  let latestStation = null;
  records.forEach(r => {
    const visits = Math.max(1, visitCountMap[r.stationName] || r.visitCount || 1);
    const ts = r.lastCheckInTime || r.checkInTime || 0;
    if (!favoriteStation || visits > favoriteStation.visits) {
      favoriteStation = { name: r.stationName, visits };
    }
    if (!latestStation || ts > latestStation.ts) {
      latestStation = { name: r.stationName, ts };
    }
  });

  // Top 8 光学四芒星芒站点 & 精选牵引铭牌
  const litList = schematicStations.filter(s => checkedSet.has(s.name)).map(s => ({
    x: s.x,
    y: s.y,
    name: s.name,
    visits: visitCountMap[s.name] || 1,
    isTransfer: !!(s.lines && s.lines.length > 1),
    major: (visitCountMap[s.name] || 1) >= 3 || (s.lines && s.lines.length >= 3)
  }));
  litList.sort((a, b) => (b.visits * 3 + (b.isTransfer ? 2 : 0)) - (a.visits * 3 + (a.isTransfer ? 2 : 0)));
  const starburstStations = litList.slice(0, 8);

  const calloutStations = [];
  if (favoriteStation && stationByName[favoriteStation.name]) {
    const st = stationByName[favoriteStation.name];
    calloutStations.push({
      x: st.x,
      y: st.y,
      label: favoriteStation.visits > 1 ? `${st.name} · ${favoriteStation.visits}次` : st.name
    });
  }
  if (latestStation && (!favoriteStation || latestStation.name !== favoriteStation.name) && stationByName[latestStation.name]) {
    const st = stationByName[latestStation.name];
    calloutStations.push({ x: st.x, y: st.y, label: `最近 · ${st.name}` });
  }

  // 三套高定主题独立视口盒
  let box;
  let boxRadius = 0;
  let padTop = 22;
  let padBottom = 22;
  let padSide = 22;
  if (validTheme === 'celestial') {
    box = { x: 0, y: 0, w: width, h: 792 };
    padTop = 162;
    padBottom = 56;
    padSide = 44;
  } else if (validTheme === 'gallery') {
    box = { x: 52, y: 142, w: width - 104, h: 556 };
    boxRadius = 2;
  } else {
    box = { x: 60, y: 146, w: width - 120, h: 554 };
    boxRadius = 14;
  }

  const bounds = computeSmartBounds(schematicStations, checkedSet);
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const innerW = Math.max(1, box.w - padSide * 2);
  const innerH = Math.max(1, box.h - padTop - padBottom);
  const scale = Math.min(innerW / bw, innerH / bh);
  const ox = box.x + padSide + (innerW - bw * scale) / 2 - bounds.minX * scale;
  const oy = box.y + padTop + (innerH - bh * scale) / 2 - bounds.minY * scale;

  return {
    theme: validTheme, width, height, allLines, schematicLines, schematicStations,
    unlockedCount, quizPassedCount, dateText, visitCountMap, quizPassedSet,
    litSegments, terrainCanvas, fogCanvas, mpCodeImg, worldBounds, fogBounds,
    checkedSet, totalStations, checkedCount, pct, completeLines,
    totalVisits: starSummary.totalVisits, lineSegments, touchedLinesCount: lineSegments.length,
    favoriteStation, latestStation, title,
    poeticTagline: getPoeticTagline(checkedCount, lineSegments.length),
    serialCode: `NO.${String(checkedCount).padStart(3, '0')}`,
    starburstStations, calloutStations,
    box, boxRadius, scale, ox, oy
  };
}

function drawStep1Backdrop(ctx, state) {
  const { theme, width, height } = state;
  if (theme === 'celestial') {
    drawNightBackdrop(ctx, width, height);
    decor.drawMicroGrain(ctx, width, height, 'rgba(255,244,214,0.032)', 'rgba(0,0,0,0.045)');
    return;
  }
  if (theme === 'gallery') {
    const paper = ctx.createLinearGradient(0, 0, width, height);
    paper.addColorStop(0, '#F7F3EA');
    paper.addColorStop(0.55, '#F3EDE1');
    paper.addColorStop(1, '#ECE4D5');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    decor.drawMicroGrain(ctx, width, height, 'rgba(255,255,255,0.22)', 'rgba(42,36,24,0.038)');

    ctx.save();
    ctx.strokeStyle = 'rgba(28, 38, 64, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(24, 24, width - 48, height - 48);
    decor.drawCornerBrackets(ctx, 20, 20, width - 40, height - 40, 14, 'rgba(181, 134, 62, 0.55)', 1.2);

    ctx.fillStyle = 'rgba(21, 30, 52, 0.52)';
    ctx.font = `12px ${decor.FONT_MONO}`;
    decor.fillTrackedText(ctx, 'EXHIBITION PRINT · SHANGHAI METRO ATLAS', 52, 62, 2.2, 'left');
    decor.fillTrackedText(ctx, 'EDITION 2026', width - 52, 62, 1.8, 'right');

    ctx.fillStyle = '#141D33';
    ctx.font = `bold 34px ${decor.FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('上海城市星图', 52, 110);

    ctx.fillStyle = 'rgba(21, 30, 52, 0.48)';
    ctx.font = `13px ${decor.FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText("31°14'N · 121°28'E", width - 52, 108);
    ctx.restore();
    return;
  }

  // ticket 主题：深海夜色底衬 + 复古双段车票机身
  drawNightBackdrop(ctx, width, height);
  ctx.save();
  decor.drawRoundedRect(ctx, 38, 38, width - 76, height - 76, 26);
  ctx.fillStyle = '#0D1633';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 217, 152, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 下半联温润奶油车票副联
  ctx.save();
  decor.drawRoundedRect(ctx, 38, 38, width - 76, height - 76, 26);
  ctx.clip();
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(38, 780, width - 76, height - 818);
  ctx.restore();
  decor.drawMicroGrain(ctx, width, height, 'rgba(255,255,255,0.03)', 'rgba(25,20,10,0.032)');

  // 顶部车票票头
  ctx.fillStyle = 'rgba(245, 217, 152, 0.72)';
  ctx.font = `12px ${decor.FONT_MONO}`;
  decor.fillTrackedText(ctx, 'SHANGHAI METRO · FIRST CLASS STAR PASS', 62, 74, 2, 'left');
  ctx.fillStyle = '#FFF6DE';
  ctx.font = `bold 32px ${decor.FONT_SERIF}`;
  ctx.textAlign = 'left';
  ctx.fillText('上海轨交 · 星图通行证', 62, 118);
  ctx.fillStyle = '#FFE4A0';
  ctx.font = `bold 18px ${decor.FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(state.serialCode, width - 62, 116);
  ctx.restore();
}

function drawStep2MapBase(ctx, state) {
  const { theme, box, boxRadius, scale, ox, oy, terrainCanvas, worldBounds, schematicLines, schematicStations, checkedSet } = state;
  ctx.save();
  if (theme === 'gallery') {
    // 4mm 厚卡纸立体斜切挖窗倒角（Bevel Matte）
    ctx.fillStyle = 'rgba(20, 28, 48, 0.14)';
    ctx.fillRect(box.x - 10, box.y - 10, box.w + 20, box.h + 20);
    ctx.fillStyle = '#FDFBF7';
    ctx.fillRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16);
    ctx.strokeStyle = 'rgba(181, 134, 62, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16);
  }
  decor.drawRoundedRect(ctx, box.x, box.y, box.w, box.h, boxRadius);
  ctx.fillStyle = '#060E22';
  ctx.fill();
  ctx.clip();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  if (terrainCanvas && worldBounds) {
    renderer.drawTerrainLayer(ctx, terrainCanvas, worldBounds);
  }
  drawBatchedUnlitLines(ctx, schematicLines);
  drawBatchedDarkStations(ctx, schematicStations, checkedSet);
  ctx.restore();
}

function drawStep3FogAndAtmosphere(ctx, state) {
  const { theme, box, boxRadius, scale, ox, oy, fogCanvas, fogBounds, worldBounds } = state;
  ctx.save();
  decor.drawRoundedRect(ctx, box.x, box.y, box.w, box.h, boxRadius);
  ctx.clip();
  if (fogCanvas && (fogBounds || worldBounds)) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    renderer.drawFogLayer(ctx, fogCanvas, fogBounds || worldBounds, 0.9);
    ctx.restore();
  }

  // 光学边缘暗角羽化
  if (theme === 'celestial') {
    const topFade = ctx.createLinearGradient(0, 0, 0, 180);
    topFade.addColorStop(0, 'rgba(4, 8, 20, 0.94)');
    topFade.addColorStop(0.6, 'rgba(4, 8, 20, 0.45)');
    topFade.addColorStop(1, 'rgba(4, 8, 20, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, box.w, 180);

    const botFade = ctx.createLinearGradient(0, box.h - 165, 0, box.h);
    botFade.addColorStop(0, 'rgba(5, 9, 22, 0)');
    botFade.addColorStop(0.55, 'rgba(5, 9, 22, 0.68)');
    botFade.addColorStop(1, 'rgba(5, 9, 22, 1)');
    ctx.fillStyle = botFade;
    ctx.fillRect(0, box.h - 165, box.w, 165);

    decor.drawAstrolabeRings(ctx, box.w / 2, 456, 232);
  } else {
    const vig = ctx.createRadialGradient(
      box.x + box.w / 2, box.y + box.h / 2, box.w * 0.28,
      box.x + box.w / 2, box.y + box.h / 2, box.w * 0.68
    );
    vig.addColorStop(0, 'rgba(4, 8, 22, 0)');
    vig.addColorStop(1, 'rgba(4, 8, 22, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(box.x, box.y, box.w, box.h);
  }
  ctx.restore();
}

function drawStep4StarsAndOverlays(ctx, state) {
  const { theme, width, box, boxRadius, scale, ox, oy, litSegments, schematicStations, checkedSet, visitCountMap, quizPassedSet } = state;
  ctx.save();
  decor.drawRoundedRect(ctx, box.x, box.y, box.w, box.h, boxRadius);
  ctx.clip();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  const litSegs = Array.isArray(litSegments) ? litSegments : renderer.buildLitSegments(schematicStations, checkedSet);
  litSegs.forEach(seg => renderer.drawLitPathSegment(ctx, seg.line, seg.points, 0));
  schematicStations.forEach(st => {
    if (!checkedSet.has(st.name)) return;
    const visits = (visitCountMap && visitCountMap[st.name]) || 1;
    const hasRing = !!(quizPassedSet && quizPassedSet.has(st.name));
    if (st.lines && st.lines.length > 1) renderer.drawLitMoon(ctx, st, 0, { visits, hasRing });
    else renderer.drawLitStar(ctx, st, 0, { visits, hasRing });
  });
  ctx.restore();

  decor.drawStarburstAndCallouts(ctx, state);

  // 地图窗装饰边框、微图例与指南针
  ctx.save();
  if (theme !== 'celestial') {
    decor.drawRoundedRect(ctx, box.x, box.y, box.w, box.h, boxRadius);
    ctx.strokeStyle = theme === 'gallery' ? 'rgba(255, 233, 168, 0.25)' : 'rgba(245, 217, 152, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  decor.drawCompassRose(ctx, box.x + box.w - 38, box.y + box.h - 36, 15, 'rgba(245, 217, 152, 0.62)');

  ctx.fillStyle = 'rgba(232, 238, 255, 0.62)';
  ctx.font = `13px ${decor.FONT_SANS}`;
  ctx.textAlign = 'left';
  const legY = theme === 'celestial' ? box.h - 30 : box.y + box.h - 22;
  const legX = theme === 'celestial' ? 44 : box.x + 18;
  ctx.fillText('● 已点亮   ◎ 换乘枢纽   ◌ 问答星环', legX, legY);

  if (theme === 'celestial') {
    // 悬浮式杂志顶栏
    ctx.fillStyle = 'rgba(245, 217, 152, 0.72)';
    ctx.font = `12px ${decor.FONT_MONO}`;
    decor.fillTrackedText(ctx, 'SHANGHAI METRO · CELESTIAL ATLAS', 44, 60, 2.2, 'left');
    decor.fillTrackedText(ctx, 'EDITION 2026', width - 44, 60, 1.8, 'right');

    ctx.fillStyle = '#FFF7E4';
    ctx.font = `bold 40px ${decor.FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('上海星图', 44, 112);

    ctx.fillStyle = 'rgba(226, 234, 255, 0.66)';
    ctx.font = `15px ${decor.FONT_SANS}`;
    ctx.fillText(state.dateText || '上海轨道交通 · 城市漫游志', 44, 142);

    const goldGrad = ctx.createLinearGradient(0, 68, 0, 128);
    goldGrad.addColorStop(0, '#FFF6D8');
    goldGrad.addColorStop(1, '#E5B454');
    ctx.fillStyle = goldGrad;
    ctx.font = `bold 56px ${decor.FONT_SERIF}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${state.pct}%`, width - 44, 118);

    ctx.fillStyle = 'rgba(245, 217, 152, 0.68)';
    ctx.font = `14px ${decor.FONT_MONO}`;
    ctx.fillText(`${String(state.checkedCount).padStart(3, '0')} / ${state.totalStations} STATIONS`, width - 44, 142);
  } else if (theme === 'ticket') {
    // 复古右上角圆形检票邮戳
    decor.drawCircularStamp(ctx, box.x + box.w - 60, box.y + 62, 42, {
      ringText: 'SHANGHAI RAIL · VERIFIED · ',
      codeText: `${state.pct}%`,
      color: 'rgba(255, 224, 150, 0.68)',
      subColor: 'rgba(255, 224, 150, 0.28)',
      rotate: 0.24
    });
  }
  ctx.restore();
}

function drawEditorialStatsRow(ctx, x, y, w, items, palette) {
  const colW = w / items.length;
  ctx.save();
  items.forEach((it, idx) => {
    const cx = x + colW * idx + colW / 2;
    if (idx > 0) {
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + colW * idx, y + 8);
      ctx.lineTo(x + colW * idx, y + 66);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.value;
    ctx.font = `bold 34px ${decor.FONT_SERIF}`;
    ctx.fillText(String(it.value), cx, y + 32);

    ctx.fillStyle = palette.label;
    ctx.font = `14px ${decor.FONT_SANS}`;
    ctx.fillText(it.label, cx, y + 56);

    ctx.fillStyle = palette.sub;
    ctx.font = `10px ${decor.FONT_MONO}`;
    decor.fillTrackedText(ctx, it.en, cx, y + 74, 1.4, 'center');
  });
  ctx.restore();
}

function buildFootprintLine(state) {
  const parts = [];
  if (state.favoriteStation) {
    parts.push(`本命站 · ${state.favoriteStation.name} (${state.favoriteStation.visits}次)`);
  }
  if (state.latestStation && (!state.favoriteStation || state.latestStation.name !== state.favoriteStation.name)) {
    parts.push(`最近点亮 · ${state.latestStation.name}`);
  }
  return parts.length ? parts.join('   |   ') : '上海轨道交通 · 21 条线路全网收录';
}

function drawStep5Celestial(ctx, state) {
  const { width, height } = state;
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 217, 152, 0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(22, 22, width - 44, height - 44);
  decor.drawCornerBrackets(ctx, 18, 18, width - 36, height - 36, 15, 'rgba(245, 217, 152, 0.65)', 1.3);

  decor.drawMetroSpectrum(
    ctx, 44, 804, width - 88, 7, state.lineSegments,
    'rgba(245, 217, 152, 0.22)', 'rgba(240, 244, 255, 0.85)', 'rgba(245, 217, 152, 0.56)',
    state.touchedLinesCount, state.completeLines
  );

  drawEditorialStatsRow(ctx, 44, 858, width - 88, [
    { value: state.totalVisits, label: '累计造访', en: 'TOTAL VISITS' },
    { value: state.unlockedCount, label: '勋章解锁', en: 'ACHIEVEMENTS' },
    { value: state.quizPassedCount, label: '星环问答', en: 'STAR QUIZZES' }
  ], {
    value: '#FFF3D1',
    label: 'rgba(232, 238, 255, 0.8)',
    sub: 'rgba(245, 217, 152, 0.45)',
    divider: 'rgba(245, 217, 152, 0.18)'
  });

  ctx.strokeStyle = 'rgba(245, 217, 152, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(44, 962); ctx.lineTo(width - 44, 962);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFE4A0';
  ctx.font = `bold 18px ${decor.FONT_SANS}`;
  ctx.fillText(`✦ ${state.title}`, 44, 1006);

  ctx.fillStyle = '#F2F5FF';
  ctx.font = `20px ${decor.FONT_SERIF}`;
  ctx.fillText(state.poeticTagline, 44, 1044);

  ctx.fillStyle = 'rgba(220, 228, 248, 0.64)';
  ctx.font = `14px ${decor.FONT_SANS}`;
  ctx.fillText(buildFootprintLine(state), 44, 1078);

  decor.drawTicketBarcode(ctx, 44, 1102, 176, 20, 'rgba(245, 217, 152, 0.42)');
  ctx.fillStyle = 'rgba(245, 217, 152, 0.56)';
  ctx.font = `12px ${decor.FONT_MONO}`;
  ctx.fillText(`31°14'N · 121°28'E · ${state.serialCode}`, 232, 1117);

  if (state.mpCodeImg) {
    decor.drawMpCodeMedallion(ctx, width - 102, 1054, 52, state.mpCodeImg, {
      ringColor: 'rgba(245, 217, 152, 0.78)',
      outerRingColor: 'rgba(245, 217, 152, 0.3)',
      captionColor: 'rgba(245, 217, 152, 0.72)',
      caption: '长按扫码 · 点亮星图',
      glowColor: 'rgba(245, 217, 152, 0.18)'
    });
  } else {
    decor.drawCircularStamp(ctx, width - 102, 1066, 54, {
      ringText: 'SHANGHAI · CELESTIAL ATLAS · ',
      codeText: state.serialCode,
      color: 'rgba(245, 217, 152, 0.78)',
      subColor: 'rgba(245, 217, 152, 0.34)',
      rotate: -0.16
    });
  }
  ctx.restore();
}

function drawStep5Gallery(ctx, state) {
  const { width } = state;
  ctx.save();
  // 超大衬线探索分数 + 右侧暖铜完成率
  ctx.textAlign = 'left';
  ctx.fillStyle = '#141D33';
  ctx.font = `bold 56px ${decor.FONT_SERIF}`;
  const mainNum = String(state.checkedCount);
  ctx.fillText(mainNum, 52, 766);
  const numW = ctx.measureText(mainNum).width;
  ctx.fillStyle = 'rgba(20, 29, 51, 0.42)';
  ctx.font = `22px ${decor.FONT_SERIF}`;
  ctx.fillText(`/ ${state.totalStations} STATIONS`, 52 + numW + 10, 764);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#B57B33';
  ctx.font = `bold 48px ${decor.FONT_SERIF}`;
  ctx.fillText(`${state.pct}%`, width - 52, 766);

  decor.drawMetroSpectrum(
    ctx, 52, 796, width - 104, 7, state.lineSegments,
    'rgba(20, 29, 51, 0.12)', 'rgba(20, 29, 51, 0.78)', 'rgba(20, 29, 51, 0.46)',
    state.touchedLinesCount, state.completeLines
  );

  drawEditorialStatsRow(ctx, 52, 852, width - 104, [
    { value: state.totalVisits, label: '累计造访', en: 'TOTAL VISITS' },
    { value: state.unlockedCount, label: '勋章解锁', en: 'ACHIEVEMENTS' },
    { value: state.quizPassedCount, label: '星环问答', en: 'STAR QUIZZES' }
  ], {
    value: '#141D33',
    label: 'rgba(20, 29, 51, 0.74)',
    sub: 'rgba(181, 123, 51, 0.65)',
    divider: 'rgba(20, 29, 51, 0.14)'
  });

  ctx.strokeStyle = 'rgba(20, 29, 51, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(52, 956); ctx.lineTo(width - 52, 956);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#B5523B';
  ctx.font = `bold 17px ${decor.FONT_SANS}`;
  ctx.fillText(`✦ ${state.title}`, 52, 998);

  ctx.fillStyle = '#141D33';
  ctx.font = `20px ${decor.FONT_SERIF}`;
  ctx.fillText(state.poeticTagline, 52, 1036);

  ctx.fillStyle = 'rgba(20, 29, 51, 0.6)';
  ctx.font = `14px ${decor.FONT_SANS}`;
  ctx.fillText(buildFootprintLine(state), 52, 1072);

  ctx.fillStyle = 'rgba(20, 29, 51, 0.46)';
  ctx.font = `13px ${decor.FONT_MONO}`;
  ctx.fillText(`${state.dateText || 'SHANGHAI METRO ARCHIVE'} · ${state.serialCode}`, 52, 1110);

  if (state.mpCodeImg) {
    decor.drawMpCodeMedallion(ctx, width - 108, 1050, 50, state.mpCodeImg, {
      ringColor: 'rgba(181, 123, 51, 0.72)',
      outerRingColor: 'rgba(20, 29, 51, 0.18)',
      captionColor: 'rgba(20, 29, 51, 0.6)',
      caption: '长按扫码 · 探索星图'
    });
  } else {
    decor.drawCircularStamp(ctx, width - 108, 1060, 52, {
      ringText: 'SHANGHAI · GALLERY PRINT · ',
      codeText: state.serialCode,
      color: 'rgba(181, 82, 59, 0.82)',
      subColor: 'rgba(181, 82, 59, 0.36)',
      rotate: -0.14
    });
  }
  ctx.restore();
}

function drawStep5Ticket(ctx, state) {
  const { width } = state;
  ctx.save();
  // 上半联底部的个人线路光谱条
  decor.drawMetroSpectrum(
    ctx, 60, 718, width - 120, 6, state.lineSegments,
    'rgba(245, 217, 152, 0.22)', 'rgba(240, 244, 255, 0.85)', 'rgba(245, 217, 152, 0.6)',
    state.touchedLinesCount, state.completeLines
  );

  // 腰部经典半圆撕票缺口 + 打孔虚线 (y = 780)
  ctx.fillStyle = '#060C1D';
  ctx.beginPath();
  ctx.arc(38, 780, 20, 0, Math.PI * 2);
  ctx.arc(width - 38, 780, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(20, 29, 51, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(64, 780); ctx.lineTo(width - 64, 780);
  ctx.stroke();
  ctx.setLineDash([]);

  // 登机牌式出发/抵达路线行
  const leftName = (state.favoriteStation && state.favoriteStation.name) || '上海地铁';
  const rightName = (state.latestStation && state.latestStation.name) || '待启程';

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(20, 29, 51, 0.48)';
  ctx.font = `11px ${decor.FONT_MONO}`;
  decor.fillTrackedText(ctx, 'FAVORITE STATION', 66, 820, 1.5, 'left');
  ctx.fillStyle = '#141D33';
  ctx.font = `bold 28px ${decor.FONT_SERIF}`;
  ctx.fillText(leftName.slice(0, 7), 66, 858);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(20, 29, 51, 0.48)';
  ctx.font = `11px ${decor.FONT_MONO}`;
  decor.fillTrackedText(ctx, 'LATEST LIGHTUP', width - 66, 820, 1.5, 'right');
  ctx.fillStyle = '#141D33';
  ctx.font = `bold 28px ${decor.FONT_SERIF}`;
  ctx.fillText(rightName.slice(0, 7), width - 66, 858);

  // 中央航线箭头
  ctx.strokeStyle = 'rgba(181, 123, 51, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 58, 848); ctx.lineTo(width / 2 + 58, 848);
  ctx.stroke();
  ctx.fillStyle = '#B57B33';
  ctx.textAlign = 'center';
  ctx.font = `bold 18px ${decor.FONT_SERIF}`;
  ctx.fillText('✦', width / 2, 840);
  ctx.font = `bold 12px ${decor.FONT_MONO}`;
  ctx.fillText(`${state.checkedCount}/${state.totalStations}`, width / 2, 870);

  ctx.strokeStyle = 'rgba(20, 29, 51, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(66, 892); ctx.lineTo(width - 66, 892);
  ctx.stroke();

  drawEditorialStatsRow(ctx, 66, 906, width - 132, [
    { value: `${state.pct}%`, label: '星图点亮', en: 'PROGRESS' },
    { value: state.totalVisits, label: '累计造访', en: 'VISITS' },
    { value: `${state.unlockedCount}/${state.quizPassedCount}`, label: '勋章 · 问答', en: 'BADGE · QUIZ' }
  ], {
    value: '#141D33',
    label: 'rgba(20, 29, 51, 0.72)',
    sub: 'rgba(181, 123, 51, 0.7)',
    divider: 'rgba(20, 29, 51, 0.14)'
  });

  ctx.strokeStyle = 'rgba(20, 29, 51, 0.14)';
  ctx.beginPath();
  ctx.moveTo(66, 1002); ctx.lineTo(width - 66, 1002);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#B5523B';
  ctx.font = `bold 15px ${decor.FONT_SANS}`;
  ctx.fillText(`CLASS · ${state.title}`, 66, 1034);
  ctx.fillStyle = 'rgba(20, 29, 51, 0.78)';
  ctx.font = `16px ${decor.FONT_SERIF}`;
  ctx.fillText(state.poeticTagline, 66, 1064);

  decor.drawTicketBarcode(ctx, 66, 1086, 408, 30, '#1B2540');
  ctx.fillStyle = 'rgba(20, 29, 51, 0.45)';
  ctx.font = `11px ${decor.FONT_MONO}`;
  ctx.fillText(`${state.dateText || 'SHANGHAI METRO'} · ${state.serialCode}`, 66, 1134);

  if (state.mpCodeImg) {
    decor.drawMpCodeMedallion(ctx, width - 116, 1072, 46, state.mpCodeImg, {
      ringColor: 'rgba(20, 29, 51, 0.42)',
      outerRingColor: 'rgba(181, 82, 59, 0.45)',
      captionColor: 'rgba(20, 29, 51, 0.65)',
      caption: '扫码登车'
    });
  } else {
    decor.drawCircularStamp(ctx, width - 116, 1082, 46, {
      ringText: 'SHANGHAI PASS · COLLECTOR · ',
      codeText: state.serialCode,
      color: 'rgba(181, 82, 59, 0.84)',
      subColor: 'rgba(181, 82, 59, 0.36)',
      rotate: -0.18
    });
  }
  ctx.restore();
}

function drawPosterStep(ctx, step, state) {
  if (step === 1) { drawStep1Backdrop(ctx, state); return; }
  if (step === 2) { drawStep2MapBase(ctx, state); return; }
  if (step === 3) { drawStep3FogAndAtmosphere(ctx, state); return; }
  if (step === 4) { drawStep4StarsAndOverlays(ctx, state); return; }
  if (step === 5) {
    if (state.theme === 'gallery') drawStep5Gallery(ctx, state);
    else if (state.theme === 'ticket') drawStep5Ticket(ctx, state);
    else drawStep5Celestial(ctx, state);
  }
}

function drawSharePoster(ctx, options) {
  const state = preparePosterState(options);
  for (let s = 1; s <= POSTER_TOTAL_STEPS; s += 1) {
    drawPosterStep(ctx, s, state);
  }
}

module.exports = {
  POSTER_WIDTH,
  POSTER_HEIGHT,
  POSTER_EXPORT_SCALE,
  POSTER_TOTAL_STEPS,
  POSTER_THEMES,
  getExplorerTitle,
  preparePosterState,
  drawPosterStep,
  drawSharePoster
};
