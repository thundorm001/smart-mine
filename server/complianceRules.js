// 指南条款级合规规则。编码口径（唯一）：A=附件2露天矿山建设方案表，B=附件1Ⅰ类核心要求，C=正文重点任务。
// 依据：粤应急〔2026〕41号；policy-expert 提取的36项条款；architect 给出的组选/联动评分算法。

export const RULES = [
  { standard: '附件2', itemCode: 'A1-1', category: 1, requirement: '网络技术支持工业以太网、物联网、无线通信（Wi-Fi6/5G/UWB）等；覆盖范围包括露天采场、运输道路、排土场、破碎站、办公场所', mandatory: '必选', evidenceHint: ['网络拓扑图', '5G基站与AP覆盖测试报告', '现场覆盖热力图'] },
  { standard: '附件2', itemCode: 'A1-2', category: 1, requirement: '配置服务器、网络设备、存储设备、安全防护设备及支撑系统；实现资源虚拟化管理和云化部署', mandatory: '必选', evidenceHint: ['设备台账', '虚拟化平台截图', '安全防护配置清单'] },
  { standard: '附件2', itemCode: 'A1-3', category: 1, requirement: '依据《智能化矿山数据融合共享规范》，实现统一编码、采集、治理、应用与安全', mandatory: '必选', evidenceHint: ['编码标准文件', '数据治理平台截图', '数据字典与接口清单'] },
  { standard: '附件2', itemCode: 'A2-1', category: 2, requirement: '采用物探、钻探、坑探、卫星遥感、倾斜摄影、激光扫描等技术；数据类型含矿区地形、工业场地、地质体、露天采场、排土场、尾矿库、隐蔽致灾因素', mandatory: '必选', evidenceHint: ['地质勘查报告', '遥感与倾斜摄影成果', '隐蔽致灾因素台账'] },
  { standard: '附件2', itemCode: 'A2-2', category: 2, requirement: '使用3DMine、DIMine、datamine、surpac等工业软件；建立三维透明地质模型', mandatory: '必选', evidenceHint: ['三维地质模型文件', '建模软件授权证明', '模型验收记录'] },
  { standard: '附件2', itemCode: 'A2-3', category: 2, requirement: '使用上述工业软件；实现资源储量三维可视化管理', mandatory: '必选', evidenceHint: ['储量三维可视化截图', '资源储量台账'] },
  { standard: '附件2', itemCode: 'A3-1', category: 3, requirement: '使用工业软件开展开采设计；建立三维透明地质模型', mandatory: '必选', evidenceHint: ['开采设计文件', '三维设计成果', '设计审查记录'] },
  { standard: '附件2', itemCode: 'A3-2', category: 3, requirement: '使用工业软件编制生产计划；实现三维可视化管理', mandatory: '必选', evidenceHint: ['年度与月度生产计划', '三维可视化计划看板'] },
  { standard: '附件2', itemCode: 'A4-1', category: 4, requirement: '穿孔作业应用遥控潜孔钻机或遥控牙轮钻机等装备', mandatory: '组选', evidenceHint: ['遥控钻机设备台账', '远程操控运行日志', '作业现场影像'] },
  { standard: '附件2', itemCode: 'A4-2', category: 4, requirement: '爆破作业采用爆破设计软件，并应用遥控装药台车等装备', mandatory: '组选', evidenceHint: ['爆破设计文件', '遥控装药台车台账', '远程起爆控制记录'] },
  { standard: '附件2', itemCode: 'A4-3', category: 4, requirement: '铲装作业应用遥控挖掘机或遥控装载机等装备', mandatory: '组选', evidenceHint: ['遥控挖机与装载机台账', '远程操控日志'] },
  { standard: '附件2', itemCode: 'A4-4', category: 4, requirement: '二次破碎作业应用遥控破碎台车等装备', mandatory: '组选', evidenceHint: ['遥控破碎台车台账', '作业运行记录'] },
  { standard: '附件2', itemCode: 'A5-1', category: 5, requirement: '运输作业应用无人驾驶矿用卡车、智能带式输送机或智能有轨电机车等装备', mandatory: '组选', evidenceHint: ['无人矿卡编队台账', '智能调度系统截图', '防碰撞与运行日志'] },
  { standard: '附件2', itemCode: 'A6-1', category: 6, requirement: '破碎作业应用智能破碎装备', mandatory: '组选', evidenceHint: ['智能破碎装备台账', '破碎站无人值守运行记录'] },
  { standard: '附件2', itemCode: 'A7-1', category: 7, requirement: '排土作业应用遥控推土机或遥控排土机', mandatory: '组选', evidenceHint: ['遥控推土机与排土机台账', '排土场远程控制记录'] },
  { standard: '附件2', itemCode: 'A8-1', category: 8, requirement: '适用于凹陷露天矿：应用智能防排水系统', mandatory: '条件必选', evidenceHint: ['防排水系统验收报告', '排水泵房远程监控记录', '水文地质条件说明（判定是否适用）'] },
  { standard: '附件2', itemCode: 'A8-2', category: 8, requirement: '供配电应用数据采集与监视控制系统（SCADA）', mandatory: '必选', evidenceHint: ['SCADA系统截图', '供配电监控点位表'] },
  { standard: '附件2', itemCode: 'A8-3', category: 8, requirement: '其他辅助作业应用智能平路机、智能洒水车等装备', mandatory: '可选', evidenceHint: ['智能平路机与洒水车台账'] },
  { standard: '附件2', itemCode: 'A9-1', category: 9, requirement: '人员行为监控应用AI视频、电子围栏、无人机等技术', mandatory: '必选', evidenceHint: ['AI视频识别告警记录', '电子围栏与定位系统截图', '无人机巡检记录'] },
  { standard: '附件2', itemCode: 'A9-2', category: 9, requirement: '设备状态监控应用设备在线监测、AI视频、机器人等技术', mandatory: '必选', evidenceHint: ['设备在线监测点位与报警记录', '巡检机器人运行记录'] },
  { standard: '附件2', itemCode: 'A9-3', category: 9, requirement: '环境因素监控应用AI视频、边坡监测、多源数据融合、无人机等技术', mandatory: '必选', evidenceHint: ['边坡监测数据', '多源数据融合平台截图', '无人机巡检报告', '环境传感台账'] },
  { standard: '附件2', itemCode: 'A10-1', category: 10, requirement: '综合管控平台具备安全管理模块', mandatory: '必选', evidenceHint: ['安全管理模块功能截图', '隐患闭环记录'] },
  { standard: '附件2', itemCode: 'A10-2', category: 10, requirement: '综合管控平台具备生产管理模块', mandatory: '必选', evidenceHint: ['生产管理模块截图', '生产调度记录'] },
  { standard: '附件2', itemCode: 'A10-3', category: 10, requirement: '综合管控平台具备设备管理模块', mandatory: '必选', evidenceHint: ['设备管理模块截图', '设备台账'] },
  { standard: '附件2', itemCode: 'A10-4', category: 10, requirement: '综合管控平台具备应急救援模块', mandatory: '必选', evidenceHint: ['应急救援模块截图', '应急预案与演练记录'] },
  { standard: '附件2', itemCode: 'A10-5', category: 10, requirement: '综合管控平台具备实验室化验分析管理模块', mandatory: '必选', evidenceHint: ['化验分析管理模块截图', '检测报告台账'] },
  { standard: '附件2', itemCode: 'A10-6', category: 10, requirement: '综合管控平台具备数字孪生模块', mandatory: '必选', evidenceHint: ['数字孪生场景截图', '实时数据联动证明'] },
  { standard: '附件2', itemCode: 'A10-7', category: 10, requirement: '综合管控平台具备分析决策模块', mandatory: '必选', evidenceHint: ['分析决策看板截图', '决策报表'] },
  { standard: '附件2', itemCode: 'A10-8', category: 10, requirement: '综合管控平台具备其他扩展模块', mandatory: '可选', evidenceHint: ['扩展模块清单'] },
  { standard: '附件1', itemCode: 'B1', category: 'core', requirement: '建立覆盖地质、设计、计划、生产、安全的全流程智能管控平台与数字孪生系统', mandatory: '必选', evidenceHint: ['平台功能清单与截图', '五环节数据贯通证明', '数字孪生验收报告'] },
  { standard: '附件1', itemCode: 'B2', category: 'core', requirement: '在穿孔、爆破、铲装、运输（无人驾驶矿卡）、破碎、排土等核心环节至少实现2个少人化或无人化作业', mandatory: '必选', evidenceHint: ['少人与无人化环节清单', '远程遥控或无人驾驶运行日志', '减员对比数据'] },
  { standard: '附件1', itemCode: 'B3', category: 'core', requirement: '部署边坡雷达、无人机、智能传感网络构成的立体监测预警系统，覆盖高陡边坡（≥150米）与排土场', mandatory: '必选', evidenceHint: ['边坡雷达部署与监测数据', '无人机巡检记录', '智能传感网点位表', '预警联动闭环记录'] },
  { standard: '正文', itemCode: 'C1', category: 'text', requirement: '按照《指南》和《分类分级指引》要求，“一矿一档”建立智能化建设基础数据库，全面掌握矿山现有条件；开采条件、规模、灾害等因素发生重大变化时，立即组织补充调查并相应调整建设方案和要求', mandatory: '必选', evidenceHint: ['一矿一档基础数据库截图', '矿山基本情况台账', '变更调查与方案调整记录'] },
  { standard: '正文', itemCode: 'C2', category: 'text', requirement: '以《指南》为依据编制“一矿一策”智能化建设方案（2026—2028年），明确总体目标、建设内容、技术路径、投资概算（分年度）、进度安排、责任主体及预期成效（含减人目标）；填写《金属非金属矿山智能化建设方案表》（附件2），连同方案逐级报送属地县、市级应急管理部门审核后，上报省应急管理厅', mandatory: '必选', evidenceHint: ['一矿一策建设方案文本', '附件2露天矿山方案表（盖章）', '县与市审核回执', '省厅报送记录'] },
  { standard: '正文', itemCode: 'C3', category: 'text', requirement: '以矿山安全设施设计确定的劳动定员（或现状实际在岗人数）为基数，通过智能化升级改造、险累苦脏岗位机器人替代、生产系统优化整合等措施，减少露天采场等危险区域直接作业人员数量，实现“机械化换人、自动化减人、智能化无人”', mandatory: '必选', evidenceHint: ['劳动定员基数文件', '减员前后人数对比', '岗位机器人替代清单', '减员成效统计'] },
  { standard: '正文', itemCode: 'C4', category: 'text', requirement: '依据开采矿种、生产规模、服务年限、开采条件、灾害特点、采矿方法、技术装备能力等维度，按《分类分级指引》判定为Ⅰ类（引领示范/大型及以上矿山）', mandatory: '必选', evidenceHint: ['分类分级自评表', '规模与服务年限证明', '高陡边坡与排土场重大风险辨识材料'] }
];

