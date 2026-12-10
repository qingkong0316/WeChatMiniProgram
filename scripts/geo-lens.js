/**
 * 统一地理配准（10 锚点 Thin-Plate Spline）与市中心平滑径向透镜模块
 * 保证 418 站地铁线网与高清地形图在配准和市中心 1.65x 舒展后依然像素级严丝合缝
 */

const WORLD_BOUNDS = { minX: 0, minY: 0, maxX: 4500, maxY: 6000 };
const LENS_CENTER = { x: 2620, y: 2760 };
const LENS_ALPHA = 0.65;
const LENS_R0 = 560;

// 真实等距投影（严格按上海纬度 cos(31.235°) 保形）
const LNG0 = 121.485;
const LAT0 = 31.235;
const DEG_Y = 2750;
const DEG_X = DEG_Y * Math.cos((LAT0 * Math.PI) / 180);

function geoToTrueWorld(lng, lat) {
  return [
    LENS_CENTER.x + (lng - LNG0) * DEG_X,
    LENS_CENTER.y - (lat - LAT0) * DEG_Y
  ];
}

// 10 处上海地标在原始高清地形图 (uv_grid.png) 上的实测 (u, v) 坐标
const TPS_ANCHORS = [
  { name: '滴水湖', lng: 121.930, lat: 30.896, u: 0.815, v: 0.652 },
  { name: '大治河入海口', lng: 121.860, lat: 31.020, u: 0.805, v: 0.600 },
  { name: '浦东机场海岸', lng: 121.806, lat: 31.151, u: 0.770, v: 0.545 },
  { name: '吴淞口', lng: 121.515, lat: 31.400, u: 0.595, v: 0.398 },
  { name: '外滩弯道', lng: 121.495, lat: 31.240, u: 0.585, v: 0.482 },
  { name: '大治河黄浦江口', lng: 121.460, lat: 31.028, u: 0.565, v: 0.580 },
  { name: '奉贤海岸', lng: 121.500, lat: 30.818, u: 0.600, v: 0.678 },
  { name: '淀山湖', lng: 120.960, lat: 31.115, u: 0.285, v: 0.515 },
  { name: '阳澄湖', lng: 120.785, lat: 31.425, u: 0.215, v: 0.355 },
  { name: '太湖东南岸', lng: 120.520, lat: 31.050, u: 0.145, v: 0.465 }
];

function warpPoint(x, y) {
  const dx = x - LENS_CENTER.x;
  const dy = y - LENS_CENTER.y;
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return [x, y];
  const scale = 1 + LENS_ALPHA * Math.exp(-((r / LENS_R0) ** 2));
  return [LENS_CENTER.x + dx * scale, LENS_CENTER.y + dy * scale];
}

function unwarpPoint(wx, wy) {
  const dx = wx - LENS_CENTER.x;
  const dy = wy - LENS_CENTER.y;
  const rp = Math.hypot(dx, dy);
  if (rp < 1e-6) return [wx, wy];
  let lo = 0;
  let hi = rp;
  for (let i = 0; i < 28; i += 1) {
    const mid = (lo + hi) * 0.5;
    const val = mid * (1 + LENS_ALPHA * Math.exp(-((mid / LENS_R0) ** 2)));
    if (val < rp) lo = mid;
    else hi = mid;
  }
  const r = (lo + hi) * 0.5;
  const ratio = r / rp;
  return [LENS_CENTER.x + dx * ratio, LENS_CENTER.y + dy * ratio];
}

function tpsPhi(r) {
  if (r < 1e-9) return 0;
  return r * r * Math.log(r);
}

function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    const tmp = M[col]; M[col] = M[pivot]; M[pivot] = tmp;
    const div = M[col][col];
    for (let j = col; j <= n; j += 1) M[col][j] /= div;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const f = M[r][col];
      for (let j = col; j <= n; j += 1) M[r][j] -= f * M[col][j];
    }
  }
  return M.map(row => row[n]);
}

function buildTpsMapper(regLambda = 600) {
  const pts = TPS_ANCHORS.map(a => {
    const [x, y] = geoToTrueWorld(a.lng, a.lat);
    return { x, y, u: a.u, v: a.v };
  });
  const n = pts.length;
  const sz = n + 3;
  const K = Array.from({ length: sz }, () => new Array(sz).fill(0));
  const bu = new Array(sz).fill(0);
  const bv = new Array(sz).fill(0);

  for (let i = 0; i < n; i += 1) {
    bu[i] = pts[i].u;
    bv[i] = pts[i].v;
    for (let j = 0; j < n; j += 1) {
      K[i][j] = i === j ? regLambda : tpsPhi(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    }
    K[i][n] = 1; K[i][n + 1] = pts[i].x; K[i][n + 2] = pts[i].y;
    K[n][i] = 1; K[n + 1][i] = pts[i].x; K[n + 2][i] = pts[i].y;
  }

  const wu = solveLinear(K, bu);
  const wv = solveLinear(K, bv);

  return function trueWorldToSrcUV(x, y) {
    let u = wu[n] + wu[n + 1] * x + wu[n + 2] * y;
    let v = wv[n] + wv[n + 1] * x + wv[n + 2] * y;
    for (let i = 0; i < n; i += 1) {
      const phi = tpsPhi(Math.hypot(x - pts[i].x, y - pts[i].y));
      u += wu[i] * phi;
      v += wv[i] * phi;
    }
    return [u, v];
  };
}

const trueWorldToSrcUV = buildTpsMapper(600);

function projectGeoFinal(lng, lat) {
  const [tx, ty] = geoToTrueWorld(lng, lat);
  const [wx, wy] = warpPoint(tx, ty);
  return [Math.round(wx), Math.round(wy)];
}

module.exports = {
  WORLD_BOUNDS,
  LENS_CENTER,
  LENS_ALPHA,
  LENS_R0,
  TPS_ANCHORS,
  geoToTrueWorld,
  warpPoint,
  unwarpPoint,
  trueWorldToSrcUV,
  projectGeoFinal
};
