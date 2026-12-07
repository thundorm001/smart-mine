// 智慧矿山运行期多 Agent 管理角色：角色、任务、消息、人工确认与协同关系。
// 角色不是替代现有业务模块，而是在业务模块之上形成可审计的自动协同层。
import { query, create, update, executeDb, audit, nowIso } from './database.js';

const parseJson = (value, fallback = []) => {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};

const roleDefs = [
  { id: 'AG-DISPATCH', name: '生产调度 Agent', domain: '生产', mission: '平衡采剥、运输、破碎、筛分、制砂、洗砂、装车节拍，给出工序调速与库存调度建议', authority: '建议级；低风险皮带调速可执行', inputs: ['processStages', 'products', 'dispatchOrders', 'equipment'], outputs: ['调度建议', '工序限速指令', '库存预警'], linked_views: ['production', 'line', 'dashboard'], color: '#00d4ff' },
  { id: 'AG-SAFETY', name: '安全管控 Agent', domain: '安全', mission: '融合边坡、人员定位、AI视频、隐患台账，识别风险升级并触发闭环派单', authority: '告警级；紧急场景可建议封控', inputs: ['sensors', 'personnel', 'hazards', 'alarms'], outputs: ['安全告警', '隐患派单', '封控建议'], linked_views: ['safety', 'risk', 'slope'], color: '#ff5470' },
  { id: 'AG-EQUIP', name: '设备健康 Agent', domain: '设备', mission: '基于设备健康指数、RUL、振动温度与工单记录生成预测性维护计划', authority: '建议级；工单需人工确认', inputs: ['equipmentHealth', 'maintenanceOrders', 'equipment'], outputs: ['预测性维护工单', '备件建议'], linked_views: ['equipment', 'highend'], color: '#a78bfa' },
  { id: 'AG-ENERGY', name: '能耗碳排 Agent', domain: '绿色低碳', mission: '优化峰谷用电、皮带调速、水循环与碳排强度，识别异常能耗', authority: '建议级；联动环保规则', inputs: ['energyMeters', 'energy', 'carbon', 'water'], outputs: ['节能建议', '碳排分析', '水循环优化'], linked_views: ['green', 'carbon'], color: '#22d3a5' },
  { id: 'AG-QUALITY', name: '质量闭环 Agent', domain: '质量', mission: '根据在线检测、级配、含泥量、压碎值等数据给出配矿和工艺纠偏建议', authority: '建议级；质量批次可锁定', inputs: ['qualityBatches', 'blendPlans', 'processStages'], outputs: ['质量纠偏', '配矿调整', '批次锁定'], linked_views: ['line', 'quality'], color: '#ffb020' },
  { id: 'AG-ENV', name: '环保复垦 Agent', domain: '环保', mission: '监测扬尘、噪声、废水、固废和复垦指标，触发喷淋、除尘、生产折减联动', authority: '联动级；按规则自动执行', inputs: ['dustNoise', 'waste', 'reclamation', 'water'], outputs: ['环保联动事件', '复垦建议'], linked_views: ['green', 'environment'], color: '#4fd1c5' },
  { id: 'AG-EMERGENCY', name: '应急处置 Agent', domain: '应急', mission: '根据告警级别、位置和预案生成处置路径、人员撤离和救援资源调度方案', authority: '辅助决策；指挥员最终确认', inputs: ['alarms', 'events', 'emergencyPlans', 'personnel'], outputs: ['处置方案', '撤离清单', '资源调度'], linked_views: ['emergency', 'risk'], color: '#ff8ea1' },
  { id: 'AG-GOVERNANCE', name: '数据治理 Agent', domain: '治理', mission: '巡检数据源、映射、质量规则、主数据快照和血缘，生成治理问题并跟踪闭环', authority: '治理级；可派发治理问题', inputs: ['data_sources', 'point_mappings', 'quality_rules', 'lineage'], outputs: ['治理问题', '质量评估', '血缘缺口'], linked_views: ['admin'], color: '#3d8bff' },
  { id: 'AG-TWIN', name: '孪生建模 Agent', domain: '数字孪生', mission: '维护SO对象、照片参数、图层、镜头和IoT点位绑定，校验布局与版本冲突', authority: '编辑级；需expectedRev乐观锁', inputs: ['sceneObjects', 'photoReferences', 'iotDevices'], outputs: ['模型更新建议', '布局校验', '点位绑定'], linked_views: ['scene3d', 'twin'], color: '#63b3ed' }
];

