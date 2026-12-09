const { getStationQuiz } = require('../data/stationQuizzes.js');

const QUIZ_STORAGE_KEY = 'quiz_records';

function getQuizRecords() {
  try {
    const raw = wx.getStorageSync(QUIZ_STORAGE_KEY);
    return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  } catch (e) {
    return {};
  }
}

function saveQuizRecords(records) {
  try {
    wx.setStorageSync(QUIZ_STORAGE_KEY, records);
  } catch (e) {
    // ignore
  }
}

function isQuizPassed(stationName) {
  const rec = getQuizRecords()[stationName];
  return !!(rec && rec.correct);
}

function getQuizForStation(stationName) {
  const quiz = getStationQuiz(stationName);
  if (!quiz) return null;
  const rec = getQuizRecords()[stationName] || null;
  return {
    stationName,
    q: quiz.q,
    opts: quiz.opts,
    ans: quiz.ans,
    tip: quiz.tip,
    alreadyPassed: !!(rec && rec.correct)
  };
}

function submitQuizAnswer(stationName, selectedIndex, now = Date.now()) {
  const quiz = getStationQuiz(stationName);
  if (!quiz) {
    return { ok: false, error: '暂无本站题目' };
  }
  const correct = selectedIndex === quiz.ans;
  const records = getQuizRecords();
  const prev = records[stationName];
  const wasPassed = !!(prev && prev.correct);
  if (!wasPassed || correct) {
    records[stationName] = {
      correct: wasPassed || correct,
      answeredAt: now
    };
    saveQuizRecords(records);
  }
  return {
    ok: true,
    correct,
    newlyPassed: correct && !wasPassed,
    correctIndex: quiz.ans,
    tip: quiz.tip
  };
}

function getQuizStats() {
  const records = getQuizRecords();
  const entries = Object.values(records);
  return {
    answeredCount: entries.length,
    passedCount: entries.filter(e => e && e.correct).length
  };
}

module.exports = {
  QUIZ_STORAGE_KEY,
  getQuizRecords,
  isQuizPassed,
  getQuizForStation,
  submitQuizAnswer,
  getQuizStats
};
