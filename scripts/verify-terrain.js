/**
 * 校验 shanghaiTerrain.js 地貌数据完整性与坐标边界
 */
const fs = require('fs');
const path = require('path');
const terrain = require('../miniprogram/data/shanghaiTerrain.js');

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exit(1);
  }
  console.log('OK:', msg);
}

const b = terrain.WORLD_BOUNDS;
assert(b && b.maxX > b.minX && b.maxY > b.minY, 'WORLD_BOUNDS 合法');

function inBounds([x, y]) {
  return typeof x === 'number' && typeof y === 'number'
    && x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
}

assert(Array.isArray(terrain.TERRAIN_LANDS) && terrain.TERRAIN_LANDS.length >= 5, `陆地/岛屿多边形数量充足 (${terrain.TERRAIN_LANDS.length})`);
terrain.TERRAIN_LANDS.forEach(item => {
  assert(item.points.length >= 4, `陆地 ${item.id} 至少 4 个顶点`);
  assert(item.points.every(inBounds), `陆地 ${item.id} 坐标全部在 WORLD_BOUNDS 内`);
});

assert(Array.isArray(terrain.TERRAIN_LAKES) && terrain.TERRAIN_LAKES.length >= 4, `湖泊多边形数量充足 (${terrain.TERRAIN_LAKES.length})`);
terrain.TERRAIN_LAKES.forEach(item => {
  assert(item.points.length >= 4, `湖泊 ${item.id} 至少 4 个顶点`);
  assert(item.points.every(inBounds), `湖泊 ${item.id} 坐标全部在 WORLD_BOUNDS 内`);
});

assert(Array.isArray(terrain.TERRAIN_RIVERS) && terrain.TERRAIN_RIVERS.length >= 3, `水系折线数量充足 (${terrain.TERRAIN_RIVERS.length})`);
terrain.TERRAIN_RIVERS.forEach(item => {
  assert(item.points.length >= 2 && item.points.every(inBounds), `河流 ${item.id} 坐标合法`);
});

assert(Array.isArray(terrain.TERRAIN_LABELS) && terrain.TERRAIN_LABELS.length === 8, `周边地名共 8 处`);
terrain.TERRAIN_LABELS.forEach(item => {
  assert(item.text && inBounds(item.pos), `地名 ${item.text} 坐标合法`);
});

const ib = terrain.TERRAIN_IMAGE_BOUNDS;
assert(ib && ib.maxX > ib.minX && ib.maxY > ib.minY, 'TERRAIN_IMAGE_BOUNDS 合法');
const imgPath = path.join(__dirname, '..', 'miniprogram', 'images', 'map', 'shanghai-night-terrain.jpg');
assert(fs.existsSync(imgPath), '高清夜色地形图文件存在');
const imgKb = Math.round(fs.statSync(imgPath).size / 1024);
assert(imgKb > 10 && imgKb < 350, `高清地形图体积合理 (${imgKb} KB)`);

console.log('\n全部验证通过（上海及周边高清地形图、多边形、水系与地名）');
