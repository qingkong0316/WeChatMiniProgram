/**
 * 站点问答题库与答题逻辑校验
 * 运行: node scripts/verify-station-quizzes.js
 */

const path = require('path');

const _storage = {};
global.wx = {
  getStorageSync: k => _storage[k],
  setStorageSync: (k, v) => { _storage[k] = v; }
};

const { allLines } = require(path.join(__dirname, '../miniprogram/data/lines.js'));
const { stationQuizzes } = require(path.join(__dirname, '../miniprogram/data/stationQuizzes.js'));
const stationQuiz = require(path.join(__dirname, '../miniprogram/utils/stationQuiz.js'));

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    failed += 1;
  } else {
    console.log('OK:', msg);
  }
}

const uniqueNames = new Set();
Object.values(allLines).forEach(list => list.forEach(s => uniqueNames.add(s.name)));

let missing = 0;
let badOptions = 0;
uniqueNames.forEach(name => {
  const q = stationQuizzes[name];
  if (!q) {
    missing += 1;
    return;
  }
  const uniqOpts = new Set((q.opts || []).filter(o => typeof o === 'string' && o.trim().length > 0));
  if (uniqOpts.size !== 4 || typeof q.ans !== 'number' || q.ans < 0 || q.ans > 3) {
    badOptions += 1;
  }
});

assert(missing === 0, `全网 ${uniqueNames.size} 站题库全覆盖（缺失 ${missing}）`);
assert(badOptions === 0, `全部题目均为 4 个不重复非空选项且答案合法（异常 ${badOptions}）`);

const sampleName = '人民广场';
const sample = stationQuiz.getQuizForStation(sampleName);
assert(sample && sample.opts.length === 4, '可读取单站题目');

const wrongIdx = (sample.ans + 1) % 4;
const rWrong = stationQuiz.submitQuizAnswer(sampleName, wrongIdx, 1000);
assert(rWrong.ok && !rWrong.correct && !stationQuiz.isQuizPassed(sampleName), '答错不点亮星环');

const rRight = stationQuiz.submitQuizAnswer(sampleName, sample.ans, 2000);
assert(rRight.ok && rRight.correct && rRight.newlyPassed && stationQuiz.isQuizPassed(sampleName), '答对点亮星环');

const rWrongAfter = stationQuiz.submitQuizAnswer(sampleName, wrongIdx, 3000);
assert(rWrongAfter.ok && !rWrongAfter.correct && stationQuiz.isQuizPassed(sampleName), '已点亮星环不会因回顾答错而丢失');

if (failed > 0) {
  console.error(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log('\n全部验证通过（问答题库覆盖率与星环判题逻辑）');
