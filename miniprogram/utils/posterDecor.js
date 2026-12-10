const FONT_SERIF = 'Georgia, "Songti SC", "STSong", "Noto Serif SC", serif';
const FONT_SANS = '-apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
const FONT_MONO = '"Menlo", "Courier New", monospace';

const GRAIN_POINTS = (() => {
  const pts = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 360; i += 1) {
    pts.push({
      x: rand(),
      y: rand(),
      s: rand() > 0.7 ? 1.6 : 1.0,
      light: i % 2 === 0
    });
  }
  return pts;
})();

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fillTrackedText(ctx, text, x, y, tracking = 2, align = 'left') {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return 0;
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let curX = x;
  if (align === 'center') curX = x - totalW / 2;
  else if (align === 'right') curX = x - totalW;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], curX, y);
    curX += widths[i] + tracking;
  }
  ctx.restore();
  return totalW;
}

function drawMicroGrain(ctx, w, h, lightColor, darkColor) {
  ctx.save();
  [true, false].forEach(isLight => {
    ctx.fillStyle = isLight ? lightColor : darkColor;
    ctx.beginPath();
    for (let i = 0; i < GRAIN_POINTS.length; i += 1) {
      const p = GRAIN_POINTS[i];
      if (p.light !== isLight) continue;
      ctx.rect(p.x * w, p.y * h, p.s, p.s);
    }
    ctx.fill();
  });
  ctx.restore();
}

function drawCornerBrackets(ctx, x, y, w, h, len, color, lineWidth = 1.2) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
  ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
  ctx.restore();
}

function drawAstrolabeRings(ctx, cx, cy, outerR, goldRgb = '245, 217, 152') {
  ctx.save();
  ctx.strokeStyle = `rgba(${goldRgb}, 0.16)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(${goldRgb}, 0.1)`;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 14, 0, Math.PI * 2);
  ctx.arc(cx, cy, outerR * 0.68, 0, Math.PI * 2);
  ctx.stroke();

  // 72 精密表盘刻度（每 5° 一刻度，每 30° 加长）
  ctx.strokeStyle = `rgba(${goldRgb}, 0.24)`;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r0 = outerR - (isMajor ? 13 : 6);
    const r1 = outerR;
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
  }
  ctx.stroke();

  // 极细十字赤经赤纬参考线
  ctx.strokeStyle = `rgba(${goldRgb}, 0.08)`;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx - outerR - 22, cy); ctx.lineTo(cx - outerR + 18, cy);
  ctx.moveTo(cx + outerR - 18, cy); ctx.lineTo(cx + outerR + 22, cy);
  ctx.moveTo(cx, cy - outerR - 16); ctx.lineTo(cx, cy - outerR + 18);
  ctx.moveTo(cx, cy + outerR - 18); ctx.lineTo(cx, cy + outerR + 16);
  ctx.stroke();

  ctx.fillStyle = `rgba(${goldRgb}, 0.42)`;
  ctx.font = `10px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - outerR - 24);
  ctx.fillText('S', cx, cy + outerR + 24);
  ctx.fillText('W', cx - outerR - 30, cy);
  ctx.fillText('E', cx + outerR + 30, cy);
  ctx.restore();
}

function drawCompassRose(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.85); ctx.lineTo(r * 0.22, 0); ctx.lineTo(0, r * 0.85); ctx.lineTo(-r * 0.22, 0); ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, 0); ctx.lineTo(r * 0.72, 0);
  ctx.stroke();
  ctx.font = `bold 9px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -r - 5);
  ctx.restore();
}

