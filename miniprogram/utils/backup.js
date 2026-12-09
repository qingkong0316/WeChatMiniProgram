const BACKUP_VERSION = 2;
const SUPPORTED_VERSIONS = [1, 2];
const CHECKIN_KEY = 'checkin_records';
const ACHIEVEMENT_KEY = 'achievement_unlocked';
const DAILY_TASKS_KEY = 'daily_tasks_state';
const QUIZ_KEY = 'quiz_records';

function exportBackup() {
  let checkin_records = [];
  let achievement_unlocked = { unlockedIds: [] };
  let daily_tasks_state = { completedByDate: {}, totalCompleted: 0 };
  let quiz_records = {};
  try {
    checkin_records = wx.getStorageSync(CHECKIN_KEY) || [];
    achievement_unlocked = wx.getStorageSync(ACHIEVEMENT_KEY) || { unlockedIds: [] };
    daily_tasks_state = wx.getStorageSync(DAILY_TASKS_KEY) || { completedByDate: {}, totalCompleted: 0 };
    quiz_records = wx.getStorageSync(QUIZ_KEY) || {};
  } catch (e) {
    // ignore
  }
  return {
    version: BACKUP_VERSION,
    app: 'shanghai-metro-checkin',
    exportedAt: Date.now(),
    checkin_records,
    achievement_unlocked,
    daily_tasks_state,
    quiz_records
  };
}

function validateRecord(r) {
  return r
    && typeof r.stationName === 'string'
    && r.stationName.length > 0
    && typeof r.checkInTime === 'number';
}

function normalizeQuizRecords(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  Object.entries(raw).forEach(([name, entry]) => {
    if (!name || !entry || typeof entry !== 'object') return;
    out[name] = {
      correct: !!entry.correct,
      answeredAt: typeof entry.answeredAt === 'number' ? entry.answeredAt : 0
    };
  });
  return out;
}

function normalizeDailyTasksState(raw) {
  const completedByDate = {};
  if (raw && typeof raw === 'object' && raw.completedByDate && typeof raw.completedByDate === 'object') {
    Object.entries(raw.completedByDate).forEach(([dateKey, list]) => {
      if (typeof dateKey === 'string' && Array.isArray(list)) {
        const clean = [...new Set(list.filter(s => typeof s === 'string' && s.length > 0))];
        if (clean.length) completedByDate[dateKey] = clean;
      }
    });
  }
  const counted = Object.values(completedByDate).reduce((sum, arr) => sum + arr.length, 0);
  const rawTotal = raw && typeof raw.totalCompleted === 'number' ? raw.totalCompleted : 0;
  return { completedByDate, totalCompleted: Math.max(rawTotal, counted) };
}

function normalizeBackup(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: '备份格式无效' };
  }
  if (raw.version !== undefined && !SUPPORTED_VERSIONS.includes(raw.version)) {
    return { ok: false, error: '备份版本不兼容' };
  }
  if (raw.app !== undefined && raw.app !== 'shanghai-metro-checkin') {
    return { ok: false, error: '备份来源不匹配' };
  }
  if (!Array.isArray(raw.checkin_records)) {
    return { ok: false, error: '缺少打卡记录数组' };
  }
  const seen = new Set();
  const records = [];
  raw.checkin_records.forEach(r => {
    if (!validateRecord(r)) return;
    if (seen.has(r.stationName)) return;
    seen.add(r.stationName);
    records.push(r);
  });
  let unlockedIds = [];
  if (raw.achievement_unlocked && Array.isArray(raw.achievement_unlocked.unlockedIds)) {
    unlockedIds = raw.achievement_unlocked.unlockedIds
      .filter(id => typeof id === 'number' && id >= 1 && id <= 100);
  }
  return {
    ok: true,
    records,
    unlockedIds: [...new Set(unlockedIds)].sort((a, b) => a - b),
    dailyTasksState: normalizeDailyTasksState(raw.daily_tasks_state),
    quizRecords: normalizeQuizRecords(raw.quiz_records)
  };
}

