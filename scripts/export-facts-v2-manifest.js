const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');
const { loadPoiMap } = require('./parse-maigoo-poi.js');

const factFiles = [
  'station-facts-line1.js',
  'station-facts-lines2-6.js',
  'station-facts-lines7-11.js',
  'station-facts-lines12-18.js',
];

const oldFacts = Object.assign({}, ...factFiles.map(file => require(path.join(__dirname, file))));
const poiMap = loadPoiMap();
const stations = [];
const seen = new Set();

for (const [line, list] of Object.entries(allLines)) {
  list.forEach((station, index) => {
    if (seen.has(station.name)) return;
    seen.add(station.name);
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
    stations.push({
      name: station.name,
      shard,
      firstLine: line,
      lines: Object.entries(allLines)
        .filter(([, members]) => members.some(item => item.name === station.name))
        .map(([key]) => key),
      previous: index > 0 ? list[index - 1].name : null,
      next: index < list.length - 1 ? list[index + 1].name : null,
      latitude: station.latitude,
      longitude: station.longitude,
      candidateFact: oldFacts[station.name] || null,
      candidatePois: poiMap[station.name] || [],
    });
  });
}

const output = path.join(__dirname, 'facts-v2/.work/manifest.json');
fs.writeFileSync(output, `${JSON.stringify({ total: stations.length, stations }, null, 2)}\n`, 'utf8');

for (const shard of [...new Set(stations.map(station => station.shard))]) {
  const names = stations.filter(station => station.shard === shard).map(station => station.name);
  console.log(`${shard}\t${names.length}\t${names.join('、')}`);
}
console.log(`TOTAL\t${stations.length}`);
