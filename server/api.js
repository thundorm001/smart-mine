import { state, tick, summarize } from './data.js';
import { assessCompliance } from './complianceRules.js';
import {
  productionSummary, clearGreenLinkage, clearProductionDerate, greenLinkageTest,
  updateGreenAccounting, evaluateGreenTriggers
} from './production.js';
import { videoSources, checkVideoSource, checkAllVideoSources, videoSummary } from './video.js';
import {
  databaseInfo, stats as governanceStats, interopFlow, list as dbList,
  create as dbCreate, update as dbUpdate, remove as dbRemove,
  runSyncTask, evaluateQuality, resources as dbResources,
  login as govLogin, publicUser as govPublicUser, currentActor as govActor,
  nowIso, queryOne, executeDb, hashAdminPassword
} from './database.js';
import {
  sceneObjects, operationLog, beltRoutes, twin, photoReferences,
  createObject, updateObject, moveObject, adjustParam, deleteObject, undo, resetScene,
  twinSummary, applyAdjustment, undoOperation, redoOperation, rollback, commitScene,
  validateLayout, model3dSummary, sceneNodes, captureBackends, twinStrategy
} from './twin3d.js';
import {
  iotSummary, protocolAdapters, devices as iotDevices, points as iotPoints,
  iotLineage, registerDevice, updateDevice, removeDevice, registerPoint,
  testDevice, testPoint, testAll
} from './iot.js';
import {
  summary as agentsSummary, roles as agentRoles, tasks as agentTasks,
  messages as agentMessages, collaborationGraph as agentGraph, auditTrail as agentAuditTrail,
  dispatchTask, respondTask
} from './agents.js';

const clients = new Set();

function json(res, data, code = 200) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
  return true;
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
  });
}

function cloneParams(v) { return JSON.parse(JSON.stringify(v || {})); }
function roundBalance(stages) {
  if (!stages?.length) return 0;
  const rates = stages.map((s) => s.actual / (s.derate?.factor || 1) / (s.capacity || 1));
  return Number((1 - (Math.max(...rates) - Math.min(...rates))).toFixed(3));
}
function qualityStats() {
  const batches = state.qualityBatches;
  const pass = batches.filter((b) => b.verdict === 'pass' || b.result === 'qualified').length;
  const fails = batches.filter((b) => b.verdict !== 'pass' && b.result !== 'qualified').map((b) => b.id);
  return {
    passRate: batches.length ? Number((pass / batches.length * 100).toFixed(1)) : 0,
    total: batches.length,
    trend: [{ date: '2026-12-07', passRate: batches.length ? Number((pass / batches.length * 100).toFixed(1)) : 0 }],
    byMetric: {
      clay: batches.filter((b) => (b.tests?.clayContent ?? b.mud) <= 1).length,
      stonePowder: batches.filter((b) => (b.tests?.stonePowder ?? b.stonePowder) <= 10).length,
      crushValue: batches.filter((b) => (b.tests?.crushValue ?? b.crushValue) <= 16).length,
      flaky: batches.filter((b) => (b.tests?.flakyRatio ?? b.flaky) <= 10).length,
      moisture: batches.filter((b) => (b.tests?.moisture ?? b.moisture) <= 6).length
    },
    failReasons: fails
  };
}

export function addSseClient(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*'
  });
  res.write(`event: hello\ndata: ${JSON.stringify({ time: Date.now(), tick: state.tickCount, revision: state.revision, rev: state.revision })}\n\n`);
  clients.add(res);
  req.on('close', () => clients.delete(res));
}

export function broadcastEdit(result, type = 'param', targetId = '', patch = {}, actor = 'dispatcher') {
  if (!result?.ok) return;
  const payload = JSON.stringify({
    opId: result.opId, type, targetId, patch,
    version: result.revision, revision: result.revision, rev: result.revision,
    actor, at: new Date().toISOString()
  });
  for (const res of clients) res.write(`event: model3d\ndata: ${payload}\n\n`);
}

