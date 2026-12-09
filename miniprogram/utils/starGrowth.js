/**
 * 星星养成等级纯函数（按单站造访次数升级）
 * 1 次：Lv.1 暗星
 * 3 次：Lv.2 亮星
 * 10 次：Lv.3 恒星
 */

const STAR_LEVELS = [
  { level: 1, minVisits: 1, name: '暗星', badge: '✦ 暗星', color: '#E8D8A0' },
  { level: 2, minVisits: 3, name: '亮星', badge: '★ 亮星', color: '#FFD966' },
  { level: 3, minVisits: 10, name: '恒星', badge: '✺ 恒星', color: '#FFF0A8' }
];

function getStarTier(visitCount) {
  const visits = typeof visitCount === 'number' && visitCount > 0 ? Math.floor(visitCount) : 0;
  if (visits <= 0) {
    return {
      level: 0,
      visits: 0,
      name: '未点亮',
      badge: '',
      color: '#8892B0',
      nextTarget: 1,
      nextName: '暗星',
      progressText: '前往打卡点亮'
    };
  }
  let current = STAR_LEVELS[0];
  for (let i = STAR_LEVELS.length - 1; i >= 0; i -= 1) {
    if (visits >= STAR_LEVELS[i].minVisits) {
      current = STAR_LEVELS[i];
      break;
    }
  }
  const next = STAR_LEVELS.find(t => t.level === current.level + 1) || null;
  return {
    level: current.level,
    visits,
    name: current.name,
    badge: current.badge,
    color: current.color,
    nextTarget: next ? next.minVisits : null,
    nextName: next ? next.name : '',
    progressText: next
      ? `累计造访 ${visits} 次 · 再来 ${next.minVisits - visits} 天升为${next.name}`
      : `累计造访 ${visits} 次 · 已达最高恒星级`
  };
}

function summarizeStarLevels(records) {
  const summary = { lv1: 0, lv2: 0, lv3: 0, totalVisits: 0 };
  (records || []).forEach(r => {
    const visits = Math.max(
      1,
      typeof r.visitCount === 'number' ? r.visitCount : 1,
      Array.isArray(r.visitDates) ? r.visitDates.length : 0
    );
    summary.totalVisits += visits;
    const tier = getStarTier(visits);
    if (tier.level === 3) summary.lv3 += 1;
    else if (tier.level === 2) summary.lv2 += 1;
    else summary.lv1 += 1;
  });
  return summary;
}

module.exports = {
  STAR_LEVELS,
  getStarTier,
  summarizeStarLevels
};
