/**
 * 今日任务站纯函数校验
 * 运行: node scripts/verify-daily-tasks.js
 */

const path = require('path');

const _storage = {};
global.wx = {
  getStorageSync: k => _storage[k],
  setStorageSync: (k, v) => { _storage[k] = v; }
};

const { allLines } = require(path.join(__dirname, '../miniprogram/data/lines.js'));
const dailyTasks = require(path.join(__dirname, '../miniprogram/utils/dailyTasks.js'));

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    failed += 1;
  } else {
    console.log('OK:', msg);
  }
}

const d1a = dailyTasks.pickDailyStations(allLines, '2026-12-09');
const d1b = dailyTasks.pickDailyStations(allLines, '2026-12-09');
const d2 = dailyTasks.pickDailyStations(allLines, '2026-12-10');

assert(d1a.length === 3, '每日固定选取 3 座任务站');
assert(d1a.map(s => s.name).join(',') === d1b.map(s => s.name).join(','), '同一天结果完全一致');
assert(d1a.map(s => s.name).join(',') !== d2.map(s => s.name).join(','), '不同日期任务站会变化');
assert(new Set(d1a.map(s => s.line)).size === 3, '今日 3 站分散在不同线路');

const now = new Date(2026, 11, 9, 10, 0, 0).getTime();
const firstName = d1a[0].name;
const m1 = dailyTasks.markDailyTaskIfMatched(allLines, firstName, now);
assert(m1.matched && m1.newlyCompleted && m1.completedCount === 1, '打卡命中任务站计入完成');

const m2 = dailyTasks.markDailyTaskIfMatched(allLines, firstName, now);
assert(m2.matched && !m2.newlyCompleted && m2.completedCount === 1, '同一任务站重复触发不重复计数');

const snap = dailyTasks.getTodayTasksSnapshot(allLines, [
  { stationName: d1a[1].name, checkInTime: now, visitDates: ['2026-12-09'] }
], now);
assert(snap.completedCount === 2 && !snap.allDone, '快照合并历史完成与当日打卡记录');

if (failed > 0) {
  console.error(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log('\n全部验证通过（今日任务站确定性选取与完成态）');
