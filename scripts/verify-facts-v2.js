const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');

const root = path.join(__dirname, 'facts-v2');
const files = [
  'lines-1-4.js',
  'lines-5-8.js',
  'lines-9-12.js',
  'lines-13-16.js',
  'lines-17-18-special.js',
];
const districts = new Set([
  '黄浦区', '徐汇区', '长宁区', '静安区', '普陀区', '虹口区', '杨浦区',
  '闵行区', '宝山区', '嘉定区', '浦东新区', '金山区', '松江区', '青浦区',
  '奉贤区', '崇明区', '静安/宝山交界', '徐汇/闵行交界', '浦东/奉贤交界',
  '嘉定/青浦交界', '嘉定/昆山交界', '青浦/松江交界', '闵行/奉贤交界', '宝山/嘉定交界',
  '普陀/静安交界', '虹口/静安交界', '杨浦/虹口交界', '浦东/杨浦交界', '长宁/闵行交界',
]);
const blacklist = [
  '不算头尾', '观光试运行', '常经的一站', '全自动无人驾驶', '南北大动脉',
  '服务周边大型居住社区与商业配套', '生活气息浓厚', '早晚高峰客流稳定',
  '夹在', '排第', '第X站', 'nearby',
];
const errors = [];
const warnings = [];
const seenKeys = new Map();
const triviaStarts = new Map();
const triviaFragments = new Map();
const allTrivia = new Set();
const allHighlights = new Set();

const expected = new Map();
for (const [line, stations] of Object.entries(allLines)) {
  stations.forEach(station => {
    if (expected.has(station.name)) return;
    const lineNumber = Number.parseInt(line, 10);
    const shard = lineNumber >= 1 && lineNumber <= 4
      ? 'lines-1-4.js'
      : lineNumber >= 5 && lineNumber <= 8
        ? 'lines-5-8.js'
        : lineNumber >= 9 && lineNumber <= 12
          ? 'lines-9-12.js'
          : lineNumber >= 13 && lineNumber <= 16
            ? 'lines-13-16.js'
            : 'lines-17-18-special.js';
    expected.set(station.name, { line, shard });
  });
}

function keyFromLine(line) {
  const match = line.match(/^  (?:'([^']+)'|"([^"]+)"|([\w\u4e00-\u9fa5·()]+)):\s*\{/);
  return match ? (match[1] || match[2] || match[3]) : null;
}

function charCount(value) {
  return Array.from(value.replace(/\s/g, '')).length;
}