function drawCircularStamp(ctx, cx, cy, r, opts = {}) {
  const {
    ringText = 'SHANGHAI · CELESTIAL ATLAS · ',
    codeText = 'NO.001',
    color = 'rgba(245, 217, 152, 0.72)',
    subColor = 'rgba(245, 217, 152, 0.36)',
    rotate = -0.14
  } = opts;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotate);

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = subColor;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
  ctx.arc(0, 0, r - 18, 0, Math.PI * 2);
  ctx.stroke();

  // 沿圆周逐字排布外环铭文
  const chars = Array.from(ringText);
  const textR = r - 11;
  const step = (Math.PI * 2) / Math.max(1, chars.length);
  ctx.fillStyle = color;
  ctx.font = `bold 8.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i += 1) {
    const angle = -Math.PI / 2 + i * step;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillText(chars[i], 0, -textR);
    ctx.restore();
  }

  // 中心八芒星与编号
  ctx.fillStyle = color;
  ctx.font = `18px ${FONT_SERIF}`;
  ctx.fillText('✦', 0, -7);
  ctx.font = `bold 12px ${FONT_MONO}`;
  ctx.fillText(codeText, 0, 12);
  ctx.restore();
}

function drawMpCodeMedallion(ctx, cx, cy, r, img, opts = {}) {
  const {
    ringColor = 'rgba(245, 217, 152, 0.72)',
    outerRingColor = 'rgba(245, 217, 152, 0.28)',
    captionColor = 'rgba(245, 217, 152, 0.68)',
    caption = '长按扫码 · 点亮星图',
    bgFill = '#FFFFFF',
    glowColor = ''
  } = opts;

  ctx.save();
  if (glowColor) {
    const glow = ctx.createRadialGradient(cx, cy, r * 0.7, cx, cy, r + 14);
    glow.addColorStop(0, glowColor);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // 外层精雕双细环
  ctx.strokeStyle = outerRingColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.stroke();

  // 纯白高对比度静音区底盘（确保微信长按/扫码 100% 识别）
  ctx.fillStyle = bgFill;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.stroke();

  // 圆形裁切绘制真实小程序码（留 3px 静音白边）
  const innerR = Math.max(8, r - 3);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, cx - innerR, cy - innerR, innerR * 2, innerR * 2);
  ctx.restore();

  if (caption) {
    ctx.fillStyle = captionColor;
    ctx.font = `11px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, cx, cy + r + 18);
  }
  ctx.restore();
}

function drawTicketBarcode(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.fillStyle = color;
  let seed = 9103;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  let cur = x;
  ctx.beginPath();
  while (cur < x + w - 2) {
    const bw = rand() > 0.65 ? 3 : (rand() > 0.35 ? 1.8 : 1);
    const gap = rand() > 0.55 ? 2.4 : 1.4;
    if (cur + bw <= x + w) ctx.rect(cur, y, bw, h);
    cur += bw + gap;
  }
  ctx.fill();
  ctx.restore();
}

