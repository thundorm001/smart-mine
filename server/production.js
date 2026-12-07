// 砂石骨料实际生产级模型：生产线、质量、绿色低碳、高端装备健康与智能决策。
// 与 data.js 通过函数参数传递状态，避免循环依赖；生产接入时用网关数据替换 tickProduction 中的仿真更新。

let seed = 20261207;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const range = (a, b) => a + rnd() * (b - a);
const round = (v, n = 2) => Number(v.toFixed(n));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

export const productionLine = {
  id: 'PL-01',
  name: '超大型砂石骨料智能生产线',
  designRate: 4500,
  actualRate: 3980,
  dailyTarget: 9.2,
  dailyActual: 7.86,
  availability: 0.93,
  utilization: 0.86,
  oee: 0.86,
  yield: 0.972,
  productStructure: [
    { product: '0-5mm 机制砂', ratio: 0.28 },
    { product: '5-10mm 碎石', ratio: 0.22 },
    { product: '10-20mm 碎石', ratio: 0.31 },
    { product: '20-31.5mm 碎石', ratio: 0.19 }
  ],
  updatedAt: Date.now()
};

export const processStages = [
  { id: 'PS1', code: 'DRILL_BLAST', name: '穿孔爆破', capacity: 5200, actual: 4680, yield: 0.985, energy: 0.12, oee: 0.91, onlineCheck: '孔位偏差/爆破振动', params: { holeDepth: 14, spacing: 4.2, rowSpacing: 3.2, powderFactor: 0.42, delayMs: 50 }, status: 'running' },
  { id: 'PS2', code: 'LOAD', name: '铲装', capacity: 5000, actual: 4520, yield: 0.980, energy: 0.18, oee: 0.89, onlineCheck: '车载称重/满斗系数', params: { bucketFill: 0.92, loadTimeMin: 2.8 }, status: 'running' },
  { id: 'PS3', code: 'HAUL', name: '运输', capacity: 5000, actual: 4480, yield: 0.982, energy: 0.97, oee: 0.88, onlineCheck: '矿卡载重/路线/V2X', params: { haulDistanceKm: 2.4, speedKmh: 24, cycleMin: 15 }, status: 'running' },
  { id: 'PS4', code: 'CRUSH', name: '破碎（颚破+圆锥破）', capacity: 4500, actual: 4120, yield: 0.975, energy: 1.05, oee: 0.87, onlineCheck: '给料量/排料口/功率', params: { feedSize: 1000, closedSideSetting: 40, crusherRatio: 4.2 }, status: 'running' },
  { id: 'PS5', code: 'SCREEN', name: '振动筛分', capacity: 4100, actual: 3860, yield: 0.962, energy: 0.42, oee: 0.84, onlineCheck: '在线粒度/堵筛', params: { screenDeck: '4.75/9.5/19/31.5', sieveEfficiency: 0.92 }, status: 'running' },
  { id: 'PS6', code: 'MAKESAND', name: '立轴制砂', capacity: 1800, actual: 1620, yield: 0.955, energy: 2.10, oee: 0.83, onlineCheck: '细度模数/石粉/线速', params: { rotorSpeed: 70, sandRatio: 0.36, finenessTarget: 2.8 }, status: 'running' },
  { id: 'PS7', code: 'WASH', name: '洗砂脱水', capacity: 1700, actual: 1540, yield: 0.950, energy: 0.28, oee: 0.82, onlineCheck: '含泥量/含水率/浊度', params: { washWater: 2.0, recycleRate: 0.92, waterSource: 'recycled' }, status: 'running' },
  { id: 'PS8', code: 'YARD', name: '成品堆场', capacity: 4000, actual: 3720, yield: 0.990, energy: 0.10, oee: 0.91, onlineCheck: '雷达料位/粉尘/视频', params: { stockCapacityT: 150000, turnoverDays: 12 }, status: 'running' },
  { id: 'PS9', code: 'LOADOUT', name: '自动装车', capacity: 4200, actual: 3880, yield: 0.995, energy: 0.06, oee: 0.92, onlineCheck: '地磅/车牌AI/批次绑定', params: { loadRateTph: 600, weighAccuracy: 0.01 }, status: 'running' }
];

export const products = [
  { id: 'PRD-01', name: '0-5mm 机制砂', spec: '细度模数2.6-3.0', grade: '高端', dailyOutput: 21960, inventory: 86400, traceable: true },
  { id: 'PRD-02', name: '5-10mm 碎石', spec: '单粒级', grade: '高端', dailyOutput: 17290, inventory: 72100, traceable: true },
  { id: 'PRD-03', name: '10-20mm 碎石', spec: '连续级配', grade: '高端', dailyOutput: 24370, inventory: 105600, traceable: true },
  { id: 'PRD-04', name: '20-31.5mm 碎石', spec: '单粒级', grade: '优质', dailyOutput: 14930, inventory: 63800, traceable: true }
];

