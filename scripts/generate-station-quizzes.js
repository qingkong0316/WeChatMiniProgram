/**
 * 基于结构化事实库 scripts/facts-v2/*.js 与 lines.js 生成全网 418 站高质量问答题库
 * 运行: node scripts/generate-station-quizzes.js
 * 输出: miniprogram/data/stationQuizzes.js
 */

const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');
const { formatLineLabel } = require('../miniprogram/utils/lineLabels.js');

const PURE_DISTRICTS = [
  '黄浦区', '徐汇区', '长宁区', '静安区', '普陀区', '虹口区', '杨浦区',
  '闵行区', '宝山区', '嘉定区', '浦东新区', '松江区', '青浦区', '奉贤区'
];

function loadAllFactsV2() {
  return Object.assign({},
    require('./facts-v2/lines-1-4.js'),
    require('./facts-v2/lines-5-8.js'),
    require('./facts-v2/lines-9-12.js'),
    require('./facts-v2/lines-13-16.js'),
    require('./facts-v2/lines-17-18-special.js')
  );
}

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

function buildStationPool(facts) {
  const meta = new Map();
  const allLineKeys = Object.keys(allLines);
  Object.entries(allLines).forEach(([lineKey, list]) => {
    list.forEach((st, idx) => {
      if (!meta.has(st.name)) {
        meta.set(st.name, {
          name: st.name,
          fact: facts[st.name],
          lines: [],
          neighbors: new Set(),
          primaryLine: lineKey,
          primaryNeighbors: []
        });
      }
      const m = meta.get(st.name);
      if (!m.lines.includes(lineKey)) m.lines.push(lineKey);
      const adj = [];
      if (idx > 0 && list[idx - 1].name !== st.name) adj.push(list[idx - 1].name);
      if (idx < list.length - 1 && list[idx + 1].name !== st.name) adj.push(list[idx + 1].name);
      adj.forEach(n => m.neighbors.add(n));
      if (lineKey === m.primaryLine && !m.primaryNeighbors.length) {
        m.primaryNeighbors = adj;
      }
    });
  });
  return { meta, allLineKeys };
}

function pickYearDistractors(year, rng) {
  const offsets = [-7, -4, -3, 3, 4, 7, 10, -10];
  const valid = offsets
    .map(d => year + d)
    .filter(y => y >= 1993 && y <= 2025 && y !== year);
  return shuffleWithRng([...new Set(valid)], rng).slice(0, 3).map(y => `${y}年`);
}

function buildQuizForStation(st, allNames, allLandmarks, allLineKeys) {
  const { name, fact } = st;
  const rng = createRng(hashStr(`quiz-v2:${name}`));
  const pick3 = pool => shuffleWithRng(pool, rng).slice(0, 3);
  const makeEntry = (q, correct, distractors, tip, kind) => {
    const opts = shuffleWithRng([correct, ...distractors], rng);
    return { kind, quiz: { q, opts, ans: opts.indexOf(correct), tip } };
  };

  const lmSet = new Set(fact.landmarks || []);
  const triviaText = fact.trivia || '';

  const tryLandmark = () => {
    if (!fact.landmarks || !fact.landmarks.length) return null;
    const correct = fact.landmarks[0];
    const pool = allLandmarks.filter(lm =>
      lm !== correct && !lmSet.has(lm) && !triviaText.includes(lm) && !lm.includes(name)
    );
    if (pool.length < 3) return null;
    return makeEntry(
      `「${name}」站出站步行可达以下哪处地标？`,
      correct,
      pick3(pool),
      `${triviaText} 周边地标包括${fact.landmarks.join('、')}。`,
      'landmark'
    );
  };

  const tryYear = () => {
    if (!fact.openedYear) return null;
    const distractors = pickYearDistractors(fact.openedYear, rng);
    if (distractors.length < 3) return null;
    return makeEntry(
      `「${name}」站最早开通于哪一年？`,
      `${fact.openedYear}年`,
      distractors,
      `${name}于${fact.openedYear}年投用。${triviaText}`,
      'year'
    );
  };

  const tryTransfer = () => {
    if (st.lines.length < 2) return null;
    const baseLine = st.lines[0];
    const targetLine = st.lines[1];
    const otherLines = allLineKeys.filter(k => !st.lines.includes(k));
    if (otherLines.length < 3) return null;
    return makeEntry(
      `除${formatLineLabel(baseLine)}外，「${name}」站还可以换乘哪条线路？`,
      formatLineLabel(targetLine),
      pick3(otherLines).map(formatLineLabel),
      `${name}可换乘${st.lines.map(formatLineLabel).join('、')}。${triviaText}`,
      'transfer'
    );
  };

  const tryDistrict = () => {
    if (!PURE_DISTRICTS.includes(fact.district)) return null;
    const others = PURE_DISTRICTS.filter(d => d !== fact.district);
    return makeEntry(
      `「${name}」地铁站位于上海哪个行政区？`,
      fact.district,
      pick3(others),
      `${name}地处${fact.district}。${triviaText}`,
      'district'
    );
  };

  const tryNeighbor = () => {
    const correctAdj = st.primaryNeighbors[0] || Array.from(st.neighbors)[0];
    const nonAdj = allNames.filter(n => n !== name && !st.neighbors.has(n));
    return makeEntry(
      `乘坐${formatLineLabel(st.primaryLine)}经过「${name}」站时，以下哪站与其直接相邻？`,
      correctAdj,
      pick3(nonAdj),
      `${formatLineLabel(st.primaryLine)}上「${name}」相邻站为${st.primaryNeighbors.join('与')}。`,
      'neighbor'
    );
  };

  const bucket = hashStr(name) % 10;
  const order = bucket < 5
    ? [tryLandmark, tryTransfer, tryYear, tryDistrict, tryNeighbor]
    : (bucket < 7
      ? [tryYear, tryLandmark, tryDistrict, tryNeighbor]
      : (bucket < 9
        ? [tryTransfer, tryDistrict, tryLandmark, tryNeighbor]
        : [tryDistrict, tryLandmark, tryYear, tryNeighbor]));

  for (const fn of order) {
    const res = fn();
    if (res) return res;
  }
  return tryNeighbor();
}

function main() {
  const facts = loadAllFactsV2();
  const { meta, allLineKeys } = buildStationPool(facts);
  const names = Array.from(meta.keys()).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const allLandmarks = [...new Set(names.flatMap(n => (meta.get(n).fact.landmarks || [])))];

  const quizzes = {};
  const stats = { landmark: 0, year: 0, transfer: 0, district: 0, neighbor: 0 };
  names.forEach(name => {
    const st = meta.get(name);
    if (!st.fact) throw new Error(`Missing facts-v2 for station: ${name}`);
    const { kind, quiz } = buildQuizForStation(st, names, allLandmarks, allLineKeys);
    quizzes[name] = quiz;
    stats[kind] += 1;
  });

  const outPath = path.join(__dirname, '../miniprogram/data/stationQuizzes.js');
  const lines = [
    '// 由 scripts/generate-station-quizzes.js 基于 facts-v2 自动生成，请勿手动编辑',
    'const stationQuizzes = {'
  ];
  names.forEach(name => {
    lines.push(`  ${JSON.stringify(name)}: ${JSON.stringify(quizzes[name])},`);
  });
  lines.push('};', '', 'function getStationQuiz(name) {', '  return stationQuizzes[name] || null;', '}', '', 'module.exports = {', '  stationQuizzes,', '  getStationQuiz', '};', '');

  fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
  console.log(`已生成 ${names.length} 站全新问答题库 -> ${outPath}`);
  console.log('题型分布:', stats);
}

main();