const taskDefs = [
  ['AGT-001', 'AG-DISPATCH', '破碎站产能波动滚动调度', 'optimization', '高', 'OEE低于阈值', '运行', 'pending'],
  ['AGT-002', 'AG-SAFETY', '北排土场位移升级复核', 'safety', '高', 'GNSS/SLOPE_RADAR告警', '运行', 'pending'],
  ['AGT-003', 'AG-EQUIP', 'E-0069破碎机轴承趋势预测', 'maintenance', '中', 'RUL低于800h', '运行', 'pending'],
  ['AGT-004', 'AG-ENERGY', '峰谷电价下皮带调速优化', 'energy', '中', '电价峰段', '待命', 'pending'],
  ['AGT-005', 'AG-QUALITY', '机制砂含泥量纠偏', 'quality', '高', '在线质检接近上限', '运行', 'pending'],
  ['AGT-006', 'AG-ENV', '粉尘联动喷淋与产量折减复核', 'environment', '中', 'PM10接近限值', '运行', 'pending'],
  ['AGT-007', 'AG-EMERGENCY', '边坡红色预警预案匹配', 'emergency', '高', '红色告警', '待命', 'pending'],
  ['AGT-008', 'AG-GOVERNANCE', '点位映射血缘缺口巡检', 'governance', '低', '每日治理巡检', '运行', 'pending'],
  ['AGT-009', 'AG-TWIN', '高保真对象照片绑定补齐', 'twin', '低', '新建SO对象', '待命', '待处理']
];

const messageDefs = [
  ['AGM-001', 'AG-DISPATCH', 'AG-EQUIP', '设备状态共享', '破碎站产能下降12%，请核查设备健康趋势', 'info'],
  ['AGM-002', 'AG-EQUIP', 'AG-DISPATCH', '维护窗口建议', 'E-0069建议在未来8小时内安排30分钟检修', 'warning'],
  ['AGM-003', 'AG-SAFETY', 'AG-EMERGENCY', '风险升级', '北排土场位移持续上升，建议预案预加载', 'critical'],
  ['AGM-004', 'AG-EMERGENCY', 'AG-DISPATCH', '作业限流', '建议北排土场相关运输线限速并加密巡检', 'warning'],
  ['AGM-005', 'AG-QUALITY', 'AG-DISPATCH', '工艺纠偏', '机制砂含泥量偏高，建议调整洗砂水量和给料比例', 'info'],
  ['AGM-006', 'AG-ENV', 'AG-ENERGY', '环保联动', '喷淋系统启动将增加短时用电，请纳入能耗核算', 'info'],
  ['AGM-007', 'AG-GOVERNANCE', 'AG-TWIN', '点位血缘', '3个孪生对象缺IoT点位绑定，请补齐soId映射', 'warning'],
  ['AGM-008', 'AG-TWIN', 'AG-GOVERNANCE', '模型版本', '孪生场景版本已更新，建议同步快照和血缘记录', 'info']
];

function ensureSeed() {
  const t = nowIso();
  if (!query('SELECT COUNT(*) AS n FROM agent_roles')[0].n) {
    for (const role of roleDefs) {
      executeDb('INSERT OR IGNORE INTO agent_roles(id,name,domain,mission,authority,inputs,outputs,linked_views,color,status,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?,?)', [
        role.id, role.name, role.domain, role.mission, role.authority,
        JSON.stringify(role.inputs), JSON.stringify(role.outputs), JSON.stringify(role.linked_views), role.color, 'active', t, t
      ]);
    }
  }
  if (!query('SELECT COUNT(*) AS n FROM agent_tasks')[0].n) {
    for (const [id, agentId, title, type, priority, trigger, status, taskStatus] of taskDefs) {
      executeDb('INSERT OR IGNORE INTO agent_tasks(id,agent_id,title,type,priority,trigger,status,input,output,created_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [
        id, agentId, title, type, priority, trigger, taskStatus,
        JSON.stringify({ mode: status, source: 'seed' }), '', t, null
      ]);
    }
  }
  if (!query('SELECT COUNT(*) AS n FROM agent_messages')[0].n) {
    for (const [id, from, to, topic, content, level] of messageDefs) {
      executeDb('INSERT OR IGNORE INTO agent_messages(id,from_agent,to_agent,topic,content,level,status,ts) VALUES(?,?,?,?,?,?,?,?)', [
        id, from, to, topic, content, level, 'read', t
      ]);
    }
  }
  executeDb("UPDATE agent_tasks SET status='pending' WHERE status IN ('待处理','待命')");
  executeDb("UPDATE agent_tasks SET status='running' WHERE status='运行'");
  audit('system', 'seed', 'agents', `多Agent运行角色：${roleDefs.length}角色/${taskDefs.length}任务/${messageDefs.length}协同消息`);
}
ensureSeed();