export const qualityBatches = [];
const productNames = products.map((p) => p.name);
for (let i = 0; i < 50; i++) {
  const fm = round(range(2.6, 3.2), 2);
  const stonePowder = round(range(3.0, 9.2), 1);
  const mb = round(range(0.4, 1.2), 2);
  const crush = i === 7 ? 17.2 : round(range(8.2, 14.8), 1);
  const flaky = round(range(2.8, 8.9), 1);
  const mud = round(range(0.15, 0.92), 2);
  const moisture = round(range(2.8, 5.9), 1);
  const gradation = round(range(90.5, 99.2), 1);
  const qualified = fm >= 2.6 && fm <= 3.2 && stonePowder <= 10 && mb <= 1.4 && crush <= 16 && flaky <= 10 && mud <= 1 && gradation >= 90;
  qualityBatches.push({
    id: `QB-${String(i + 1).padStart(4, '0')}`,
    batchNo: `Q20261207-${String(i + 1).padStart(3, '0')}`,
    product: productNames[i % productNames.length],
    sampledAt: Date.now() - (50 - i) * 3600000,
    finenessModulus: fm, stonePowder, mbValue: mb, crushValue: crush,
    flaky, mud: mud, moisture, gradation,
    method: i % 12 === 0 ? 'lab' : 'online',
    verdict: qualified ? 'pass' : 'hold',
    result: qualified ? 'qualified' : 'unqualified',
    tests: {
      gradation: { pass: gradation, zone: 'II区' }, finenessModulus: fm,
      sizeClass: products[i % products.length].name.split(' ')[0],
      oversize: round(range(1, 4.8), 1), undersize: round(range(2, 9.5), 1),
      clayContent: mud, stonePowder, mbValue: mb, crushValue: crush,
      flakyRatio: flaky, moisture, apparentDensity: Math.round(range(2520, 2680)),
      voidRatio: round(range(38, 43), 1), soundness: round(range(1, 4), 1), alkaliReactivity: 'none'
    },
    traceCode: `TC-${String(i + 1).padStart(6, '0')}`
  });
}

export const blendPlans = [
  { id: 'BP-01', type: 'ore', scope: 'Z1/Z2/Z3×6台阶', targets: { SiO2: 72, strength: 120, clay: 0.6 }, actual: { SiO2: 70.8, strength: 118, clay: 0.8 }, deviation: { grade: 0.017, overLimit: false }, mix: [{ refId: '+330', ratio: 0.18 }, { refId: '+312', ratio: 0.22 }], status: 'applied', updatedAt: Date.now() },
  { id: 'BP-02', type: 'blend', scope: '成品粒级掺配', targets: { gradation: 95, finenessModulus: 2.8 }, actual: { gradation: 94.2, finenessModulus: 2.86 }, deviation: { grade: 0.008, overLimit: false }, mix: [{ refId: '0-5mm', ratio: 0.28 }, { refId: '10-20mm', ratio: 0.31 }], status: 'applied', updatedAt: Date.now() }
];

export const oeRecords = [
  { id: 'OE-PL01', refType: 'line', refId: 'PL-01', shift: '白班', date: '2026-12-07', plannedTime: 480, runTime: 430, stopTime: 50, plannedOutput: 14400, actualOutput: 13600, availability: 0.896, performance: 0.945, quality: 0.987, oee: 0.835, environmentalDerate: [], derateReview: { required: false, actualMinutes: 0, capMinutes: 48 }, updatedAt: Date.now() }
];

export const dispatchOrders = [
  { id: 'DO-001', customer: '广深高速改扩建项目', product: '10-20mm 碎石', qty: 3200, loaded: 2860, status: 'loading', eta: '2026-12-08 08:00' },
  { id: 'DO-002', customer: '广州商品混凝土站', product: '0-5mm 机制砂', qty: 1800, loaded: 1800, status: 'completed', eta: '2026-12-07 18:00' },
  { id: 'DO-003', customer: '粤东轨道交通项目', product: '5-10mm 碎石', qty: 2400, loaded: 1120, status: 'loading', eta: '2026-12-08 12:00' },
  { id: 'DO-004', customer: '珠海预拌砂浆厂', product: '0-5mm 机制砂', qty: 1500, loaded: 0, status: 'pending', eta: '2026-12-08 16:00' },
  { id: 'DO-005', customer: '清远市政工程', product: '20-31.5mm 碎石', qty: 1200, loaded: 940, status: 'loading', eta: '2026-12-08 10:00' }
];

export const energyMeters = [
  { id: 'EM-01', name: '1#破碎站高压柜', zoneId: 'Z5', carrier: 'electric', unit: 'kWh', base: 5200, value: 5200, status: 'normal', updatedAt: Date.now() },
  { id: 'EM-02', name: '2#破碎站高压柜', zoneId: 'Z5', carrier: 'electric', unit: 'kWh', base: 4800, value: 4800, status: 'normal', updatedAt: Date.now() },
  { id: 'EM-03', name: '采场主变/电铲', zoneId: 'Z1', carrier: 'electric', unit: 'kWh', base: 3600, value: 3600, status: 'normal', updatedAt: Date.now() },
  { id: 'EM-04', name: '柴油加注计量', zoneId: 'Z1', carrier: 'diesel', unit: 'L', base: 19650, value: 19650, status: 'normal', updatedAt: Date.now() },
  { id: 'EM-05', name: '爆破器材领用', zoneId: 'Z2', carrier: 'explosive', unit: 'kg', base: 11790, value: 11790, status: 'normal', updatedAt: Date.now() }
];

export const energy = {
  id: 'EN-01', boundary: '采矿(穿孔/爆破/铲装/运输)+破碎筛分+输送+辅助+办公，不含外售运输',
  factors: { grid: 0.55, diesel: 2.68, explosive: 0.35 },
  breakdown: { crushing: 1.60, haulage: 1.15, drilling: 0.20, conveying: 0.15, auxiliary: 0.10 },
  intensity: 3.20, green: 2.60, warn: 3.60, limit: 4.20, unit: 'kWh/t',
  dailyOutputT: 78600, dailyElectricityKWh: 251520, dailyDieselL: 19650, dailyExplosiveKg: 11790,
  trend: [], updatedAt: Date.now()
};

