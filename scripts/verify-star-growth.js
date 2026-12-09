/**
 * 星星养成等级纯函数校验
 * 运行: node scripts/verify-star-growth.js
 */

const path = require('path');
const starGrowth = require(path.join(__dirname, '../miniprogram/utils/starGrowth.js'));

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    failed += 1;
  } else {
    console.log('OK:', msg);
  }
}

const t0 = starGrowth.getStarTier(0);
assert(t0.level === 0 && t0.nextTarget === 1, '0 次为未点亮');

const t1 = starGrowth.getStarTier(1);
assert(t1.level === 1 && t1.name === '暗星' && t1.nextTarget === 3, '1 次为 Lv.1 暗星');

const t2 = starGrowth.getStarTier(3);
assert(t2.level === 2 && t2.name === '亮星' && t2.nextTarget === 10, '3 次为 Lv.2 亮星');

const t3 = starGrowth.getStarTier(10);
assert(t3.level === 3 && t3.name === '恒星' && t3.nextTarget === null, '10 次为 Lv.3 恒星');

const sum = starGrowth.summarizeStarLevels([
  { stationName: 'A', visitCount: 1 },
  { stationName: 'B', visitCount: 4 },
  { stationName: 'C', visitCount: 12 }
]);
assert(sum.lv1 === 1 && sum.lv2 === 1 && sum.lv3 === 1 && sum.totalVisits === 17, '星级统计汇总正确');

if (failed > 0) {
  console.error(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log('\n全部验证通过（星星养成等级与统计）');
