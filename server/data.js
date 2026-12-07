// 智慧矿山领域模型与仿真数据源。
// 生产接入时，用网关适配器替换 tick() 中的仿真更新即可，实体契约保持不变。
import { assessCompliance } from './complianceRules.js';
import {
  MOBILE_EQUIPMENT_TYPES, hdMapMeta, hdMapRoutes, hdMapGeofences,
  createHdMapProfile, advanceHdMapUnit, hdMapSummary
} from './hdmap.js';
import {
  productionLine, processStages, products, qualityBatches, blendPlans, oeRecords, dispatchOrders,
  energyMeters, energy, carbon, water, dustNoise, waste, reclamation, greenScore,
  energyCarbon, greenMetrics, equipmentHealth, initEquipmentHealth,
  maintenanceOrders, smartDecisions, tickProduction, productionSummary,
  evaluateGreenTriggers, applyEnvironmentalLinkage, clearGreenLinkage, clearProductionDerate,
  greenLinkageTest, updateGreenAccounting
} from './production.js';

let seed = 20260512;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const range = (a, b) => a + rnd() * (b - a);
const round = (v, n = 2) => Number(v.toFixed(n));
const now = () => Date.now();

export const mine = {
  id: 'M-GD-001',
  name: '粤北超大型砂石骨料露天矿',
  location: '广东省清远市',
  category: 'Ⅰ类 / 引领示范（大型及以上露天矿山）',
  mineral: '建筑石料用花岗岩（砂石骨料）',
  miningMethod: '大规模台阶式开采',
  pitType: '凹陷露天矿',
  designCapacity: 3000,
  serviceLife: 28,
  maxSlopeHeight: 186,
  benchCount: 12,
  annualPlan: 2680,
  laborBaseline: 486,
  currentOnSite: 243,
  reductionTarget: 0.5,
  digitalTwin: true,
  acceptanceBasis: '粤应急〔2026〕41号 / 矿安综〔2025〕20号',
  updatedAt: now()
};

export const zones = [
  { id: 'Z1', name: '西部采区', type: 'mining', center: [280, 240], radius: 130, risk: 'orange' },
  { id: 'Z2', name: '东部采区', type: 'mining', center: [620, 210], radius: 120, risk: 'yellow' },
  { id: 'Z3', name: '南部采区', type: 'mining', center: [450, 470], radius: 110, risk: 'yellow' },
  { id: 'Z4', name: '北排土场', type: 'dump', center: [760, 480], radius: 100, risk: 'red' },
  { id: 'Z5', name: '破碎加工区', type: 'plant', center: [180, 560], radius: 80, risk: 'yellow' },
  { id: 'Z6', name: '办公生活区', type: 'office', center: [90, 120], radius: 60, risk: 'blue' }
];

const sensorTypes = [
  { type: 'GNSS', unit: 'mm', base: 8, warn: 25, limit: 40, label: '边坡GNSS位移' },
  { type: 'SLOPE_RADAR', unit: 'mm/h', base: 1.2, warn: 3, limit: 5, label: '边坡雷达变形速率' },
  { type: 'CRACKMETER', unit: 'mm', base: 2, warn: 10, limit: 18, label: '裂缝计' },
  { type: 'RAINFALL', unit: 'mm/h', base: 1.5, warn: 15, limit: 30, label: '雨量计' },
  { type: 'DUST', unit: 'mg/m³', base: 3.2, warn: 8, limit: 10, label: '粉尘浓度' },
  { type: 'NOISE', unit: 'dB', base: 62, warn: 75, limit: 85, label: '噪声' },
  { type: 'WIND', unit: 'm/s', base: 3.4, warn: 10, limit: 15, label: '风速' },
  { type: 'HYDRO', unit: 'm', base: 4.2, warn: 8, limit: 10, label: '地下水水位' },
  { type: 'AI_CAMERA', unit: '事件/h', base: 0.4, warn: 3, limit: 6, label: 'AI视频识别' }
];

