/**
 * 根据 418 站经纬度与示意图坐标拟合仿射投影，生成上海及周边真实地貌数据
 * 运行: node scripts/build-terrain.js
 */
const fs = require('fs');
const path = require('path');
const { allLines } = require('../miniprogram/data/lines.js');
const { schematicStations } = require('../miniprogram/data/metroSchematic.js');

const WORLD_BOUNDS = { minX: -1200, minY: -2200, maxX: 4200, maxY: 4800 };

function solve3x3(A, b) {
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < 3; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    const tmp = M[col]; M[col] = M[pivot]; M[pivot] = tmp;
    const div = M[col][col];
    for (let j = col; j < 4; j += 1) M[col][j] /= div;
    for (let r = 0; r < 3; r += 1) {
      if (r === col) continue;
      const f = M[r][col];
      for (let j = col; j < 4; j += 1) M[r][j] -= f * M[col][j];
    }
  }
  return [M[0][3], M[1][3], M[2][3]];
}

const OUTER_ANCHOR_NAMES = new Set([
  '宝杨路', '美兰湖', '花桥', '东方绿舟', '上海松江站', '奉贤新城',
  '滴水湖', '浦东1号2号航站楼', '港城路', '安亭', '嘉定北', '沈杜公路',
  '惠南', '朱家角', '富锦路', '曹路', '西岑'
]);

function fitAffineProjection() {
  const geoByName = new Map();
  Object.values(allLines).forEach(list => {
    list.forEach(s => {
      if (!geoByName.has(s.name)) geoByName.set(s.name, s);
    });
  });

  const allPairs = [];
  schematicStations.forEach(st => {
    const geo = geoByName.get(st.name);
    if (geo && typeof geo.longitude === 'number' && typeof geo.latitude === 'number') {
      allPairs.push({ lng: geo.longitude, lat: geo.latitude, x: st.x, y: st.y, name: st.name });
    }
  });
  const fitPairs = allPairs.filter(p => OUTER_ANCHOR_NAMES.has(p.name));
  const pairs = fitPairs.length >= 6 ? fitPairs : allPairs;

  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const bx = [0, 0, 0];
  const by = [0, 0, 0];
  pairs.forEach(p => {
    const v = [p.lng, p.lat, 1];
    for (let i = 0; i < 3; i += 1) {
      bx[i] += v[i] * p.x;
      by[i] += v[i] * p.y;
      for (let j = 0; j < 3; j += 1) A[i][j] += v[i] * v[j];
    }
  });

  const px = solve3x3(A, bx);
  const py = solve3x3(A, by);
  const project = (lng, lat) => [
    Math.round(px[0] * lng + px[1] * lat + px[2]),
    Math.round(py[0] * lng + py[1] * lat + py[2])
  ];

  const errs = pairs.map(p => {
    const [x, y] = project(p.lng, p.lat);
    return Math.hypot(x - p.x, y - p.y);
  }).sort((a, b) => a - b);

  return {
    project,
    count: pairs.length,
    medianErr: Math.round(errs[Math.floor(errs.length / 2)]),
    maxErr: Math.round(errs[errs.length - 1])
  };
}