export const B2_GROUP = ['A4-1', 'A4-2', 'A4-3', 'A4-4', 'A5-1', 'A6-1', 'A7-1'];

const DEFAULT_STATUS = {
  'A2-2': 'partial',
  'A2-3': 'partial',
  'A4-4': 'partial',
  'A8-1': 'partial',
  'C4': 'unassessed'
};

const DEFAULT_EVIDENCE = {
  'A1-1': ['工业以太网+5G专网+Wi-Fi6+UWB定位', '覆盖采场/运输道路/排土场/破碎站/办公区'],
  'A1-2': ['服务器/网络/存储/安全防护设备台账', '资源虚拟化与云化部署清单'],
  'A1-3': ['统一编码与数据字典', '采集、治理、应用、安全闭环规则'],
  'A2-1': ['地质信息感知与隐蔽致灾因素台账', '无人机倾斜摄影与遥感测绘成果'],
  'A2-2': ['三维透明地质模型已建模', '需补充三维可视化编辑接口与模型验收记录'],
  'A2-3': ['资源储量台账已建立', '需补充储量三维可视化管理截图'],
  'A3-1': ['三维开采设计文件', '设计审查记录'],
  'A3-2': ['年度/月度生产计划', '三维可视化计划看板'],
  'A4-1': ['8台智能潜孔钻机', '远程操控运行日志'],
  'A4-2': ['爆破设计软件与远程起爆记录', '警戒区电子围栏'],
  'A4-3': ['14台遥控电铲/装载机', '集控室远程操控日志'],
  'A4-4': ['二次破碎作业由智能破碎装备覆盖', '需补充遥控破碎台车专项台账'],
  'A5-1': ['46台纯电无人驾驶矿卡编队', '智能调度与防碰撞运行日志'],
  'A6-1': ['3座智能破碎站无人值守', '皮带智能调速记录'],
  'A7-1': ['8台遥控推土机', '排土场远程控制与位移监测记录'],
  'A8-1': ['智能防排水系统与SCADA联动', '排水泵房无人值守待现场验收'],
  'A8-2': ['供配电SCADA接入完成', '监控点位表'],
  'A8-3': ['智能平路机与洒水车台账'],
  'A9-1': ['AI视频识别未戴安全帽/越界', 'UWB定位与电子围栏'],
  'A9-2': ['设备在线监测与健康诊断', '设备异常报警记录'],
  'A9-3': ['边坡雷达+GNSS+裂缝计数据', '多源数据融合看板', '无人机巡检报告'],
  'A10-1': ['安全管理模块', '隐患闭环记录'],
  'A10-2': ['生产管理模块', '生产调度记录'],
  'A10-3': ['设备管理模块', '设备台账'],
  'A10-4': ['应急救援模块', '预案与演练记录'],
  'A10-5': ['实验室化验分析管理模块', '检测报告台账'],
  'A10-6': ['数字孪生模块', '现场数据实时联动'],
  'A10-7': ['分析决策看板', '决策报表'],
  'A10-8': ['一矿一档与建设方案扩展模块'],
  'B1': ['五环节贯通：地质→设计→计划→生产→安全', '数字孪生底座已建成'],
  'B2': ['组选项达标，详见组选明细'],
  'B3': ['边坡雷达+GNSS+裂缝计+智能传感网', '无人机巡检与预警联动'],
  'C1': ['一矿一档基础数据库', '设备/人员/传感/隐患台账'],
  'C2': ['一矿一策建设方案表（2026—2028）', '10大类建设内容、分年度投资与减人目标'],
  'C3': ['劳动定员486人降至243人，减员50%', '岗位机器人替代清单'],
  'C4': ['需补充分类分级自评表与省厅评审留痕']
};