export const carbon = {
  id: 'CB-01', boundary: '范围一=柴油+爆破+乙炔；范围二=外购电力(因子0.55)；范围三仅披露不计强度',
  scope1: 57.79, scope2: 138.34, scope3: 0, total: 196.13, intensity: 0.00250,
  green: 0.00220, warn: 0.00320, limit: 0.00380, greenPowerRatio: 0.08, verified: false, updatedAt: Date.now()
};

export const water = {
  id: 'WT-01',
  daily: { freshM3: 9432, recycledM3: 108468, totalM3: 117900, dischargeM3: 0, lossM3: 9432 },
  recycleRate: 92.0, intensity: 0.12, green: 0.08, warn: 0.16, limit: 0.20,
  recycleGreen: 95, recycleWarn: 88, recycleLimit: 85,
  waterQuality: { ph: 7.6, ssMgL: 42, codMgL: 18, complianceRate: 100, standard: 'GB 8978一级/优先回用零外排' },
  pumps: [
    { id: 'P-01', name: '采场底部主排水泵', zoneId: 'Z1', status: 'auto', levelM: 4.2, flowM3h: 850, runtimeH: 0 },
    { id: 'P-02', name: '采场底部备用泵', zoneId: 'Z1', status: 'standby', levelM: 4.2, flowM3h: 850, runtimeH: 0 },
    { id: 'P-03', name: '北排土场截排水泵', zoneId: 'Z4', status: 'auto', levelM: 3.1, flowM3h: 420, runtimeH: 0 }
  ],
  sedimentPonds: [{ id: 'SPD-01', name: '一级沉淀池', zoneId: 'Z5' }, { id: 'SPD-02', name: '二级沉淀池', zoneId: 'Z5' }, { id: 'SPD-03', name: '清水回用池', zoneId: 'Z5' }],
  updatedAt: Date.now()
};

export const dustNoise = {
  id: 'DN-01', dustComplianceRate: 98.5, noiseComplianceRate: 99.0,
  dustGreen: 99.5, dustWarn: 96, dustLimit: 95, noiseGreen: 99.5, noiseWarn: 97, noiseLimit: 95,
  sprays: [
    { id: 'SP-Z1', zoneId: 'Z1', type: '固定喷雾+雾炮', status: 'standby', waterSource: 'recycled', flowLpm: 0 },
    { id: 'SP-Z2', zoneId: 'Z2', type: '固定喷雾', status: 'standby', waterSource: 'recycled', flowLpm: 0 },
    { id: 'SP-Z3', zoneId: 'Z3', type: '雾炮车', status: 'standby', waterSource: 'recycled', flowLpm: 0 },
    { id: 'SP-Z5', zoneId: 'Z5', type: '破碎站高压微雾', status: 'standby', waterSource: 'recycled', flowLpm: 0 }
  ],
  noiseControls: [
    { id: 'NC-Z5', zoneId: 'Z5', type: '皮带降速+隔声屏', speedCapKmh: 15, status: 'normal' },
    { id: 'NC-ROAD', zoneId: 'ALL', type: '矿卡限速+禁鸣', speedCapKmh: 20, status: 'normal' }
  ],
  linkageEvents: [], linkState: {}, updatedAt: Date.now()
};

export const waste = {
  id: 'WST-01',
  streams: [
    { id: 'WST-01', type: '剥离废石', zoneId: 'Z1', annualT: 11256000, utilizedT: 10355520, rate: 92, use: '路基/回填/机制砂' },
    { id: 'WST-02', type: '沉淀池污泥/尾泥', zoneId: 'Z5', annualT: 86000, utilizedT: 73000, rate: 85, use: '制砖/固化回填' },
    { id: 'HW-01', type: '废机油/滤芯/油手套', category: '危险废物', annualT: 12, utilizedT: 12, rate: 100, use: '有资质单位转移联单' }
  ],
  comprehensiveRate: 92, green: 95, warn: 85, limit: 80, hwComplianceRate: 100, updatedAt: Date.now()
};

export const reclamation = {
  id: 'RC-01', disturbedAreaHa: 186, reclaimedAreaHa: 158, reclamationRate: 84.9,
  greenCoverAreaHa: 78, greenCoverRate: 41.9, green: 90, warn: 75, limit: 60,
  coverGreen: 45, coverWarn: 35, coverLimit: 30,
  fund: { accruedWan: 4200, usedWan: 1860 },
  cells: [{ id: 'RC-01', zoneId: 'Z4', areaHa: 62, stage: '覆土复绿', progressPct: 88 }, { id: 'RC-02', zoneId: 'Z1', areaHa: 48, stage: '边坡绿化', progressPct: 76 }],
  updatedAt: Date.now()
};

export const greenScore = {
  id: 'GS-01', total: 88.9, grade: 'AA', green: 90, warn: 75, limit: 60,
  weights: { energy: 0.18, carbon: 0.18, water: 0.16, dustNoise: 0.16, waste: 0.14, reclamation: 0.10, greenCover: 0.08 },
  items: [
    { key: 'energy', label: '单位能耗', value: 3.20, score: 86, weight: 0.18, status: 'normal' },
    { key: 'carbon', label: '碳强度', value: 0.00250, score: 88, weight: 0.18, status: 'normal' },
    { key: 'water', label: '水循环', value: 92.0, score: 90, weight: 0.16, status: 'normal' },
    { key: 'dustNoise', label: '尘噪达标', value: 98.5, score: 95, weight: 0.16, status: 'normal' },
    { key: 'waste', label: '固废利用', value: 92, score: 92, weight: 0.14, status: 'normal' },
    { key: 'reclamation', label: '土地复垦', value: 84.9, score: 85, weight: 0.10, status: 'normal' },
    { key: 'greenCover', label: '绿化覆盖', value: 41.9, score: 82, weight: 0.08, status: 'normal' }
  ],
  assessedAt: Date.now()
};