const GEO_POLYGONS = {
  // 上海 + 苏南 + 浙北主陆域（向西、北、南充分延展，消除竖屏边缘空白）
  mainland: [
    [119.30, 32.85], [120.30, 32.35], [120.82, 31.82], [121.05, 31.70],
    [121.20, 31.58], [121.30, 31.50], [121.39, 31.46], [121.48, 31.41],
    [121.55, 31.38], [121.64, 31.35], [121.74, 31.28], [121.82, 31.18],
    [121.90, 31.06], [121.96, 30.94], [121.95, 30.87], [121.83, 30.84],
    [121.68, 30.82], [121.50, 30.78], [121.34, 30.71], [121.18, 30.63],
    [121.02, 30.54], [120.86, 30.40], [120.68, 30.26], [120.42, 30.18],
    [119.30, 29.50]
  ],
  // 长江北岸（江苏南通 / 海门 / 启东，向上自然延伸至屏幕顶端）
  northBank: [
    [120.20, 33.40], [120.92, 31.98], [121.22, 31.88], [121.50, 31.80],
    [121.76, 31.72], [121.95, 31.68], [122.02, 31.95], [121.95, 32.65],
    [121.70, 33.40]
  ],
  // 杭州湾南岸（浙江慈溪 / 宁波北缘，向下自然延伸至屏幕底端）
  southBay: [
    [120.50, 30.26], [120.95, 30.36], [121.42, 30.44], [121.82, 30.32],
    [122.15, 30.14], [122.55, 29.92], [122.55, 28.80], [119.80, 28.80]
  ],
  // 崇明岛
  chongming: [
    [121.17, 31.73], [121.32, 31.75], [121.52, 31.71], [121.74, 31.62],
    [121.93, 31.50], [121.96, 31.46], [121.83, 31.46], [121.64, 31.53],
    [121.44, 31.60], [121.26, 31.67], [121.16, 31.70]
  ],
  // 长兴岛
  changxing: [
    [121.60, 31.43], [121.70, 31.42], [121.79, 31.38],
    [121.76, 31.34], [121.65, 31.37], [121.58, 31.40]
  ],
  // 横沙岛
  hengsha: [
    [121.81, 31.37], [121.88, 31.36], [121.89, 31.31], [121.82, 31.31]
  ]
};

const GEO_LAKES = {
  // 淀山湖
  dianshan: [
    [120.93, 31.14], [120.97, 31.16], [121.01, 31.13],
    [120.99, 31.08], [120.94, 31.07], [120.91, 31.10]
  ],
  // 太湖东缘
  taihu: [
    [120.22, 31.38], [120.46, 31.36], [120.58, 31.26], [120.62, 31.12],
    [120.54, 31.00], [120.36, 30.96], [120.18, 31.06], [120.15, 31.24]
  ],
  // 阳澄湖
  yangcheng: [
    [120.74, 31.46], [120.82, 31.47], [120.85, 31.41],
    [120.80, 31.38], [120.73, 31.41]
  ]
};

function softCompress([x, y]) {
  const c = (v, lo, hi, k) => {
    if (v < lo) return Math.round(lo - (lo - v) * k);
    if (v > hi) return Math.round(hi + (v - hi) * k);
    return Math.round(v);
  };
  return [c(x, 0, 3000, 0.45), c(y, 115, 2425, 0.42)];
}

function clampPt(pt) {
  const [x, y] = softCompress(pt);
  return [
    Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, x)),
    Math.max(WORLD_BOUNDS.minY, Math.min(WORLD_BOUNDS.maxY, y))
  ];
}

function projectPoly(pts, project) {
  return pts.map(([lng, lat]) => clampPt(project(lng, lat)));
}

function makeCirclePoly(cx, cy, r, steps = 16) {
  const pts = [];
  for (let i = 0; i < steps; i += 1) {
    const a = (Math.PI * 2 * i) / steps;
    pts.push(clampPt([Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]));
  }
  return pts;
}