function drawMetroSpectrum(ctx, x, y, w, h, segments, emptyColor, labelColor, subColor, touchedCount, completeCount) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, h / 2);
  ctx.clip();
  if (!segments || !segments.length) {
    ctx.fillStyle = emptyColor;
    ctx.fillRect(x, y, w, h);
  } else {
    const total = segments.reduce((acc, s) => acc + s.count, 0) || 1;
    let cx = x;
    segments.forEach((seg, idx) => {
      const sw = idx === segments.length - 1 ? (x + w - cx) : Math.max(6, (seg.count / total) * w);
      ctx.fillStyle = seg.color;
      ctx.fillRect(cx, y, sw + 0.5, h);
      cx += sw;
    });
  }
  ctx.restore();

  ctx.save();
  ctx.font = `15px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  const rowY = y + h + 17;
  if (segments && segments.length) {
    let lx = x;
    const top3 = segments.slice(0, 3);
    top3.forEach(seg => {
      ctx.fillStyle = seg.color;
      ctx.beginPath();
      ctx.arc(lx + 4, rowY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = labelColor;
      ctx.textAlign = 'left';
      const txt = `${seg.label} ${seg.count}站`;
      ctx.fillText(txt, lx + 13, rowY);
      lx += ctx.measureText(txt).width + 26;
    });
  } else {
    ctx.fillStyle = subColor;
    ctx.textAlign = 'left';
    ctx.fillText('点亮第一站后生成专属轨交光谱', x, rowY);
  }
  ctx.fillStyle = subColor;
  ctx.textAlign = 'right';
  ctx.font = `14px ${FONT_MONO}`;
  ctx.fillText(`${touchedCount} LINES · ${completeCount} FULL`, x + w, rowY);
  ctx.restore();
}

function drawStarburstAndCallouts(ctx, state) {
  const { box, scale, ox, oy, starburstStations, calloutStations } = state;
  ctx.save();
  drawRoundedRect(ctx, box.x, box.y, box.w, box.h, state.boxRadius || 0);
  ctx.clip();

  // 1. 光学四芒星芒光针（Top 亮星）
  if (starburstStations && starburstStations.length) {
    for (let i = 0; i < starburstStations.length; i += 1) {
      const item = starburstStations[i];
      const sx = item.x * scale + ox;
      const sy = item.y * scale + oy;
      if (sx < box.x + 8 || sx > box.x + box.w - 8 || sy < box.y + 8 || sy > box.y + box.h - 8) continue;
      const arm = item.major ? 16 : 11;
      const gradH = ctx.createLinearGradient(sx - arm, sy, sx + arm, sy);
      gradH.addColorStop(0, 'rgba(255, 244, 204, 0)');
      gradH.addColorStop(0.5, 'rgba(255, 248, 224, 0.85)');
      gradH.addColorStop(1, 'rgba(255, 244, 204, 0)');
      ctx.strokeStyle = gradH;
      ctx.lineWidth = item.major ? 1.4 : 1;
      ctx.beginPath();
      ctx.moveTo(sx - arm, sy); ctx.lineTo(sx + arm, sy);
      ctx.stroke();

      const gradV = ctx.createLinearGradient(sx, sy - arm, sx, sy + arm);
      gradV.addColorStop(0, 'rgba(255, 244, 204, 0)');
      gradV.addColorStop(0.5, 'rgba(255, 248, 224, 0.85)');
      gradV.addColorStop(1, 'rgba(255, 244, 204, 0)');
      ctx.strokeStyle = gradV;
      ctx.beginPath();
      ctx.moveTo(sx, sy - arm); ctx.lineTo(sx, sy + arm);
      ctx.stroke();
    }
  }

  // 2. 本命站 / 最近点亮站 45° 微地标牵引线（防重叠与防越界）
  if (calloutStations && calloutStations.length) {
    const placed = [];
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    calloutStations.forEach((item, idx) => {
      const sx = item.x * scale + ox;
      const sy = item.y * scale + oy;
      if (sx < box.x + 24 || sx > box.x + box.w - 24 || sy < box.y + 30 || sy > box.y + box.h - 46) return;
      const label = item.label;
      const tw = ctx.measureText(label).width;
      const goRight = sx < box.x + box.w * 0.56;
      const goUp = idx === 0 ? sy > box.y + 84 : sy > box.y + box.h * 0.5;
      const dx = goRight ? 26 : -26;
      const dy = goUp ? -24 : 24;
      const ex = sx + dx;
      const ey = sy + dy;
      const lx = goRight ? ex + 26 : ex - 26;
      const labelLeft = goRight ? lx + 5 : lx - 5 - tw;
      if (labelLeft < box.x + 12 || labelLeft + tw > box.x + box.w - 12) return;
      if (placed.some(p => Math.abs(p.y - ey) < 22 && Math.abs(p.x - (labelLeft + tw / 2)) < (p.w + tw) / 2 + 12)) return;
      placed.push({ x: labelLeft + tw / 2, y: ey, w: tw });

      ctx.strokeStyle = 'rgba(255, 232, 168, 0.68)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(lx, ey);
      ctx.stroke();

      ctx.fillStyle = '#FFE9A8';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = goRight ? 'left' : 'right';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5, 9, 24, 0.88)';
      ctx.strokeText(label, goRight ? lx + 5 : lx - 5, ey);
      ctx.fillStyle = '#FFF5D6';
      ctx.fillText(label, goRight ? lx + 5 : lx - 5, ey);
    });
  }
  ctx.restore();
}

module.exports = {
  FONT_SERIF,
  FONT_SANS,
  FONT_MONO,
  drawRoundedRect,
  fillTrackedText,
  drawMicroGrain,
  drawCornerBrackets,
  drawAstrolabeRings,
  drawCompassRose,
  drawCircularStamp,
  drawMpCodeMedallion,
  drawTicketBarcode,
  drawMetroSpectrum,
  drawStarburstAndCallouts
};
