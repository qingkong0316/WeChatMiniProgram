const { allLines } = require('../../data/lines.js');
const { schematicLines, schematicStations } = require('../../data/metroSchematic.js');
const shanghaiTerrain = require('../../data/shanghaiTerrain.js');
const checkin = require('../../utils/checkin.js');
const WORLD_BOUNDS = shanghaiTerrain.WORLD_BOUNDS;
const TERRAIN_IMAGE_BOUNDS = shanghaiTerrain.TERRAIN_IMAGE_BOUNDS || WORLD_BOUNDS;
const FOG_BOUNDS = TERRAIN_IMAGE_BOUNDS;
const TERRAIN_IMAGE_SRC = '/images/map/shanghai-night-terrain.jpg';
const MP_CODE_IMAGE_SRC = '/images/mp-code.jpg';
const metroMapState = require('../../utils/metroMapState.js');
const renderer = require('../../utils/metroMapRenderer.js');
const posterRenderer = require('../../utils/posterRenderer.js');
const stationQuiz = require('../../utils/stationQuiz.js');
const starGrowth = require('../../utils/starGrowth.js');
const { getDistance } = require('../../utils/geo.js');

const ALL_VIEW_INITIAL_SCALE_FACTOR = 1.48;
const LINE_FIT_MARGIN = 0.86;
const MAX_SCALE_MULTIPLIER = 14.0;
const MIN_SCALE_CONTAIN_FACTOR = 1.0;
const STATION_FOCUS_SCALE_MULTIPLIER = 3.6;
const HIT_RADIUS = 30;
const INIT_RETRY_MS = 80;
const MAX_INIT_RETRIES = 8;

const LINE_COLOR_MAP = (() => {
  const m = {};
  schematicLines.forEach(l => {
    if (!m[l.key]) m[l.key] = l.color;
  });
  return m;
})();

const SCHEMATIC_BY_NAME = (() => {
  const m = new Map();
  schematicStations.forEach(s => m.set(s.name, s));
  return m;
})();

const UNIQUE_GEO_STATIONS = (() => {
  const m = new Map();
  Object.entries(allLines).forEach(([lineKey, list]) => {
    list.forEach(s => {
      if (!m.has(s.name) && SCHEMATIC_BY_NAME.has(s.name)) {
        const sch = SCHEMATIC_BY_NAME.get(s.name);
        m.set(s.name, {
          name: s.name,
          latitude: s.latitude,
          longitude: s.longitude,
          x: sch.x,
          y: sch.y,
          line: lineKey
        });
      }
    });
  });
  return Array.from(m.values());
})();

const LINE_BOUNDS_LIST = schematicLines.map(line => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  (line.points || []).forEach(p => {
    if (p[0] < minX) minX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] > maxY) maxY = p[1];
  });
  return { line, bounds: { minX, minY, maxX, maxY } };
});

