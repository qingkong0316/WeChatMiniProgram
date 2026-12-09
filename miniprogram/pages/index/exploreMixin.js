const checkin = require('../../utils/checkin.js');
const dailyTasks = require('../../utils/dailyTasks.js');
const stationDraw = require('../../utils/stationDraw.js');
const stationQuiz = require('../../utils/stationQuiz.js');
const metroMapState = require('../../utils/metroMapState.js');

const DRAW_MODAL_CLOSE_MS = 280;

const exploreMixin = {
  refreshDailyTasks() {
    if (!this.allLines) return;
    const snap = dailyTasks.getTodayTasksSnapshot(this.allLines, checkin.getRecords());
    this.setData({
      dailyTasks: snap.tasks,
      dailyTasksDoneCount: snap.completedCount,
      dailyTasksTotal: snap.totalCount,
      dailyTasksAllDone: snap.allDone
    });
  },

  onDailyTaskTap(event) {
    const name = event.currentTarget.dataset.name;
    const line = event.currentTarget.dataset.line || this.data.currentLine;
    if (!name) return;
    const detail = metroMapState.getStationDetail(name, checkin.getRecords(), this._transferMap);
    this.setData({
      showStationSheet: true,
      stationSheetData: detail,
      stationSheetLine: line
    });
  },

  openDrawModal() {
    if (this._drawCloseTimer) {
      clearTimeout(this._drawCloseTimer);
      this._drawCloseTimer = null;
    }
    const filter = this.data.drawFilter || 'all';
    const picked = stationDraw.drawRandomStation(this.allLines, checkin.getRecords(), {
      filter,
      userLoc: this._lastLocation || null,
      getIntro: metroMapState.getStationIntro
    });
    this.setData({
      drawOverlayVisible: true,
      showDrawModal: false,
      drawFilter: filter,
      drawResult: picked,
      drawShaking: true
    }, () => {
      wx.nextTick(() => this.setData({ showDrawModal: true }));
      setTimeout(() => this.setData({ drawShaking: false }), 380);
    });
  },

  closeDrawModal() {
    if (!this.data.showDrawModal) return;
    this.setData({ showDrawModal: false });
    if (this._drawCloseTimer) clearTimeout(this._drawCloseTimer);
    this._drawCloseTimer = setTimeout(() => {
      this.setData({ drawOverlayVisible: false });
      this._drawCloseTimer = null;
    }, DRAW_MODAL_CLOSE_MS);
  },

  selectDrawFilter(event) {
    const filter = event.currentTarget.dataset.filter;
    if (!filter || filter === this.data.drawFilter) return;
    this.setData({ drawFilter: filter }, () => this.rerollDrawStation());
  },

  rerollDrawStation() {
    const prevName = this.data.drawResult ? this.data.drawResult.name : '';
    const picked = stationDraw.drawRandomStation(this.allLines, checkin.getRecords(), {
      filter: this.data.drawFilter || 'all',
      userLoc: this._lastLocation || null,
      excludeName: prevName,
      getIntro: metroMapState.getStationIntro
    });
    this.setData({ drawResult: picked, drawShaking: true });
    setTimeout(() => this.setData({ drawShaking: false }), 380);
  },

  openDrawResultInMap() {
    const st = this.data.drawResult;
    if (!st) return;
    this.closeDrawModal();
    wx.navigateTo({
      url: `/pages/metro-map/metro-map?focus=${encodeURIComponent(st.name)}&line=${encodeURIComponent(st.line)}`
    });
  },

  openDrawResultSheet() {
    const st = this.data.drawResult;
    if (!st) return;
    this.closeDrawModal();
    const detail = metroMapState.getStationDetail(st.name, checkin.getRecords(), this._transferMap);
    this.setData({
      showStationSheet: true,
      stationSheetData: detail,
      stationSheetLine: st.line
    });
  },

  openStampBook() {
    wx.navigateTo({ url: '/pages/stamp-book/stamp-book' });
  },

  openStationQuiz(stationName) {
    if (!stationName) return;
    const quiz = stationQuiz.getQuizForStation(stationName);
    if (!quiz) {
      wx.showToast({ title: '暂无本站题目', icon: 'none' });
      return;
    }
    this.setData({
      showQuizModal: true,
      quizData: quiz,
      quizSelectedIdx: -1,
      quizResult: null
    });
  },

  openQuizFromCheckinSuccess() {
    const name = this.data.checkinSuccessStation;
    if (!name) return;
    this.closeCheckinSuccessModal();
    setTimeout(() => this.openStationQuiz(name), 120);
  },

  openQuizFromSheet() {
    const st = this.data.stationSheetData;
    if (!st || !st.name) return;
    this.setData({ showStationSheet: false });
    this.openStationQuiz(st.name);
  },

  onSelectQuizOption(event) {
    if (this.data.quizResult) return;
    const idx = Number(event.currentTarget.dataset.idx);
    const quiz = this.data.quizData;
    if (!quiz || isNaN(idx)) return;
    const res = stationQuiz.submitQuizAnswer(quiz.stationName, idx);
    if (!res.ok) return;
    this.setData({
      quizSelectedIdx: idx,
      quizResult: res
    });
    if (res.newlyPassed) {
      try { wx.vibrateShort({ type: 'medium' }); } catch (e) {}
    }
  },

  closeQuizModal() {
    this.setData({
      showQuizModal: false,
      quizData: null,
      quizSelectedIdx: -1,
      quizResult: null
    });
  }
};

module.exports = {
  exploreMixin,
  DRAW_FILTERS: stationDraw.DRAW_FILTERS
};