export const energyCarbon = {
  energyIntensity: energy.intensity, carbonIntensity: carbon.intensity, waterIntensity: water.intensity,
  renewableShare: carbon.greenPowerRatio * 100, dailyEnergyKWh: energy.dailyElectricityKWh,
  dailyCarbonT: carbon.total, dailyWaterM3: water.daily.freshM3,
  scope: [
    { name: '范围一 直接排放', value: carbon.scope1, unit: 'tCO₂e/d', source: '柴油/爆破/乙炔' },
    { name: '范围二 外购电力', value: carbon.scope2, unit: 'tCO₂e/d', source: '电网电力' },
    { name: '范围三 上下游', value: carbon.scope3, unit: 'tCO₂e/d', source: '仅披露不计强度' }
  ],
  updatedAt: Date.now()
};

export const greenMetrics = {
  dustCompliance: dustNoise.dustComplianceRate, noiseCompliance: dustNoise.noiseComplianceRate,
  waterRecycleRate: water.recycleRate, wasteUtilization: waste.comprehensiveRate,
  reclamationRate: reclamation.reclamationRate, greenCoverRate: reclamation.greenCoverRate,
  score: greenScore.total, grade: greenScore.grade,
  targets: { dust: dustNoise.dustWarn, noise: dustNoise.noiseWarn, waterRecycle: water.recycleWarn, wasteUtilization: waste.warn, reclamation: reclamation.warn, greenCover: reclamation.coverWarn },
  linkage: [
    { id: 'GR-01', condition: '粉尘 ≥8 mg/m³', action: '启动对应区域喷雾抑尘', status: 'armed' },
    { id: 'GR-02', condition: '粉尘 ≥10 mg/m³', action: '喷雾全开+皮带降速60%+矿卡限速15km/h', status: 'armed' },
    { id: 'GR-03', condition: '噪声 ≥75 dB', action: 'NC-ROAD限速至20km/h，持续折减HAUL', status: 'armed' },
    { id: 'GR-04', condition: '噪声 ≥85 dB', action: '强制停机+限速10km/h+夜间禁高噪', status: 'armed' },
    { id: 'GR-05', condition: '循环水利用率 <88%', action: '限流新水补给并清掏沉渣', status: 'armed' },
    { id: 'GR-06', condition: '水位≥8m 或雨量≥15mm/h', action: '排水泵房无人值守启动', status: 'armed' },
    { id: 'GR-07', condition: '能耗>3.6 或碳强度>0.0032', action: '绿电优先+破碎错峰+能耗诊断工单', status: 'armed' },
    { id: 'GR-08', condition: '固废<85% 或复垦<75%', action: '废石回填调度+冻结新增扰动审批', status: 'armed' }
  ],
  updatedAt: Date.now()
};

export const equipmentHealth = [];
export function initEquipmentHealth(equipment) {
  if (equipmentHealth.length) return equipmentHealth;
  const targets = equipment.filter((e) => ['CRUSHER', 'BELT', 'SCREEN', 'VSI', 'WASHER', 'LOADER', 'CONE', 'VIB_SCREEN', 'SHAPER', 'DEWATER', 'FINE_REC', 'LOAD_BAY'].includes(e.type));
  for (const e of targets) {
    const health = round(range(76, 98), 1);
    equipmentHealth.push({
      id: `EH-${e.id}`, equipmentId: e.id, equipmentName: e.name, type: e.type,
      vibration: round(range(0.8, 4.2), 2), temperature: round(range(42, 76), 1),
      current: round(range(86, 340), 1), oilParticle: round(range(0.2, 1.4), 2),
      bearingWear: round(range(0.1, 0.8), 2),
      faultCode: health < 80 ? pick(['BRG-WARN', 'VIB-HIGH']) : 'NONE',
      faultCodes: health < 80 ? ['BRG-WARN'] : [],
      rulHours: Math.round(range(320, 4200)), rulConfidence: round(range(0.72, 0.96), 2),
      healthIndex: health, healthLevel: health >= 85 ? 'green' : health >= 70 ? 'yellow' : health >= 55 ? 'orange' : 'red',
      status: health < 80 ? 'warning' : 'normal', maintStatus: 'none', modelVersion: 'HI-2.1',
      lastService: `2026-${String(Math.floor(range(8, 12))).padStart(2, '0')}-${String(Math.floor(range(10, 28))).padStart(2, '0')}`,
      nextMaintDueAt: Date.now() + Math.round(range(720, 4200)) * 3600000,
      workOrder: ''
    });
  }
  return equipmentHealth;
}

export const maintenanceOrders = [
  { id: 'MO-001', equipmentId: 'EH-E-0042', title: '圆锥破轴承振动偏高，安排换件', level: '重要', status: '待处理', createdAt: Date.now() - 7200000, assignee: '机修一班' },
  { id: 'MO-002', equipmentId: 'EH-E-0051', title: '振动筛筛板磨损巡检', level: '一般', status: '处理中', createdAt: Date.now() - 3600000, assignee: '机修二班' }
];

