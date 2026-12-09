const STORAGE_KEY = 'checkin_records';

function formatDateKey(ts) {
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getVisitDates(r) {
  const set = new Set();
  if (Array.isArray(r.visitDates)) {
    r.visitDates.forEach(d => {
      if (typeof d === 'string' && d.length >= 8) set.add(d);
    });
  }
  if (typeof r.checkInTime === 'number') set.add(formatDateKey(r.checkInTime));
  if (typeof r.lastCheckInTime === 'number') set.add(formatDateKey(r.lastCheckInTime));
  return Array.from(set).sort();
}

function getVisitCount(r) {
  if (!r) return 0;
  const datesLen = Array.isArray(r.visitDates) ? r.visitDates.length : 0;
  const raw = typeof r.visitCount === 'number' && r.visitCount > 0 ? r.visitCount : 1;
  return Math.max(1, raw, datesLen);
}

function mergeTwoRecords(a, b) {
  const earlier = (a.checkInTime || 0) <= (b.checkInTime || 0) ? a : b;
  const later = earlier === a ? b : a;
  const dates = Array.from(new Set([...getVisitDates(a), ...getVisitDates(b)])).sort();
  const count = Math.max(getVisitCount(a), getVisitCount(b), dates.length);
  const lastTime = Math.max(
    a.lastCheckInTime || a.checkInTime || 0,
    b.lastCheckInTime || b.checkInTime || 0
  );
  const memo = (later.memo || '').trim() ? later.memo : (earlier.memo || '');
  const merged = {
    ...earlier,
    visitCount: count,
    lastCheckInTime: lastTime,
    visitDates: dates
  };
  if (memo) merged.memo = memo;
  return merged;
}

function dedupeByName(records) {
  const byName = new Map();
  records.forEach(r => {
    const name = r.stationName;
    if (!name) return;
    const prev = byName.get(name);
    byName.set(name, prev ? mergeTwoRecords(prev, r) : r);
  });
  return Array.from(byName.values());
}

function getRecords() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY) || [];
    const deduped = dedupeByName(raw);
    if (deduped.length !== raw.length) {
      wx.setStorageSync(STORAGE_KEY, deduped);
    }
    return deduped;
  } catch (e) {
    return [];
  }
}

function saveRecords(records) {
  wx.setStorageSync(STORAGE_KEY, records);
}

function isCheckedByName(stationName) {
  return getRecords().some(r => r.stationName === stationName);
}

function getRecordByName(stationName) {
  return getRecords().find(r => r.stationName === stationName) || null;
}

/** @deprecated 请使用 isCheckedByName；按 stationId 查找后转为站名判定 */
function isChecked(stationId) {
  const rec = getRecords().find(r => r.stationId === stationId);
  if (!rec) return false;
  return isCheckedByName(rec.stationName);
}

function canRevisitToday(stationName, now = Date.now()) {
  const rec = getRecordByName(stationName);
  if (!rec) return false;
  const todayKey = formatDateKey(now);
  return !getVisitDates(rec).includes(todayKey);
}

function addRecord(stationId, stationName, line, now = Date.now()) {
  const records = getRecords();
  const todayKey = formatDateKey(now);
  const existing = records.find(r => r.stationName === stationName);
  if (existing) {
    const dates = getVisitDates(existing);
    if (dates.includes(todayKey)) {
      return { success: false, reason: 'duplicate' };
    }
    dates.push(todayKey);
    const nextCount = Math.max(getVisitCount(existing) + 1, dates.length);
    existing.visitDates = Array.from(new Set(dates)).sort();
    existing.visitCount = nextCount;
    existing.lastCheckInTime = Math.max(existing.lastCheckInTime || existing.checkInTime || 0, now);
    saveRecords(records);
    return { success: true, isRevisit: true, visitCount: nextCount };
  }
  records.push({
    stationId,
    stationName,
    line,
    checkInTime: now,
    lastCheckInTime: now,
    visitCount: 1,
    visitDates: [todayKey]
  });
  saveRecords(records);
  return { success: true, isRevisit: false, visitCount: 1 };
}

function removeRecord(stationId) {
  saveRecords(getRecords().filter(r => r.stationId !== stationId));
}

function removeRecordsByName(stationName) {
  saveRecords(getRecords().filter(r => r.stationName !== stationName));
}

module.exports = {
  formatDateKey,
  getVisitDates,
  getVisitCount,
  canRevisitToday,
  getRecords,
  saveRecords,
  isChecked,
  isCheckedByName,
  getRecordByName,
  addRecord,
  removeRecord,
  removeRecordsByName
};
