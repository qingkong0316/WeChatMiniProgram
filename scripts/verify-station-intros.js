const { allLines } = require('../miniprogram/data/lines.js');
const { stationIntros, stationHighlights } = require('../miniprogram/data/stationIntros.js');

const names = new Set();
Object.values(allLines).forEach(list => list.forEach(s => names.add(s.name)));

const missing = [...names].filter(n => !stationIntros[n]);
const extra = Object.keys(stationIntros).filter(n => !names.has(n));
const tooLong = Object.entries(stationIntros).filter(([, t]) => t.length > 260);
const tooShort = Object.entries(stationIntros).filter(([, t]) => t.length < 70);
const badTokens = Object.entries(stationIntros).filter(([, t]) => /\b(undefined|null|NaN)\b/.test(t));
const missingHighlight = [...names].filter(n => !stationHighlights[n]);

console.log(`物理站: ${names.size}, 介绍条目: ${Object.keys(stationIntros).length}, 亮点短句: ${Object.keys(stationHighlights).length}`);

if (missing.length) {
  console.error('❌ 缺少介绍:', missing.slice(0, 5), missing.length > 5 ? `…共${missing.length}` : '');
  process.exit(1);
}
if (tooLong.length) {
  console.error('❌ 超长介绍:', tooLong.slice(0, 3));
  process.exit(1);
}
if (tooShort.length) {
  console.error('❌ 过短介绍:', tooShort.slice(0, 3));
  process.exit(1);
}
if (badTokens.length) {
  console.error('❌ 含非法占位符:', badTokens.slice(0, 3));
  process.exit(1);
}
if (missingHighlight.length) {
  console.error('❌ 缺少亮点短句:', missingHighlight.slice(0, 5));
  process.exit(1);
}
if (extra.length) {
  console.warn('⚠️ 多余介绍:', extra.length);
}

console.log('✅ 站点介绍校验通过');