function mergeSingleRecord(a, b) {
  const earlier = (a.checkInTime || 0) <= (b.checkInTime || 0) ? a : b;
  const later = earlier === a ? b : a;
  const dates = new Set();
  [a, b].forEach(r => {
    if (Array.isArray(r.visitDates)) {
      r.visitDates.forEach(d => { if (typeof d === 'string' && d.length >= 8) dates.add(d); });
    }
  });
  const count = Math.max(a.visitCount || 1, b.visitCount || 1, dates.size || 1);
  const lastTime = Math.max(a.lastCheckInTime || a.checkInTime || 0, b.lastCheckInTime || b.checkInTime || 0);
  const memo = (later.memo || '').trim() ? later.memo : (earlier.memo || '');
  const merged = { ...earlier, visitCount: count, lastCheckInTime: lastTime };
  if (dates.size) merged.visitDates = Array.from(dates).sort();
  if (memo) merged.memo = memo;
  return merged;
}

function mergeRecords(existing, incoming) {
  const byName = new Map();
  [...(existing || []), ...(incoming || [])].forEach(r => {
    if (!validateRecord(r)) return;
    const prev = byName.get(r.stationName);
    byName.set(r.stationName, prev ? mergeSingleRecord(prev, r) : { ...r });
  });
  return Array.from(byName.values());
}

function mergeUnlockedIds(a, b) {
  return [...new Set([...(a || []), ...(b || [])])].sort((x, y) => x - y);
}

function mergeQuizRecords(existing, incoming) {
  const out = { ...normalizeQuizRecords(existing) };
  Object.entries(normalizeQuizRecords(incoming)).forEach(([name, entry]) => {
    const prev = out[name];
    if (!prev) {
      out[name] = entry;
    } else if (entry.correct && !prev.correct) {
      out[name] = entry;
    } else if (entry.correct === prev.correct && entry.answeredAt > prev.answeredAt) {
      out[name] = entry;
    }
  });
  return out;
}

function mergeDailyTasksState(existing, incoming) {
  const a = normalizeDailyTasksState(existing);
  const b = normalizeDailyTasksState(incoming);
  const completedByDate = { ...a.completedByDate };
  Object.entries(b.completedByDate).forEach(([dateKey, list]) => {
    completedByDate[dateKey] = [...new Set([...(completedByDate[dateKey] || []), ...list])];
  });
  const total = Object.values(completedByDate).reduce((sum, arr) => sum + arr.length, 0);
  return { completedByDate, totalCompleted: Math.max(a.totalCompleted, b.totalCompleted, total) };
}

function applyBackup(parsed, mode) {
  const norm = normalizeBackup(parsed);
  if (!norm.ok) return norm;

  let records;
  let unlockedIds;
  let dailyTasksState;
  let quizRecords;
  if (mode === 'replace') {
    records = norm.records;
    unlockedIds = norm.unlockedIds;
    dailyTasksState = norm.dailyTasksState;
    quizRecords = norm.quizRecords;
  } else {
    let existingRecords = [];
    let existingAch = { unlockedIds: [] };
    let existingDaily = { completedByDate: {}, totalCompleted: 0 };
    let existingQuiz = {};
    try {
      existingRecords = wx.getStorageSync(CHECKIN_KEY) || [];
      existingAch = wx.getStorageSync(ACHIEVEMENT_KEY) || { unlockedIds: [] };
      existingDaily = wx.getStorageSync(DAILY_TASKS_KEY) || { completedByDate: {}, totalCompleted: 0 };
      existingQuiz = wx.getStorageSync(QUIZ_KEY) || {};
    } catch (e) {
      // ignore
    }
    records = mergeRecords(existingRecords, norm.records);
    unlockedIds = mergeUnlockedIds(existingAch.unlockedIds, norm.unlockedIds);
    dailyTasksState = mergeDailyTasksState(existingDaily, norm.dailyTasksState);
    quizRecords = mergeQuizRecords(existingQuiz, norm.quizRecords);
  }

  try {
    wx.setStorageSync(CHECKIN_KEY, records);
    wx.setStorageSync(ACHIEVEMENT_KEY, { unlockedIds });
    wx.setStorageSync(DAILY_TASKS_KEY, dailyTasksState);
    wx.setStorageSync(QUIZ_KEY, quizRecords);
  } catch (e) {
    return { ok: false, error: '写入本地存储失败' };
  }

  return {
    ok: true,
    recordCount: records.length,
    unlockedCount: unlockedIds.length
  };
}

function exportBackupJson() {
  return JSON.stringify(exportBackup(), null, 2);
}

module.exports = {
  BACKUP_VERSION,
  exportBackup,
  exportBackupJson,
  normalizeBackup,
  mergeRecords,
  mergeUnlockedIds,
  mergeQuizRecords,
  mergeDailyTasksState,
  applyBackup
};