for (const file of files) {
  const filePath = path.join(root, file);
  if (!fs.existsSync(filePath)) {
    errors.push(`${file}: 文件不存在`);
    continue;
  }
  const source = fs.readFileSync(filePath, 'utf8');
  source.split(/\r?\n/).forEach((line, index) => {
    const key = keyFromLine(line);
    if (!key) return;
    if (seenKeys.has(key)) errors.push(`${key}: 在 ${seenKeys.get(key)} 与 ${file} 重复`);
    seenKeys.set(key, file);
  });
  let facts;
  try {
    facts = require(filePath);
  } catch (error) {
    errors.push(`${file}: 无法加载：${error.message}`);
    continue;
  }
  for (const [name, fact] of Object.entries(facts)) {
    if (!expected.has(name)) errors.push(`${name}: 不在 allLines 清单中`);
    const required = ['district', 'openedYear', 'landmarks', 'tags', 'trivia', 'highlight'];
    for (const field of required) {
      if (!(field in fact)) errors.push(`${name}: 缺少字段 ${field}`);
    }
    if (typeof fact.district !== 'string' || !districts.has(fact.district)) {
      errors.push(`${name}: district 非法：${fact.district}`);
    }
    if (fact.openedYear !== null && (!Number.isInteger(fact.openedYear) || fact.openedYear < 1863 || fact.openedYear > 2026)) {
      errors.push(`${name}: openedYear 非法：${fact.openedYear}`);
    }
    if (!Array.isArray(fact.landmarks) || fact.landmarks.length < 2 || fact.landmarks.length > 4) {
      errors.push(`${name}: landmarks 必须为 2–4 个`);
    } else {
      fact.landmarks.forEach(landmark => {
        if (typeof landmark !== 'string' || !landmark.trim()) errors.push(`${name}: landmark 为空`);
        if (landmark.includes(name)) errors.push(`${name}: landmark 包含站名本身：${landmark}`);
        if (/^.{1,6}(?:路|街|弄|村|社区|街道)$/.test(landmark) || /(?:公交枢纽|接驳点|工作区)$/.test(landmark)) {
          warnings.push(`${name}: 地标辨识度需复核：${landmark}`);
        }
      });
      if (new Set(fact.landmarks).size !== fact.landmarks.length) errors.push(`${name}: landmarks 重复`);
    }
    if (!Array.isArray(fact.tags) || fact.tags.length < 2 || fact.tags.length > 3) {
      errors.push(`${name}: tags 必须为 2–3 个`);
    } else if (fact.tags.some(tag => typeof tag !== 'string' || !tag.trim())) {
      errors.push(`${name}: tags 含空值`);
    }
    if (typeof fact.trivia !== 'string') {
      errors.push(`${name}: trivia 不是字符串`);
    } else {
      const length = charCount(fact.trivia);
      if (length < 45 || length > 95) errors.push(`${name}: trivia 长度 ${length}，不在 45–95`);
      if (allTrivia.has(fact.trivia)) errors.push(`${name}: trivia 完全重复`);
      allTrivia.add(fact.trivia);
      const start = Array.from(fact.trivia.replace(/[，。；：、\s]/g, '')).slice(0, 4).join('');
      triviaStarts.set(start, (triviaStarts.get(start) || 0) + 1);
      const chars = Array.from(fact.trivia.replace(/[，。；：、\s]/g, ''));
      for (let index = 0; index <= chars.length - 14; index += 1) {
        const fragment = chars.slice(index, index + 14).join('');
        triviaFragments.set(fragment, (triviaFragments.get(fragment) || 0) + 1);
      }
      blacklist.forEach(word => {
        if (fact.trivia.includes(word)) errors.push(`${name}: trivia 命中黑名单「${word}」`);
      });
    }
    if (typeof fact.highlight !== 'string') {
      errors.push(`${name}: highlight 不是字符串`);
    } else {
      const length = charCount(fact.highlight);
      if (length < 15 || length > 28) errors.push(`${name}: highlight 长度 ${length}，不在 15–28`);
      if (allHighlights.has(fact.highlight)) errors.push(`${name}: highlight 完全重复`);
      allHighlights.add(fact.highlight);
    }
  }
}

for (const name of expected.keys()) {
  if (!seenKeys.has(name)) errors.push(`${name}: 缺失`);
  else if (seenKeys.get(name) !== expected.get(name).shard) {
    errors.push(`${name}: 应在 ${expected.get(name).shard}，实际在 ${seenKeys.get(name)}`);
  }
}

for (const [start, count] of triviaStarts) {
  if (count > 3) errors.push(`trivia 开头「${start}」出现 ${count} 次，超过 3 次`);
}

for (const [fragment, count] of triviaFragments) {
  if (count > 3) errors.push(`trivia 片段「${fragment}」出现 ${count} 次，超过 3 次`);
}

if (errors.length) {
  console.error(`FACTS-V2 FAIL: ${errors.length} 个问题`);
  errors.slice(0, 200).forEach(error => console.error(`- ${error}`));
  process.exitCode = 1;
} else {
  console.log(`FACTS-V2 PASS: ${expected.size} 站，${files.length} 分片，字段/长度/黑名单/重复检查通过`);
}

if (warnings.length) {
  console.warn(`WARNINGS: ${warnings.length}`);
  warnings.forEach(warning => console.warn(`- ${warning}`));
}