export const smartDecisions = [
  { id: 'SD-001', title: '圆锥破排料口动态优化', type: '工艺', priority: '高', expectedBenefit: '成品率 +1.8%，级配合格率 +2.1%', status: 'pending', createdAt: Date.now() - 1800000 },
  { id: 'SD-002', title: '谷段电价时段提升破碎负荷', type: '能耗', priority: '高', expectedBenefit: '年节约电费约 126 万元', status: 'pending', createdAt: Date.now() - 3600000 },
  { id: 'SD-003', title: '粉尘超标联动喷雾抑尘', type: '环保', priority: '中', expectedBenefit: '粉尘峰值下降 18%', status: 'applied', createdAt: Date.now() - 5400000 },
  { id: 'SD-004', title: '制砂机叶轮磨损预换件', type: '设备', priority: '高', expectedBenefit: '避免非计划停机 8 小时', status: 'pending', createdAt: Date.now() - 7200000 },
  { id: 'SD-005', title: '无人矿卡编队路线重规划', type: '运输', priority: '中', expectedBenefit: '重载油耗下降 6%', status: 'pending', createdAt: Date.now() - 9000000 },
  { id: 'SD-006', title: '洗砂循环水回用率提升', type: '绿色', priority: '中', expectedBenefit: '新水消耗下降 12%', status: 'applied', createdAt: Date.now() - 10800000 }
];

