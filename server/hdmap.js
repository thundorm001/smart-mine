// 高精度地图与实时坐标适配层：矿区工程坐标（x/y）↔ CGCS2000 经纬度，车辆沿高精路线更新位姿。
// 生产环境替换本模块的坐标原点、路线几何和定位来源即可，不改变实体契约。

export const hdMapMeta = {
  id: 'HPM-GD-001',
  name: '粤北砂石骨料露天矿高精度作业地图',
  version: '2026.12.07',
  datum: 'CGCS2000',
  epsg: 4490,
  origin: { x: 0, y: 0, lat: 24.16842, lng: 112.92735, altitudeM: 96 },
  accuracyTargetM: 0.1,
  source: 'RTK+IMU+轮速计融合',
  updatedAt: '2026-12-07T08:00:00+08:00'
};

export const MOBILE_EQUIPMENT_TYPES = ['TRUCK', 'DRILL', 'EXCAVATOR', 'DOZER', 'UAV', 'LOADER'];

const TYPE_OPERATION = {
  TRUCK: { operationId: 'OP4', operationName: '运输作业' },
  DRILL: { operationId: 'OP1', operationName: '穿孔作业' },
  EXCAVATOR: { operationId: 'OP3', operationName: '铲装作业' },
  DOZER: { operationId: 'OP6', operationName: '排土作业' },
  UAV: { operationId: 'OP2', operationName: '爆破作业' },
  LOADER: { operationId: 'OP5', operationName: '破碎作业' }
};

export const hdMapRoutes = [
  { id: 'HR-01', name: '西部采区→破碎站运输线', operationId: 'OP4', lane: '主运输车道-01', speedLimit: 30, points: [[180, 560], [300, 490], [430, 410], [560, 330], [640, 250]] },
  { id: 'HR-02', name: '东部采区→北排土场运输线', operationId: 'OP4', lane: '主运输车道-02', speedLimit: 28, points: [[620, 210], [700, 300], [780, 390], [830, 490]] },
  { id: 'HR-03', name: '破碎站→成品堆场运输线', operationId: 'OP4', lane: '主运输车道-03', speedLimit: 25, points: [[180, 560], [120, 460], [150, 350], [230, 280]] },
  { id: 'HM-DRILL-01', name: '台阶穿孔作业面', operationId: 'OP1', lane: '钻机作业边界-01', speedLimit: 3, points: [[220, 180], [320, 190], [370, 240], [260, 250], [220, 180]] },
  { id: 'HM-LOAD-01', name: '采装作业面', operationId: 'OP3', lane: '电铲作业边界-01', speedLimit: 2, points: [[470, 280], [560, 250], [620, 310], [540, 350], [470, 280]] },
  { id: 'HM-DUMP-01', name: '排土作业面', operationId: 'OP6', lane: '排土边界-01', speedLimit: 4, points: [[700, 430], [820, 440], [850, 520], [730, 540], [700, 430]] },
  { id: 'HM-UAV-01', name: '无人机巡检航线', operationId: 'OP2', lane: '巡检航线-01', speedLimit: 60, points: [[90, 110], [300, 120], [610, 150], [860, 120]] }
];

export const hdMapGeofences = [
  { id: 'GF-01', name: '北排土场禁入区', level: 'red', points: [[690, 400], [830, 400], [850, 560], [680, 560]] },
  { id: 'GF-02', name: '西部边坡禁入区', level: 'orange', points: [[170, 140], [390, 140], [390, 250], [170, 250]] },
  { id: 'GF-03', name: '破碎站限速区', level: 'yellow', points: [[120, 500], [260, 500], [280, 600], [110, 600]] }
];

const round = (v, n = 6) => Number(v.toFixed(n));
const routeById = (id) => hdMapRoutes.find((r) => r.id === id) || hdMapRoutes[0];

export function toGeo(x, y, altitudeM = 0) {
  const lat = hdMapMeta.origin.lat - y / 111320;
  const lng = hdMapMeta.origin.lng + x / (111320 * Math.cos(lat * Math.PI / 180));
  return { lat: round(lat, 7), lng: round(lng, 7), alt: round(hdMapMeta.origin.altitudeM + altitudeM, 2) };
}

export function pointOnRoute(route, progress) {
  const pts = route.points;
  const segments = pts.length - 1;
  const p = ((progress % 1) + 1) % 1;
  const scaled = p * segments;
  const i = Math.min(segments - 1, Math.floor(scaled));
  const k = scaled - i;
  const a = pts[i], b = pts[i + 1];
  const x = a[0] + (b[0] - a[0]) * k;
  const y = a[1] + (b[1] - a[1]) * k;
  const heading = (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI + 360) % 360;
  return { x: round(x, 2), y: round(y, 2), heading: round(heading, 1) };
}