export const sensors = [];
let sid = 1;
for (const zone of zones) {
  for (const def of sensorTypes) {
    const count = def.type === 'AI_CAMERA' ? 4 : def.type === 'GNSS' ? 5 : 2;
    for (let i = 0; i < count; i++) {
      const value = round(range(def.base * 0.6, def.base * 1.4), def.unit === 'dB' ? 0 : 2);
      sensors.push({
        id: `S-${String(sid++).padStart(4, '0')}`,
        type: def.type,
        label: def.label,
        zoneId: zone.id,
        zoneName: zone.name,
        x: round(zone.center[0] + range(-zone.radius * 0.7, zone.radius * 0.7), 1),
        y: round(zone.center[1] + range(-zone.radius * 0.7, zone.radius * 0.7), 1),
        value,
        unit: def.unit,
        warn: def.warn,
        limit: def.limit,
        status: value >= def.limit ? 'alarm' : value >= def.warn ? 'warn' : 'normal',
        updatedAt: now()
      });
    }
  }
}

const equipmentDefs = [
  { type: 'DRILL', label: '智能潜孔钻机', count: 8, autoLevel: 'L4 无人驾驶/远程遥控' },
  { type: 'EXCAVATOR', label: '遥控电铲挖掘机', count: 14, autoLevel: 'L3 远程遥控' },
  { type: 'TRUCK', label: '纯电无人驾驶矿卡', count: 46, autoLevel: 'L4 无人驾驶' },
  { type: 'CRUSHER', label: '智能破碎站', count: 3, autoLevel: 'L4 无人值守' },
  { type: 'BELT', label: '智能皮带输送机', count: 6, autoLevel: 'L3 自动调速' },
  { type: 'DOZER', label: '自动排土推土机', count: 8, autoLevel: 'L3 远程遥控' },
  { type: 'UAV', label: '巡检无人机', count: 4, autoLevel: 'L4 自主巡检' },
  { type: 'SCREEN', label: '智能振动筛', count: 8, autoLevel: 'L4 自动调节' },
  { type: 'VSI', label: '立轴制砂机', count: 6, autoLevel: 'L4 智能控制' },
  { type: 'WASHER', label: '洗砂脱水一体机', count: 4, autoLevel: 'L4 无人值守' },
  { type: 'LOADER', label: '自动装车楼', count: 2, autoLevel: 'L4 自动装车' },
  { type: 'CONE', label: '液压圆锥破', count: 6, autoLevel: 'L4 排料口自适应' },
  { type: 'VIB_SCREEN', label: '多层振动筛', count: 10, autoLevel: 'L4 堵筛识别' },
  { type: 'SHAPER', label: '骨料整形机', count: 4, autoLevel: 'L4 粒型优化' },
  { type: 'DEWATER', label: '高频脱水筛', count: 6, autoLevel: 'L3 含水率控制' },
  { type: 'FINE_REC', label: '细砂回收装置', count: 4, autoLevel: 'L4 尾水回收' },
  { type: 'LOAD_BAY', label: '无人定量装车楼', count: 4, autoLevel: 'L4 自动装车' }
];
export const equipment = [];
let eid = 1;
for (const def of equipmentDefs) {
  for (let i = 0; i < def.count; i++) {
    const zone = pick(zones);
    const status = rnd() > 0.16 ? 'running' : pick(['standby', 'maintenance']);
    equipment.push({
      id: `E-${String(eid++).padStart(4, '0')}`,
      type: def.type,
      name: `${def.label}-${String(i + 1).padStart(2, '0')}`,
      autoLevel: def.autoLevel,
      zoneId: zone.id,
      zoneName: zone.name,
      x: round(zone.center[0] + range(-50, 50), 1),
      y: round(zone.center[1] + range(-50, 50), 1),
      status,
      health: Math.round(range(72, 99)),
      load: status === 'running' ? Math.round(range(45, 95)) : 0,
      hours: Math.round(range(120, 9800)),
      updatedAt: now()
    });
  }
}
export const vehicles = equipment.filter((e) => e.type === 'TRUCK').map((e, i) => ({
  ...e,
  plate: `粤R·矿${String(i + 1).padStart(3, '0')}`,
  speed: e.status === 'running' ? round(range(8, 32), 1) : 0,
  route: pick(['采区→破碎站', '采区→排土场', '破碎站→成品堆场']),
  driverless: true
}));