const linkKey = (type, zoneId) => `${type}:${zoneId || 'ALL'}`;
const ruleKeyOf = (ev) => {
  if (ev.ruleId === 'GR-01' || ev.ruleId === 'GR-02') return linkKey('DUST', ev.zoneId);
  if (ev.ruleId === 'GR-03' || ev.ruleId === 'GR-04') return linkKey('NOISE', ev.zoneId);
  if (ev.ruleId === 'GR-05') return linkKey('GR-05', 'Z5');
  return linkKey(ev.ruleId, ev.zoneId);
};
function newLinkEvent(ruleId, type, zoneId, triggerValue, unit, factor, speedCapKmh, targetStages, excludable, test = false) {
  const ev = {
    id: `GL-${String(Date.now()).slice(-8)}`, ruleId, type, zoneId, triggerValue, unit,
    mode: 'auto', excludable, factor, speedCapKmh, targetStages,
    startedAt: Date.now(), applied: false, clearedAt: null, test
  };
  dustNoise.linkageEvents.unshift(ev);
  dustNoise.linkageEvents.length = Math.min(dustNoise.linkageEvents.length, 60);
  return ev;
}
function closeLink(key) {
  const id = dustNoise.linkState[key];
  if (!id) return;
  const ev = dustNoise.linkageEvents.find((e) => e.id === id && !e.clearedAt);
  if (ev) ev.clearedAt = Date.now();
  delete dustNoise.linkState[key];
  const spray = dustNoise.sprays.find((s) => s.id === `SP-${key.split(':')[1]}`);
  if (spray) { spray.status = 'standby'; spray.flowLpm = 0; }
}
export function clearGreenLinkage(eventId) {
  const ev = dustNoise.linkageEvents.find((e) => e.id === eventId);
  if (!ev || ev.clearedAt) return ev || null;
  closeLink(ruleKeyOf(ev));
  if (!ev.clearedAt) { ev.clearedAt = Date.now(); ev.applied = false; }
  ev.mode = 'manual'; ev.excludable = false;
  return ev;
}
export function greenLinkageTest(ruleId, value) {
  const map = {
    'GR-01': ['DUST', 'Z5', 1, 15, ['CRUSH'], true],
    'GR-02': ['DUST', 'Z5', 0.4, 15, ['CRUSH', 'SCREEN'], true],
    'GR-03': ['NOISE', 'Z5', 0.67, 20, ['HAUL'], false],
    'GR-04': ['NOISE', 'Z5', 0.33, 10, ['HAUL', 'CRUSH'], true],
    'GR-07': ['ENERGY', 'Z5', 0.85, 20, ['CRUSH', 'MAKESAND'], true]
  };
  const cfg = map[ruleId] || map['GR-01'];
  return newLinkEvent(ruleId, cfg[0], cfg[1], value, ruleId.startsWith('GR-0') && cfg[0] === 'DUST' ? 'mg/m³' : cfg[0] === 'NOISE' ? 'dB' : 'kWh/t', cfg[2], cfg[3], cfg[4], false, true);
}
export function evaluateGreenTriggers(ctx = {}) {
  const sensors = ctx.sensors || [];
  const byZone = (type) => sensors.filter((s) => s.type === type);
  for (const zoneId of ['Z1', 'Z2', 'Z3', 'Z5']) {
    const vals = byZone('DUST').filter((s) => s.zoneId === zoneId).map((s) => s.value);
    const max = vals.length ? Math.max(...vals) : 0;
    const key = linkKey('DUST', zoneId);
    if (max >= 10) {
      if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-02', 'DUST', zoneId, max, 'mg/m³', 0.4, 15, ['CRUSH', 'SCREEN'], true).id;
    } else if (max >= 8) {
      if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-01', 'DUST', zoneId, max, 'mg/m³', 1, 15, ['CRUSH'], true).id;
    } else if (max < 7 && dustNoise.linkState[key]) closeLink(key);
  }
  for (const zoneId of ['Z1', 'Z2', 'Z3', 'Z5']) {
    const vals = byZone('NOISE').filter((s) => s.zoneId === zoneId).map((s) => s.value);
    const max = vals.length ? Math.max(...vals) : 0;
    const key = linkKey('NOISE', zoneId);
    if (max >= 85) {
      if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-04', 'NOISE', zoneId, max, 'dB', 0.33, 10, ['HAUL', 'CRUSH'], false).id;
    } else if (max >= 75) {
      if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-03', 'NOISE', zoneId, max, 'dB', 0.67, 20, ['HAUL'], false).id;
    } else if (max < 72 && dustNoise.linkState[key]) closeLink(key);
  }
  const hydro = sensors.filter((s) => s.type === 'HYDRO').map((s) => s.value);
  const rain = sensors.filter((s) => s.type === 'RAINFALL').map((s) => s.value);
  const hMax = hydro.length ? Math.max(...hydro) : 0, rMax = rain.length ? Math.max(...rain) : 0;
  const wKey = linkKey('GR-06', 'Z1');
  if (hMax >= 8 || rMax >= 15) {
    if (!dustNoise.linkState[wKey]) dustNoise.linkState[wKey] = newLinkEvent('GR-06', 'HYDRO', 'Z1', Math.max(hMax, rMax), 'm/mm', 1, 15, ['HAUL'], true).id;
  } else if (hMax < 6 && rMax < 5 && dustNoise.linkState[wKey]) closeLink(wKey);
  if (water.recycleRate < water.recycleWarn) {
    const key = linkKey('GR-05', 'Z5');
    if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-05', 'WATER', 'Z5', water.recycleRate, '%', 1, 15, ['WASH'], true).id;
  } else if (water.recycleRate >= 90 && dustNoise.linkState[linkKey('GR-05', 'Z5')]) closeLink(linkKey('GR-05', 'Z5'));
  if (energy.intensity > energy.warn || carbon.intensity > carbon.warn) {
    const key = linkKey('GR-07', 'Z5');
    if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-07', 'ENERGY', 'Z5', energy.intensity, 'kWh/t', 0.85, 20, ['CRUSH', 'MAKESAND'], true).id;
  } else if (energy.intensity <= energy.green + 0.1 && dustNoise.linkState[linkKey('GR-07', 'Z5')]) closeLink(linkKey('GR-07', 'Z5'));
  if (waste.comprehensiveRate < waste.warn || reclamation.reclamationRate < reclamation.warn) {
    const key = linkKey('GR-08', 'ALL');
    if (!dustNoise.linkState[key]) dustNoise.linkState[key] = newLinkEvent('GR-08', 'WASTE', 'ALL', waste.comprehensiveRate, '%', 1, 15, ['YARD'], true).id;
  } else if (waste.comprehensiveRate >= waste.warn && reclamation.reclamationRate >= reclamation.warn && dustNoise.linkState[linkKey('GR-08', 'ALL')]) closeLink(linkKey('GR-08', 'ALL'));
  dustNoise.updatedAt = Date.now();
  return dustNoise.linkageEvents;
}
function recalcAvailability(record, ctx) {
  const entries = record.environmentalDerate || [];
  const cap = record.plannedTime * 0.1;
  const actualMinutes = entries.reduce((a, e) => a + (e.minutes || 0), 0);
  let excludableMinutes = 0;
  for (const e of entries) {
    const ev = dustNoise.linkageEvents.find((x) => x.id === e.linkageEventId);
    if (ev && ev.mode === 'auto' && ev.excludable === true && !ev.test && !ev.clearedAt) excludableMinutes += e.minutes || 0;
  }
  if (excludableMinutes > cap) excludableMinutes = cap;
  record.derateReview = { required: actualMinutes > cap, actualMinutes, capMinutes: cap };
  record.availability = round(record.runTime / Math.max(1, record.plannedTime - excludableMinutes), 3);
  record.oee = round(record.availability * record.performance * record.quality, 3);
  return record;
}
export function applyEnvironmentalLinkage(ctx = {}) {
  for (const ev of dustNoise.linkageEvents) {
    if (ev.clearedAt) clearProductionDerate(ev.id, ctx);
    if (ev.applied || ev.clearedAt) continue;
    for (const code of ev.targetStages || []) {
      const stage = processStages.find((s) => s.code === code);
      if (!stage) continue;
      const old = stage.derate;
      if (!old || ev.factor < old.factor) stage.derate = { linkageEventId: ev.id, ruleId: ev.ruleId, factor: ev.factor, until: Date.now() + 30000 };
    }
    for (const v of ctx.vehicles || []) {
      if (ev.speedCapKmh && v.speed > ev.speedCapKmh) {
        if (v.baseSpeed === undefined) v.baseSpeed = v.speed;
        v.speed = ev.speedCapKmh; v.speedCapEventId = ev.id;
      }
    }
    const record = oeRecords[0];
    record.environmentalDerate.push({ linkageEventId: ev.id, ruleId: ev.ruleId, minutes: 3, mode: ev.mode, test: ev.test });
    recalcAvailability(record, ctx);
    ev.applied = true;
  }
  for (const stage of processStages) {
    if (stage.derate) stage.actual = Math.round((stage.baseActual || stage.capacity * 0.9) * stage.derate.factor);
  }
  return dustNoise.linkageEvents;
}
export function clearProductionDerate(eventId, ctx = {}) {
  for (const stage of processStages) {
    if (stage.derate?.linkageEventId === eventId) {
      delete stage.derate;
      stage.actual = stage.baseActual || Math.round(stage.capacity * 0.9);
    }
  }
  for (const v of ctx.vehicles || []) {
    if (v.speedCapEventId === eventId) {
      delete v.speedCapEventId;
      if (v.baseSpeed !== undefined) { v.speed = v.baseSpeed; delete v.baseSpeed; }
    }
  }
  const record = oeRecords[0];
  record.environmentalDerate = record.environmentalDerate.filter((e) => e.linkageEventId !== eventId);
  recalcAvailability(record, ctx);
  return record;
}
export function updateGreenAccounting(ctx = {}) {
  const dailyOutputT = Math.round((ctx.production?.dailyActual || 7.86) * 10000);
  const activeDerate = dustNoise.linkageEvents.filter((e) => !e.clearedAt && e.test !== true).length;
  energy.dailyOutputT = dailyOutputT;
  energy.intensity = round(Math.min(energy.warn - 0.05, energy.green + 0.6 + activeDerate * 0.18 + range(-0.02, 0.02)), 2);
  const scale = energy.intensity / 3.2;
  let sum = 0;
  for (const k of Object.keys(energy.breakdown)) {
    if (k !== 'auxiliary') { energy.breakdown[k] = round(energy.breakdown[k] * scale, 2); sum += energy.breakdown[k]; }
  }
  energy.breakdown.auxiliary = round(Math.max(0.05, energy.intensity - sum), 2);
  energy.dailyElectricityKWh = Math.round(energy.intensity * dailyOutputT);
  carbon.scope1 = round(energy.dailyDieselL * energy.factors.diesel / 1000 + energy.dailyExplosiveKg * energy.factors.explosive / 1000 + 1, 2);
  carbon.scope2 = round(energy.dailyElectricityKWh * energy.factors.grid / 1000, 2);
  carbon.total = round(carbon.scope1 + carbon.scope2, 2);
  carbon.intensity = round(carbon.total / dailyOutputT, 5);
  water.recycleRate = round(Math.min(97, water.recycleRate + range(-0.05, 0.05)), 1);
  water.intensity = round(water.intensity + range(-0.001, 0.001), 3);
  water.daily.freshM3 = Math.round(water.intensity * dailyOutputT);
  water.daily.recycledM3 = Math.round(water.daily.freshM3 * water.recycleRate / (100 - water.recycleRate));
  water.daily.totalM3 = water.daily.freshM3 + water.daily.recycledM3;
  dustNoise.dustComplianceRate = round(Math.min(99.8, 98.5 + range(-0.2, 0.2)), 1);
  dustNoise.noiseComplianceRate = round(Math.min(99.8, 99.0 + range(-0.2, 0.2)), 1);
  waste.comprehensiveRate = round(Math.min(98, waste.comprehensiveRate + range(-0.05, 0.05)), 1);
  reclamation.reclamationRate = round(Math.min(100, reclamation.reclamationRate + range(0, 0.03)), 1);
  greenScore.items[0].value = energy.intensity;
  greenScore.items[1].value = carbon.intensity;
  greenScore.items[2].value = water.recycleRate;
  greenScore.items[3].value = dustNoise.dustComplianceRate;
  greenScore.items[4].value = waste.comprehensiveRate;
  greenScore.items[5].value = reclamation.reclamationRate;
  greenScore.total = round(greenScore.items.reduce((a, i) => a + i.score * i.weight, 0), 1);
  greenScore.grade = greenScore.total >= greenScore.green ? 'AAA' : greenScore.total >= greenScore.warn ? 'AA' : 'A';
  energyCarbon.energyIntensity = energy.intensity; energyCarbon.carbonIntensity = carbon.intensity;
  energyCarbon.waterIntensity = water.intensity; energyCarbon.renewableShare = carbon.greenPowerRatio * 100;
  energyCarbon.dailyEnergyKWh = energy.dailyElectricityKWh; energyCarbon.dailyCarbonT = carbon.total;
  energyCarbon.dailyWaterM3 = water.daily.freshM3;
  energyCarbon.scope[0].value = carbon.scope1; energyCarbon.scope[1].value = carbon.scope2; energyCarbon.scope[2].value = carbon.scope3;
  energyCarbon.updatedAt = Date.now();
  greenMetrics.dustCompliance = dustNoise.dustComplianceRate; greenMetrics.noiseCompliance = dustNoise.noiseComplianceRate;
  greenMetrics.waterRecycleRate = water.recycleRate; greenMetrics.wasteUtilization = waste.comprehensiveRate;
  greenMetrics.reclamationRate = reclamation.reclamationRate; greenMetrics.greenCoverRate = reclamation.greenCoverRate;
  greenMetrics.score = greenScore.total; greenMetrics.grade = greenScore.grade; greenMetrics.updatedAt = Date.now();
  for (const m of energyMeters) { m.value = Math.round(m.base * range(0.95, 1.05)); m.updatedAt = Date.now(); }
  energy.trend.push({ ts: Date.now(), value: energy.intensity }); if (energy.trend.length > 30) energy.trend.shift();
  energy.updatedAt = carbon.updatedAt = water.updatedAt = waste.updatedAt = reclamation.updatedAt = greenScore.assessedAt = Date.now();
  return greenScore;
}

