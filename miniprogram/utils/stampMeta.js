const { schematicLines } = require('../data/metroSchematic.js');
const { getStationIntro } = require('../data/stationIntros.js');
const { formatLineLabel } = require('./lineLabels.js');
const { getStarTier } = require('./starGrowth.js');
const checkin = require('./checkin.js');

const LINE_COLOR_MAP = (() => {
  const map = {};
  schematicLines.forEach(l => {
    if (!map[l.key]) map[l.key] = l.color;
  });
  return map;
})();

function getLineColor(lineKey) {
  return LINE_COLOR_MAP[lineKey] || '#C17F59';
}

function extractStampYear(intro) {
  if (!intro) return '';
  const m = intro.match(/(199\d|20[0-2]\d)年/);
  return m ? `${m[1]}年开通` : '';
}

function extractStampDistrict(intro) {
  if (!intro) return '';
  const m = intro.match(/(浦东新区|黄浦区|徐汇区|长宁区|静安区|普陀区|虹口区|杨浦区|闵行区|宝山区|嘉定区|金山区|松江区|青浦区|奉贤区|崇明区)/);
  return m ? m[1] : '';
}

function formatStampDate(ts) {
  if (typeof ts !== 'number') return '';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

function buildStampCode(lineKey, index) {
  const seq = String(index + 1).padStart(2, '0');
  if (lineKey === 'Special21') return `MG-${seq}`;
  if (lineKey === 'Special22') return `PJ-${seq}`;
  if (lineKey === 'Special23') return `AC-${seq}`;
  return `L${String(lineKey).padStart(2, '0')}-${seq}`;
}

function buildLineStamps(lineKey, stations, records, quizRecords = {}) {
  const recByName = {};
  (records || []).forEach(r => { recByName[r.stationName] = r; });
  const color = getLineColor(lineKey);
  const lineLabel = formatLineLabel(lineKey);

  return (stations || []).map((st, idx) => {
    const rec = recByName[st.name] || null;
    const checked = !!rec;
    const visits = checked ? checkin.getVisitCount(rec) : 0;
    const starTier = getStarTier(visits);
    const intro = getStationIntro(st.name);
    const q = quizRecords[st.name];
    return {
      id: st.id,
      name: st.name,
      lineKey,
      lineLabel,
      color,
      code: buildStampCode(lineKey, idx),
      checked,
      dateText: checked ? formatStampDate(rec.checkInTime) : '',
      yearText: extractStampYear(intro),
      district: extractStampDistrict(intro),
      visitCount: visits,
      starBadge: checked ? starTier.badge : '',
      starLevel: starTier.level,
      quizPassed: !!(q && q.correct),
      shape: idx % 2 === 0 ? 'round' : 'rect'
    };
  });
}

module.exports = {
  getLineColor,
  formatStampDate,
  buildStampCode,
  buildLineStamps
};
