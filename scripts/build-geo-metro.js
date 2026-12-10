/**
 * 将 metroSchematic.js 从拓扑示意图坐标升级为与 shanghai-night-terrain.jpg 精准对齐的真实地理坐标
 * 保留原有 29 条线路/支线拓扑结构（幂等，可重复运行）
 * 运行: node scripts/build-geo-metro.js
 */
const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');
const { schematicLines, schematicStations } = require('../miniprogram/data/metroSchematic.js');
const { projectGeoFinal } = require('./geo-lens.js');

const geoByName = new Map();
Object.values(allLines).forEach(list => {
  list.forEach(s => {
    if (!geoByName.has(s.name)) geoByName.set(s.name, s);
  });
});

// 将原有每个站点映射到“TPS 精准配准 + 1.65x 市中心透镜”后的最终坐标
const newCoordByName = new Map();
const newStations = schematicStations.map(st => {
  const geo = geoByName.get(st.name);
  const [x, y] = geo ? projectGeoFinal(geo.longitude, geo.latitude) : [st.x, st.y];
  newCoordByName.set(st.name, [x, y]);
  return { name: st.name, x, y, lines: st.lines };
});

// 保持原有 29 条线路/支线拓扑，将每个顶点替换为对应站点的真实地理坐标
const newLines = schematicLines.map(line => {
  const lineSts = schematicStations.filter(s => s.lines.includes(line.key));
  const pool = lineSts.length ? lineSts : schematicStations;
  const pts = line.points.map(([ox, oy]) => {
    let best = pool[0];
    let bestD = Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const d = Math.hypot(pool[i].x - ox, pool[i].y - oy);
      if (d < bestD) { bestD = d; best = pool[i]; }
    }
    return newCoordByName.get(best.name) || [ox, oy];
  });
  return { key: line.key, color: line.color, points: pts };
});

let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
newStations.forEach(s => {
  if (s.x < minX) minX = s.x;
  if (s.y < minY) minY = s.y;
  if (s.x > maxX) maxX = s.x;
  if (s.y > maxY) maxY = s.y;
});

const outPath = path.join(__dirname, '..', 'miniprogram', 'data', 'metroSchematic.js');
const linesStr = newLines.map(l => `  { key: '${l.key}', color: '${l.color}', points: ${JSON.stringify(l.points)} },`).join('\n');
const stationsStr = newStations.map(s => `  { name: ${JSON.stringify(s.name)}, x: ${s.x}, y: ${s.y}, lines: ${JSON.stringify(s.lines)} },`).join('\n');
const content = `// 由 scripts/build-geo-metro.js 自动生成（真实经纬度地理投影，精准对齐 shanghai-night-terrain.jpg）\n\n`
  + `export const schematicBounds = { minX: ${minX}, minY: ${minY}, maxX: ${maxX}, maxY: ${maxY} };\n\n`
  + `export const schematicLines = [\n${linesStr}\n];\n\n`
  + `export const schematicStations = [\n${stationsStr}\n];\n`;

fs.writeFileSync(outPath, content, 'utf8');
console.log(`GEO METRO OK: ${newStations.length} 站，${newLines.length} 条轨线，bounds: [${minX}..${maxX}, ${minY}..${maxY}]`);