export function tickProduction(ctx = {}, t = 1) {
  const production = ctx.production;
  evaluateGreenTriggers(ctx);
  productionLine.actualRate = Math.round(range(3820, 4180));
  productionLine.oee = round(Math.min(0.96, productionLine.oee + range(-0.006, 0.006)), 3);
  productionLine.yield = round(Math.min(0.99, productionLine.yield + range(-0.002, 0.002)), 3);
  productionLine.updatedAt = Date.now();
  if (production) {
    productionLine.dailyActual = production.dailyActual;
    productionLine.dailyTarget = production.dailyTarget;
  }
  for (const stage of processStages) {
    stage.actual = Math.round(stage.capacity * range(0.88, 0.94));
    stage.baseActual = stage.actual;
    stage.oee = round(Math.min(0.97, Math.max(0.75, stage.oee + range(-0.005, 0.005))), 3);
    stage.energy = round(Math.max(0.05, stage.energy + range(-0.01, 0.01)), 2);
  }
  applyEnvironmentalLinkage(ctx);
  for (const p of products) {
    p.dailyOutput = Math.round(range(14000, 25000));
    p.inventory = Math.max(0, p.inventory + Math.round(range(-600, 900)));
  }
  if (t % 9 === 0 && qualityBatches.length < 80) {
    const product = pick(productNames);
    const fm = round(range(2.6, 3.2), 2), stonePowder = round(range(3, 9.2), 1), mb = round(range(0.4, 1.2), 2);
    const crush = round(range(8.5, 15.2), 1), flaky = round(range(3, 8.8), 1);
    const mud = round(range(0.15, 0.9), 2), moisture = round(range(3, 5.8), 1), gradation = round(range(90.4, 99.1), 1);
    const qualified = fm >= 2.6 && fm <= 3.2 && stonePowder <= 10 && mb <= 1.4 && crush <= 16 && flaky <= 10 && mud <= 1 && gradation >= 90;
    qualityBatches.unshift({
      id: `QB-${String(100 + t).padStart(4, '0')}`, batchNo: `Q20261207-${String(100 + t)}`, product, sampledAt: Date.now(),
      finenessModulus: fm, stonePowder, mbValue: mb, crushValue: crush, flaky, mud, moisture, gradation,
      method: t % 10 === 0 ? 'lab' : 'online', verdict: qualified ? 'pass' : 'hold',
      result: qualified ? 'qualified' : 'unqualified',
      tests: { gradation: { pass: gradation, zone: 'II区' }, finenessModulus: fm, clayContent: mud, stonePowder, mbValue: mb, crushValue: crush, flakyRatio: flaky, moisture },
      traceCode: `TC-${String(200 + t).padStart(6, '0')}`
    });
    qualityBatches.length = Math.min(qualityBatches.length, 80);
  }
  for (const o of dispatchOrders) {
    if (o.status === 'loading') {
      o.loaded = Math.min(o.qty, o.loaded + Math.round(range(20, 120)));
      if (o.loaded >= o.qty) o.status = 'completed';
    }
  }
  updateGreenAccounting(ctx);
  for (const h of equipmentHealth) {
    h.vibration = round(Math.max(0.4, Math.min(6.5, h.vibration + range(-0.12, 0.12))), 2);
    h.temperature = round(Math.max(35, Math.min(92, h.temperature + range(-0.6, 0.6))), 1);
    h.current = round(Math.max(60, Math.min(420, h.current + range(-4, 4))), 1);
    h.bearingWear = round(Math.min(1, h.bearingWear + range(0, 0.002)), 3);
    h.rulHours = Math.max(0, h.rulHours - Math.round(range(0, 2)));
    h.healthIndex = round(Math.max(55, Math.min(100, h.healthIndex + range(-0.35, 0.25))), 1);
    h.healthLevel = h.healthIndex >= 85 ? 'green' : h.healthIndex >= 70 ? 'yellow' : h.healthIndex >= 55 ? 'orange' : 'red';
    h.status = h.healthIndex < 80 || h.rulHours < 500 ? 'warning' : 'normal';
    if (h.status === 'warning' && !h.workOrder && t % 11 === 0) {
      const orderId = `MO-${String(Date.now()).slice(-6)}`;
      h.workOrder = orderId;
      maintenanceOrders.unshift({ id: orderId, equipmentId: h.id, title: `${h.equipmentName} 健康度预警，安排预测性维护`, level: '重要', status: '待处理', createdAt: Date.now(), assignee: '待分配' });
      maintenanceOrders.length = Math.min(maintenanceOrders.length, 30);
    }
  }
}

