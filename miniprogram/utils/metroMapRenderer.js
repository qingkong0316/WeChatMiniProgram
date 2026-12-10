const { schematicLines } = require('../data/metroSchematic.js');
const { allLines } = require('../data/lines.js');

const BG_STARS = (() => {
  const stars = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 85; i += 1) {
    stars.push({
      x: rand(),
      y: rand() * 0.88,
      r: rand() * 1.15 + 0.35,
      phase: rand() * Math.PI * 2
    });
  }
  return stars;
})();

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function lightenColor(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const mix = c => Math.min(255, Math.round(c + (255 - c) * amount));
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

function strokePolyline(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
}

function drawNightSkyScreen(ctx, w, h, tick, options = {}) {
  const dimmed = !!options.dimmed;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (dimmed) {
    grad.addColorStop(0, '#040B1B');
    grad.addColorStop(0.55, '#061229');
    grad.addColorStop(1, '#081834');
  } else {
    grad.addColorStop(0, '#050F24');
    grad.addColorStop(0.55, '#081836');
    grad.addColorStop(1, '#0A1E42');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const starMul = dimmed ? 0.3 : 0.65;
  BG_STARS.forEach(st => {
    const tw = 0.55 + 0.45 * Math.sin(tick * 0.002 + st.phase);
    ctx.globalAlpha = tw * starMul;
    ctx.fillStyle = '#E6ECFF';
    ctx.beginPath();
    ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawMetroLine(ctx, line, { alpha = 0.24, width = 7, emphasized = false, tinted = false } = {}) {
  const pts = line.points;
  if (!pts || pts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 默认全部未点亮轨线统一为暗银灰
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = emphasized ? '#B8C6E4' : '#8C9CC0';
  ctx.lineWidth = width;
  strokePolyline(ctx, pts);

  // 仅在选中单线高亮时，透出克制的线路识别芯线
  if (emphasized && tinted) {
    const rgb = hexToRgb(line.color);
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},1)`;
    ctx.lineWidth = Math.max(3, width * 0.42);
    strokePolyline(ctx, pts);
  }

  ctx.restore();
}

function drawDarkStation(ctx, st, options = {}) {
  const emphasized = !!options.emphasized;
  const subdued = !!options.subdued;
  const isTransfer = st.lines && st.lines.length > 1;

  ctx.save();
  if (subdued && !emphasized) {
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#7D8BA8';
    ctx.beginPath();
    ctx.arc(st.x, st.y, isTransfer ? 3.4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (isTransfer) {
    const r = emphasized ? 7.2 : 5.4;
    ctx.globalAlpha = emphasized ? 0.55 : 0.34;
    ctx.strokeStyle = '#9BAAC8';
    ctx.lineWidth = emphasized ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.arc(st.x, st.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = emphasized ? 0.72 : 0.44;
    ctx.fillStyle = '#B8C4DE';
    ctx.beginPath();
    ctx.arc(st.x, st.y, emphasized ? 2.8 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.globalAlpha = emphasized ? 0.65 : 0.36;
    ctx.fillStyle = emphasized ? '#CAD4EB' : '#8F9EBE';
    ctx.beginPath();
    ctx.arc(st.x, st.y, emphasized ? 4.8 : 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawQuizHaloRing(ctx, x, y, r, tick) {
  const pulse = 0.88 + 0.12 * Math.sin(tick * 0.003 + x * 0.01);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.38);
  ctx.globalAlpha = 0.65 * pulse;
  ctx.strokeStyle = '#7CE8FF';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.55, r * 0.58, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawStellarFlare(ctx, x, y, arm, tick) {
  const pulse = 0.82 + 0.18 * Math.sin(tick * 0.004 + y * 0.01);
  ctx.save();
  ctx.globalAlpha = 0.62 * pulse;
  ctx.strokeStyle = '#FFF3B8';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - arm, y);
  ctx.lineTo(x + arm, y);
  ctx.moveTo(x, y - arm);
  ctx.lineTo(x, y + arm);
  ctx.stroke();
  ctx.restore();
}

function drawLitStar(ctx, st, tick, options = {}) {
  const visits = options.visits || 1;
  const level = visits >= 10 ? 3 : (visits >= 3 ? 2 : 1);
  const pulse = 0.94 + 0.06 * Math.sin(tick * 0.004 + st.x * 0.01);
  const coreR = (level === 3 ? 6.8 : (level === 2 ? 5.6 : 4.6)) * pulse;
  const glowR = coreR + (level === 3 ? 9.5 : (level === 2 ? 6.5 : 4.2));

  ctx.save();
  ctx.globalAlpha = level === 3 ? 0.34 : (level === 2 ? 0.26 : 0.18);
  ctx.fillStyle = '#FFD966';
  ctx.beginPath();
  ctx.arc(st.x, st.y, glowR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = level === 1 ? 0.88 : 0.96;
  ctx.fillStyle = '#FFE680';
  ctx.beginPath();
  ctx.arc(st.x, st.y, coreR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.fillStyle = '#FFFDF2';
  ctx.beginPath();
  ctx.arc(st.x, st.y, coreR * 0.5, 0, Math.PI * 2);
  ctx.fill();

  if (level === 3) drawStellarFlare(ctx, st.x, st.y, coreR + 8, tick);
  if (options.hasRing) drawQuizHaloRing(ctx, st.x, st.y, coreR + 3, tick);
  ctx.restore();
}

function drawLitMoon(ctx, st, tick, options = {}) {
  const visits = options.visits || 1;
  const level = visits >= 10 ? 3 : (visits >= 3 ? 2 : 1);
  const pulse = 0.95 + 0.05 * Math.sin(tick * 0.003 + st.y * 0.01);
  const ringR = (level === 3 ? 10.5 : (level === 2 ? 9.2 : 8.0)) * pulse;

  ctx.save();
  ctx.globalAlpha = level === 3 ? 0.36 : (level === 2 ? 0.28 : 0.2);
  ctx.fillStyle = '#FFD966';
  ctx.beginPath();
  ctx.arc(st.x, st.y, ringR + 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#FFE580';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(st.x, st.y, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.fillStyle = '#FFFBE6';
  ctx.beginPath();
  ctx.arc(st.x, st.y, ringR * 0.48, 0, Math.PI * 2);
  ctx.fill();

  if (level === 3) drawStellarFlare(ctx, st.x, st.y, ringR + 7, tick);
  if (options.hasRing) drawQuizHaloRing(ctx, st.x, st.y, ringR + 2, tick);
  ctx.restore();
}

function drawUserLocationMarker(ctx, pos, tick) {
  if (!pos) return;
  const pulse = 0.5 + 0.5 * Math.sin(tick * 0.005);
  ctx.save();
  ctx.globalAlpha = 0.32 - pulse * 0.14;
  ctx.fillStyle = '#4FD1FF';
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 16 + pulse * 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function findClosestPointIndex(x, y, points) {
  let best = 0;
  let bestDist = Infinity;
  points.forEach((p, i) => {
    const dx = p[0] - x;
    const dy = p[1] - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  });
  return best;
}

function findBestLinePolyline(lineKey, stA, stB) {
  const candidates = schematicLines.filter(l => l.key === lineKey);
  let best = null;
  let bestScore = Infinity;
  candidates.forEach(line => {
    const iA = findClosestPointIndex(stA.x, stA.y, line.points);
    const iB = findClosestPointIndex(stB.x, stB.y, line.points);
    const pA = line.points[iA];
    const pB = line.points[iB];
    const distA = (pA[0] - stA.x) ** 2 + (pA[1] - stA.y) ** 2;
    const distB = (pB[0] - stB.x) ** 2 + (pB[1] - stB.y) ** 2;
    const score = distA + distB;
    if (score < bestScore) {
      bestScore = score;
      best = { line, iA, iB };
    }
  });
  return best;
}

function buildLitSegments(schematicStations, checkedSet) {
  const stationMap = new Map();
  schematicStations.forEach(st => stationMap.set(st.name, st));
  const segments = [];

  Object.entries(allLines).forEach(([lineKey, stations]) => {
    const orderedNames = stations.map(s => s.name);
    let runStart = -1;
    const flushRun = (runEnd) => {
      if (runStart < 0 || runEnd - runStart < 1) {
        runStart = -1;
        return;
      }
      const fromName = orderedNames[runStart];
      const toName = orderedNames[runEnd];
      const stA = stationMap.get(fromName);
      const stB = stationMap.get(toName);
      if (!stA || !stB) {
        runStart = -1;
        return;
      }
      const match = findBestLinePolyline(lineKey, stA, stB);
      if (!match) {
        runStart = -1;
        return;
      }
      const start = Math.min(match.iA, match.iB);
      const end = Math.max(match.iA, match.iB);
      segments.push({
        line: match.line,
        points: match.line.points.slice(start, end + 1),
        fromName,
        toName
      });
      runStart = -1;
    };

    orderedNames.forEach((name, i) => {
      if (checkedSet.has(name)) {
        if (runStart < 0) runStart = i;
      } else {
        flushRun(i - 1);
      }
    });
    if (runStart >= 0) flushRun(orderedNames.length - 1);
  });
  return segments;
}

function drawLitPathSegment(ctx, line, subPoints, tick) {
  if (!subPoints || subPoints.length < 2) return;
  const pulse = 0.9 + 0.1 * Math.sin(tick * 0.003);
  const rgb = hexToRgb(line.color);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.globalAlpha = 0.3 * pulse;
  ctx.strokeStyle = lightenColor(line.color, 0.38);
  ctx.lineWidth = 17;
  strokePolyline(ctx, subPoints);

  ctx.globalAlpha = 0.94;
  ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},1)`;
  ctx.lineWidth = 10;
  strokePolyline(ctx, subPoints);

  ctx.globalAlpha = 0.92 * pulse;
  ctx.strokeStyle = lightenColor(line.color, 0.55);
  ctx.lineWidth = 4;
  strokePolyline(ctx, subPoints);
  ctx.restore();
}

function drawSelectedStationHighlight(ctx, st, tick) {
  const pulse = 0.5 + 0.5 * Math.sin(tick * 0.006);
  const ring = 14 + pulse * 4;

  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#FFE566';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(st.x, st.y, ring, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.96;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFB800';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(st.x, st.y, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function boxesOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

const SCREEN_LABEL_OFFSETS = [
  { dx: 0, dy: -13, align: 'center' },
  { dx: 0, dy: 18, align: 'center' },
  { dx: 12, dy: 3, align: 'left' },
  { dx: -12, dy: 3, align: 'right' },
  { dx: 10, dy: -11, align: 'left' },
  { dx: -10, dy: -11, align: 'right' },
  { dx: 10, dy: 15, align: 'left' },
  { dx: -10, dy: 15, align: 'right' }
];

function computeLabelBox(sx, sy, w, labelH, off, padX, padY) {
  const lx = sx + off.dx;
  const ly = sy + off.dy;
  let left = lx - w / 2;
  if (off.align === 'left') left = lx;
  else if (off.align === 'right') left = lx - w;
  return {
    off,
    lx,
    ly,
    box: {
      left: left - padX,
      right: left + w + padX,
      top: ly - labelH / 2 - padY,
      bottom: ly + labelH / 2 + padY
    }
  };
}

function buildGlobalLabelLayout(ctx, stations, options = {}) {
  if (!stations || !stations.length) return [];
  const {
    layoutScale = 1,
    checkedSet = null,
    selectedName = '',
    fontSize = 11
  } = options;

  const items = stations.map(st => {
    let priority = (st.lines ? st.lines.length : 1) * 10;
    if (st.name === selectedName) priority += 1000;
    if (checkedSet && checkedSet.has(st.name)) priority += 15;
    return {
      st,
      sx: st.x * layoutScale,
      sy: st.y * layoutScale,
      priority
    };
  });

  items.sort((a, b) => (
    b.priority - a.priority
    || a.st.x - b.st.x
    || a.st.y - b.st.y
    || (a.st.name < b.st.name ? -1 : (a.st.name > b.st.name ? 1 : 0))
  ));

  ctx.save();
  ctx.font = `600 ${fontSize}px sans-serif`;
  const placedBoxes = [];
  const labelH = fontSize + 5;
  const padX = 5;
  const padY = 4;
  const dotR = 7;
  const layout = [];

  for (let idx = 0; idx < items.length; idx += 1) {
    const { st, sx, sy } = items[idx];
    const measured = ctx.measureText ? ctx.measureText(st.name).width : 0;
    const w = Math.max(measured, st.name.length * fontSize * 1.04) + 4;

    let chosen = null;
    for (let i = 0; i < SCREEN_LABEL_OFFSETS.length; i += 1) {
      const off = SCREEN_LABEL_OFFSETS[i];
      const cand = computeLabelBox(sx, sy, w, labelH, off, padX, padY);
      if (placedBoxes.some(p => boxesOverlap(cand.box, p))) continue;
      const hitsDot = items.some(other => (
        other.st.name !== st.name
        && other.sx + dotR > cand.box.left
        && other.sx - dotR < cand.box.right
        && other.sy + dotR > cand.box.top
        && other.sy - dotR < cand.box.bottom
      ));
      if (hitsDot) continue;
      chosen = cand;
      break;
    }
    if (!chosen) continue;
    placedBoxes.push(chosen.box);
    layout.push({ st, off: chosen.off });
  }
  ctx.restore();
  return layout;
}

function drawCachedStationLabels(ctx, layout, options = {}) {
  if (!layout || !layout.length) return;
  const {
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    canvasW = 375,
    canvasH = 600,
    checkedSet = null,
    selectedName = '',
    fontSize = 11
  } = options;

  ctx.save();
  ctx.font = `600 ${fontSize}px sans-serif`;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < layout.length; i += 1) {
    const { st, off } = layout[i];
    const sx = st.x * scale + offsetX;
    const sy = st.y * scale + offsetY;
    if (sx < -24 || sx > canvasW + 24 || sy < 98 || sy > canvasH - 48) continue;
    const isSelected = st.name === selectedName;
    const isLit = checkedSet && checkedSet.has(st.name);
    ctx.textAlign = off.align;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(5, 8, 22, 0.92)';
    ctx.strokeText(st.name, sx + off.dx, sy + off.dy);
    ctx.fillStyle = isSelected ? '#FFE9A8' : (isLit ? '#FFF8E0' : 'rgba(220, 228, 248, 0.88)');
    ctx.fillText(st.name, sx + off.dx, sy + off.dy);
  }
  ctx.restore();
}
function drawVisibleStationLabels(ctx, stations, options = {}) {
  const layout = buildGlobalLabelLayout(ctx, stations, {
    layoutScale: options.scale || 1,
    checkedSet: options.checkedSet,
    selectedName: options.selectedName,
    fontSize: options.fontSize || 11
  });
  drawCachedStationLabels(ctx, layout, options);
}

function drawCornerConstellation(ctx, pts, nebulaCenter) {
  if (nebulaCenter) {
    const grad = ctx.createRadialGradient(nebulaCenter.x, nebulaCenter.y, 10, nebulaCenter.x, nebulaCenter.y, nebulaCenter.r);
    grad.addColorStop(0, 'rgba(120, 165, 235, 0.1)');
    grad.addColorStop(1, 'rgba(120, 165, 235, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(nebulaCenter.x, nebulaCenter.y, nebulaCenter.r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.setLineDash([5, 7]);
  ctx.strokeStyle = '#9EB4DC';
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  pts.forEach((p, idx) => {
    ctx.globalAlpha = idx % 2 === 0 ? 0.36 : 0.24;
    ctx.fillStyle = '#FFE9A8';
    ctx.beginPath();
    ctx.arc(p[0], p[1], idx % 2 === 0 ? 4.2 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function tracePolygon(ctx, pts, toX, toY) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(toX(pts[0][0]), toY(pts[0][1]));
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(toX(pts[i][0]), toY(pts[i][1]));
  }
  ctx.closePath();
}

function paintTerrainToContext(tctx, terrain, outW, outH) {
  const b = terrain.WORLD_BOUNDS;
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const sx = outW / bw;
  const sy = outH / bh;
  const toX = x => (x - b.minX) * sx;
  const toY = y => (y - b.minY) * sy;

  // 1. 深海夜色底图（东海 / 长江口 / 杭州湾）
  const seaGrad = tctx.createLinearGradient(0, 0, outW, outH);
  seaGrad.addColorStop(0, '#061128');
  seaGrad.addColorStop(0.55, '#081836');
  seaGrad.addColorStop(1, '#0B2046');
  tctx.fillStyle = seaGrad;
  tctx.fillRect(0, 0, outW, outH);

  // 极淡航海经纬暗格与海面微纹
  tctx.strokeStyle = 'rgba(120, 175, 240, 0.045)';
  tctx.lineWidth = 1;
  for (let x = 0; x <= outW; x += outW / 12) {
    tctx.beginPath(); tctx.moveTo(x, 0); tctx.lineTo(x, outH); tctx.stroke();
  }
  for (let y = 0; y <= outH; y += outH / 10) {
    tctx.beginPath(); tctx.moveTo(0, y); tctx.lineTo(outW, y); tctx.stroke();
  }

  // 2. 陆地与岛屿（清晰夜色石板蓝 + 近岸浅水柔光 + 明亮月光海岸线）
  terrain.TERRAIN_LANDS.forEach(land => {
    tracePolygon(tctx, land.points, toX, toY);
    tctx.strokeStyle = 'rgba(74, 144, 224, 0.16)';
    tctx.lineWidth = Math.max(5, 34 * sx);
    tctx.stroke();
    tctx.fillStyle = '#172544';
    tctx.fill();
    tctx.strokeStyle = 'rgba(142, 198, 250, 0.56)';
    tctx.lineWidth = Math.max(1.3, 6.5 * sx);
    tctx.stroke();
  });

  // 3. 湖泊（淀山湖 / 太湖 / 阳澄湖 / 滴水湖）
  terrain.TERRAIN_LAKES.forEach(lake => {
    tracePolygon(tctx, lake.points, toX, toY);
    tctx.fillStyle = '#071B3E';
    tctx.fill();
    tctx.strokeStyle = 'rgba(130, 196, 252, 0.5)';
    tctx.lineWidth = Math.max(1.2, 5.5 * sx);
    tctx.stroke();
  });

  // 4. 市内与近郊水系（黄浦江 / 苏州河 / 大治河）
  tctx.lineCap = 'round';
  tctx.lineJoin = 'round';
  terrain.TERRAIN_RIVERS.forEach(river => {
    const pts = river.points;
    if (!pts || pts.length < 2) return;
    const drawPath = () => {
      tctx.beginPath();
      tctx.moveTo(toX(pts[0][0]), toY(pts[0][1]));
      for (let i = 1; i < pts.length; i += 1) tctx.lineTo(toX(pts[i][0]), toY(pts[i][1]));
      tctx.stroke();
    };
    tctx.strokeStyle = '#071A3C';
    tctx.lineWidth = Math.max(2.5, (river.width || 14) * sx * 1.75);
    drawPath();
    tctx.strokeStyle = 'rgba(135, 198, 255, 0.44)';
    tctx.lineWidth = Math.max(1.1, (river.width || 14) * sx * 0.3);
    drawPath();
  });
}

function buildTerrainCanvas(terrain) {
  if (!terrain || typeof wx === 'undefined' || typeof wx.createOffscreenCanvas !== 'function') return null;
  const W = 900;
  const H = 1166;
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: W, height: H });
  const tctx = canvas.getContext('2d');
  if (!tctx) return null;
  paintTerrainToContext(tctx, terrain, W, H);
  return canvas;
}

function drawTerrainLayer(ctx, terrainCanvas, bounds) {
  if (!terrainCanvas || !bounds) return;
  ctx.drawImage(terrainCanvas, bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
}

function drawTerrainLabels(ctx, labels, options = {}) {
  if (!Array.isArray(labels) || !labels.length) return;
  const { scale = 1, baseScale = 1, offsetX = 0, offsetY = 0, viewW = 400, viewH = 700 } = options;
  if (scale > baseScale * 2.4) return;
  const fade = scale > baseScale * 1.7 ? Math.max(0, 1 - (scale - baseScale * 1.7) / (baseScale * 0.7)) : 1;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  labels.forEach(item => {
    const sx = item.pos[0] * scale + offsetX;
    const sy = item.pos[1] * scale + offsetY;
    if (sx < -60 || sx > viewW + 60 || sy < -30 || sy > viewH + 30) return;
    const isWater = item.kind === 'sea' || item.kind === 'lake';
    ctx.font = isWater ? 'italic 13px serif' : '500 12px sans-serif';
    ctx.fillStyle = isWater ? 'rgba(155, 206, 255, 0.68)' : 'rgba(218, 230, 252, 0.56)';
    ctx.globalAlpha = fade;
    ctx.fillText(item.text, sx, sy);
  });
  ctx.restore();
}

function drawAstrolabeFrame(ctx, bounds, anchor) {
  if (!bounds) return;
  const { minX, minY, maxX, maxY } = bounds;
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  // 去掉孤立的矩形硬外框，仅保留轻柔的中心星轨暗纹与指北针
  const cx = anchor ? anchor.x : (minX + w / 2);
  const cy = anchor ? anchor.y : (minY + h / 2);

  ctx.setLineDash([12, 18]);
  ctx.strokeStyle = '#B8C8EC';
  ctx.globalAlpha = 0.06;
  ctx.lineWidth = 1.4;
  [520, 1040, 1560].forEach(r => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  const nx = maxX - 58;
  const ny = minY + 62;
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = '#FFE9A8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(nx, ny, 22, 0, Math.PI * 2);
  ctx.moveTo(nx, ny + 14);
  ctx.lineTo(nx, ny - 14);
  ctx.moveTo(nx - 6, ny - 7);
  ctx.lineTo(nx, ny - 14);
  ctx.lineTo(nx + 6, ny - 7);
  ctx.stroke();

  ctx.fillStyle = '#FFE9A8';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('N', nx, ny + 26);
  ctx.restore();
}

function buildFogCanvas(schematicStations, checkedSet, visitCountMap, litSegments, bounds) {
  if (typeof wx === 'undefined' || typeof wx.createOffscreenCanvas !== 'function') return null;
  const FOG_W = 640;
  const FOG_H = 852;
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: FOG_W, height: FOG_H });
  const fctx = canvas.getContext('2d');
  if (!fctx) return null;

  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const sx = FOG_W / bw;
  const sy = FOG_H / bh;
  const toFx = x => (x - bounds.minX) * sx;
  const toFy = y => (y - bounds.minY) * sy;

  // 1. 构建“中心略浓、向外自然渐薄”的云层基础遮罩
  fctx.clearRect(0, 0, FOG_W, FOG_H);
  const stampMask = (wx, wy, worldR, peakAlpha = 0.85) => {
    const cx = toFx(wx);
    const cy = toFy(wy);
    const r = worldR * sx;
    const g = fctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${peakAlpha})`);
    g.addColorStop(0.5, `rgba(255, 255, 255, ${(peakAlpha * 0.52).toFixed(2)})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(cx, cy, r, 0, Math.PI * 2);
    fctx.fill();
  };

  // 广域中心柔和渐薄晕染（锚定人民广场/市中心真实地理坐标 2620, 2760）
  stampMask(2620, 2760, 1680, 0.54);
  schematicLines.forEach(line => {
    const pts = line.points;
    if (!pts || pts.length < 2) return;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(dist / 90));
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        stampMask(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 185, 0.76);
      }
    }
  });

  // 2. 填入更丰厚饱满的夜空云雾底色与翻涌云絮
  fctx.globalCompositeOperation = 'source-in';
  fctx.fillStyle = 'rgba(8, 15, 36, 0.74)';
  fctx.fillRect(0, 0, FOG_W, FOG_H);

  fctx.globalCompositeOperation = 'source-atop';
  let seed = 137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 62; i += 1) {
    const cx = rand() * FOG_W;
    const cy = rand() * FOG_H;
    const rx = (0.075 + rand() * 0.14) * FOG_W;
    const ry = rx * (0.44 + rand() * 0.3);
    fctx.save();
    fctx.translate(cx, cy);
    fctx.rotate((rand() - 0.5) * 0.8);
    fctx.scale(1, ry / rx);
    const darkCloud = fctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    darkCloud.addColorStop(0, 'rgba(5, 10, 26, 0.46)');
    darkCloud.addColorStop(1, 'rgba(5, 10, 26, 0)');
    fctx.fillStyle = darkCloud;
    fctx.beginPath();
    fctx.arc(0, 0, rx, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();
  }
  for (let i = 0; i < 96; i += 1) {
    const cx = rand() * FOG_W;
    const cy = rand() * FOG_H;
    const rx = (0.05 + rand() * 0.095) * FOG_W;
    const ry = rx * (0.35 + rand() * 0.28);
    fctx.save();
    fctx.translate(cx, cy);
    fctx.rotate((rand() - 0.5) * 0.9);
    fctx.scale(1, ry / rx);
    const wisp = fctx.createRadialGradient(0, -rx * 0.1, rx * 0.04, 0, 0, rx);
    wisp.addColorStop(0, 'rgba(170, 204, 254, 0.30)');
    wisp.addColorStop(0.5, 'rgba(112, 150, 218, 0.14)');
    wisp.addColorStop(1, 'rgba(112, 150, 218, 0)');
    fctx.fillStyle = wisp;
    fctx.beginPath();
    fctx.arc(0, 0, rx, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();
  }

  // 2b. 四周散落飘浮的小云朵（整体同步提厚，由中向边自然渐薄）
  fctx.globalCompositeOperation = 'source-over';
  const centerFx = toFx(2620);
  const centerFy = toFy(2760);
  const maxDist = Math.hypot(FOG_W * 0.65, FOG_H * 0.65);
  for (let i = 0; i < 68; i += 1) {
    const cx = (0.04 + rand() * 0.92) * FOG_W;
    const cy = (0.04 + rand() * 0.92) * FOG_H;
    const distRatio = Math.min(1, Math.hypot(cx - centerFx, cy - centerFy) / maxDist);
    if (distRatio < 0.22) continue;
    const fade = Math.max(0.32, 1 - distRatio * 0.68);
    const baseRx = (0.032 + rand() * 0.056) * FOG_W;
    const baseRy = baseRx * (0.38 + rand() * 0.26);
    const rot = (rand() - 0.5) * 0.65;
    for (let p = 0; p < 3; p += 1) {
      const ox = (p - 1) * baseRx * 0.48;
      const oy = (p === 1 ? -baseRy * 0.22 : baseRy * 0.1);
      const rx = baseRx * (p === 1 ? 1.0 : 0.74);
      const ry = baseRy * (p === 1 ? 1.0 : 0.8);
      fctx.save();
      fctx.translate(cx + ox, cy + oy);
      fctx.rotate(rot);
      fctx.scale(1, ry / rx);
      const puff = fctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
      puff.addColorStop(0, `rgba(174, 208, 254, ${(0.24 * fade).toFixed(3)})`);
      puff.addColorStop(0.55, `rgba(114, 152, 218, ${(0.11 * fade).toFixed(3)})`);
      puff.addColorStop(1, 'rgba(114, 152, 218, 0)');
      fctx.fillStyle = puff;
      fctx.beginPath();
      fctx.arc(0, 0, rx, 0, Math.PI * 2);
      fctx.fill();
      fctx.restore();
    }
  }

  // 3. 干净柔和破云：移除脏黄边缘光晕，用宽柔平滑渐变溶出通透星光走廊
  fctx.globalCompositeOperation = 'destination-out';
  const carveSoft = (wx, wy, worldR) => {
    const cx = toFx(wx);
    const cy = toFy(wy);
    const r = worldR * sx;
    const g = fctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
    g.addColorStop(0, 'rgba(0, 0, 0, 1)');
    g.addColorStop(0.35, 'rgba(0, 0, 0, 0.92)');
    g.addColorStop(0.65, 'rgba(0, 0, 0, 0.45)');
    g.addColorStop(0.88, 'rgba(0, 0, 0, 0.12)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(cx, cy, r, 0, Math.PI * 2);
    fctx.fill();
  };

  if (Array.isArray(litSegments) && litSegments.length) {
    litSegments.forEach(seg => {
      const pts = seg.points;
      if (!pts || pts.length < 2) return;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(1, Math.ceil(dist / 50));
        for (let s = 0; s <= steps; s += 1) {
          const t = s / steps;
          carveSoft(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 86);
        }
      }
    });
  }

  schematicStations.forEach(st => {
    if (!checkedSet.has(st.name)) return;
    const visits = (visitCountMap && visitCountMap[st.name]) || 1;
    const baseR = visits >= 10 ? 148 : (visits >= 3 ? 122 : 96);
    carveSoft(st.x, st.y, baseR + (st.lines && st.lines.length > 1 ? 18 : 0));
  });

  fctx.globalCompositeOperation = 'source-over';
  return canvas;
}

function drawFogLayer(ctx, fogCanvas, bounds, alpha = 1) {
  if (!fogCanvas || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    fogCanvas,
    bounds.minX,
    bounds.minY,
    bounds.maxX - bounds.minX,
    bounds.maxY - bounds.minY
  );
  ctx.restore();
}

module.exports = {
  drawNightSkyScreen,
  drawAstrolabeFrame,
  drawMetroLine,
  drawDarkStation,
  drawLitStar,
  drawLitMoon,
  drawUserLocationMarker,
  drawSelectedStationHighlight,
  buildGlobalLabelLayout,
  drawCachedStationLabels,
  drawVisibleStationLabels,
  buildLitSegments,
  drawLitPathSegment,
  buildTerrainCanvas,
  drawTerrainLayer,
  drawTerrainLabels,
  buildFogCanvas,
  drawFogLayer
};
