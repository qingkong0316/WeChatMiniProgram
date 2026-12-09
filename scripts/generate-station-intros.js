/**
 * 基于结构化事实库 scripts/facts-v2/*.js 与 lines.js 生成全网 418 站自然沿途简介
 * 运行: node scripts/generate-station-intros.js
 * 输出: miniprogram/data/stationIntros.js
 */

const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');
const { formatLineLabel } = require('../miniprogram/utils/lineLabels.js');

const OUT_PATH = path.join(__dirname, '../miniprogram/data/stationIntros.js');

function loadAllFactsV2() {
  return Object.assign({},
    require('./facts-v2/lines-1-4.js'),
    require('./facts-v2/lines-5-8.js'),
    require('./facts-v2/lines-9-12.js'),
    require('./facts-v2/lines-13-16.js'),
    require('./facts-v2/lines-17-18-special.js')
  );
}

function stableHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildLineTopology() {
  const map = new Map();
  Object.entries(allLines).forEach(([lineKey, list]) => {
    list.forEach((st, idx) => {
      if (!map.has(st.name)) {
        map.set(st.name, { lines: [], primaryLine: lineKey, prev: null, next: null, isTerminal: false });
      }
      const info = map.get(st.name);
      if (!info.lines.includes(lineKey)) info.lines.push(lineKey);
      const prev = idx > 0 && list[idx - 1].name !== st.name ? list[idx - 1].name : null;
      const next = idx < list.length - 1 && list[idx + 1].name !== st.name ? list[idx + 1].name : null;
      if (lineKey === info.primaryLine) {
        info.prev = prev;
        info.next = next;
        info.isTerminal = !prev || !next;
      }
    });
  });
  return map;
}

function buildLocationSentence(name, fact, topo, seed) {
  const yearPart = fact.openedYear ? `${fact.openedYear}年投用` : '';
  const lineLabels = topo.lines.map(formatLineLabel);
  if (lineLabels.length >= 2) {
    const joined = lineLabels.join('、');
    return yearPart
      ? `${name}地处${fact.district}，是${joined}的换乘枢纽（${yearPart}）。`
      : `${name}地处${fact.district}，是${joined}的换乘枢纽。`;
  }
  const primaryLabel = lineLabels[0] || '';
  if (topo.isTerminal) {
    const endLabel = !topo.prev ? '起点站' : '终点站';
    return yearPart
      ? `${name}位于${fact.district}，为${primaryLabel}${endLabel}（${yearPart}）。`
      : `${name}位于${fact.district}，为${primaryLabel}${endLabel}。`;
  }
  const templates = yearPart
    ? [
      `${name}位于${fact.district}，途经${primaryLabel}（${yearPart}）。`,
      `${name}地处${fact.district}${primaryLabel}沿线，于${fact.openedYear}年开通。`
    ]
    : [`${name}位于${fact.district}，途经${primaryLabel}。`];
  return templates[seed % templates.length];
}

function buildLandmarkSentence(fact, seed) {
  const lms = (fact.landmarks || []).slice(0, 3);
  if (!lms.length) return '';
  const joined = lms.join('、');
  const templates = [
    `出站步行可达${joined}。`,
    `周边聚集了${joined}等地标。`,
    `站外不远便是${joined}。`
  ];
  return templates[seed % templates.length];
}

function buildNeighborSentence(topo, seed) {
  if (topo.prev && topo.next) {
    const templates = [
      `沿线两侧衔接${topo.prev}与${topo.next}。`,
      `相邻车站为${topo.prev}与${topo.next}。`
    ];
    return templates[seed % templates.length];
  }
  if (topo.next) return `下一站可往${topo.next}方向。`;
  if (topo.prev) return `上一站连接${topo.prev}。`;
  return '';
}

function main() {
  const facts = loadAllFactsV2();
  const topoMap = buildLineTopology();
  const names = Array.from(topoMap.keys()).sort((a, b) => a.localeCompare(b, 'zh-CN'));

  const intros = {};
  const highlights = {};
  names.forEach(name => {
    const fact = facts[name];
    const topo = topoMap.get(name);
    if (!fact) throw new Error(`Missing facts-v2 for station: ${name}`);
    const seed = stableHash(name);
    const parts = [
      buildLocationSentence(name, fact, topo, seed),
      fact.trivia.trim(),
      buildLandmarkSentence(fact, seed >> 2),
      buildNeighborSentence(topo, seed >> 4)
    ].filter(Boolean);
    intros[name] = parts.join('');
    highlights[name] = (fact.highlight || '').trim();
  });

  const lines = [
    '// 由 scripts/generate-station-intros.js 基于 facts-v2 自动生成，请勿手动编辑',
    '',
    'export const stationIntros = {'
  ];
  names.forEach(name => {
    lines.push(`  ${JSON.stringify(name)}: ${JSON.stringify(intros[name])},`);
  });
  lines.push('};', '', 'export const stationHighlights = {');
  names.forEach(name => {
    if (highlights[name]) {
      lines.push(`  ${JSON.stringify(name)}: ${JSON.stringify(highlights[name])},`);
    }
  });
  lines.push(
    '};',
    '',
    'export function getStationIntro(name) {',
    '  return stationIntros[name] || "上海轨道交通站点，欢迎打卡探索。";',
    '}',
    '',
    'export function getStationHighlight(name) {',
    '  return stationHighlights[name] || "";',
    '}',
    ''
  );

  fs.writeFileSync(OUT_PATH, lines.join('\n'), 'utf8');
  console.log(`已生成 ${names.length} 站全新简介 -> ${OUT_PATH}`);
}

main();
