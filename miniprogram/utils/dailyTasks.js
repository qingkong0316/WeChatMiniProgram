const { formatLineLabel } = require('./lineLabels.js');

const DAILY_TASKS_KEY = 'daily_tasks_state';

function formatDateKey(ts = Date.now()) {
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildUniqueStations(allLines) {
  const byName = new Map();
  Object.entries(allLines).forEach(([lineKey, list]) => {
    list.forEach(st => {
      const existing = byName.get(st.name);
      if (existing) {
        if (!existing.lines.includes(lineKey)) existing.lines.push(lineKey);
      } else {
        byName.set(st.name, {
          id: st.id,
          name: st.name,
          line: lineKey,
          lines: [lineKey],
          latitude: st.latitude,
          longitude: st.longitude
        });
      }
    });
  });
  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

function pickDailyStations(allLines, dateKey = formatDateKey(), count = 3) {
  const pool = buildUniqueStations(allLines);
  if (!pool.length) return [];
  const rng = createRng(hashString(`sh-metro-daily:${dateKey}`));
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }
  const picked = [];
  const usedLines = new Set();
  for (let i = 0; i < shuffled.length && picked.length < count; i += 1) {
    const st = shuffled[i];
    if (!usedLines.has(st.line)) {
      picked.push(st);
      usedLines.add(st.line);
    }
  }
  for (let i = 0; i < shuffled.length && picked.length < count; i += 1) {
    if (!picked.includes(shuffled[i])) picked.push(shuffled[i]);
  }
  return picked.map(st => ({
    ...st,
    lineLabel: formatLineLabel(st.line)
  }));
}

function getDailyTasksState() {
  try {
    const raw = wx.getStorageSync(DAILY_TASKS_KEY);
    if (raw && typeof raw === 'object') {
      return {
        completedByDate: (raw.completedByDate && typeof raw.completedByDate === 'object') ? raw.completedByDate : {},
        totalCompleted: typeof raw.totalCompleted === 'number' ? raw.totalCompleted : 0
      };
    }
  } catch (e) {
    // ignore
  }
  return { completedByDate: {}, totalCompleted: 0 };
}

function saveDailyTasksState(state) {
  try {
    wx.setStorageSync(DAILY_TASKS_KEY, state);
  } catch (e) {
    // ignore
  }
}

function markDailyTaskIfMatched(allLines, stationName, now = Date.now()) {
  const dateKey = formatDateKey(now);
  const picked = pickDailyStations(allLines, dateKey);
  if (!picked.some(s => s.name === stationName)) {
    return { matched: false, newlyCompleted: false, dateKey };
  }
  const state = getDailyTasksState();
  const list = Array.isArray(state.completedByDate[dateKey]) ? state.completedByDate[dateKey].slice() : [];
  if (list.includes(stationName)) {
    return { matched: true, newlyCompleted: false, dateKey, completedCount: list.length, totalCount: picked.length };
  }
  list.push(stationName);
  state.completedByDate[dateKey] = list;
  state.totalCompleted = Math.max(
    state.totalCompleted + 1,
    Object.values(state.completedByDate).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0)
  );
  saveDailyTasksState(state);
  return { matched: true, newlyCompleted: true, dateKey, completedCount: list.length, totalCount: picked.length };
}

function getTodayTasksSnapshot(allLines, records, now = Date.now()) {
  const dateKey = formatDateKey(now);
  const picked = pickDailyStations(allLines, dateKey);
  const state = getDailyTasksState();
  const doneSet = new Set(Array.isArray(state.completedByDate[dateKey]) ? state.completedByDate[dateKey] : []);
  const checkedEverSet = new Set();
  (records || []).forEach(r => {
    checkedEverSet.add(r.stationName);
    const dates = Array.isArray(r.visitDates) ? r.visitDates : [formatDateKey(r.checkInTime)];
    if (dates.includes(dateKey)) doneSet.add(r.stationName);
  });
  const tasks = picked.map(st => ({
    ...st,
    done: doneSet.has(st.name),
    checkedBefore: checkedEverSet.has(st.name)
  }));
  const completedCount = tasks.filter(t => t.done).length;
  return {
    dateKey,
    tasks,
    completedCount,
    totalCount: tasks.length,
    allDone: tasks.length > 0 && completedCount === tasks.length,
    totalCompletedHistory: state.totalCompleted
  };
}

module.exports = {
  DAILY_TASKS_KEY,
  formatDateKey,
  pickDailyStations,
  getDailyTasksState,
  saveDailyTasksState,
  markDailyTaskIfMatched,
  getTodayTasksSnapshot
};
