const renderer = require('./metroMapRenderer.js');
const stationGraph = require('./stationGraph.js');

const POSTER_WIDTH = 750;
const POSTER_HEIGHT = 1200;

function getExplorerTitle(checkedCount, totalCount) {
  const ratio = totalCount > 0 ? checkedCount / totalCount : 0;
  if (checkedCount === 0) return '星图初启者';
  if (checkedCount < 20) return '都市寻星人';
  if (checkedCount < 80) return '轨交漫游者';
  if (checkedCount < 180) return '魔都星轨猎手';
  if (ratio < 0.85) return '申城夜空织梦人';
  return '上海地铁全星大师';
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function computeSchematicBounds(stations) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  stations.forEach(s => {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  });
  return { minX: minX - 40, minY: minY - 40, maxX: maxX + 40, maxY: maxY + 40 };
}

function drawPosterMap(ctx, box, options) {
  const {
    schematicLines,
    schematicStations,
    checkedSet,
    visitCountMap,
    quizPassedSet,
    litSegments,
    fogCanvas,
    contentBounds
  } = options;
  const bounds = computeSchematicBounds(schematicStations);
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const pad = 28;
  const scale = Math.min((box.w - pad * 2) / bw, (box.h - pad * 2) / bh);
  const ox = box.x + (box.w - bw * scale) / 2 - bounds.minX * scale;
  const oy = box.y + (box.h - bh * scale) / 2 - bounds.minY * scale;

  ctx.save();
  drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 24);
  ctx.fillStyle = 'rgba(8, 12, 34, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 233, 168, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.clip();

  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  schematicLines.forEach(line => {
    renderer.drawMetroLine(ctx, line, { alpha: 0.26, width: 6, emphasized: false, tinted: false });
  });
  schematicStations.forEach(st => {
    if (!checkedSet.has(st.name)) {
      renderer.drawDarkStation(ctx, st, { emphasized: false });
    }
  });

  if (fogCanvas && contentBounds) {
    renderer.drawFogLayer(ctx, fogCanvas, contentBounds, 0.92);
  }

  const litSegs = Array.isArray(litSegments) ? litSegments : renderer.buildLitSegments(schematicStations, checkedSet);
  litSegs.forEach(seg => renderer.drawLitPathSegment(ctx, seg.line, seg.points, 0));

  schematicStations.forEach(st => {
    if (!checkedSet.has(st.name)) return;
    const visits = (visitCountMap && visitCountMap[st.name]) || 1;
    const hasRing = !!(quizPassedSet && quizPassedSet.has(st.name));
    const isTransfer = st.lines && st.lines.length > 1;
    if (isTransfer) {
      renderer.drawLitMoon(ctx, st, 0, { visits, hasRing });
    } else {
      renderer.drawLitStar(ctx, st, 0, { visits, hasRing });
    }
  });

  ctx.restore();
}

function drawStatCard(ctx, x, y, w, h, value, label) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 233, 168, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFE9A8';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(String(value), x + w / 2, y + 48);

  ctx.fillStyle = 'rgba(232, 236, 255, 0.72)';
  ctx.font = '20px sans-serif';
  ctx.fillText(label, x + w / 2, y + 78);
  ctx.restore();
}

function preparePosterState(options) {
  const {
    width = POSTER_WIDTH,
    height = POSTER_HEIGHT,
    records = [],
    allLines,
    schematicLines,
    schematicStations,
    unlockedCount = 0,
    quizPassedCount = 0,
    dateText = '',
    visitCountMap = {},
    quizPassedSet = null,
    litSegments = null,
    terrainCanvas = null,
    fogCanvas = null,
    worldBounds = null,
    fogBounds = null
  } = options;

  const checkedSet = new Set(records.map(r => r.stationName));
  const totalStations = new Set(schematicStations.map(s => s.name)).size;
  const checkedCount = checkedSet.size;
  const pct = totalStations > 0 ? Math.round((checkedCount / totalStations) * 100) : 0;
  const completeLines = stationGraph.countCompleteLines(checkedSet, allLines);
  const title = getExplorerTitle(checkedCount, totalStations);

  const box = { x: 44, y: 158, w: width - 88, h: 660 };
  const bounds = computeSchematicBounds(schematicStations);
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const pad = 28;
  const scale = Math.min((box.w - pad * 2) / bw, (box.h - pad * 2) / bh);
  const ox = box.x + (box.w - bw * scale) / 2 - bounds.minX * scale;
  const oy = box.y + (box.h - bh * scale) / 2 - bounds.minY * scale;

  return {
    width, height, allLines, schematicLines, schematicStations,
    unlockedCount, quizPassedCount, dateText, visitCountMap, quizPassedSet,
    litSegments, terrainCanvas, fogCanvas, worldBounds, fogBounds,
    checkedSet, totalStations, checkedCount, pct, completeLines, title,
    box, scale, ox, oy
  };
}