function routeFor(type, index, routeLabel) {
  if (type === 'TRUCK') {
    if (routeLabel?.includes('排土')) return 'HR-02';
    if (routeLabel?.includes('成品')) return 'HR-03';
    if (routeLabel?.includes('破碎')) return 'HR-01';
    return ['HR-01', 'HR-02', 'HR-03'][index % 3];
  }
  if (type === 'DRILL') return 'HM-DRILL-01';
  if (type === 'EXCAVATOR' || type === 'LOADER') return 'HM-LOAD-01';
  if (type === 'DOZER') return 'HM-DUMP-01';
  if (type === 'UAV') return 'HM-UAV-01';
  return 'HR-01';
}

function geofenceFor(routeId) {
  if (routeId === 'HR-02' || routeId === 'HM-DUMP-01') return 'GF-01';
  if (routeId === 'HM-DRILL-01' || routeId === 'HM-UAV-01') return 'GF-02';
  if (routeId === 'HR-01' || routeId === 'HR-03') return 'GF-03';
  return 'GF-03';
}

export function createHdMapProfile(type, id, index = 0, routeLabel = '') {
  const op = TYPE_OPERATION[type] || TYPE_OPERATION.TRUCK;
  const routeId = routeFor(type, index, routeLabel);
  const route = routeById(routeId);
  const progress = (index * 0.137) % 1;
  const pos = pointOnRoute(route, progress);
  const geo = toGeo(pos.x, pos.y);
  return {
    operationId: op.operationId,
    operationName: op.operationName,
    heading: pos.heading,
    routeProgress: round(progress, 4),
    hdMap: {
      mapId: hdMapMeta.id,
      mapVersion: hdMapMeta.version,
      routeId,
      routeName: route.name,
      lane: route.lane,
      speedLimit: route.speedLimit,
      geofenceId: geofenceFor(routeId),
      coverage: 'covered',
      accuracyTargetM: hdMapMeta.accuracyTargetM
    },
    geo: {
      ...geo,
      heading: pos.heading,
      accuracyM: 0.06,
      rtkStatus: 'RTK_FIX',
      satellites: 18 + (index % 7),
      hdop: 0.7,
      source: hdMapMeta.source,
      updatedAt: Date.now()
    }
  };
}

export function advanceHdMapUnit(unit, tick = 1, running = true) {
  const routeId = unit.hdMap?.routeId || 'HR-01';
  const route = routeById(routeId);
  const speed = running ? Number(unit.speed || route.speedLimit || 10) : 0;
  const delta = running ? Math.min(0.08, (speed / 60) * 0.00035 + 0.0016) : 0;
  const progress = ((unit.hdMap?.routeProgress || 0) + delta) % 1;
  const pos = pointOnRoute(route, progress);
  const geo = toGeo(pos.x, pos.y);
  const occasionalFloat = tick % 17 === 0;
  unit.x = pos.x;
  unit.y = pos.y;
  unit.heading = pos.heading;
  unit.hdMap = { ...unit.hdMap, routeProgress: round(progress, 4), coverage: 'covered' };
  unit.geo = {
    ...geo,
    heading: pos.heading,
    accuracyM: occasionalFloat ? 0.14 : 0.06,
    rtkStatus: occasionalFloat ? 'RTK_FLOAT' : 'RTK_FIX',
    satellites: 18 + (tick % 7),
    hdop: occasionalFloat ? 1.2 : 0.7,
    source: hdMapMeta.source,
    updatedAt: Date.now()
  };
  return unit;
}

export function hdMapSummary(units = []) {
  const covered = units.filter((u) => u.hdMap?.coverage === 'covered' && u.geo?.lat && u.geo?.lng);
  const maxAge = covered.reduce((max, u) => Math.max(max, Date.now() - (u.geo?.updatedAt || 0)), 0);
  return {
    mapId: hdMapMeta.id,
    mapVersion: hdMapMeta.version,
    datum: hdMapMeta.datum,
    routes: hdMapRoutes.length,
    geofences: hdMapGeofences.length,
    units: units.length,
    covered: covered.length,
    coverageRate: units.length ? Number((covered.length / units.length * 100).toFixed(1)) : 0,
    rtkFix: covered.filter((u) => u.geo.rtkStatus === 'RTK_FIX').length,
    averageAccuracyM: covered.length ? Number((covered.reduce((a, u) => a + Number(u.geo.accuracyM || 0), 0) / covered.length).toFixed(3)) : 0,
    maxCoordinateAgeMs: maxAge,
    source: hdMapMeta.source
  };
}