function run() {
  const fit = fitAffineProjection();
  const byName = new Map(schematicStations.map(s => [s.name, s]));
  const dishuiSt = byName.get('滴水湖') || { x: 2497, y: 2303 };

  const lands = Object.entries(GEO_POLYGONS).map(([id, pts]) => ({
    id,
    points: projectPoly(pts, fit.project)
  }));

  const lakes = [
    ...Object.entries(GEO_LAKES).map(([id, pts]) => ({
      id,
      points: projectPoly(pts, fit.project)
    })),
    { id: 'dishui', points: makeCirclePoly(dishuiSt.x + 36, dishuiSt.y + 8, 34, 16) }
  ];

  // 黄浦江（结合市中心站点坐标微调，穿过浦西与浦东之间、汇入吴淞口）
  const rivers = [
    {
      id: 'huangpu',
      width: 24,
      points: [
        [240, 2120], [540, 2040], [920, 2060], [1260, 2020],
        [1520, 1840], [1680, 1620], [1788, 1420], [1815, 1215],
        [1892, 1075], [2020, 960], [2165, 760], [2255, 450], [2310, 180]
      ]
    },
    {
      id: 'suzhouCreek',
      width: 10,
      points: [
        [120, 1140], [540, 1105], [960, 1088], [1340, 1068],
        [1590, 1118], [1740, 1152], [1822, 1165]
      ]
    },
    {
      id: 'dazhiRiver',
      width: 10,
      points: [[1540, 2180], [1980, 2175], [2440, 2165], [2860, 2150]]
    }
  ];

  // 精准校准高清地形图（864x1152，3:4 比例）在示意图坐标系中的落位
  const TERRAIN_IMAGE_BOUNDS = { minX: -1050, minY: -1580, maxX: 3550, maxY: 4553 };
  const imgW = TERRAIN_IMAGE_BOUNDS.maxX - TERRAIN_IMAGE_BOUNDS.minX;
  const imgH = TERRAIN_IMAGE_BOUNDS.maxY - TERRAIN_IMAGE_BOUNDS.minY;
  const atUv = (u, v) => [
    Math.round(TERRAIN_IMAGE_BOUNDS.minX + imgW * u),
    Math.round(TERRAIN_IMAGE_BOUNDS.minY + imgH * v)
  ];

  const labels = [
    { text: '东 海', kind: 'sea', pos: atUv(0.90, 0.58) },
    { text: '长 江 口', kind: 'sea', pos: atUv(0.84, 0.42) },
    { text: '杭 州 湾', kind: 'sea', pos: atUv(0.61, 0.77) },
    { text: '崇 明 岛', kind: 'island', pos: atUv(0.64, 0.28) },
    { text: '淀 山 湖', kind: 'lake', pos: atUv(0.24, 0.50) },
    { text: '太 湖', kind: 'lake', pos: atUv(0.08, 0.43) },
    { text: '江 苏', kind: 'region', pos: atUv(0.26, 0.19) },
    { text: '浙 江', kind: 'region', pos: atUv(0.20, 0.73) }
  ];

  const outPath = path.join(__dirname, '..', 'miniprogram', 'data', 'shanghaiTerrain.js');
  const content = `// 由 scripts/build-terrain.js 自动生成（仿射拟合 ${fit.count} 站，中位偏差 ${fit.medianErr}px）\n\n`
    + `const WORLD_BOUNDS = ${JSON.stringify(WORLD_BOUNDS)};\n`
    + `const TERRAIN_IMAGE_BOUNDS = ${JSON.stringify(TERRAIN_IMAGE_BOUNDS)};\n`
    + `const TERRAIN_LANDS = ${JSON.stringify(lands)};\n`
    + `const TERRAIN_LAKES = ${JSON.stringify(lakes)};\n`
    + `const TERRAIN_RIVERS = ${JSON.stringify(rivers)};\n`
    + `const TERRAIN_LABELS = ${JSON.stringify(labels)};\n\n`
    + `module.exports = {\n  WORLD_BOUNDS,\n  TERRAIN_IMAGE_BOUNDS,\n  TERRAIN_LANDS,\n  TERRAIN_LAKES,\n  TERRAIN_RIVERS,\n  TERRAIN_LABELS\n};\n`;

  fs.writeFileSync(outPath, content, 'utf8');
  console.log(`TERRAIN BUILD OK: 拟合 ${fit.count} 站，中位偏差 ${fit.medianErr}px，最大偏差 ${fit.maxErr}px`);
  console.log('已生成:', outPath);
}

run();