export function roles() {
  return query("SELECT * FROM agent_roles WHERE status!='deleted' ORDER BY id").map((r) => ({
    ...r, inputs: parseJson(r.inputs), outputs: parseJson(r.outputs), linkedViews: parseJson(r.linked_views)
  }));
}
export function tasks() {
  return query("SELECT * FROM agent_tasks WHERE status!='deleted' ORDER BY created_at DESC").map((t) => ({
    ...t, input: parseJson(t.input, {}), output: parseJson(t.output, {})
  }));
}
export function messages() {
  return query("SELECT * FROM agent_messages WHERE status!='deleted' ORDER BY ts DESC");
}
export function summary() {
  const rs = roles(), ts = tasks(), ms = messages();
  const overrides = query("SELECT COUNT(*) AS n FROM audit_logs WHERE target LIKE 'agent:%' AND action IN ('respond','dispatch')")[0].n;
  return {
    roles: rs.length, activeRoles: rs.filter((r) => r.enabled && r.status === 'active').length,
    tasks: ts.length, pending: ts.filter((t) => t.status === 'pending').length,
    running: ts.filter((t) => t.status === 'running').length,
    done: ts.filter((t) => t.status === 'done').length,
    messages: ms.length, critical: ms.filter((m) => m.level === 'critical').length,
    humanOverrides: overrides, domains: new Set(rs.map((r) => r.domain)).size
  };
}
export function collaborationGraph() {
  const rs = roles(), ms = messages();
  const index = new Map(rs.map((r, i) => [r.id, i]));
  const nodes = rs.map((r, i) => ({
    id: r.id, name: r.name, domain: r.domain, color: r.color,
    x: 120 + (i % 5) * 180, y: 90 + Math.floor(i / 5) * 170,
    status: r.enabled && r.status === 'active' ? 'online' : 'offline'
  }));
  const links = ms.map((m, i) => ({
    id: m.id, source: m.from_agent, target: m.to_agent, topic: m.topic, level: m.level,
    valid: index.has(m.from_agent) && index.has(m.to_agent), index: i
  }));
  return { nodes, links };
}
export function auditTrail(limit = 30) {
  return query("SELECT ts,actor,action,target,detail,result FROM audit_logs WHERE target LIKE 'agent:%' ORDER BY ts DESC LIMIT ?", [limit]);
}

export function dispatchTask(body = {}, actor = 'operator') {
  const role = query('SELECT * FROM agent_roles WHERE id=?', [body.agentId || body.agent_id])[0];
  if (!role) return { ok: false, code: 'AGENT_NOT_FOUND' };
  const t = nowIso();
  const id = `AGT-${String(Date.now()).slice(-6)}`;
  const task = create('agentTasks', {
    id, agent_id: role.id, title: body.title || `${role.name}临时任务`, type: body.type || 'manual',
    priority: body.priority || '中', trigger: body.trigger || '人工下发', status: 'pending',
    input: JSON.stringify({ source: 'operator', actor, payload: body.payload || {} }), output: '',
    created_at: t, completed_at: null
  }, actor);
  if (!task.ok) return task;
  const msg = create('agentMessages', {
    id: `AGM-${String(Date.now()).slice(-6)}`, from_agent: 'human-operator', to_agent: role.id,
    topic: '任务下发', content: task.item.title, level: task.item.priority === '高' ? 'warning' : 'info',
    status: 'sent', ts: t
  }, actor);
  audit(actor, 'dispatch', `agent:${role.id}`, `${id} ${task.item.title}`);
  return { ok: true, task: task.item, message: msg.item || null, summary: summary() };
}

export function respondTask(id, body = {}, actor = 'operator') {
  const task = query('SELECT * FROM agent_tasks WHERE id=?', [id])[0];
  if (!task) return { ok: false, code: 'NOT_FOUND' };
  const t = nowIso();
  const decision = body.decision || 'approved';
  const status = decision === 'rejected' ? 'rejected' : 'done';
  const output = { decision, note: body.note || '', result: body.result || (decision === 'approved' ? '按建议执行' : '人工驳回') };
  const r = update('agentTasks', id, { status, output: JSON.stringify(output), completed_at: t }, actor);
  if (!r.ok) return r;
  const msg = create('agentMessages', {
    id: `AGM-${String(Date.now()).slice(-6)}`, from_agent: task.agent_id, to_agent: 'human-operator',
    topic: decision === 'rejected' ? '建议被驳回' : '任务已闭环', content: `${task.title}：${output.result}`,
    level: decision === 'rejected' ? 'warning' : 'info', status: 'sent', ts: t
  }, actor);
  audit(actor, 'respond', `agent:${task.agent_id}`, `${id} ${decision}`);
  return { ok: true, task: { ...r.item, output }, message: msg.item || null, summary: summary() };
}