export function broadcast() {
  const payload = JSON.stringify({
    kpi: summarize().kpi,
    productionKpi: productionSummary(state),
    green: { score: state.greenScore.total, grade: state.greenScore.grade, energyIntensity: state.energy.intensity, carbonIntensity: state.carbon.intensity, recycleRate: state.water.recycleRate },
    linkageEvents: state.dustNoise.linkageEvents.slice(0, 8),
    video: videoSummary(),
    hdmap: {
      summary: summarize().hdMap,
      units: state.mobileUnits.map((u) => ({ id: u.id, plate: u.plate, operationId: u.operationId, status: u.status, speed: u.speed, x: u.x, y: u.y, geo: u.geo, hdMap: u.hdMap })),
      vehicles: state.vehicles.map((v) => ({ id: v.id, plate: v.plate, operationId: v.operationId, status: v.status, speed: v.speed, x: v.x, y: v.y, geo: v.geo, hdMap: v.hdMap }))
    },
    twin3d: { version: state.revision, revision: state.revision, rev: state.revision, updatedAt: twinSummary().updatedAt, objectCount: twinSummary().objectCount },
    sceneVersion: state.revision,
    revision: state.revision, rev: state.revision,
    alarms: state.alarms.slice(0, 8),
    tick: state.tickCount,
    time: Date.now()
  });
  for (const res of clients) {
    res.write(`event: telemetry\ndata: ${payload}\n\n`);
  }
}

