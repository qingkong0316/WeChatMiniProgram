/**
 * 基于 lines.js、stationIntros.js 与 station-facts-*.js 自动生成全网 418 站问答题库
 * 运行: node scripts/generate-station-quizzes.js
 * 输出: miniprogram/data/stationQuizzes.js
 */

const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');
const { stationIntros } = require('../miniprogram/data/stationIntros.js');
const { formatLineLabel } = require('../miniprogram/utils/lineLabels.js');

const DISTRICTS = [
  '黄浦区', '徐汇区', '长宁区', '静安区', '普陀区', '虹口区', '杨浦区',
  '闵行区', '宝山区', '嘉定区', '浦东新区', '松江区', '青浦区', '奉贤区'
];

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function loadExtraFacts() {
  const files = [
    'station-facts-line1.js',
    'station-facts-lines2-6.js',
    'station-facts-lines7-11.js',
    'station-facts-lines12-18.js'
  ];
  const merged = {};
  files.forEach(f => {
    const p = path.join(__dirname, f);
    if (fs.existsSync(p)) {
      Object.assign(merged, require(p));
    }
  });
  return merged;
}

function extractLandmarks(text, stationName) {
  if (!text) return [];
  const res = [];
  const re = /周边以([^；。，]+?)较为知名/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    m[1].split(/[、，,]/).forEach(item => {
      const clean = item.trim();
      if (clean.length >= 3 && clean.length <= 16 && !clean.includes(stationName)) {
        res.push(clean);
      }
    });
  }
  return [...new Set(res)];
}

function extractSingleDistrict(text) {
  if (!text) return '';
  const hits = DISTRICTS.filter(d => text.includes(d));
  return hits.length === 1 ? hits[0] : '';
}

function buildStationMeta() {
  const extraFacts = loadExtraFacts();
  const meta = new Map();
  const allLineKeys = Object.keys(allLines);
  Object.entries(allLines).forEach(([lineKey, list]) => {
    list.forEach((st, idx) => {
      if (!meta.has(st.name)) {
        const text = `${stationIntros[st.name] || ''}；${extraFacts[st.name] || ''}`;
        meta.set(st.name, {
          name: st.name,
          lines: [],
          neighbors: new Set(),
          primaryLine: lineKey,
          primaryNeighbors: [],
          text,
          landmarks: extractLandmarks(text, st.name),
          district: extractSingleDistrict(text)
        });
      }
      const m = meta.get(st.name);
      if (!m.lines.includes(lineKey)) m.lines.push(lineKey);
      const adj = [];
      if (idx > 0) adj.push(list[idx - 1].name);
      if (idx < list.length - 1) adj.push(list[idx + 1].name);
      adj.forEach(n => {
        if (n !== st.name) m.neighbors.add(n);
      });
      if (lineKey === m.primaryLine && !m.primaryNeighbors.length) {
        m.primaryNeighbors = adj.filter(n => n !== st.name);
      }
    });
  });
  return { meta, allLineKeys };
}

function buildQuizForStation(st, allStations, allLandmarks, allLineKeys) {
  const rng = createRng(hashStr(`quiz:${st.name}`));
  const pick3 = (pool) => shuffleWithRng(pool, rng).slice(0, 3);
  const makeEntry = (q, correct, distractors, tip) => {
    const opts = shuffleWithRng([correct, ...distractors], rng);
    return { q, opts, ans: opts.indexOf(correct), tip };
  };

  // 1. 地标题（优先，趣味最强）
  if (st.landmarks.length > 0) {
    const correct = st.landmarks[0];
    const pool = allLandmarks.filter(lm => lm !== correct && !st.text.includes(lm));
    if (pool.length >= 3) {
      return makeEntry(
        `「${st.name}」站周边，以下哪处地标较为知名？`,
        correct,
        pick3(pool),
        `「${st.name}」站附近有${st.landmarks.slice(0, 2).join('、')}等地标。`
      );
    }
  }

  // 2. 换乘线路题
  if (st.lines.length >= 2) {
    const baseLine = st.lines[0];
    const targetLine = st.lines[1];
    const otherLines = allLineKeys.filter(k => !st.lines.includes(k));
    if (otherLines.length >= 3) {
      return makeEntry(
        `除${formatLineLabel(baseLine)}外，「${st.name}」站还可换乘哪条线路？`,
        formatLineLabel(targetLine),
        pick3(otherLines).map(formatLineLabel),
        `「${st.name}」站为换乘枢纽，可换乘${st.lines.map(formatLineLabel).join('、')}。`
      );
    }
  }

  // 3. 行政区题（与相邻站题交替，增加丰富度）
  const preferDistrict = (hashStr(st.name) % 2 === 0);
  if (preferDistrict && st.district) {
    const otherDistricts = DISTRICTS.filter(d => d !== st.district);
    return makeEntry(
      `「${st.name}」地铁站位于上海哪个行政区？`,
      st.district,
      pick3(otherDistricts),
      `「${st.name}」站地处${st.district}，途经${formatLineLabel(st.primaryLine)}。`
    );
  }

  // 4. 相邻车站题（兜底 100% 覆盖）
  const correctAdj = st.primaryNeighbors[0] || Array.from(st.neighbors)[0];
  const nonAdj = allStations.filter(n => n !== st.name && !st.neighbors.has(n));
  return makeEntry(
    `乘坐${formatLineLabel(st.primaryLine)}经过「${st.name}」站时，以下哪站与其直接相邻？`,
    correctAdj,
    pick3(nonAdj),
    `在${formatLineLabel(st.primaryLine)}上，「${st.name}」站紧邻${st.primaryNeighbors.join('与')}。`
  );
}

function main() {
  const { meta, allLineKeys } = buildStationMeta();
  const names = Array.from(meta.keys()).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const allLandmarks = [...new Set(names.flatMap(n => meta.get(n).landmarks))];

  const quizzes = {};
  const stats = { landmark: 0, transfer: 0, district: 0, neighbor: 0 };
  names.forEach(name => {
    const st = meta.get(name);
    const quiz = buildQuizForStation(st, names, allLandmarks, allLineKeys);
    quizzes[name] = quiz;
    if (quiz.q.includes('地标')) stats.landmark += 1;
    else if (quiz.q.includes('换乘')) stats.transfer += 1;
    else if (quiz.q.includes('行政区')) stats.district += 1;
    else stats.neighbor += 1;
  });

  const outPath = path.join(__dirname, '../miniprogram/data/stationQuizzes.js');
  const lines = [
    '// 由 scripts/generate-station-quizzes.js 自动生成，请勿手动编辑',
    'const stationQuizzes = {'
  ];
  names.forEach(name => {
    lines.push(`  ${JSON.stringify(name)}: ${JSON.stringify(quizzes[name])},`);
  });
  lines.push('};', '', 'function getStationQuiz(name) {', '  return stationQuizzes[name] || null;', '}', '', 'module.exports = {', '  stationQuizzes,', '  getStationQuiz', '};', '');

  fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
  console.log(`已生成 ${names.length} 站问答题库 -> ${outPath}`);
  console.log('题型分布:', stats);
}

main();