const mobileTypes = new Set(MOBILE_EQUIPMENT_TYPES);
let mobileIndex = 0;
for (const e of equipment) {
  if (mobileTypes.has(e.type)) Object.assign(e, createHdMapProfile(e.type, e.id, mobileIndex++, e.route));
}
export const mobileUnits = equipment.filter((e) => mobileTypes.has(e.type));
const vehicleByEquipment = new Map(vehicles.map((v) => [v.id, v]));
for (const u of mobileUnits) {
  const v = vehicleByEquipment.get(u.id);
  if (v) {
    u.plate = v.plate;
    v.operationId = u.operationId;
    v.operationName = u.operationName;
    v.heading = u.heading;
    v.routeProgress = u.hdMap.routeProgress;
    v.hdMap = { ...u.hdMap };
    v.geo = { ...u.geo };
    v.route = u.hdMap.routeName;
  }
}
initEquipmentHealth(equipment);

const roles = ['边坡巡检', '爆破作业', '设备维修', '调度指挥', '安全监察', '绿色的秩序员'];
export const personnel = Array.from({ length: 120 }, (_, i) => {
  const zone = pick(zones);
  return {
    id: `P-${String(i + 1).padStart(4, '0')}`,
    name: `员工${String(i + 1).padStart(3, '0')}`,
    role: roles[i % roles.length],
    zoneId: zone.id,
    zoneName: zone.name,
    x: round(zone.center[0] + range(-70, 70), 1),
    y: round(zone.center[1] + range(-70, 70), 1),
    helmet: rnd() > 0.03,
    inFence: rnd() > 0.08
  };
});

export const fences = [
  { id: 'F1', name: '北排土场危险区', zoneId: 'Z4', points: [[690, 400], [830, 400], [850, 560], [680, 560]], level: 'red' },
  { id: 'F2', name: '西部采区边坡禁入区', zoneId: 'Z1', points: [[170, 140], [390, 140], [390, 250], [170, 250]], level: 'orange' }
];

export const risks = [
  { id: 'R1', name: '高陡边坡失稳', level: 'red', zone: '西部采区/北排土场', measure: '边坡雷达+GNSS+裂缝计立体监测，稳定性系数<1.15自动预警', status: 'controlled' },
  { id: 'R2', name: '排土场滑坡', level: 'orange', zone: '北排土场', measure: '位移监测+无人机巡检+雨量联动', status: 'controlled' },
  { id: 'R3', name: '爆破飞石与振动', level: 'orange', zone: '各采区', measure: '远程起爆、振动监测、警戒区电子围栏', status: 'controlled' },
  { id: 'R4', name: '运输车辆碰撞', level: 'yellow', zone: '运输主干道', measure: '无人驾驶矿卡编队、V2X防碰撞、限速管控', status: 'controlled' },
  { id: 'R5', name: '粉尘与噪声职业危害', level: 'yellow', zone: '破碎加工区', measure: '在线监测+喷雾抑尘联动+无人值守', status: 'controlled' },
  { id: 'R6', name: '汛期水文风险', level: 'yellow', zone: '采场底部', measure: '雨量/水位监测+排水泵房无人值守', status: 'controlled' }
];

export const hazards = [
  { id: 'H-001', title: '西部采区+286m台阶局部裂缝扩展', level: '重大', zone: '西部采区', owner: '张工', foundAt: '2026-12-05 09:12', status: '整改中', due: '2026-12-10' },
  { id: 'H-002', title: '破碎站2号皮带跑偏保护灵敏度不足', level: '一般', zone: '破碎加工区', owner: '李工', foundAt: '2026-12-06 14:30', status: '已整改', due: '2026-12-07' },
  { id: 'H-003', title: '北排土场截排水沟局部淤堵', level: '一般', zone: '北排土场', owner: '陈工', foundAt: '2026-12-06 16:05', status: '待整改', due: '2026-12-12' }
];

