const { allLines } = require('../../data/lines.js');
const checkin = require('../../utils/checkin.js');
const metroMapState = require('../../utils/metroMapState.js');
const stampMeta = require('../../utils/stampMeta.js');
const { formatLineLabel } = require('../../utils/lineLabels.js');

function sortLineKeys(keys) {
  return keys.sort((a, b) => {
    const aNum = parseInt(a, 10);
    const bNum = parseInt(b, 10);
    const aIsNum = !isNaN(aNum);
    const bIsNum = !isNaN(bNum);
    if (aIsNum && bIsNum) return aNum - bNum;
    if (aIsNum) return -1;
    if (bIsNum) return 1;
    return a.localeCompare(b);
  });
}

Page({
  data: {
    lineTabs: [],
    currentLine: '1',
    currentLineLabel: '1号线',
    currentLineColor: '#E3002A',
    stamps: [],
    lineCheckedCount: 0,
    lineTotalCount: 0,
    globalCheckedCount: 0,
    globalTotalCount: 0,
    onlyCollected: false,
    showStationSheet: false,
    stationSheetData: null
  },

  onLoad(options) {
    this._transferMap = metroMapState.getTransferMap();
    const initialLine = (options && options.line && allLines[options.line]) ? options.line : '1';
    this.setData({ currentLine: initialLine });
    this._refreshAll(initialLine);
  },

  onShow() {
    this._refreshAll(this.data.currentLine);
  },

  _loadQuizMap() {
    try {
      return wx.getStorageSync('quiz_records') || {};
    } catch (e) {
      return {};
    }
  },

  _refreshAll(lineKey) {
    const records = checkin.getRecords();
    const quizMap = this._loadQuizMap();
    const checkedNames = new Set(records.map(r => r.stationName));
    const allUniqueNames = new Set();
    const keys = sortLineKeys(Object.keys(allLines));

    const lineTabs = keys.map(k => {
      const list = allLines[k] || [];
      let hit = 0;
      list.forEach(s => {
        allUniqueNames.add(s.name);
        if (checkedNames.has(s.name)) hit += 1;
      });
      return {
        key: k,
        label: formatLineLabel(k),
        color: stampMeta.getLineColor(k),
        checked: hit,
        total: list.length
      };
    });

    const fullStamps = stampMeta.buildLineStamps(lineKey, allLines[lineKey] || [], records, quizMap);
    const stamps = this.data.onlyCollected ? fullStamps.filter(s => s.checked) : fullStamps;
    const lineCheckedCount = fullStamps.filter(s => s.checked).length;

    this.setData({
      lineTabs,
      currentLine: lineKey,
      currentLineLabel: formatLineLabel(lineKey),
      currentLineColor: stampMeta.getLineColor(lineKey),
      stamps,
      lineCheckedCount,
      lineTotalCount: fullStamps.length,
      globalCheckedCount: checkedNames.size,
      globalTotalCount: allUniqueNames.size
    });
  },

  onLineTabTap(event) {
    const key = event.currentTarget.dataset.line;
    if (!key || key === this.data.currentLine) return;
    this._refreshAll(key);
  },

  toggleOnlyCollected() {
    this.setData({ onlyCollected: !this.data.onlyCollected }, () => {
      this._refreshAll(this.data.currentLine);
    });
  },

  onStampTap(event) {
    const name = event.currentTarget.dataset.name;
    if (!name) return;
    const detail = metroMapState.getStationDetail(name, checkin.getRecords(), this._transferMap);
    this.setData({ showStationSheet: true, stationSheetData: detail });
  },

  closeStationSheet() {
    this.setData({ showStationSheet: false, stationSheetData: null });
  },

  onViewMapFromSheet() {
    const st = this.data.stationSheetData;
    if (!st) return;
    const line = this.data.currentLine || (st.lines && st.lines[0]) || '1';
    this.setData({ showStationSheet: false });
    wx.navigateTo({
      url: `/pages/metro-map/metro-map?focus=${encodeURIComponent(st.name)}&line=${encodeURIComponent(line)}`
    });
  }
});
