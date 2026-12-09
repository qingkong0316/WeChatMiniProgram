/**
 * 「今天去哪」抽签逻辑校验
 * 运行: node scripts/verify-station-draw.js
 */

const path = require('path');
const { allLines } = require(path.join(__dirname, '../miniprogram/data/lines.js'));
const { getStationIntro } = require(path.join(__dirname, '../miniprogram/data/stationIntros.js'));
const stationDraw = require(path.join(__dirname, '../miniprogram/utils/stationDraw.js'));

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    failed += 1;
  } else {
    console.log('OK:', msg);
  }
}

const rAll = stationDraw.drawRandomStation(allLines, [], { filter: 'all', rng: () => 0.1, getIntro: getStationIntro });
assert(rAll && rAll.name && rAll.intro.length > 0, '全城盲盒返回有效站点与简介');

const rTransfer = stationDraw.drawRandomStation(allLines, [], { filter: 'transfer', rng: () => 0.2 });
assert(rTransfer && rTransfer.lines.length >= 2, '换乘枢纽筛选只抽中多线换乘站');

const rNearby = stationDraw.drawRandomStation(allLines, [], {
  filter: 'nearby',
  userLoc: { latitude: 31.232687, longitude: 121.475108 },
  rng: () => 0
});
assert(rNearby && rNearby.distance <= 5000 && rNearby.distanceText.length > 0, '离我较近筛选返回近距离站点与距离文案');

const rNext = stationDraw.drawRandomStation(allLines, [], {
  filter: 'transfer',
  excludeName: rTransfer.name,
  rng: () => 0.2
});
assert(rNext && rNext.name !== rTransfer.name, '换一签避开上一次抽中的站点');

// 排除已打卡站
const records = [{ stationName: rAll.name, checkInTime: 1000 }];
const cands = stationDraw.buildDrawCandidates(allLines, records, 'all');
assert(!cands.candidates.some(s => s.name === rAll.name), '默认候选池排除已打卡站点');

if (failed > 0) {
  console.error(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log('\n全部验证通过（今天去哪抽签筛选与去重）');