export const emergencyPlans = [
  { id: 'EP-01', name: '边坡坍塌事故专项应急预案', level: 'Ⅰ级', updated: '2026-09-18', drill: '2026-11-20' },
  { id: 'EP-02', name: '排土场滑坡专项应急预案', level: 'Ⅱ级', updated: '2026-09-18', drill: '2026-10-15' },
  { id: 'EP-03', name: '爆破事故专项应急预案', level: 'Ⅱ级', updated: '2026-08-02', drill: '2026-10-28' },
  { id: 'EP-04', name: '汛期暴雨内涝现场处置方案', level: 'Ⅲ级', updated: '2026-05-10', drill: '2026-06-12' }
];

export const events = [
  { id: 'EV-001', title: '边坡变形速率超阈值预警', type: '边坡', level: 'orange', status: '处置中', startedAt: now() - 1000 * 60 * 18, actions: ['自动广播撤离', '封闭+286m台阶', '通知边坡专家'], commander: '调度中心' },
  { id: 'EV-002', title: 'AI识别未戴安全帽', type: '人员行为', level: 'yellow', status: '已闭环', startedAt: now() - 1000 * 60 * 95, actions: ['现场喊话纠正', '班组教育'], commander: '安全员' }
];

export const automatedOperations = [
  { id: 'OP1', name: '穿孔作业', level: 'L4 自主作业', status: 'running', unmannedRate: 92, equipmentCount: 8, note: '钻机自主定位、自动钻孔、远程监护' },
  { id: 'OP2', name: '爆破作业', level: 'L3 远程起爆', status: 'running', unmannedRate: 88, equipmentCount: 3, note: '电子雷管远程起爆+警戒区无人化' },
  { id: 'OP3', name: '铲装作业', level: 'L3 远程遥控', status: 'running', unmannedRate: 76, equipmentCount: 14, note: '电铲远程遥控，司机在集控室' },
  { id: 'OP4', name: '运输作业', level: 'L4 无人驾驶', status: 'running', unmannedRate: 81, equipmentCount: 46, note: '无人驾驶矿卡编队运行' },
  { id: 'OP5', name: '破碎作业', level: 'L4 无人值守', status: 'running', unmannedRate: 100, equipmentCount: 3, note: '破碎站无人值守、智能调速' },
  { id: 'OP6', name: '排土作业', level: 'L3 远程遥控', status: 'running', unmannedRate: 70, equipmentCount: 8, note: '推土机遥控排土、边坡自动监测' }
].map((op) => ({
  ...op,
  hdMapId: hdMapMeta.id,
  hdMapVersion: hdMapMeta.version,
  hdMapCovered: mobileUnits.filter((u) => u.operationId === op.id && u.hdMap?.coverage === 'covered').length
}));

export const production = {
  dailyTarget: 9.2,
  dailyActual: 7.86,
  monthlyTarget: 235,
  monthlyActual: 178.4,
  yearlyTarget: 2680,
  yearlyActual: 2136.5,
  stripRatio: 0.42,
  benchAdvance: [
    { bench: '+330', plan: 120, actual: 126 },
    { bench: '+312', plan: 145, actual: 138 },
    { bench: '+294', plan: 160, actual: 152 },
    { bench: '+276', plan: 150, actual: 161 },
    { bench: '+258', plan: 140, actual: 133 },
    { bench: '+240', plan: 130, actual: 128 }
  ],
  trend: Array.from({ length: 24 }, (_, i) => ({ hour: `${String(i).padStart(2, '0')}:00`, value: round(range(0.18, 0.52), 3) }))
};