function drawPosterStep(ctx, step, state) {
  const {
    width, height, schematicLines, schematicStations,
    unlockedCount, quizPassedCount, dateText, visitCountMap, quizPassedSet,
    litSegments, terrainCanvas, fogCanvas, worldBounds, fogBounds,
    checkedSet, totalStations, checkedCount, pct, completeLines, title,
    box, scale, ox, oy
  } = state;

  if (step === 1) {
    renderer.drawNightSkyScreen(ctx, width, height, 0, { dimmed: false });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFF8E7';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('上海地铁 · 我的城市星图', 44, 88);

    ctx.fillStyle = 'rgba(232, 236, 255, 0.68)';
    ctx.font = '22px sans-serif';
    ctx.fillText(dateText || '把走过的每一座地铁站，点亮成夜空里的星', 44, 126);

    ctx.font = 'bold 22px sans-serif';
    const badgeText = `✦ ${title}`;
    const bw = ctx.measureText(badgeText).width + 36;
    drawRoundedRect(ctx, width - 44 - bw, 56, bw, 46, 23);
    ctx.fillStyle = 'rgba(255, 233, 168, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFE9A8';
    ctx.fillText(badgeText, width - 44 - bw / 2, 87);
    ctx.restore();
    return;
  }

  if (step === 2) {
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 24);
    ctx.fillStyle = 'rgba(8, 12, 34, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    if (terrainCanvas && worldBounds) {
      renderer.drawTerrainLayer(ctx, terrainCanvas, worldBounds);
    }

    schematicLines.forEach(line => {
      renderer.drawMetroLine(ctx, line, { alpha: 0.26, width: 6, emphasized: false, tinted: false });
    });
    schematicStations.forEach(st => {
      if (!checkedSet.has(st.name)) {
        renderer.drawDarkStation(ctx, st, { emphasized: false });
      }
    });
    if (fogCanvas && (fogBounds || worldBounds)) {
      renderer.drawFogLayer(ctx, fogCanvas, fogBounds || worldBounds, 0.92);
    }
    ctx.restore();
    return;
  }

  if (step === 3) {
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 24);
    ctx.clip();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    const litSegs = Array.isArray(litSegments) ? litSegments : renderer.buildLitSegments(schematicStations, checkedSet);
    litSegs.forEach(seg => renderer.drawLitPathSegment(ctx, seg.line, seg.points, 0));
    schematicStations.forEach(st => {
      if (!checkedSet.has(st.name)) return;
      const visits = (visitCountMap && visitCountMap[st.name]) || 1;
      const hasRing = !!(quizPassedSet && quizPassedSet.has(st.name));
      const isTransfer = st.lines && st.lines.length > 1;
      if (isTransfer) renderer.drawLitMoon(ctx, st, 0, { visits, hasRing });
      else renderer.drawLitStar(ctx, st, 0, { visits, hasRing });
    });
    ctx.restore();

    const gap = 16;
    const cardW = (width - 88 - gap * 3) / 4;
    const cardY = 846;
    drawStatCard(ctx, 44, cardY, cardW, 102, `${checkedCount}/${totalStations}`, `已点亮 ${pct}%`);
    drawStatCard(ctx, 44 + (cardW + gap), cardY, cardW, 102, `${completeLines}条`, '征服线路');
    drawStatCard(ctx, 44 + (cardW + gap) * 2, cardY, cardW, 102, `${unlockedCount}`, '成就解锁');
    drawStatCard(ctx, 44 + (cardW + gap) * 3, cardY, cardW, 102, `${quizPassedCount}`, '星环问答');

    ctx.save();
    drawRoundedRect(ctx, 44, 980, width - 88, 172, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFF8E7';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('上海地铁打卡 · 星图', 74, 1044);
    ctx.fillStyle = 'rgba(232, 236, 255, 0.72)';
    ctx.font = '22px sans-serif';
    ctx.fillText('把走过的每一座地铁站，', 74, 1086);
    ctx.fillText('点亮成夜空里的一颗星。', 74, 1118);

    const qrSize = 112;
    const qrX = width - 44 - 28 - qrSize;
    const qrY = 1010;
    drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 16);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFE9A8';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('✦', qrX + qrSize / 2, qrY + 52);
    ctx.fillStyle = 'rgba(232, 236, 255, 0.65)';
    ctx.font = '18px sans-serif';
    ctx.fillText('星图纪念', qrX + qrSize / 2, qrY + 84);
    ctx.restore();
  }
}

function drawSharePoster(ctx, options) {
  const state = preparePosterState(options);
  drawPosterStep(ctx, 1, state);
  drawPosterStep(ctx, 2, state);
  drawPosterStep(ctx, 3, state);
}

module.exports = {
  POSTER_WIDTH,
  POSTER_HEIGHT,
  getExplorerTitle,
  preparePosterState,
  drawPosterStep,
  drawSharePoster
};
