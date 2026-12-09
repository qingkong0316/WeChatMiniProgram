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
    grad.addColorStop(0, '#040611');
    grad.addColorStop(0.55, '#080c20');
    grad.addColorStop(1, '#0a0f22');
  } else {
    grad.addColorStop(0, '#050816');
    grad.addColorStop(0.55, '#0b1028');
    grad.addColorStop(1, '#0e142e');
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
  { dx: 0, dy: -12, align: 'center' },
  { dx: 0, dy: 18, align: 'center' },
  { dx: 11, dy: 4, align: 'left' },
  { dx: -11, dy: 4, align: 'right' }
];

function drawVisibleStationLabels(ctx, stations, options = {}) {
  if (!stations || !stations.length) return;
  const {
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    canvasW = 375,
    canvasH = 600,
    checkedSet = null,
    selectedName = '',
    fontSize = 11,
    maxLabels = 16
  } = options;

  const visible = [];
  stations.forEach(st => {
    const sx = st.x * scale + offsetX;
    const sy = st.y * scale + offsetY;
    if (sx < 24 || sx > canvasW - 24 || sy < 120 || sy > canvasH - 68) return;
    let priority = (st.lines ? st.lines.length : 1) * 10;
    if (st.name === selectedName) priority += 1000;
    if (checkedSet && checkedSet.has(st.name)) priority += 15;
    visible.push({ st, sx, sy, priority });
  });
  if (!visible.length) return;

  visible.sort((a, b) => b.priority - a.priority);

  ctx.save();
  ctx.font = `600 ${fontSize}px sans-serif`;
  ctx.textBaseline = 'middle';
  const placed = [];
  const labelH = fontSize + 4;
  const gapX = 16;
  const gapY = 12;

  for (let idx = 0; idx < visible.length; idx += 1) {
    if (placed.length >= maxLabels) break;
    const { st, sx, sy } = visible[idx];
    const w = ctx.measureText(st.name).width;
    let chosen = null;
    for (let i = 0; i < SCREEN_LABEL_OFFSETS.length; i += 1) {
      const off = SCREEN_LABEL_OFFSETS[i];
      const lx = sx + off.dx;
      const ly = sy + off.dy;
      let left = lx - w / 2;
      if (off.align === 'left') left = lx;
      else if (off.align === 'right') left = lx - w;
      const box = {
        left: left - gapX,
        right: left + w + gapX,
        top: ly - labelH / 2 - gapY,
        bottom: ly + labelH / 2 + gapY
      };
      if (!placed.some(p => boxesOverlap(box, p))) {
        chosen = { off, lx, ly, box };
        break;
      }
    }
    if (!chosen) continue;
    placed.push(chosen.box);

    const isSelected = st.name === selectedName;
    const isLit = checkedSet && checkedSet.has(st.name);
    ctx.textAlign = chosen.off.align;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(5, 8, 22, 0.92)';
    ctx.strokeText(st.name, chosen.lx, chosen.ly);
    ctx.fillStyle = isSelected ? '#FFE9A8' : (isLit ? '#FFF8E0' : 'rgba(220, 228, 248, 0.86)');
    ctx.fillText(st.name, chosen.lx, chosen.ly);
  }

  ctx.restore();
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

function drawRiverSilhouette(ctx) {
  // 黄浦江与长江口极简水系暗纹（贴合上海真实地理方位，填补东侧与南侧空白）
  const huangpu = [
    [1380, 2430], [1560, 2120], [1690, 1820], [1760, 1520],
    [1790, 1280], [1860, 1110], [1980, 960], [2120, 720], [2240, 380], [2340, 100]
  ];
  const yangtze = [
    [1200, 50], [1780, 120], [2340, 260], [2780, 480], [3060, 680]
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 柔和深海蓝水带
  ctx.strokeStyle = '#3A78B8';
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 54;
  strokePolyline(ctx, huangpu);
  ctx.lineWidth = 110;
  strokePolyline(ctx, yangtze);

  // 极细星图岸线流光
  ctx.strokeStyle = '#78B4E8';
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 2.2;
  strokePolyline(ctx, huangpu);
  strokePolyline(ctx, yangtze);
  ctx.restore();
}

function drawAstrolabeFrame(ctx, bounds, anchor) {
  if (!bounds) return;
  const { minX, minY, maxX, maxY } = bounds;
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  // 1. 外框与内细框
  ctx.strokeStyle = '#FFE9A8';
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(minX, minY, w, h);

  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(minX + 18, minY + 18, w - 36, h - 36);

  // 2. 四角 L 型天文刻度准星
  const corner = 46;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(minX, minY + corner); ctx.lineTo(minX, minY); ctx.lineTo(minX + corner, minY);
  ctx.moveTo(maxX - corner, minY); ctx.lineTo(maxX, minY); ctx.lineTo(maxX, minY + corner);
  ctx.moveTo(minX, maxY - corner); ctx.lineTo(minX, maxY); ctx.lineTo(minX + corner, maxY);
  ctx.moveTo(maxX - corner, maxY); ctx.lineTo(maxX, maxY); ctx.lineTo(maxX, maxY - corner);
  ctx.stroke();

  // 3. 剪裁框内绘制水系暗纹、同心星轨、天文刻度、放射经线与四角星座
  ctx.save();
  ctx.beginPath();
  ctx.rect(minX + 18, minY + 18, w - 36, h - 36);
  ctx.clip();

  drawRiverSilhouette(ctx);

  const cx = anchor ? anchor.x : (minX + w / 2);
  const cy = anchor ? anchor.y : (minY + h / 2);

  // 8 向极淡星象经线
  ctx.strokeStyle = '#9EB4DC';
  ctx.globalAlpha = 0.055;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i += 1) {
    const rad = (Math.PI * i) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * 160, cy + Math.sin(rad) * 160);
    ctx.lineTo(cx + Math.cos(rad) * 1850, cy + Math.sin(rad) * 1850);
    ctx.stroke();
  }

  // 同心星轨弧 + 刻度齿
  ctx.setLineDash([12, 16]);
  ctx.strokeStyle = '#B8C8EC';
  ctx.globalAlpha = 0.09;
  ctx.lineWidth = 1.6;
  [480, 960, 1440].forEach(r => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#FFE9A8';
  ctx.lineWidth = 1.5;
  for (let deg = 0; deg < 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const len = deg % 30 === 0 ? 18 : 9;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * 960, cy + Math.sin(rad) * 960);
    ctx.lineTo(cx + Math.cos(rad) * (960 + len), cy + Math.sin(rad) * (960 + len));
    ctx.stroke();
  }

  // 四角主题星座图案填充空白角落
  drawCornerConstellation(ctx, [[160, 320], [260, 260], [380, 330], [450, 440], [560, 470], [520, 580], [410, 540]], { x: 340, y: 420, r: 260 });
  drawCornerConstellation(ctx, [[180, 1980], [290, 2060], [240, 2190], [390, 2240], [480, 2130]], { x: 320, y: 2120, r: 240 });
  drawCornerConstellation(ctx, [[2620, 260], [2760, 320], [2860, 440], [2740, 560], [2600, 480], [2760, 320]], { x: 2740, y: 420, r: 250 });
  drawCornerConstellation(ctx, [[2680, 1820], [2810, 1740], [2900, 1880], [2840, 2040], [2690, 2110]], { x: 2780, y: 1940, r: 240 });

  ctx.restore();

  // 4. 右上角极简指北针 N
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

module.exports = {
  drawNightSkyScreen,
  drawAstrolabeFrame,
  drawMetroLine,
  drawDarkStation,
  drawLitStar,
  drawLitMoon,
  drawUserLocationMarker,
  drawSelectedStationHighlight,
  drawVisibleStationLabels,
  buildLitSegments,
  drawLitPathSegment
};
