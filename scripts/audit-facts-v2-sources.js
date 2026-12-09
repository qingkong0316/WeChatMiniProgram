const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, 'facts-v2');
const shards = [
  ['lines-1-4.js', 'research-lines-1-4.json', 98],
  ['lines-5-8.js', 'research-lines-5-8.json', 96],
  ['lines-9-12.js', 'research-lines-9-12.json', 111],
  ['lines-13-16.js', 'research-lines-13-16.json', 72],
  ['lines-17-18-special.js', 'research-lines-17-18-special.json', 41],
];
const errors = [];
let sourceTotal = 0;
let nullYearTotal = 0;

for (const [factFile, researchFile, expectedCount] of shards) {
  const facts = require(path.join(root, factFile));
  const researchPath = path.join(root, '.work', researchFile);
  if (!fs.existsSync(researchPath)) {
    errors.push(`${researchFile}: 不存在`);
    continue;
  }
  const research = JSON.parse(fs.readFileSync(researchPath, 'utf8'));
  const records = Array.isArray(research) ? research : Object.entries(research).map(([name, value]) => ({ name, ...value }));
  if (records.length !== expectedCount) errors.push(`${researchFile}: ${records.length} 条，应为 ${expectedCount}`);
  const byName = new Map(records.map(record => [record.name, record]));
  for (const [name, fact] of Object.entries(facts)) {
    const record = byName.get(name);
    if (!record) {
      errors.push(`${name}: 缺少来源记录`);
      continue;
    }
    if (!Array.isArray(record.sources) || record.sources.length === 0) {
      errors.push(`${name}: sources 为空`);
    } else {
      sourceTotal += record.sources.length;
      record.sources.forEach(source => {
        const url = typeof source === 'string' ? source : source && source.url;
        if (!url || !/^https?:\/\//.test(url)) errors.push(`${name}: 来源 URL 非法：${url}`);
      });
    }
    if (fact.openedYear === null) {
      nullYearTotal += 1;
      if (!record.uncertain || !String(record.uncertain).trim()) errors.push(`${name}: openedYear 为 null 但 uncertain 为空`);
    }
  }
}

if (errors.length) {
  console.error(`FACTS-V2 SOURCE AUDIT FAIL: ${errors.length} 个问题`);
  errors.slice(0, 200).forEach(error => console.error(`- ${error}`));
  process.exitCode = 1;
} else {
  console.log(`FACTS-V2 SOURCE AUDIT PASS: 418 站，${sourceTotal} 条来源，${nullYearTotal} 个年份保守填 null`);
}