function scoreOf(status) {
  if (status === 'met') return 100;
  if (status === 'partial') return 80;
  return 0;
}
function gapOf(status, rule) {
  if (status === 'met') return '';
  if (status === 'na') return '条件不成立，不计入评分分母';
  if (status === 'unassessed') return `${rule.requirement.slice(0, 40)}…：待补充自评材料并留痕`;
  if (status === 'partial') return '部分证据待补，详见证据清单中的“需补充”项';
  return `未满足：${rule.requirement.slice(0, 40)}…`;
}

export function assessCompliance(ctx = {}, options = {}) {
  const statuses = options.statuses || {};
  const evidenceMap = options.evidence || {};
  const pitType = options.pitType ?? ctx.mine?.pitType ?? '凹陷露天矿';
  const fiveStageLinked = options.fiveStageLinked ?? ctx.platform?.fiveStageLinked ?? false;
  const items = RULES.map((rule) => {
    let status = statuses[rule.itemCode] || DEFAULT_STATUS[rule.itemCode] || 'met';
    if (rule.itemCode === 'A8-1' && pitType === '山坡露天矿') status = 'na';
    const satisfied = status === 'met';
    return {
      ...rule,
      status,
      satisfied,
      score: scoreOf(status),
      evidence: evidenceMap[rule.itemCode] || DEFAULT_EVIDENCE[rule.itemCode] || [],
      gap: gapOf(status, rule),
      assessedAt: new Date().toISOString(),
      assessor: '系统自评'
    };
  });
  const by = (code) => items.find((i) => i.itemCode === code);

  const groupMet = B2_GROUP.map(by).filter((i) => i.satisfied);
  const b2 = by('B2');
  b2.satisfied = groupMet.length >= 2;
  b2.status = b2.satisfied ? 'met' : 'unmet';
  b2.score = Math.min(100, Math.round(groupMet.length / 2 * 100));
  b2.evidence = groupMet.map((i) => i.itemCode + ' ' + i.requirement);
  b2.gap = b2.satisfied ? '' : `组选项仅 ${groupMet.length} 项达标，需至少 2 项`;

  const sensors = ctx.sensors || [];
  const equipment = ctx.equipment || [];
  const hasRadar = sensors.some((s) => s.type === 'SLOPE_RADAR' && s.status !== 'offline');
  const hasSlopeSensor = sensors.some((s) => ['GNSS', 'CRACKMETER'].includes(s.type) && s.status !== 'offline');
  const hasDrone = equipment.some((e) => e.type === 'UAV');
  const highSlope = (ctx.mine?.maxSlopeHeight || 0) >= 150;
  const b3 = by('B3');
  b3.satisfied = by('A9-3').satisfied && hasRadar && hasSlopeSensor && hasDrone && highSlope;
  b3.status = b3.satisfied ? 'met' : 'unmet';
  b3.score = b3.satisfied ? 100 : 0;
  b3.evidence = [
    `边坡雷达：${hasRadar ? '已部署' : '缺失'}`,
    `GNSS/裂缝计：${hasSlopeSensor ? '已部署' : '缺失'}`,
    `无人机：${hasDrone ? '已接入' : '缺失'}`,
    `高陡边坡：${ctx.mine?.maxSlopeHeight || 0}m`
  ];
  b3.gap = b3.satisfied ? '' : '需同时具备边坡雷达、无人机、智能传感网与≥150m高陡边坡覆盖';

  const b1 = by('B1');
  b1.satisfied = by('A10-6').satisfied && fiveStageLinked;
  b1.status = b1.satisfied ? 'met' : 'unmet';
  b1.score = b1.satisfied ? 100 : 0;
  b1.evidence = (ctx.platform?.links || ['地质', '设计', '计划', '生产', '安全']).map((s) => `五环节贯通：${s}`);
  b1.gap = b1.satisfied ? '' : '需验证地质→设计→计划→生产→安全五环节数据贯通';

  const pool = items.filter((i) => i.status !== 'na' && i.mandatory !== '可选');
  const totalScore = pool.length ? Math.round(pool.reduce((a, i) => a + i.score, 0) / pool.length) : 0;
  const blocking = items.filter((i) => i.mandatory !== '可选' && !i.satisfied && i.status !== 'na');
  const gaps = blocking.map((i) => ({ itemCode: i.itemCode, standard: i.standard, status: i.status, requirement: i.requirement, gap: i.gap }));
  const standardCounts = items.reduce((a, i) => { a[i.standard] = (a[i.standard] || 0) + 1; return a; }, {});

  return {
    items,
    totalScore,
    blocking,
    gaps,
    poolSize: pool.length,
    pitType,
    fiveStageLinked,
    standardCounts,
    assessedAt: new Date().toISOString()
  };
}