export const constructionPlan = [
  { no: 1, item: '信息基础', content: '5G专网+工业以太网+Wi-Fi6全覆盖；数据中心与灾备；统一数据编码治理', schedule: '2026Q1-Q4', invest: 2860, effect: '减少巡检4人' },
  { no: 2, item: '地质保障', content: '三维透明地质模型、资源储量三维可视化、无人机测绘', schedule: '2026Q2-2027Q2', invest: 1240, effect: '减少测量3人' },
  { no: 3, item: '开采设计与生产计划', content: '三维开采设计、年度/月度计划智能编制与模拟', schedule: '2026Q3-2027Q1', invest: 980, effect: '减少计划2人' },
  { no: 4, item: '采剥作业', content: '智能钻机、遥控电铲、爆破设计软件与远程起爆', schedule: '2026Q4-2027Q4', invest: 5680, effect: '减少作业人员46人' },
  { no: 5, item: '运输作业', content: '18台无人矿卡编队+智能调度+防碰撞系统', schedule: '2027Q1-2028Q2', invest: 8460, effect: '减少司机52人' },
  { no: 6, item: '破碎作业', content: '破碎站无人值守、皮带智能调速与在线监测', schedule: '2027Q2-Q4', invest: 2150, effect: '减少岗位工18人' },
  { no: 7, item: '排土作业', content: '遥控推土机、排土场位移监测与自动预警', schedule: '2027Q3-2028Q1', invest: 1680, effect: '减少12人' },
  { no: 8, item: '辅助生产系统', content: '智能防排水、SCADA供配电联动、无人值守泵房', schedule: '2026Q4-2027Q4', invest: 1930, effect: '减少值守16人' },
  { no: 9, item: '安全监测', content: '边坡雷达+GNSS+AI视频+人员定位+环境监测', schedule: '2026Q1-2027Q2', invest: 3420, effect: '减少巡检30人' },
  { no: 10, item: '综管联控平台', content: '驾驶舱、数字孪生、应急指挥、分析决策、一矿一档', schedule: '2026Q2-2028Q4', invest: 4180, effect: '提升管理效率35%' }
];

export const platform = {
  fiveStageLinked: true,
  links: ['地质数据底座', '三维开采设计', '年度/月度生产计划', '生产执行与调度', '安全监测与预警'],
  evidence: '十一个业务模块共享同一数据底座，地质→设计→计划→生产→安全数据贯通'
};

const initialAssessment = assessCompliance({ mine, sensors, equipment, platform });
export const compliance = initialAssessment.items;
export const complianceMeta = {
  totalScore: initialAssessment.totalScore,
  blocking: initialAssessment.blocking,
  gaps: initialAssessment.gaps,
  poolSize: initialAssessment.poolSize,
  pitType: initialAssessment.pitType,
  fiveStageLinked: initialAssessment.fiveStageLinked,
  standardCounts: initialAssessment.standardCounts,
  assessedAt: initialAssessment.assessedAt
};

export const alarms = [];
const alarmDefs = [
  { type: '边坡位移速率超限', level: 'orange', sensorType: 'SLOPE_RADAR' },
  { type: '粉尘浓度超标', level: 'yellow', sensorType: 'DUST' },
  { type: '人员未戴安全帽', level: 'yellow', sensorType: 'AI_CAMERA' },
  { type: '无人矿卡超速', level: 'yellow', sensorType: 'TRUCK' },
  { type: '排土场位移预警', level: 'red', sensorType: 'GNSS' },
  { type: '设备温度异常', level: 'yellow', sensorType: 'CRUSHER' }
];
for (let i = 0; i < 8; i++) {
  const def = alarmDefs[i % alarmDefs.length];
  alarms.push({
    id: `A-${String(i + 1).padStart(4, '0')}`,
    ...def,
    zone: pick(zones).name,
    value: round(range(1, 20), 2),
    time: now() - Math.floor(range(1, 180)) * 60000,
    status: i < 2 ? 'pending' : 'acknowledged',
    handler: i < 2 ? '' : '调度中心'
  });
}

export const state = {
  mine, zones, sensors, equipment, vehicles, mobileUnits, personnel, fences, risks, hazards,
  hdMap: { meta: hdMapMeta, routes: hdMapRoutes, geofences: hdMapGeofences },
  emergencyPlans, events, automatedOperations, production, compliance, complianceMeta, platform,
  productionLine, processStages, products, qualityBatches, blendPlans, oeRecords, dispatchOrders,
  energyMeters, energy, carbon, water, dustNoise, waste, reclamation, greenScore,
  energyCarbon, greenMetrics, equipmentHealth, maintenanceOrders, smartDecisions,
  constructionPlan, alarms, tickCount: 0, revision: 1, startedAt: now()
};