export async function handleApi(req, res, pathname) {
  if (!pathname.startsWith('/api/')) return false;
  const method = req.method || 'GET';
  const parts = pathname.split('/').filter(Boolean);

  if (pathname === '/api/stream') { addSseClient(req, res); return true; }

  if (method === 'GET') {
    if (pathname === '/api/overview') return json(res, summarize());
    if (pathname === '/api/dashboard') {
      const summary = summarize();
      return json(res, {
        summary, ...summary,
        zones: state.zones, sensors: state.sensors, equipment: state.equipment,
        vehicles: state.vehicles, mobileUnits: state.mobileUnits, hdMap: state.hdMap,
        personnel: state.personnel, fences: state.fences,
        risks: state.risks, hazards: state.hazards, emergencyPlans: state.emergencyPlans,
        events: state.events, automatedOperations: state.automatedOperations,
        production: state.production, compliance: state.compliance,
        complianceMeta: state.complianceMeta, platform: state.platform,
        productionLine: state.productionLine, processStages: state.processStages,
        products: state.products, qualityBatches: state.qualityBatches, blendPlans: state.blendPlans,
        oeRecords: state.oeRecords, dispatchOrders: state.dispatchOrders,
        energyMeters: state.energyMeters, energy: state.energy, carbon: state.carbon,
        water: state.water, dustNoise: state.dustNoise, waste: state.waste,
        reclamation: state.reclamation, greenScore: state.greenScore,
        energyCarbon: state.energyCarbon, greenMetrics: state.greenMetrics,
        equipmentHealth: state.equipmentHealth, maintenanceOrders: state.maintenanceOrders,
        smartDecisions: state.smartDecisions,
        videoSources, videoSummary: videoSummary(),
        governance: governanceStats(), interopFlow: interopFlow(),
        scene3d: { objects: sceneObjects, summary: twinSummary(), operations: operationLog.slice(0, 30), photoReferences },
        twinCapture: { backends: captureBackends, strategy: twinStrategy },
        iot: iotSummary(), iotDevices: iotDevices(), iotPoints: iotPoints().slice(0, 120),
        iotAdapters: protocolAdapters(), iotLineage: iotLineage().slice(0, 120),
        agents: agentsSummary(), agentRoles: agentRoles(), agentTasks: agentTasks(),
        agentMessages: agentMessages().slice(0, 120), agentGraph: agentGraph(),
        constructionPlan: state.constructionPlan, construction: state.constructionPlan, alarms: state.alarms,
        tick: state.tickCount, startedAt: state.startedAt
      });
    }
    const nested = {
      '/api/green/overview': { greenScore: state.greenScore, kpi: productionSummary(state), updatedAt: state.greenScore.assessedAt },
      '/api/green/energy': { energy: state.energy, energyMeters: state.energyMeters, trend: state.energy.trend },
      '/api/green/carbon': { carbon: state.carbon, factors: state.energy.factors, boundary: state.carbon.boundary },
      '/api/green/water': { water: state.water, pumps: state.water.pumps, sedimentPonds: state.water.sedimentPonds },
      '/api/green/dust-noise': { dustNoise: state.dustNoise, rules: state.greenMetrics.linkage },
      '/api/green/waste': state.waste,
      '/api/green/reclamation': state.reclamation,
      '/api/green/score': state.greenScore,
      '/api/production/flow': {
        stages: state.processStages.map((s) => ({ code: s.code, name: s.name, throughput: s.actual, capacity: s.capacity, bottleneck: s.actual / s.capacity < 0.86, derate: s.derate || null })),
        balanceRate: roundBalance(state.processStages)
      },
      '/api/production/kpi': productionSummary(state),
      '/api/quality/stats': qualityStats(),
      '/api/quality/blend': state.blendPlans,
      '/api/dispatch/orders': state.dispatchOrders,
      '/api/oee': { records: state.oeRecords, average: state.oeRecords[0]?.oee || 0 },
      '/api/admin/info': databaseInfo(),
      '/api/admin/stats': governanceStats(),
      '/api/admin/flow': interopFlow(),
      '/api/admin/governance': { stats: governanceStats(), flow: interopFlow() },
      '/api/iot/overview': { summary: iotSummary(), adapters: protocolAdapters() },
      '/api/iot/devices': { items: iotDevices(), summary: iotSummary() },
      '/api/iot/points': { items: iotPoints(), summary: iotSummary() },
      '/api/iot/adapters': { items: protocolAdapters() },
      '/api/iot/lineage': { items: iotLineage() },
      '/api/agents/overview': { summary: agentsSummary(), roles: agentRoles(), graph: agentGraph() },
      '/api/agents/roles': { items: agentRoles() },
      '/api/agents/tasks': { items: agentTasks(), summary: agentsSummary() },
      '/api/agents/messages': { items: agentMessages(), summary: agentsSummary() },
      '/api/agents/graph': agentGraph(),
      '/api/agents/audit': { items: agentAuditTrail() },
      '/api/video/sources': { sources: videoSources, summary: videoSummary() },
      '/api/twin/rev': { revision: state.revision, rev: state.revision, sceneVersion: state.revision },
      '/api/twin/ops': { ops: operationLog.slice(0, 50), total: operationLog.length },
      '/api/twin/scene': {
        rev: state.revision, revision: state.revision, sceneVersion: state.revision,
        nodes: [
          ...sceneNodes(),
          ...state.equipment.map((e) => ({ id: e.id, kind: 'equipment', type: e.type, x: e.x, y: e.y, z: 0, heightM: 0, status: e.status, load: e.load, health: e.health, params: {} })),
          ...state.sensors.map((s) => ({ id: s.id, kind: 'sensor', type: s.type, x: s.x, y: s.y, z: 0, heightM: 0, status: s.status, load: 0, health: 0, params: { value: s.value, unit: s.unit } })),
          ...state.processStages.map((s) => ({ id: s.code, kind: 'stage', type: 'processStage', x: 500, y: 300, z: 0, heightM: 0, status: s.status, load: s.actual, health: Number((s.oee * 100).toFixed(1)), params: cloneParams(s.params) }))
        ],
        beltRoutes, haulRoads: [
          { id: 'HR-01', points: [[280, 240], [430, 350], [620, 210]] },
          { id: 'HR-02', points: [[450, 470], [300, 520], [180, 560]] },
          { id: 'HR-03', points: [[620, 210], [760, 300], [760, 480]] }
        ],
        geometry: { objects: sceneObjects }, ts: Date.now()
      },
      '/api/model3d/summary': model3dSummary(),
      '/api/model3d/validate': { ok: validateLayout().length === 0, issues: validateLayout() },
      '/api/twin3d': { objects: sceneObjects, summary: twinSummary(), operations: operationLog.slice(0, 30), photoReferences }
    };
    if (nested[pathname]) return json(res, nested[pathname]);
    if (parts[1] === 'admin' && parts[2] && dbResources[parts[2]] && !parts[3]) {
      const items = dbList(parts[2]).map((row) => parts[2] === 'users' ? govPublicUser(row) : row);
      return json(res, { items, resource: parts[2] });
    }
    const map = {
      mine: state.mine, zones: state.zones, sensors: state.sensors,
      equipment: state.equipment, vehicles: state.vehicles, mobileUnits: state.mobileUnits, personnel: state.personnel,
      hdmap: { ...state.hdMap, summary: summarize().hdMap, units: state.mobileUnits },
      fences: state.fences, risks: state.risks, hazards: state.hazards,
      plans: state.emergencyPlans, events: state.events,
      operations: state.automatedOperations, production: state.production,
      compliance: state.compliance, complianceMeta: state.complianceMeta,
      'production-line': { line: state.productionLine, stages: state.processStages },
      quality: { batches: state.qualityBatches, products: state.products, kpi: productionSummary(state) },
      green: { metrics: state.greenMetrics, energyCarbon: state.energyCarbon },
      'equipment-health': { health: state.equipmentHealth, orders: state.maintenanceOrders },
      dispatch: state.dispatchOrders, decisions: state.smartDecisions,
      video: { sources: videoSources, summary: videoSummary() },
      'twin3d': { objects: sceneObjects, summary: twinSummary(), operations: operationLog.slice(0, 30), photoReferences },
      'production-summary': productionSummary(state),
      construction: state.constructionPlan, alarms: state.alarms
    };
    const key = map[parts[1]];
    if (key !== undefined) return json(res, key);
    if (pathname === '/api/twin') {
      return json(res, {
        zones: state.zones, fences: state.fences,
        benches: Array.from({ length: 12 }, (_, i) => ({
          id: `B${i + 1}`, name: `+${330 - i * 12}m台阶`,
          points: [[120 + i * 8, 100 + i * 32], [880 - i * 8, 100 + i * 32], [860 - i * 8, 132 + i * 32], [140 + i * 8, 132 + i * 32]],
          status: i < 8 ? 'active' : 'ready'
        })),
        haulRoads: [
          [[280, 240], [430, 350], [620, 210]],
          [[450, 470], [300, 520], [180, 560]],
          [[620, 210], [760, 300], [760, 480]]
        ],
        equipment: state.equipment.map((e) => ({ id: e.id, type: e.type, x: e.x, y: e.y, status: e.status })),
        sensors: state.sensors.filter((s) => ['GNSS', 'SLOPE_RADAR', 'CRACKMETER'].includes(s.type))
          .map((s) => ({ id: s.id, type: s.type, x: s.x, y: s.y, status: s.status }))
      });
    }
  }

  if (method === 'POST') {
    const body = await readBody(req);
    if (pathname === '/api/admin/login') {
      const r = govLogin(body.username, body.password);
      return json(res, r, r.ok ? 200 : 401);
    }
    const govToken = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    const govIdentity = govActor(govToken);
    if (parts[1] === 'admin' && process.env.MINE_GOV_AUTH === '1' && !govIdentity && pathname !== '/api/admin/login') {
      return json(res, { ok: false, code: 'UNAUTHORIZED', message: '需要有效的治理后台令牌' }, 401);
    }
    const govActorName = govIdentity?.username || body.actor || 'data01';

    if (pathname === '/api/iot/devices') return json(res, registerDevice(body), 201);
    if (pathname === '/api/iot/points') return json(res, registerPoint(body, govActorName), 201);
    if (pathname === '/api/iot/test-all') return json(res, testAll(govActorName));
    if (parts[1] === 'iot' && parts[2] === 'devices' && parts[4] === 'update') {
      const r = updateDevice(parts[3], body, govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'iot' && parts[2] === 'devices' && parts[4] === 'delete') {
      const r = removeDevice(parts[3], govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'iot' && parts[2] === 'devices' && parts[4] === 'test') {
      const r = testDevice(parts[3], govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'iot' && parts[2] === 'points' && parts[4] === 'test') {
      const r = testPoint(parts[3], govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (pathname === '/api/agents/tasks') return json(res, dispatchTask(body, govActorName), 201);
    if (parts[1] === 'agents' && parts[2] === 'tasks' && parts[4] === 'respond') {
      const r = respondTask(parts[3], body, govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }

    if (parts[1] === 'video' && parts[2] === 'sources' && parts[4] === 'check') {
      const src = await checkVideoSource(parts[3]);
      if (!src) return json(res, { ok: false, message: '视频源不存在' }, 404);
      return json(res, { ok: true, source: src, summary: videoSummary() });
    }
    if (parts[1] === 'video' && parts[2] === 'sources' && parts[4] === 'toggle') {
      const src = videoSources.find((s) => s.id === parts[3]);
      if (!src) return json(res, { ok: false, message: '视频源不存在' }, 404);
      src.enabled = body.enabled === undefined ? !src.enabled : Boolean(body.enabled);
      return json(res, { ok: true, source: src, summary: videoSummary() });
    }
    if (pathname === '/api/video/check-all') {
      const sources = await checkAllVideoSources();
      return json(res, { ok: true, sources, summary: videoSummary() });
    }
    const resultStatus = (r) => r?.ok ? 200 : (r?.code === 'REV_CONFLICT' ? 409 : 400);
    if (pathname === '/api/admin/quality/evaluate') {
      return json(res, evaluateQuality(state, govActorName));
    }
    if (parts[1] === 'admin' && parts[2] === 'sync' && parts[4] === 'run') {
      const r = runSyncTask(parts[3], govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'admin' && parts[2] === 'issues' && parts[4] === 'assign') {
      const r = dbUpdate('issues', parts[3], { status: 'processing', owner: body.assignee || govActorName }, govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'admin' && parts[2] === 'issues' && parts[4] === 'resolve') {
      const r = dbUpdate('issues', parts[3], { status: 'resolved', resolved_at: nowIso(), owner: body.resolution || govActorName }, govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'admin' && parts[2] === 'snapshots' && parts[4] === 'activate') {
      const target = queryOne('SELECT * FROM master_snapshots WHERE id=?', [parts[3]]);
      if (!target) return json(res, { ok: false, code: 'NOT_FOUND' }, 404);
      executeDb("UPDATE master_snapshots SET is_current=0 WHERE entity_type=? AND entity_id=?", [target.entity_type, target.entity_id]);
      const r = dbUpdate('snapshots', parts[3], { is_current: 1 }, govActorName);
      return json(res, r, r.ok ? 200 : 404);
    }
    if (parts[1] === 'admin' && parts[2] && dbResources[parts[2]]) {
      const resource = parts[2];
      if (!parts[3]) {
        if (resource === 'users' && body.password) body.password_hash = hashAdminPassword(body.password);
        const r = dbCreate(resource, body, govActorName);
        return json(res, r, r.ok ? 201 : 400);
      }
      if (parts[4] === 'update') {
        if (resource === 'users' && body.password) body.password_hash = hashAdminPassword(body.password);
        const r = dbUpdate(resource, parts[3], body, govActorName);
        return json(res, r, r.ok ? 200 : 404);
      }
      if (parts[4] === 'delete') {
        const r = dbRemove(resource, parts[3], govActorName);
        return json(res, r, r.ok ? 200 : 404);
      }
    }
    if (pathname === '/api/twin/adjust') {
      const r = applyAdjustment(body);
      if (r.ok) broadcastEdit(r, body.kind || 'param', body.targetId || body.id || r.object?.id || '', body.patches || {}, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/twin/adjust/undo') {
      const r = undoOperation(body);
      if (r.ok) broadcastEdit(r, 'undo', r.object?.id || '', {}, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/twin/rollback') {
      const r = rollback(body.targetRev, body);
      if (r.ok) broadcastEdit(r, 'rollback', '*', { targetRev: body.targetRev }, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/model3d/objects') {
      const r = applyAdjustment({ ...body, kind: body.kind || 'add' });
      if (r.ok) broadcastEdit(r, 'add', r.object?.id || '', body, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/model3d/undo') {
      const r = undoOperation(body);
      if (r.ok) broadcastEdit(r, 'undo', r.object?.id || '', {}, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/model3d/redo') {
      const r = redoOperation(body);
      if (r.ok) broadcastEdit(r, 'redo', r.object?.id || '', {}, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/model3d/commit') {
      const r = commitScene(body);
      if (r.ok) broadcastEdit(r, 'commit', '*', { message: body.message || '' }, body.actor || 'dispatcher');
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/model3d/validate') {
      const issues = validateLayout();
      return json(res, { ok: issues.length === 0, revision: state.revision, rev: state.revision, issues });
    }
    if (pathname === '/api/twin3d/objects') {
      const r = applyAdjustment({ ...body, kind: 'add' });
      if (r.ok) broadcastEdit(r, 'add', r.object?.id || '', body);
      return json(res, r.ok ? { ...r } : r, resultStatus(r));
    }
    if (parts[1] === 'twin3d' && parts[2] === 'objects' && parts[4]) {
      const id = parts[3];
      const action = parts[4];
      const kind = action === 'move' ? 'move' : action === 'delete' ? 'delete' : 'param';
      const r = applyAdjustment({ kind, targetId: id, patches: body, actor: body.actor });
      if (r.ok) broadcastEdit(r, kind, id, body);
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/twin3d/undo') {
      const r = undoOperation(body);
      if (r.ok) broadcastEdit(r, 'undo', r.object?.id || '', {});
      return json(res, r, resultStatus(r));
    }
    if (pathname === '/api/twin3d/reset') {
      const objects = resetScene();
      const r = { ok: true, revision: state.revision, rev: state.revision, objects, summary: twinSummary() };
      broadcastEdit(r, 'reset', '*', {});
      return json(res, r);
    }
    if (pathname === '/api/green/score/assess') {
      updateGreenAccounting(state);
      return json(res, { ok: true, greenScore: state.greenScore, total: state.greenScore.total, grade: state.greenScore.grade });
    }
    if (pathname === '/api/green/linkage/test') {
      const ev = greenLinkageTest(body.ruleId || 'GR-01', Number(body.value || 10));
      return json(res, { ok: true, event: ev });
    }
    if (pathname === '/api/green/linkage/override' && (body.linkageEventId || body.ruleId)) {
      const target = body.linkageEventId
        ? state.dustNoise.linkageEvents.find((e) => e.id === body.linkageEventId)
        : state.dustNoise.linkageEvents.find((e) => e.ruleId === body.ruleId && !e.clearedAt);
      if (!target) return json(res, { ok: false, message: '联动事件不存在' }, 404);
      if (body.enabled === false || body.mode === 'manual') clearGreenLinkage(target.id);
      else { target.mode = 'auto'; target.excludable = body.excludable === true; }
      clearProductionDerate(target.id, state);
      return json(res, { ok: true, event: target });
    }
    if (pathname === '/api/production/derate/clear' && (body.linkageEventId || body.id)) {
      const id = body.linkageEventId || body.id;
      clearProductionDerate(id, state);
      const ev = clearGreenLinkage(id);
      return json(res, { ok: true, event: ev });
    }
    if (pathname === '/api/quality/blend/optimize') {
      const plan = state.blendPlans.find((p) => p.type === (body.type || 'ore')) || state.blendPlans[0];
      if (body.targets) plan.targets = { ...plan.targets, ...body.targets };
      plan.deviation.grade = Number((0.008 + Math.random() * 0.012).toFixed(3));
      plan.status = 'applied'; plan.updatedAt = Date.now();
      return json(res, { ok: true, plan, deviation: plan.deviation, pass: plan.deviation.grade <= 0.03 });
    }
    if (pathname === '/api/dispatch/orders/load' && body.id) {
      const o = state.dispatchOrders.find((x) => x.id === body.id);
      if (!o) return json(res, { ok: false, message: '订单不存在' }, 404);
      o.loadedQty = Number(body.loadedQty || o.loaded);
      o.loaded = o.loadedQty;
      o.weighbridge = Number(body.weighbridge || o.weighbridge || 0);
      if (o.loadedQty >= o.qty) o.status = 'completed';
      return json(res, { ok: true, order: o });
    }
    if (pathname === '/api/compliance/assess') {
      const result = assessCompliance(state, {
        statuses: body.statuses, evidence: body.evidence,
        pitType: body.pitType, fiveStageLinked: body.fiveStageLinked
      });
      if (body.persist) {
        state.compliance = result.items;
        Object.assign(state.complianceMeta, {
          totalScore: result.totalScore, blocking: result.blocking, gaps: result.gaps,
          poolSize: result.poolSize, pitType: result.pitType,
          fiveStageLinked: result.fiveStageLinked, standardCounts: result.standardCounts,
          assessedAt: result.assessedAt
        });
        if (body.pitType) state.mine.pitType = body.pitType;
        if (typeof body.fiveStageLinked === 'boolean') state.platform.fiveStageLinked = body.fiveStageLinked;
      }
      return json(res, { ok: true, ...result });
    }
    if (pathname === '/api/simulate/tick') { tick(); broadcast(); return json(res, { ok: true, tick: state.tickCount }); }
    if (pathname === '/api/alarms/ack' && body.id) {
      const a = state.alarms.find((x) => x.id === body.id);
      if (!a) return json(res, { ok: false, message: '告警不存在' }, 404);
      a.status = 'acknowledged'; a.handler = body.handler || '调度中心';
      return json(res, { ok: true, alarm: a });
    }
    if (pathname === '/api/hazards') {
      const item = {
        id: `H-${String(Date.now()).slice(-6)}`,
        title: body.title || '未命名隐患', level: body.level || '一般',
        zone: body.zone || '未指定', owner: body.owner || '待分配',
        foundAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        status: '待整改', due: body.due || '待定'
      };
      state.hazards.unshift(item);
      return json(res, { ok: true, hazard: item }, 201);
    }
    if (pathname === '/api/events') {
      const item = {
        id: `EV-${String(Date.now()).slice(-6)}`, title: body.title || '未命名事件',
        type: body.type || '综合', level: body.level || 'yellow', status: '处置中',
        startedAt: Date.now(), actions: body.actions || ['启动应急预案'], commander: body.commander || '调度中心'
      };
      state.events.unshift(item);
      return json(res, { ok: true, event: item }, 201);
    }
    if (pathname === '/api/quality/sample') {
      const item = {
        id: `QB-${String(Date.now()).slice(-6)}`,
        product: body.product || state.products[0].name,
        sampledAt: Date.now(),
        finenessModulus: Number(body.finenessModulus || 2.8),
        stonePowder: Number(body.stonePowder || 5.2),
        mbValue: Number(body.mbValue || 0.8),
        crushValue: Number(body.crushValue || 11.5),
        flaky: Number(body.flaky || 5.2),
        mud: Number(body.mud || 0.4),
        moisture: Number(body.moisture || 4.1),
        gradation: Number(body.gradation || 95),
        method: body.method || 'online',
        verdict: body.result === 'unqualified' ? 'hold' : 'pass',
        result: body.result || 'qualified',
        tests: { gradation: { pass: Number(body.gradation || 95), zone: 'II区' }, finenessModulus: Number(body.finenessModulus || 2.8), clayContent: Number(body.mud || 0.4), stonePowder: Number(body.stonePowder || 5.2), mbValue: Number(body.mbValue || 0.8), crushValue: Number(body.crushValue || 11.5), flakyRatio: Number(body.flaky || 5.2), moisture: Number(body.moisture || 4.1) },
        traceCode: `TC-${String(Date.now()).slice(-8)}`
      };
      state.qualityBatches.unshift(item);
      return json(res, { ok: true, batch: item }, 201);
    }
    if (pathname === '/api/dispatch/order') {
      const item = {
        id: `DO-${String(Date.now()).slice(-6)}`,
        customer: body.customer || '未指定客户',
        product: body.product || state.products[0].name,
        qty: Number(body.qty || 1000), loaded: 0, status: 'pending',
        eta: body.eta || '待排产'
      };
      state.dispatchOrders.unshift(item);
      return json(res, { ok: true, order: item }, 201);
    }
    if (pathname === '/api/maintenance/order') {
      const item = {
        id: `MO-${String(Date.now()).slice(-6)}`,
        equipmentId: body.equipmentId || 'EH-E-0000',
        title: body.title || '预测性维护工单',
        level: body.level || '一般', status: '待处理',
        createdAt: Date.now(), assignee: body.assignee || '待分配'
      };
      state.maintenanceOrders.unshift(item);
      const h = state.equipmentHealth.find((x) => x.id === item.equipmentId);
      if (h) h.workOrder = item.id;
      return json(res, { ok: true, order: item }, 201);
    }
    if (parts[1] === 'decisions' && parts[3] === 'apply') {
      const d = state.smartDecisions.find((x) => x.id === parts[2]);
      if (!d) return json(res, { ok: false, message: '决策不存在' }, 404);
      d.status = 'applied';
      if (!state.smartDecisions.some((x) => x.status === 'pending')) {
        state.smartDecisions.unshift({
          id: `SD-${String(Date.now()).slice(-6)}`, title: '基于最新工况的滚动优化建议',
          type: '工艺', priority: '中', expectedBenefit: '预计成品率 +0.8%，能耗 -0.4%',
          status: 'pending', createdAt: Date.now()
        });
        state.smartDecisions.length = Math.min(state.smartDecisions.length, 20);
      }
      return json(res, { ok: true, decision: d });
    }
    if (pathname === '/api/operations/command' && body.id) {
      const op = state.automatedOperations.find((o) => o.id === body.id);
      if (!op) return json(res, { ok: false, message: '作业环节不存在' }, 404);
      op.status = body.status === 'stop' ? 'stopped' : 'running';
      return json(res, { ok: true, operation: op });
    }
  }

  return json(res, { ok: false, message: `未知接口 ${method} ${pathname}` }, 404);
}
