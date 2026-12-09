const { formatLineLabel, formatLineList } = require('./lineLabels.js');
const { getDistance, formatDistance } = require('./geo.js');

const SUBURB_LINES = new Set(['5', '9', '11', '16', '17', 'Special21', 'Special22', 'Special23']);
const PEOPLE_SQUARE = { lat: 31.232687, lng: 121.475108 };

const DRAW_FILTERS = [
  { id: 'all', label: '全城盲盒' },
  { id: 'nearby', label: '离我较近' },
  { id: 'transfer', label: '换乘枢纽' },
  { id: 'suburb', label: '远郊与特色' }
];

function collectUniqueStations(allLines) {
  const byName = new Map();
  Object.entries(allLines).forEach(([lineKey, list]) => {
    list.forEach(st => {
      const prev = byName.get(st.name);
      if (prev) {
        if (!prev.lines.includes(lineKey)) prev.lines.push(lineKey);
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
  return Array.from(byName.values());
}

function buildDrawCandidates(allLines, records, filter = 'all', userLoc = null) {
  const checkedSet = new Set((records || []).map(r => r.stationName));
  const allStations = collectUniqueStations(allLines);
  const unchecked = allStations.filter(s => !checkedSet.has(s.name));
  const basePool = unchecked.length > 0 ? unchecked : allStations;
  const allCompleted = unchecked.length === 0;

  let filtered = basePool;
  if (filter === 'transfer') {
    filtered = basePool.filter(s => s.lines.length >= 2);
  } else if (filter === 'suburb') {
    filtered = basePool.filter(s =>
      s.lines.some(l => SUBURB_LINES.has(l)) ||
      getDistance(PEOPLE_SQUARE.lat, PEOPLE_SQUARE.lng, s.latitude, s.longitude) >= 15000
    );
  } else if (filter === 'nearby' && userLoc && typeof userLoc.latitude === 'number') {
    const withDist = basePool.map(s => ({
      ...s,
      distance: Math.round(getDistance(userLoc.latitude, userLoc.longitude, s.latitude, s.longitude))
    })).sort((a, b) => a.distance - b.distance);
    const within5km = withDist.filter(s => s.distance <= 5000);
    filtered = within5km.length >= 3 ? within5km : withDist.slice(0, 15);
  }

  let isFallback = false;
  if (!filtered.length) {
    filtered = basePool;
    isFallback = true;
  }
  return { candidates: filtered, isFallback, allCompleted };
}

function drawRandomStation(allLines, records, options = {}) {
  const {
    filter = 'all',
    userLoc = null,
    excludeName = '',
    rng = Math.random,
    getIntro = null
  } = options;
  const { candidates, isFallback, allCompleted } = buildDrawCandidates(allLines, records, filter, userLoc);
  if (!candidates.length) return null;

  let pool = candidates;
  if (excludeName && candidates.length > 1) {
    const withoutPrev = candidates.filter(s => s.name !== excludeName);
    if (withoutPrev.length) pool = withoutPrev;
  }
  const idx = Math.floor(rng() * pool.length) % pool.length;
  const picked = pool[idx];
  const dist = typeof picked.distance === 'number'
    ? picked.distance
    : (userLoc && typeof userLoc.latitude === 'number'
      ? Math.round(getDistance(userLoc.latitude, userLoc.longitude, picked.latitude, picked.longitude))
      : null);

  return {
    ...picked,
    lineLabel: formatLineLabel(picked.line),
    lineText: formatLineList(picked.lines),
    distance: dist,
    distanceText: dist !== null ? formatDistance(dist) : '',
    intro: typeof getIntro === 'function' ? getIntro(picked.name) : '',
    candidateCount: candidates.length,
    isFallback,
    allCompleted
  };
}

module.exports = {
  DRAW_FILTERS,
  buildDrawCandidates,
  drawRandomStation
};