export function tick() {
  state.tickCount++;
  const t = state.tickCount;
  for (const s of sensors) {
    const def = sensorTypes.find((d) => d.type === s.type);
    const drift = range(-0.08, 0.08) * (def.base || 1);
    s.value = round(Math.max(0, s.value + drift), s.unit === 'dB' ? 0 : 2);
    if (t % 17 === 0 && s.type === 'GNSS') s.value = round(s.value + range(0.4, 1.8), 2);
    s.status = s.value >= s.limit ? 'alarm' : s.value >= s.warn ? 'warn' : 'normal';
    s.updatedAt = now();
  }
  for (const e of equipment) {
    if (t % 23 === 0 && rnd() > 0.72) e.status = pick(['running', 'standby', 'maintenance']);
    if (e.status === 'running') {
      e.load = Math.max(20, Math.min(98, Math.round(e.load + range(-4, 4))));
      e.health = Math.max(60, Math.min(100, e.health + (rnd() > 0.95 ? -1 : 0)));
    }
    if (mobileTypes.has(e.type)) advanceHdMapUnit(e, t, e.status === 'running');
    e.updatedAt = now();
  }
  for (const v of vehicles) {
    const src = equipment.find((e) => e.id === v.id);
    if (src) {
      v.x = src.x; v.y = src.y; v.status = src.status; v.load = src.load;
      v.heading = src.heading;
      v.operationId = src.operationId;
      v.operationName = src.operationName;
      v.routeProgress = src.hdMap?.routeProgress;
      v.hdMap = { ...src.hdMap };
      v.geo = { ...src.geo };
    }
    v.speed = v.status === 'running' ? round(Math.max(0, Math.min(40, v.speed + range(-2, 2))), 1) : 0;
  }
  for (const p of personnel) {
    if (rnd() > 0.9) {
      p.x = round(Math.max(20, Math.min(900, p.x + range(-10, 10))), 1);
      p.y = round(Math.max(20, Math.min(620, p.y + range(-10, 10))), 1);
    }
  }
  production.dailyActual = round(Math.min(production.dailyTarget, production.dailyActual + range(0.01, 0.06)), 3);
  production.yearlyActual = round(production.yearlyActual + range(0.005, 0.03), 2);
  const last = production.trend[production.trend.length - 1];
  production.trend.shift();
  production.trend.push({ hour: last.hour, value: round(range(0.2, 0.55), 3) });
  tickProduction(state, t);
  if (t % 13 === 0) {
    const def = alarmDefs[t % alarmDefs.length];
    alarms.unshift({
      id: `A-${String(1000 + t).padStart(4, '0')}`, ...def,
      zone: pick(zones).name, value: round(range(1, 20), 2),
      time: now(), status: 'pending', handler: ''
    });
    alarms.length = Math.min(alarms.length, 40);
  }
  mine.updatedAt = now();
  return state;
}

export function summarize() {
  const ps = productionSummary(state);
  const byStatus = (type) => equipment.filter((e) => e.type === type).reduce((a, e) => {
    a[e.status] = (a[e.status] || 0) + 1; return a;
  }, {});
  return {
    mine,
    kpi: {
      dailyOutput: production.dailyActual,
      dailyTarget: production.dailyTarget,
      yearlyOutput: production.yearlyActual,
      onSite: mine.currentOnSite,
      reduction: Math.round((1 - mine.currentOnSite / mine.laborBaseline) * 100),
      onlineDevices: equipment.filter((e) => e.status === 'running').length,
      totalDevices: equipment.length,
      pendingAlarms: alarms.filter((a) => a.status === 'pending').length,
      abnormalSensors: sensors.filter((s) => s.status !== 'normal').length,
      unmannedRatio: Math.round(automatedOperations.reduce((a, o) => a + o.unmannedRate, 0) / automatedOperations.length),
      oee: ps.oee,
      qualityPassRate: ps.qualityPassRate,
      greenScore: ps.greenScore,
      energyIntensity: ps.energyIntensity
    },
    productionKpi: ps,
    hdMap: hdMapSummary(mobileUnits),
    equipmentByType: Object.fromEntries(equipmentDefs.map((d) => [d.type, byStatus(d.type)])),
    riskByLevel: risks.reduce((a, r) => { a[r.level] = (a[r.level] || 0) + 1; return a; }, {}),
    complianceScore: state.complianceMeta?.totalScore ?? Math.round(compliance.reduce((a, c) => a + c.score, 0) / compliance.length),
    complianceMeta: state.complianceMeta
  };
}