function getWeekStartMonday(refDate = new Date()) {
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function buildWeekNewSet(records) {
  const start = getWeekStartMonday();
  const set = new Set();
  records.forEach(r => { if (r.checkInTime >= start) set.add(r.stationName); });
  return set;
}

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

function touchDistance(t1, t2) {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

function getLabelTier(zoomRatio, filterLine) {
  if (filterLine) {
    if (zoomRatio >= 11.5) return { id: 5, mult: 11.5 };
    if (zoomRatio >= 8.0) return { id: 4, mult: 8.0 };
    if (zoomRatio >= 5.2) return { id: 3, mult: 5.2 };
    if (zoomRatio >= 3.2) return { id: 2, mult: 3.2 };
    if (zoomRatio >= 1.95) return { id: 1, mult: 1.95 };
    return { id: 0, mult: 0 };
  }
  if (zoomRatio >= 12.8) return { id: 5, mult: 12.8 };
  if (zoomRatio >= 9.8) return { id: 4, mult: 9.8 };
  if (zoomRatio >= 7.0) return { id: 3, mult: 7.0 };
  if (zoomRatio >= 5.0) return { id: 2, mult: 5.0 };
  if (zoomRatio >= 3.6) return { id: 1, mult: 3.6 };
  return { id: 0, mult: 0 };
}

function computeContentBounds() {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  schematicStations.forEach(s => {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  });
  const pad = 65;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

const CONTENT_BOUNDS = computeContentBounds();
const ASTROLABE_ANCHOR = SCHEMATIC_BY_NAME.get('人民广场') || { x: 1671, y: 1204 };

function formatShortDate(ts) {
  if (typeof ts !== 'number') return '';
  const d = new Date(ts);
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

function computeScopeProgress(records, filterLine) {
  const checked = metroMapState.buildCheckedNameSet(records);
  if (!filterLine) {
    const total = SCHEMATIC_BY_NAME.size;
    const hit = checked.size;
    const pct = total > 0 ? Math.round((hit / total) * 100) : 0;
    return {
      progressTitle: '全网星图',
      progressColor: '#FFE9A8',
      scopeCheckedCount: hit,
      scopeTotalCount: total,
      scopePercent: pct
    };
  }
  const lineStations = allLines[filterLine] || [];
  const total = lineStations.length;
  const hit = lineStations.filter(s => checked.has(s.name)).length;
  const pct = total > 0 ? Math.round((hit / total) * 100) : 0;
  return {
    progressTitle: metroMapState.formatLineLabel(filterLine),
    progressColor: LINE_COLOR_MAP[filterLine] || '#FFE9A8',
    scopeCheckedCount: hit,
    scopeTotalCount: total,
    scopePercent: pct
  };
}

function mapCoordsToSchematic(lat, lng) {
  if (!UNIQUE_GEO_STATIONS.length) return null;
  const ranked = UNIQUE_GEO_STATIONS.map(st => ({
    st,
    dist: getDistance(lat, lng, st.latitude, st.longitude)
  })).sort((a, b) => a.dist - b.dist);
  if (ranked[0].dist > 35000) return { farAway: true, nearest: ranked[0].st };
  if (ranked[0].dist <= 220) {
    return { x: ranked[0].st.x, y: ranked[0].st.y, nearest: ranked[0].st, farAway: false };
  }
  const top = ranked.slice(0, 3);
  let wSum = 0;
  let wx = 0;
  let wy = 0;
  top.forEach(item => {
    const w = 1 / Math.max(item.dist, 50);
    wSum += w;
    wx += item.st.x * w;
    wy += item.st.y * w;
  });
  return { x: wx / wSum, y: wy / wSum, nearest: ranked[0].st, farAway: false };
}

Page({
  data: {
    filterLine: '',
    filterLineItems: [],
    activeTag: '',
    showLegend: false,
    showTrail: true,
    recentTrail: [],
    showSearchBar: false,
    showPosterProgress: false,
    posterProgress: 0,
    posterStageText: '准备画布中…',
    searchQuery: '',
    searchResults: [],
    locatingUser: false,
    progressTitle: '全网星图',
    progressColor: '#FFE9A8',
    scopeCheckedCount: 0,
    scopeTotalCount: 0,
    scopePercent: 0,
    showStationSheet: false,
    stationSheetData: null,
    showPosterModal: false,
    posterTempPath: '',
    posterTheme: 'celestial',
    showQuizModal: false,
    quizData: null,
    quizSelectedIdx: -1,
    quizResult: null
  },

  onLoad(options) {
    this._pendingFocus = options.focus ? decodeURIComponent(options.focus) : '';
    this._pendingFocusLine = options.line ? decodeURIComponent(options.line) : '';
    if (this._pendingFocus && !this._pendingFocusLine) {
      const st = SCHEMATIC_BY_NAME.get(this._pendingFocus);
      if (st && st.lines.length) this._pendingFocusLine = st.lines[0];
    }
    const keys = [];
    const seen = new Set();
    schematicLines.forEach(l => {
      if (!seen.has(l.key)) {
        seen.add(l.key);
        keys.push(l.key);
      }
    });
    const filterLineItems = sortLineKeys(keys).map(k => ({
      key: k,
      label: metroMapState.formatLineLabel(k),
      color: LINE_COLOR_MAP[k] || '#E8ECFF'
    }));

    this._transferMap = metroMapState.getTransferMap();
    this._records = checkin.getRecords();
    this._refreshOverlayCaches();
    this._userSchematicPos = null;
    this._tick = 0;
    this._scale = 1;
    this._minScale = 0.1;
    this._maxScale = 2;
    this._offsetX = 0;
    this._offsetY = 0;
    this._panBounds = null;
    this._canvasReady = false;
    this._drawPending = false;
    this._initRetries = 0;
    this._interacting = false;

    const filterLine = this._pendingFocusLine || '';
    this.setData({
      filterLine,
      filterLineItems,
      recentTrail: this._recentTrail || [],
      ...computeScopeProgress(this._records, filterLine)
    });
  },

  onReady() {
    this._initCanvas();
  },

  onShow() {
    this._records = checkin.getRecords();
    this._refreshOverlayCaches();
    this.setData({
      recentTrail: this._recentTrail || [],
      ...computeScopeProgress(this._records, this.data.filterLine)
    });
    if (this._canvasReady && this._canvasW) {
      this._scheduleDraw();
      return;
    }
    if (this._initTimer) clearTimeout(this._initTimer);
    this._initTimer = setTimeout(() => {
      if (!this._canvasReady) {
        this._initRetries = 0;
        this._initCanvas();
      }
    }, 120);
  },

  onHide() {
    if (this._initTimer) {
      clearTimeout(this._initTimer);
      this._initTimer = null;
    }
    this._stopPosterProgress(true);
  },

  onUnload() {
    this._stopPosterProgress(true);
  },

  _startAnimLoop() {},

  _stopAnimLoop() {},

  _loadTerrainImage(canvas) {
    if (!canvas || typeof canvas.createImage !== 'function' || this._terrainImage || this._terrainImageLoading) return;
    this._terrainImageLoading = true;
    const img = canvas.createImage();
    img.onload = () => {
      this._terrainImage = img;
      this._terrainImageLoading = false;
      this._scheduleDraw();
    };
    img.onerror = () => {
      this._terrainImageLoading = false;
    };
    img.src = TERRAIN_IMAGE_SRC;
  },

  _initCanvas() {
    this._canvasReady = false;
    wx.createSelectorQuery().select('#metroCanvas').fields({ node: true, size: true }).exec((res) => {
      if (!res || !res[0] || !res[0].node || !res[0].width || !res[0].height) {
        this._retryInit();
        return;
      }
      const canvas = res[0].node;
      const ctx = canvas.getContext('2d');
      const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const dpr = Math.min(Math.max(sys.pixelRatio || 2, 2), 3);
      this._dpr = dpr;
      this._canvasW = res[0].width;
      this._canvasH = res[0].height;
      canvas.width = Math.floor(this._canvasW * dpr);
      canvas.height = Math.floor(this._canvasH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (ctx.imageSmoothingEnabled !== undefined) ctx.imageSmoothingEnabled = true;
      if (ctx.imageSmoothingQuality !== undefined) ctx.imageSmoothingQuality = 'high';
      this._canvas = canvas;
      this._ctx = ctx;
      this._canvasReady = true;
      this._loadTerrainImage(canvas);

      if (this.data.filterLine) {
        this._fitToLine(this.data.filterLine);
      } else {
        this._fitToView(ALL_VIEW_INITIAL_SCALE_FACTOR);
      }
      if (this._pendingFocus) {
        this._focusStation(this._pendingFocus);
        this._pendingFocus = '';
        this._pendingFocusLine = '';
      }
      this._scheduleDraw();

      wx.createSelectorQuery().select('#metroCanvas').boundingClientRect().exec((rectRes) => {
        if (rectRes && rectRes[0]) this._canvasRect = rectRes[0];
      });
    });
  },

  _retryInit() {
    if (this._initRetries >= MAX_INIT_RETRIES) return;
    this._initRetries += 1;
    setTimeout(() => this._initCanvas(), INIT_RETRY_MS);
  },

  toggleLegend() {
    this.setData({ showLegend: !this.data.showLegend });
  },

  toggleTrail() {
    this.setData({ showTrail: !this.data.showTrail });
  },

  onTrailTap(e) {
    const name = e.currentTarget.dataset.name;
    if (!name) return;
    this.setData({
      filterLine: '',
      ...computeScopeProgress(this._records, '')
    });
    this._focusStation(name);
  },

  toggleSearchBar() {
    const next = !this.data.showSearchBar;
    this.setData({
      showSearchBar: next,
      searchQuery: '',
      searchResults: []
    });
  },

  onSearchInput(e) {
    const query = (e.detail.value || '').trim();
    if (!query) {
      this.setData({ searchQuery: '', searchResults: [] });
      return;
    }
    const q = query.toLowerCase();
    const checkedSet = metroMapState.buildCheckedNameSet(this._records);
    const results = [];
    schematicStations.forEach(st => {
      if (st.name.toLowerCase().includes(q)) {
        results.push({
          name: st.name,
          lineText: metroMapState.formatLineList(st.lines),
          checked: checkedSet.has(st.name)
        });
      }
    });
    results.sort((a, b) => (a.name.length - b.name.length) || a.name.localeCompare(b.name, 'zh-CN'));
    this.setData({ searchQuery: query, searchResults: results.slice(0, 12) });
  },

  onSelectSearchResult(e) {
    const name = e.currentTarget.dataset.name;
    if (!name) return;
    this.setData({
      showSearchBar: false,
      searchQuery: '',
      searchResults: [],
      filterLine: '',
      ...computeScopeProgress(this._records, '')
    });
    this._focusStation(name);
  },

  onLocateMe() {
    if (this.data.locatingUser) return;
    this.setData({ locatingUser: true });
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({ locatingUser: false });
        const mapped = mapCoordsToSchematic(res.latitude, res.longitude);
        if (!mapped) return;
        if (mapped.farAway) {
          wx.showToast({ title: `当前不在上海附近（最近：${mapped.nearest.name}）`, icon: 'none' });
          return;
        }
        this._userSchematicPos = { x: mapped.x, y: mapped.y };
        this.setData({
          filterLine: '',
          ...computeScopeProgress(this._records, '')
        });
        const base = this._baseScale || 0.25;
        const targetScale = Math.min(this._maxScale, Math.max(this._minScale, base * 2.8));
        this._setPanBoundsFromStations(schematicStations);
        this._scale = targetScale;
        this._offsetX = this._canvasW / 2 - mapped.x * targetScale;
        this._offsetY = this._canvasH / 2 - mapped.y * targetScale;
        this._clampOffset();
        this._scheduleDraw();
        wx.showToast({ title: `已定位到 ${mapped.nearest.name} 附近`, icon: 'none' });
      },
      fail: () => {
        this.setData({ locatingUser: false });
        wx.showToast({ title: '定位失败，请检查权限', icon: 'none' });
      }
    });
  },

  onFilterTap(e) {
    const line = e.currentTarget.dataset.line;
    const filterLine = line === undefined ? '' : line;
    this.setData({
      filterLine,
      showStationSheet: false,
      stationSheetData: null,
      ...computeScopeProgress(this._records, filterLine)
    });
    if (filterLine) {
      this._fitToLine(filterLine);
    } else {
      this._fitToView(ALL_VIEW_INITIAL_SCALE_FACTOR);
    }
    this._scheduleDraw();
  },

  onTagFilterTap(e) {
    const tag = e.currentTarget.dataset.tag || '';
    const nextTag = this.data.activeTag === tag ? '' : tag;
    this.setData({
      activeTag: nextTag,
      showStationSheet: false,
      stationSheetData: null
    });
    this._scheduleDraw();
  },

  _stationMatchesFilter(name, checkedSet, weekNewSet) {
    const tag = this.data.activeTag;
    if (!tag) return true;
    if (tag === 'unchecked') return !checkedSet.has(name);
    if (tag === 'transfer') {
      const info = this._transferMap[name];
      return !!(info && info.count >= 2);
    }
    if (tag === 'weekNew') return weekNewSet.has(name);
    return true;
  },

  _zoomBy(factor) {
    if (!this._canvasW || !this._canvasH || !this._scale) return;
    const cx = this._canvasW / 2;
    const cy = this._canvasH / 2;
    const world = this._screenToWorld(cx, cy);
    const nextScale = Math.min(this._maxScale, Math.max(this._minScale, this._scale * factor));
    this._scale = nextScale;
    this._offsetX = cx - world.x * nextScale;
    this._offsetY = cy - world.y * nextScale;
    this._clampOffset();
    this._scheduleDraw();
  },

  onZoomIn() {
    this._zoomBy(1.38);
  },

  onZoomOut() {
    this._zoomBy(0.72);
  },

  onResetView() {
    if (this.data.filterLine) {
      this._fitToLine(this.data.filterLine);
    } else {
      this._fitToView(1.0);
    }
    this._scheduleDraw();
  },

  _setPanBoundsFromStations(stations) {
    if (!stations || !stations.length) {
      this._panBounds = { ...CONTENT_BOUNDS };
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    stations.forEach(s => {
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x);
      maxY = Math.max(maxY, s.y);
    });
    this._panBounds = { minX, minY, maxX, maxY };
  },

  _clampOffset() {
    if (!this._canvasW || !this._canvasH || !this._scale) return;
    const bounds = this._panBounds || CONTENT_BOUNDS;
    const scale = this._scale;

    const isLineMode = !!this.data.filterLine;
    const clampAxis = (offset, minW, maxW, viewStart, viewEnd, slack, microMax) => {
      const span = (maxW - minW) * scale;
      const safeSpan = Math.max(80, viewEnd - viewStart);
      const a = viewStart - minW * scale;
      const b = viewEnd - maxW * scale;
      if (span >= safeSpan) {
        return Math.min(a + slack, Math.max(b - slack, offset));
      }
      const center = viewStart + (safeSpan - span) / 2 - minW * scale;
      const microSlack = Math.min(slack, microMax);
      return Math.min(center + microSlack, Math.max(center - microSlack, offset));
    };

    const padX = isLineMode ? 68 : 56;
    const padTop = isLineMode ? 154 : 152;
    const padBottom = isLineMode ? 210 : 200;
    const slackX = isLineMode ? 64 : 48;
    const slackY = isLineMode ? 64 : 48;
    const microMax = isLineMode ? 48 : 28;
    this._offsetX = clampAxis(this._offsetX, bounds.minX, bounds.maxX, padX, this._canvasW - padX, slackX, microMax);
    this._offsetY = clampAxis(this._offsetY, bounds.minY, bounds.maxY, padTop, this._canvasH - padBottom, slackY, microMax);
  },

  _fitToView(scaleMultiplier = ALL_VIEW_INITIAL_SCALE_FACTOR) {
    const worldW = CONTENT_BOUNDS.maxX - CONTENT_BOUNDS.minX;
    const worldH = CONTENT_BOUNDS.maxY - CONTENT_BOUNDS.minY;
    if (!this._canvasW || worldW <= 0 || worldH <= 0) return;

    const padX = 48;
    const padTop = 152;
    const padBottom = 200;
    const safeW = Math.max(160, this._canvasW - padX * 2);
    const safeH = Math.max(200, this._canvasH - padTop - padBottom);
    const containScale = Math.min(safeW / worldW, safeH / worldH);
    this._setPanBoundsFromStations(schematicStations);
    this._baseScale = containScale;
    this._minScale = containScale * MIN_SCALE_CONTAIN_FACTOR;
    this._maxScale = Math.max(this._minScale * 3, containScale * MAX_SCALE_MULTIPLIER);

    const targetScale = Math.min(this._maxScale, Math.max(this._minScale, containScale * scaleMultiplier));
    const cx = (CONTENT_BOUNDS.minX + CONTENT_BOUNDS.maxX) / 2;
    const cy = (CONTENT_BOUNDS.minY + CONTENT_BOUNDS.maxY) / 2;
    this._scale = targetScale;
    this._offsetX = this._canvasW / 2 - cx * targetScale;
    this._offsetY = padTop + safeH / 2 - cy * targetScale;
    this._clampOffset();
  },

  _fitToLine(lineKey) {
    const stations = schematicStations.filter(s => s.lines.includes(lineKey));
    const lineDefs = schematicLines.filter(l => l.key === lineKey);
    if ((!stations.length && !lineDefs.length) || !this._canvasW) {
      this._fitToView(ALL_VIEW_INITIAL_SCALE_FACTOR);
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const includePoint = (x, y) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    };
    stations.forEach(s => includePoint(s.x, s.y));
    lineDefs.forEach(line => (line.points || []).forEach(p => includePoint(p[0], p[1])));
    if (!Number.isFinite(minX)) {
      this._fitToView(ALL_VIEW_INITIAL_SCALE_FACTOR);
      return;
    }

    this._setPanBoundsFromStations(stations);
    const padTop = 154;
    const padBottom = 210;
    const safeW = Math.max(160, this._canvasW - 116);
    const safeH = Math.max(180, this._canvasH - padTop - padBottom);
    const spanW = Math.max(160, maxX - minX);
    const spanH = Math.max(160, maxY - minY);
    const fitScale = Math.min(safeW / spanW, safeH / spanH) * LINE_FIT_MARGIN;
    const globalContain = Math.min(
      Math.max(160, this._canvasW - 96) / (CONTENT_BOUNDS.maxX - CONTENT_BOUNDS.minX),
      Math.max(200, this._canvasH - 152 - 200) / (CONTENT_BOUNDS.maxY - CONTENT_BOUNDS.minY)
    );

    this._baseScale = globalContain;
    this._minScale = fitScale * 0.78;
    this._maxScale = Math.max(fitScale * 4.5, globalContain * MAX_SCALE_MULTIPLIER);
    this._scale = fitScale;
    this._offsetX = this._canvasW / 2 - ((minX + maxX) / 2) * fitScale;
    this._offsetY = padTop + safeH / 2 - ((minY + maxY) / 2) * fitScale;
    this._clampOffset();
  },

  _focusStation(name) {
    const st = SCHEMATIC_BY_NAME.get(name);
    if (!st || !this._canvasW) return;
    if (!this._baseScale) {
      if (this.data.filterLine) this._fitToLine(this.data.filterLine);
      else this._fitToView(ALL_VIEW_INITIAL_SCALE_FACTOR);
    }
    const base = this._baseScale || 0.25;
    const focusScale = Math.min(
      this._maxScale,
      Math.max(this._minScale, base * STATION_FOCUS_SCALE_MULTIPLIER)
    );
    this._scale = focusScale;
    this._offsetX = this._canvasW / 2 - st.x * focusScale;
    this._offsetY = this._canvasH / 2 - st.y * focusScale;
    this._clampOffset();

    const detail = metroMapState.getStationDetail(name, this._records, this._transferMap);
    this.setData({ showStationSheet: true, stationSheetData: detail });
    this._scheduleDraw();
  },

  _screenToWorld(x, y) {
    return { x: (x - this._offsetX) / this._scale, y: (y - this._offsetY) / this._scale };
  },

  _localTouch(t) {
    const rect = this._canvasRect;
    if (!rect) return { x: t.clientX, y: t.clientY };
    return { x: t.clientX - rect.left, y: t.clientY - rect.top };
  },

  _localCenter(t1, t2) {
    const a = this._localTouch(t1);
    const b = this._localTouch(t2);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  },

  _scheduleDraw() {
    if (this._drawPending || !this._canvasReady) return;
    this._drawPending = true;
    if (this._canvas && this._canvas.requestAnimationFrame) {
      this._canvas.requestAnimationFrame(() => {
        this._drawPending = false;
        this._draw();
      });
    } else {
      setTimeout(() => {
        this._drawPending = false;
        this._draw();
      }, 16);
    }
  },

  _getViewBounds(pad = 90) {
    return {
      minX: -this._offsetX / this._scale - pad,
      minY: -this._offsetY / this._scale - pad,
      maxX: (this._canvasW - this._offsetX) / this._scale + pad,
      maxY: (this._canvasH - this._offsetY) / this._scale + pad
    };
  },

  _draw() {
    if (!this._ctx || !this._canvasW) return;
    const ctx = this._ctx;
    const checkedSet = metroMapState.buildCheckedNameSet(this._records);
    const weekNewSet = buildWeekNewSet(this._records);
    const filterLine = this.data.filterLine;
    const activeTag = this.data.activeTag;
    const hasTagFilter = !!activeTag;
    const matchFilter = name => this._stationMatchesFilter(name, checkedSet, weekNewSet);
    const selectedName = this.data.stationSheetData ? this.data.stationSheetData.name : '';
    const tick = this._interacting ? (this._frozenTick || this._tick) : this._tick;
    if (!this._interacting) this._frozenTick = tick;

    renderer.drawNightSkyScreen(ctx, this._canvasW, this._canvasH, tick, { dimmed: !!filterLine });

    const vb = this._getViewBounds(100);
    const inView = (x, y) => x >= vb.minX && x <= vb.maxX && y >= vb.minY && y <= vb.maxY;
    const boundsOverlap = (b) => b.maxX >= vb.minX && b.minX <= vb.maxX && b.maxY >= vb.minY && b.minY <= vb.maxY;

    ctx.save();
    ctx.translate(this._offsetX, this._offsetY);
    ctx.scale(this._scale, this._scale);

    // 0. 上海及周边高清夜色地形底图（未加载完时以矢量离屏地形无缝兜底）+ 极淡中心星轨与指北针
    if (this._terrainImage) {
      renderer.drawTerrainLayer(ctx, this._terrainImage, TERRAIN_IMAGE_BOUNDS);
    } else {
      renderer.drawTerrainLayer(ctx, this._terrainCanvas, WORLD_BOUNDS);
    }
    renderer.drawAstrolabeFrame(ctx, CONTENT_BOUNDS, ASTROLABE_ANCHOR);

    // 1. 暗银灰底轨（未点亮全统一成暗银灰；仅选中单线时克制透出该线轮廓）
    LINE_BOUNDS_LIST.forEach(({ line, bounds }) => {
      if (!boundsOverlap(bounds)) return;
      if (filterLine && line.key === filterLine) return;
      const alpha = filterLine ? 0.08 : (hasTagFilter ? 0.14 : 0.24);
      renderer.drawMetroLine(ctx, line, { alpha, width: filterLine ? 3.5 : 5, emphasized: false, tinted: false });
    });
    if (filterLine) {
      LINE_BOUNDS_LIST.forEach(({ line, bounds }) => {
        if (line.key !== filterLine || !boundsOverlap(bounds)) return;
        renderer.drawMetroLine(ctx, line, { alpha: 0.48, width: 9.5, emphasized: true, tinted: true });
      });
    }

    // 2. 未点亮站（统一暗银灰，置于迷雾层之下）
    const visibleStations = schematicStations.filter(st => inView(st.x, st.y));
    visibleStations.forEach(st => {
      if (checkedSet.has(st.name)) return;
      const onLine = !filterLine || st.lines.includes(filterLine);
      const matched = matchFilter(st.name);
      const subdued = (filterLine && !onLine) || (hasTagFilter && !matched);
      const emphasized = (!!filterLine && onLine && matched) || (hasTagFilter && matched && onLine);
      renderer.drawDarkStation(ctx, st, { emphasized, subdued });
    });

    // 3. 地铁区域专属战争迷雾层（仅罩住上海地铁网，周边清晰地貌不被遮挡）
    renderer.drawFogLayer(ctx, this._fogCanvas, FOG_BOUNDS, filterLine ? 0.45 : 1);

    // 4. 点亮区间透出线路彩色光轨（使用预计算缓存）
    const litSegments = this._litSegments || [];
    litSegments.forEach(seg => {
      if (filterLine && seg.line.key !== filterLine) return;
      if (hasTagFilter && (!matchFilter(seg.fromName) || !matchFilter(seg.toName))) return;
      if (!seg.points.some(p => inView(p[0], p[1]))) return;
      renderer.drawLitPathSegment(ctx, seg.line, seg.points, tick);
    });

    // 4. 点亮站点（统一星光金 & 双环星辉）
    const visitCountMap = this._visitCountMap || {};
    const quizPassedSet = this._quizPassedSet || new Set();
    visibleStations.forEach(st => {
      if (!checkedSet.has(st.name)) return;
      if (filterLine && !st.lines.includes(filterLine)) return;
      if (hasTagFilter && !matchFilter(st.name)) return;
      const drawOpts = {
        visits: visitCountMap[st.name] || 1,
        hasRing: quizPassedSet.has(st.name)
      };
      if (st.lines.length > 1) renderer.drawLitMoon(ctx, st, tick, drawOpts);
      else renderer.drawLitStar(ctx, st, tick, drawOpts);
    });

    // 5. 当前用户定位点 & 选中站点高亮
    if (this._userSchematicPos && inView(this._userSchematicPos.x, this._userSchematicPos.y)) {
      renderer.drawUserLocationMarker(ctx, this._userSchematicPos, tick);
    }
    if (selectedName) {
      const sel = SCHEMATIC_BY_NAME.get(selectedName);
      if (sel && inView(sel.x, sel.y)) {
        renderer.drawSelectedStationHighlight(ctx, sel, tick);
      }
    }
    ctx.restore();

    // 6. 站名显示规则：按离散缩放层级预排布并缓存，与平移完全解耦，彻底杜绝拖动闪烁
    const base = this._baseScale || 0.25;
    const zoomRatio = this._scale / base;
    const tier = getLabelTier(zoomRatio, filterLine);

    // 5b. 周边地理名称：仅在未展示密集站名时显示，避免地名与站名交叉重叠
    if (tier.id === 0) {
      renderer.drawTerrainLabels(ctx, shanghaiTerrain.TERRAIN_LABELS, {
        scale: this._scale,
        baseScale: base,
        offsetX: this._offsetX,
        offsetY: this._offsetY,
        viewW: this._canvasW,
        viewH: this._canvasH
      });
    }

    const layoutKey = `${filterLine}|${tier.id}|${selectedName}|${checkedSet.size}|${base.toFixed(4)}`;
    if (layoutKey !== this._labelLayoutKey) {
      this._labelLayoutKey = layoutKey;
      let pool = [];
      let layoutScale = this._scale;
      if (tier.id > 0) {
        pool = filterLine ? schematicStations.filter(s => s.lines.includes(filterLine)) : schematicStations;
        layoutScale = base * tier.mult;
      } else if (selectedName) {
        const sel = SCHEMATIC_BY_NAME.get(selectedName);
        if (sel) pool = [sel];
      }
      this._labelLayoutCache = pool.length
        ? renderer.buildGlobalLabelLayout(ctx, pool, {
            layoutScale,
            checkedSet,
            selectedName,
            fontSize: 11
          })
        : [];
    }

    if (this._labelLayoutCache && this._labelLayoutCache.length) {
      renderer.drawCachedStationLabels(ctx, this._labelLayoutCache, {
        scale: this._scale,
        offsetX: this._offsetX,
        offsetY: this._offsetY,
        canvasW: this._canvasW,
        canvasH: this._canvasH,
        checkedSet,
        selectedName,
        fontSize: 11
      });
    }
  },

  _markInteracting() {
    this._interacting = true;
    this._frozenTick = this._tick;
    if (this._interactEndTimer) clearTimeout(this._interactEndTimer);
  },

  _markInteractEnd() {
    if (this._interactEndTimer) clearTimeout(this._interactEndTimer);
    this._interactEndTimer = setTimeout(() => {
      this._interacting = false;
      this._scheduleDraw();
    }, 140);
  },

  onTouchStart(e) {
    this._markInteracting();
    if (e.touches.length >= 2) {
      this._pinching = true;
      this._pinchStartDist = touchDistance(e.touches[0], e.touches[1]);
      this._pinchStartScale = this._scale;
      const center = this._localCenter(e.touches[0], e.touches[1]);
      this._pinchAnchorWorld = this._screenToWorld(center.x, center.y);
      this._panStart = null;
      this._tapCandidate = null;
      return;
    }
    if (e.touches.length === 1) {
      this._pinching = false;
      this._pinchStartDist = null;
      this._panStart = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        offsetX: this._offsetX,
        offsetY: this._offsetY
      };
      this._tapCandidate = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  },

  onTouchMove(e) {
    this._markInteracting();
    if (e.touches.length >= 2) {
      this._pinching = true;
      this._tapCandidate = null;
      this._panStart = null;
      if (!this._pinchStartDist) {
        this._pinchStartDist = touchDistance(e.touches[0], e.touches[1]);
        this._pinchStartScale = this._scale;
        const center = this._localCenter(e.touches[0], e.touches[1]);
        this._pinchAnchorWorld = this._screenToWorld(center.x, center.y);
      }
      const dist = touchDistance(e.touches[0], e.touches[1]);
      const center = this._localCenter(e.touches[0], e.touches[1]);
      const newScale = Math.min(this._maxScale, Math.max(this._minScale, this._pinchStartScale * (dist / this._pinchStartDist)));
      this._scale = newScale;
      this._offsetX = center.x - this._pinchAnchorWorld.x * newScale;
      this._offsetY = center.y - this._pinchAnchorWorld.y * newScale;
      this._clampOffset();
      this._scheduleDraw();
      return;
    }
    if (e.touches.length === 1 && this._panStart && !this._pinching) {
      const dx = e.touches[0].clientX - this._panStart.x;
      const dy = e.touches[0].clientY - this._panStart.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        this._tapCandidate = null;
        this._offsetX = this._panStart.offsetX + dx;
        this._offsetY = this._panStart.offsetY + dy;
        this._clampOffset();
        this._scheduleDraw();
      }
    }
  },

  onTouchEnd(e) {
    if (this._pinching) {
      if (e.touches.length < 2) {
        this._pinching = false;
        this._pinchStartDist = null;
      }
      this._markInteractEnd();
      return;
    }
    if (this._tapCandidate && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      const hit = (rect) => this._handleTap(t.clientX - rect.left, t.clientY - rect.top);
      if (this._canvasRect) hit(this._canvasRect);
      else {
        wx.createSelectorQuery().select('#metroCanvas').boundingClientRect().exec((res) => {
          if (!res || !res[0]) return;
          this._canvasRect = res[0];
          hit(res[0]);
        });
      }
    }
    this._tapCandidate = null;
    this._markInteractEnd();
  },

  closeStationSheet() {
    this.setData({ showStationSheet: false, stationSheetData: null });
    this._scheduleDraw();
  },

  _handleTap(localX, localY) {
    if (this.data.showSearchBar) {
      this.setData({ showSearchBar: false, searchQuery: '', searchResults: [] });
    }
    const world = this._screenToWorld(localX, localY);
    const filterLine = this.data.filterLine;
    const activeTag = this.data.activeTag;
    const checkedSet = metroMapState.buildCheckedNameSet(this._records);
    const weekNewSet = buildWeekNewSet(this._records);

    let candidates = filterLine
      ? schematicStations.filter(s => s.lines.includes(filterLine))
      : schematicStations;
    if (activeTag) {
      const tagFiltered = candidates.filter(s => this._stationMatchesFilter(s.name, checkedSet, weekNewSet));
      if (tagFiltered.length) candidates = tagFiltered;
    }

    let best = null;
    let bestDist = HIT_RADIUS / this._scale;
    candidates.forEach(st => {
      const dx = st.x - world.x;
      const dy = st.y - world.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = st;
      }
    });

    if (!best) {
      this.setData({ showStationSheet: false, stationSheetData: null });
      this._scheduleDraw();
      return;
    }
    const detail = metroMapState.getStationDetail(best.name, this._records, this._transferMap);
    this.setData({ showStationSheet: true, stationSheetData: detail });
    this._scheduleDraw();
  },

  onUndoCheckin() {
    const { stationSheetData } = this.data;
    if (!stationSheetData || !stationSheetData.checked) return;
    wx.showModal({
      title: '撤销打卡',
      content: `确定撤销 ${stationSheetData.name} 的所有线路打卡记录吗？`,
      success: (res) => {
        if (!res.confirm) return;
        checkin.removeRecordsByName(stationSheetData.name);
        this._records = checkin.getRecords();
        this._refreshOverlayCaches();
        this.setData({
          showStationSheet: false,
          stationSheetData: null,
          recentTrail: this._recentTrail || [],
          ...computeScopeProgress(this._records, this.data.filterLine)
        });
        this._scheduleDraw();
        wx.showToast({ title: '撤销成功' });
      }
    });
  },

  onGoCheckin() {
    const { stationSheetData } = this.data;
    if (!stationSheetData || stationSheetData.checked) return;
    const line = (stationSheetData.lines && stationSheetData.lines[0]) || '';
    getApp().globalData.pendingNav = { line, stationName: stationSheetData.name };
    this.setData({ showStationSheet: false, stationSheetData: null });
    wx.navigateBack();
  },

  noop() {},

  _computeRecordsSignature(records) {
    const list = records || [];
    let visitSum = 0;
    let latest = 0;
    for (let i = 0; i < list.length; i += 1) {
      const r = list[i];
      visitSum += checkin.getVisitCount(r);
      const t = r.lastCheckInTime || r.checkInTime || 0;
      if (t > latest) latest = t;
    }
    return `${list.length}:${visitSum}:${latest}`;
  },

  _refreshOverlayCaches(force = false) {
    let qPassed = [];
    try {
      const qMap = wx.getStorageSync('quiz_records') || {};
      qPassed = Object.entries(qMap).filter(([, v]) => v && v.correct).map(([k]) => k);
    } catch (e) {
      qPassed = [];
    }
    this._quizPassedSet = new Set(qPassed);

    const sig = `${this._computeRecordsSignature(this._records)}|q:${qPassed.length}`;
    if (!force && this._overlayCacheKey === sig && this._fogCanvas && this._litSegments) {
      return;
    }
    this._overlayCacheKey = sig;

    const visitCountMap = {};
    const checkedSet = new Set();
    (this._records || []).forEach(r => {
      visitCountMap[r.stationName] = checkin.getVisitCount(r);
      checkedSet.add(r.stationName);
    });
    this._visitCountMap = visitCountMap;
    this._litSegments = renderer.buildLitSegments(schematicStations, checkedSet);
    if (!this._terrainCanvas) {
      this._terrainCanvas = renderer.buildTerrainCanvas(shanghaiTerrain);
    }
    this._fogCanvas = renderer.buildFogCanvas(
      schematicStations,
      checkedSet,
      visitCountMap,
      this._litSegments,
      FOG_BOUNDS
    );
    this._recentTrail = [...(this._records || [])]
      .sort((a, b) => (b.lastCheckInTime || b.checkInTime || 0) - (a.lastCheckInTime || a.checkInTime || 0))
      .slice(0, 8)
      .map(r => {
        const visits = checkin.getVisitCount(r);
        const tier = starGrowth.getStarTier(visits);
        return {
          name: r.stationName,
          lineColor: LINE_COLOR_MAP[r.line] || '#FFE9A8',
          dateText: formatShortDate(r.lastCheckInTime || r.checkInTime),
          starBadge: tier.name
        };
      });
  },

  closePosterModal() {
    this.setData({ showPosterModal: false });
  },

  onOpenQuizFromSheet() {
    const st = this.data.stationSheetData;
    if (!st || !st.name) return;
    const quiz = stationQuiz.getQuizForStation(st.name);
    if (!quiz) {
      wx.showToast({ title: '暂无本站题目', icon: 'none' });
      return;
    }
    this.setData({
      showStationSheet: false,
      showQuizModal: true,
      quizData: quiz,
      quizSelectedIdx: -1,
      quizResult: null
    });
  },

  onSelectQuizOption(event) {
    if (this.data.quizResult) return;
    const idx = Number(event.currentTarget.dataset.idx);
    const quiz = this.data.quizData;
    if (!quiz || isNaN(idx)) return;
    const res = stationQuiz.submitQuizAnswer(quiz.stationName, idx);
    if (!res.ok) return;
    this.setData({ quizSelectedIdx: idx, quizResult: res });
    if (res.newlyPassed) {
      this._refreshOverlayCaches();
      this._scheduleDraw();
      try { wx.vibrateShort({ type: 'medium' }); } catch (e) {}
    }
  },

  closeQuizModal() {
    this.setData({ showQuizModal: false, quizData: null, quizSelectedIdx: -1, quizResult: null });
  },

  _stopPosterProgress(resetBusy = false) {
    if (this._posterProgTimer) {
      clearInterval(this._posterProgTimer);
      this._posterProgTimer = null;
    }
    if (this._posterTimeoutTimer) {
      clearTimeout(this._posterTimeoutTimer);
      this._posterTimeoutTimer = null;
    }
    this._posterExporting = false;
    if (resetBusy && this._posterBusy) {
      this._posterGenId = (this._posterGenId || 0) + 1;
      this._posterBusy = false;
      this.setData({ showPosterProgress: false });
    }
  },

  _startPosterProgress(genId) {
    this._stopPosterProgress(false);
    this._posterCurrentPct = 4;
    this._posterTargetPct = 18;
    this._posterStageText = '准备星夜画布…';
    this._posterExporting = false;
    this.setData({
      showPosterProgress: true,
      posterProgress: 4,
      posterStageText: this._posterStageText
    });

    this._posterProgTimer = setInterval(() => {
      if (this._posterGenId !== genId) return;
      let next = this._posterCurrentPct;
      if (this._posterExporting) {
        if (next < 97) {
          const remain = 97 - next;
          next += Math.max(0.35, remain * 0.08);
        }
      } else if (next < this._posterTargetPct) {
        const gap = this._posterTargetPct - next;
        next += Math.min(gap, Math.max(1.2, gap * 0.28));
      } else if (next < 82) {
        next += 0.25;
      }
      const prevInt = Math.floor(this._posterCurrentPct);
      const nextInt = Math.min(99, Math.floor(next));
      this._posterCurrentPct = next;
      if (nextInt !== prevInt) {
        this.setData({ posterProgress: nextInt });
      }
    }, 40);

    this._posterTimeoutTimer = setTimeout(() => {
      if (this._posterGenId !== genId) return;
      this._failPoster('海报生成超时，请重试');
    }, 14000);
  },

  _setPosterTarget(targetPct, stageText, exporting = false) {
    if (targetPct > (this._posterTargetPct || 0)) {
      this._posterTargetPct = targetPct;
    }
    this._posterExporting = !!exporting;
    if (stageText && stageText !== this._posterStageText) {
      this._posterStageText = stageText;
      this.setData({ posterStageText: stageText });
    }
  },

  _finishPosterWithPath(genId, tempFilePath, posterKey) {
    if (this._posterGenId !== genId) return;
    this._stopPosterProgress(false);
    if (posterKey) {
      if (!this._posterCacheMap) this._posterCacheMap = {};
      this._posterCacheMap[posterKey] = tempFilePath;
    }
    this.setData({ posterProgress: 100, posterStageText: '星图海报已就绪 ✦' });
    setTimeout(() => {
      if (this._posterGenId !== genId) return;
      this._posterBusy = false;
      this.setData({
        showPosterProgress: false,
        showPosterModal: true,
        posterTempPath: tempFilePath
      });
    }, 140);
  },

  _failPoster(msg) {
    this._stopPosterProgress(false);
    this._posterBusy = false;
    this.setData({ showPosterProgress: false });
    wx.showToast({ title: msg || '海报导出失败', icon: 'none' });
  },

  _getPosterCanvasNode(cb) {
    if (this._posterNode) {
      cb(this._posterNode);
      return;
    }
    wx.createSelectorQuery().in(this).select('#posterCanvas').fields({ node: true, size: true }).exec(res => {
      const node = res && res[0] && res[0].node;
      if (node) this._posterNode = node;
      cb(node || null);
    });
  },

  _loadPosterImage(node, cacheProp, src, timeoutMs, cb) {
    if (this[cacheProp] !== undefined) {
      cb(this[cacheProp]);
      return;
    }
    if (!node || typeof node.createImage !== 'function') {
      cb(null);
      return;
    }
    let settled = false;
    const done = (img) => {
      if (settled) return;
      settled = true;
      this[cacheProp] = img || null;
      cb(img || null);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    const pImg = node.createImage();
    pImg.onload = () => { clearTimeout(timer); done(pImg); };
    pImg.onerror = () => { clearTimeout(timer); done(null); };
    pImg.src = src;
  },

  _loadPosterAssets(node, cb) {
    let terrainImg = null;
    let mpCodeImg = null;
    let pending = 2;
    const finish = () => {
      pending -= 1;
      if (pending === 0) cb({ terrainImg, mpCodeImg });
    };
    this._loadPosterImage(node, '_posterTerrainImg', TERRAIN_IMAGE_SRC, 2500, img => {
      terrainImg = img;
      finish();
    });
    this._loadPosterImage(node, '_posterMpCodeImg', MP_CODE_IMAGE_SRC, 1200, img => {
      mpCodeImg = img;
      finish();
    });
  },

  onSwitchPosterTheme(event) {
    const theme = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.theme;
    if (!theme || theme === this.data.posterTheme || this._posterBusy) return;
    this.setData({ posterTheme: theme });
    this.onGeneratePoster(theme);
  },

  onGeneratePoster(overrideTheme) {
    if (this._posterBusy) return;
    this._posterBusy = true;
    const theme = typeof overrideTheme === 'string' && overrideTheme ? overrideTheme : (this.data.posterTheme || 'celestial');
    const genId = (this._posterGenId || 0) + 1;
    this._posterGenId = genId;
    this._startPosterProgress(genId);

    const records = checkin.getRecords();
    this._records = records;
    let unlockedCount = 0;
    try {
      const ach = wx.getStorageSync('achievement_unlocked');
      unlockedCount = (ach && Array.isArray(ach.unlockedIds)) ? ach.unlockedIds.length : 0;
    } catch (e) {}

    this._refreshOverlayCaches(false);
    const now = new Date();
    const dateText = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} · 上海轨道交通`;
    const posterKey = `${theme}|${this._overlayCacheKey}|u:${unlockedCount}|d:${dateText}`;

    const cachedPath = this._posterCacheMap && this._posterCacheMap[posterKey];
    if (cachedPath) {
      let exists = true;
      try {
        if (wx.getFileSystemManager) wx.getFileSystemManager().accessSync(cachedPath);
      } catch (e) {
        exists = false;
      }
      if (exists) {
        this._setPosterTarget(96, '读取星图海报缓存…');
        setTimeout(() => this._finishPosterWithPath(genId, cachedPath, posterKey), 200);
        return;
      }
      delete this._posterCacheMap[posterKey];
    }

    this._getPosterCanvasNode(node => {
      if (this._posterGenId !== genId) return;
      if (!node) {
        this._failPoster('画布初始化失败');
        return;
      }

      const scale = posterRenderer.POSTER_EXPORT_SCALE || 0.8;
      const w = posterRenderer.POSTER_WIDTH;
      const h = posterRenderer.POSTER_HEIGHT;
      const destW = Math.round(w * scale);
      const destH = Math.round(h * scale);
      if (node.width !== destW || node.height !== destH) {
        node.width = destW;
        node.height = destH;
      }
      const ctx = node.getContext('2d');
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, w, h);

      this._setPosterTarget(24, '加载地形与星图素材…');
      this._loadPosterAssets(node, ({ terrainImg: posterTerrainImg, mpCodeImg }) => {
        if (this._posterGenId !== genId) return;
        let posterState;
        try {
          posterState = posterRenderer.preparePosterState({
            theme,
            width: w,
            height: h,
            records,
            allLines,
            schematicLines,
            schematicStations,
            unlockedCount,
            quizPassedCount: this._quizPassedSet.size,
            dateText,
            visitCountMap: this._visitCountMap,
            quizPassedSet: this._quizPassedSet,
            litSegments: this._litSegments,
            terrainCanvas: posterTerrainImg || this._terrainCanvas,
            fogCanvas: this._fogCanvas,
            mpCodeImg,
            worldBounds: posterTerrainImg ? TERRAIN_IMAGE_BOUNDS : WORLD_BOUNDS,
            fogBounds: FOG_BOUNDS
          });
        } catch (err) {
          this._failPoster('海报数据准备异常');
          return;
        }

        const stages = [
          { step: 1, pct: 38, text: '绘制星空与标题…' },
          { step: 2, pct: 56, text: '铺陈地形与轨网…' },
          { step: 3, pct: 70, text: '渲染城市云雾…' },
          { step: 4, pct: 80, text: '点亮星光与轨迹…' },
          { step: 5, pct: 86, text: '排布数据徽章…' }
        ];

        const runStep = (idx) => {
          if (this._posterGenId !== genId) return;
          if (idx >= stages.length) {
            this._setPosterTarget(97, '正在生成高清图片…', true);
            setTimeout(() => {
              if (this._posterGenId !== genId) return;
              wx.canvasToTempFilePath({
                canvas: node,
                x: 0,
                y: 0,
                width: destW,
                height: destH,
                destWidth: destW,
                destHeight: destH,
                fileType: 'jpg',
                quality: 0.85,
                success: (out) => this._finishPosterWithPath(genId, out.tempFilePath, posterKey),
                fail: () => this._failPoster('海报导出失败')
              });
            }, 16);
            return;
          }
          const stg = stages[idx];
          this._setPosterTarget(stg.pct, stg.text);
          setTimeout(() => {
            if (this._posterGenId !== genId) return;
            try {
              posterRenderer.drawPosterStep(ctx, stg.step, posterState);
            } catch (err) {
              this._failPoster('海报绘制异常');
              return;
            }
            runStep(idx + 1);
          }, 16);
        };
        runStep(0);
      });
    });
  },

  savePosterToAlbum() {
    const filePath = this.data.posterTempPath;
    if (!filePath) return;
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
      fail: (err) => {
        if (err && /auth deny|authorize/i.test(err.errMsg || '')) {
          wx.showModal({
            title: '需要相册权限',
            content: '保存海报需要允许访问相册，是否前往设置开启？',
            success: (r) => { if (r.confirm) wx.openSetting(); }
          });
        } else {
          wx.showToast({ title: '保存取消或失败', icon: 'none' });
        }
      }
    });
  }
});