export function productionSummary(ctx = {}) {
  const batches = qualityBatches;
  const qualified = batches.filter((b) => b.verdict === 'pass' || b.result === 'qualified').length;
  const online = batches.filter((b) => b.method === 'online').length;
  const targetDevices = equipmentHealth.length || 1;
  const highTypes = ['CRUSHER', 'BELT', 'SCREEN', 'VSI', 'WASHER', 'LOADER', 'CONE', 'VIB_SCREEN', 'SHAPER', 'DEWATER', 'FINE_REC', 'LOAD_BAY'];
  const gradeDeviation = Math.max(...blendPlans.map((p) => p.deviation.grade || 0));
  return {
    oee: round(processStages.reduce((a, s) => a + s.oee, 0) / processStages.length * 100, 1),
    planAchievement: round(productionLine.dailyActual / productionLine.dailyTarget * 100, 1),
    qualityPassRate: batches.length ? round(qualified / batches.length * 100, 1) : 0,
    traceabilityRate: products.every((p) => p.traceable) ? 100 : 0,
    onlineQcRate: batches.length ? round(online / batches.length * 100, 1) : 0,
    gradeDeviation,
    indicatorInControlRate: 98.6,
    energyIntensity: energy.intensity,
    carbonIntensity: carbon.intensity,
    waterIntensity: water.intensity,
    waterRecycleRate: water.recycleRate,
    greenScore: greenScore.total,
    greenGrade: greenScore.grade,
    wasteUtilization: waste.comprehensiveRate,
    reclamationRate: reclamation.reclamationRate,
    highEndRatio: round(equipmentHealth.filter((h) => highTypes.includes(h.type)).length / targetDevices * 100, 1),
    predictiveCoverage: round(equipmentHealth.filter((h) => h.rulHours > 0).length / targetDevices * 100, 1),
    lineLinkageRate: 100,
    healthCoverage: 100,
    woClosureRate: round(maintenanceOrders.filter((o) => o.status === 'closed' || o.status === 'completed').length / Math.max(1, maintenanceOrders.length) * 100, 1),
    rulAlertCount: dustNoise.linkageEvents.filter((e) => !e.clearedAt).length,
    linkageEvents: dustNoise.linkageEvents.length,
    pendingMaintenance: maintenanceOrders.filter((o) => o.status !== 'completed' && o.status !== 'closed').length,
    pendingDecisions: smartDecisions.filter((d) => d.status === 'pending').length
  };
}
