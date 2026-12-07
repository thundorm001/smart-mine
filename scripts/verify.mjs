// 端到端验收脚本：验证指南硬性条款映射、API 契约、实时推送与状态变更。
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const results = [];
let failed = 0;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}
async function get(path) {
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(`${path} HTTP ${r.status}`);
  return r.json();
}
async function post(path, body) {
  const r = await fetch(BASE + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  return { status: r.status, body: await r.json() };
}
async function waitForSseEvent(name, trigger, timeoutMs = 4000) {
  const ac = new AbortController();
  let timer;
  const listening = (async () => {
    try {
      const r = await fetch(BASE + '/api/stream', { signal: ac.signal });
      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        if (buffer.includes(`event: ${name}`)) return true;
        if (buffer.length > 20000) buffer = buffer.slice(-4000);
      }
      return false;
    } catch { return false; }
  })();
  await trigger();
  const result = await Promise.race([listening, new Promise((resolve) => {
    timer = setTimeout(() => { ac.abort(); resolve(false); }, timeoutMs);
  })]);
  clearTimeout(timer);
  ac.abort();
  return result;
}

const overview = await get('/api/overview');
const dash = await get('/api/dashboard');
const twin = await get('/api/twin');

check('矿山类别为Ⅰ类引领示范', overview.mine.category.includes('Ⅰ类'), overview.mine.category);
check('超大型砂石骨料露天矿属性', overview.mine.mineral.includes('砂石骨料') && overview.mine.miningMethod.includes('台阶式'));
check('数字孪生底座已建成', overview.mine.digitalTwin === true);
check('三维台阶模型不少于10级', twin.benches.length >= 10, `${twin.benches.length} 个台阶`);
check('六大核心作业环节均达L3以上', dash.automatedOperations.length >= 6 && dash.automatedOperations.every((o) => o.level.includes('L3') || o.level.includes('L4')));
check('少人/无人化环节数量满足Ⅰ类要求（≥2）', dash.automatedOperations.filter((o) => o.unmannedRate >= 70).length >= 2, `${dash.automatedOperations.filter((o) => o.unmannedRate >= 70).length} 个达标`);
const hdmapData = await get('/api/hdmap');
check('高精度作业地图与路线定义完整', hdmapData.meta?.id === 'HPM-GD-001' && hdmapData.routes.length >= 7 && hdmapData.geofences.length >= 3, `${hdmapData.routes.length}条路线/${hdmapData.geofences.length}围栏`);
check('所有移动作业单元关联高精地图与实时坐标', dash.mobileUnits.length >= 80 && dash.mobileUnits.every((u) => u.hdMap?.routeId && u.geo?.lat && u.geo?.lng && u.operationId), `${dash.mobileUnits.length}台移动单元`);
check('所有无人矿卡作业写入路线与经纬度', dash.vehicles.length >= 40 && dash.vehicles.every((v) => v.driverless && v.operationId === 'OP4' && v.hdMap?.routeId && v.geo?.lat && v.geo?.lng), `${dash.vehicles.length}台矿卡`);
check('车辆坐标为CGCS2000经纬度且带精度状态', dash.vehicles.every((v) => v.geo.lat > 24 && v.geo.lat < 25 && v.geo.lng > 112 && v.geo.lng < 113 && ['RTK_FIX', 'RTK_FLOAT'].includes(v.geo.rtkStatus) && v.geo.accuracyM > 0));
check('无人化作业环节标注高精地图覆盖', dash.automatedOperations.every((o) => o.hdMapId === 'HPM-GD-001' && typeof o.hdMapCovered === 'number'));
check('高精地图接口返回覆盖率与实时单元', hdmapData.summary?.coverageRate === 100 && hdmapData.units.length === dash.mobileUnits.length, `${hdmapData.summary?.coverageRate}%`);
check('立体监测：边坡雷达已部署', dash.sensors.some((s) => s.type === 'SLOPE_RADAR'));
check('立体监测：GNSS/裂缝计已部署', dash.sensors.some((s) => s.type === 'GNSS') && dash.sensors.some((s) => s.type === 'CRACKMETER'));
check('AI视频识别已部署', dash.sensors.some((s) => s.type === 'AI_CAMERA'));
check('建设方案表覆盖附件2十大类', dash.construction.length === 10, `${dash.construction.length} 类`);
check('一矿一档基础数据完整', Boolean(dash.mine.id && dash.zones.length && dash.equipment.length && dash.personnel.length));
check('减员增效目标达成', overview.kpi.reduction >= 50, `${overview.kpi.reduction}%`);
check('条款级合规项共36条', dash.compliance.length === 36, `${dash.compliance.length} 项`);
check('符合度编码口径无冲突', new Set(dash.compliance.map((c) => c.itemCode)).size === 36
  && dash.complianceMeta.standardCounts['附件2'] === 29
  && dash.complianceMeta.standardCounts['附件1'] === 3
  && dash.complianceMeta.standardCounts['正文'] === 4);
check('新C4为未评估且不继承旧附件2-8', dash.compliance.find((c) => c.itemCode === 'C4').status === 'unassessed'
  && !dash.compliance.find((c) => c.itemCode === 'C4').requirement.includes('辅助生产系统'));
check('无人机已接入装备台账', dash.equipment.some((e) => e.type === 'UAV'));
check('附件1三条硬指标均达标', ['B1', 'B2', 'B3'].every((code) => dash.compliance.find((c) => c.itemCode === code).status === 'met'));
check('指南符合度评分≥90', overview.complianceScore >= 90, `${overview.complianceScore}/100`);

let videoCheck = await post('/api/video/check-all', {});
for (let i = 0; i < 3 && videoCheck.body.summary.online < 2; i++) {
  await new Promise((resolve) => setTimeout(resolve, 1200));
  videoCheck = await post('/api/video/check-all', {});
}
check('已接入2路互联网公开视频源', videoCheck.body.sources.length === 2 && videoCheck.body.summary.total === 2, `${videoCheck.body.sources.length} 路`);
check('两路公开视频源均在线', videoCheck.body.summary.online === 2, `在线 ${videoCheck.body.summary.online}/2`);
check('视频源均为HLS公开测试流', videoCheck.body.sources.every((s) => s.protocol === 'HLS' && s.url.startsWith('https://') && s.url.endsWith('.m3u8')));
const singleProbe = await post(`/api/video/sources/${videoCheck.body.sources[0].id}/check`, {});
check('单路视频探测接口可用', singleProbe.body.ok && singleProbe.body.source.status === 'online', `${singleProbe.body.source?.latencyMs}ms`);

const scene = await get('/api/twin3d');
check('3D孪生场景覆盖加工区与生产线', scene.summary.objectCount >= 10 && scene.summary.linkedCount >= 8, `${scene.summary.objectCount} 对象 / ${scene.summary.linkedCount} 联动`);
const createdObj = await post('/api/twin3d/objects', { name: '验收测试设备', type: 'building', x: 410, y: 330, w: 80, h: 60, z: 40, params: { capacity: 1000 } });
const movedObj = await post(`/api/twin3d/objects/${createdObj.body.object?.id}/move`, { x: 420, y: 340 });
const paramObj = await post(`/api/twin3d/objects/${createdObj.body.object?.id}/param`, { key: 'capacity', value: 1500 });
const undoneObj = await post('/api/twin3d/undo', {});
await post('/api/twin3d/reset', {});
check('3D孪生对象可创建/移动/调参/撤销', createdObj.body.ok && movedObj.body.ok && paramObj.body.ok && undoneObj.body.ok);
check('3D孪生重置恢复默认布局', (await get('/api/twin3d')).summary.objectCount === scene.summary.objectCount);

const revInfo = await get('/api/twin/rev');
const sceneData = await get('/api/twin/scene');
const modelSummary = await get('/api/model3d/summary');
const validation = await get('/api/model3d/validate');
check('孪生版本唯一且遥测同源', revInfo.rev === revInfo.revision && revInfo.sceneVersion === revInfo.rev, `v${revInfo.rev}`);
check('孪生场景节点与皮带拓扑完整', sceneData.nodes.length >= 300 && sceneData.beltRoutes.length === 6 && sceneData.haulRoads.length === 3, `${sceneData.nodes.length} 节点 / 6 皮带`);
check('3D对象覆盖9工序且布局合法', modelSummary.stageCoverage === 9 && modelSummary.beltCount === 6 && modelSummary.objectCount >= 17 && validation.ok, `${modelSummary.objectCount} 对象 / 校验 ${validation.issues.length} 问题`);
check('3D对象均带稳定refType/refId', sceneData.geometry.objects.every((o) => o.refType && o.refId), `${sceneData.geometry.objects.length} 对象`);
const staleAdjust = await post('/api/twin/adjust', { kind: 'param', targetId: 'SO-WASH-01', patches: { params: { washWater: 9 } }, expectedRev: revInfo.rev - 100, actor: '验收' });
check('陈旧expectedRev返回409且不落库', staleAdjust.status === 409 && staleAdjust.body.code === 'REV_CONFLICT' && staleAdjust.body.revision === revInfo.rev && staleAdjust.body.rev === revInfo.rev);
const validAdjust = await post('/api/twin/adjust', { kind: 'param', targetId: 'SO-WASH-01', patches: { params: { washWater: 2.3 } }, expectedRev: revInfo.rev, actor: '验收' });
check('唯一编辑入口应用参数并递增版本', validAdjust.status === 200 && validAdjust.body.ok && validAdjust.body.revision === revInfo.rev + 1 && validAdjust.body.rev === revInfo.rev + 1, `v${validAdjust.body.revision}`);
const model3dEvent = await waitForSseEvent('model3d', async () => {
  await post('/api/twin/adjust', { kind: 'param', targetId: 'SO-SCREEN-01', patches: { params: { sieveEfficiency: 93 } }, expectedRev: validAdjust.body.revision, actor: '验收' });
});
check('SSE model3d几何/版本事件可用', model3dEvent);
await post('/api/twin3d/reset', {});

const dbInfo = await get('/api/admin/info');
const govStats = await get('/api/admin/stats');
const govFlow = await get('/api/admin/flow');
const requiredTables = ['data_sources', 'point_mappings', 'data_dictionary', 'quality_rules', 'quality_issues', 'sync_tasks', 'sync_logs', 'lineage', 'users', 'roles', 'audit_logs', 'master_snapshots', 'schema_meta', 'iot_adapters', 'iot_devices', 'iot_points', 'agent_roles', 'agent_tasks', 'agent_messages'];
check('SQLite治理库表齐全', requiredTables.every((t) => dbInfo.tables.includes(t)), `${dbInfo.tables.length} 张表`);
check('治理库状态完整', dbInfo.integrityCheck === 'ok' && dbInfo.foreignKeys === 1 && dbInfo.userVersion >= 2, `WAL=${dbInfo.journalMode}`);
check('治理基础数据已入库', govStats.sources >= 6 && govStats.mappings >= 12 && govStats.rules >= 5 && govStats.dictionaryCount >= 12, `${govStats.sources}源/${govStats.mappings}映射`);
check('互联互通链路六段完整', govFlow.length === 6 && govFlow.every((f) => f.count >= 0));
const tmpSource = await post('/api/admin/sources', { name: '验收临时数据源', type: 'HTTP', endpoint: 'https://example.test', protocol: 'HTTP', owner: '验收' });
const updSource = tmpSource.body.item ? await post(`/api/admin/sources/${tmpSource.body.item.id}/update`, { owner: '验收2' }) : { body: { ok: false } };
const delSource = tmpSource.body.item ? await post(`/api/admin/sources/${tmpSource.body.item.id}/delete`, {}) : { body: { ok: false } };
check('治理后台数据源CRUD可用', tmpSource.status === 201 && tmpSource.body.ok && updSource.body.ok && delSource.body.ok);
const goodLogin = await post('/api/admin/login', { username: 'admin', password: 'admin123' });
const badLogin = await post('/api/admin/login', { username: 'admin', password: 'wrong-password' });
check('治理后台登录成功签发令牌', goodLogin.status === 200 && goodLogin.body.ok && Boolean(goodLogin.body.token));
check('错误密码拒绝登录并写审计', badLogin.status === 401 && badLogin.body.code === 'DENIED');
const syncRun = await post('/api/admin/sync/TSK-001/run', {});
check('同步任务可执行并写日志', syncRun.body.ok && syncRun.body.records > 0, `${syncRun.body.records} 条`);
check('同步产生主数据快照与血缘', Array.isArray(syncRun.body.snapshots) && syncRun.body.snapshots.length > 0 && syncRun.body.snapshots.every((s) => s.lineageId), `${syncRun.body.snapshots?.length || 0} 条快照`);
const qualityEval = await post('/api/admin/quality/evaluate', {});
check('数据质量规则可评估', qualityEval.body.ok && typeof qualityEval.body.found === 'number', `${qualityEval.body.found} 条问题`);

const iotOverview = await get('/api/iot/overview');
const iotDeviceData = await get('/api/iot/devices');
const iotPointData = await get('/api/iot/points');
const iotLineageData = await get('/api/iot/lineage');
check('统一IoT接入目录覆盖传感与自动化设备', iotOverview.summary.devices >= 250 && iotOverview.summary.sensors >= 130 && iotOverview.summary.automation >= 100, `${iotOverview.summary.devices}台/${iotOverview.summary.points}点`);
check('协议适配器覆盖OPC UA/MQTT/Modbus/HTTP/PLC/UAV', iotOverview.adapters.length >= 6 && ['OPC UA', 'MQTT', 'Modbus TCP', 'HTTP', 'PLC Gateway', 'MQTT+HTTP'].every((p) => iotOverview.adapters.some((a) => a.protocol === p)));
check('IoT点位目录携带地址单位频率与质量规则', iotPointData.items.length >= 300 && iotPointData.items.every((p) => p.address && p.unit && p.quality_rule), `${iotPointData.items.length} 点`);
check('IoT设备与3D孪生对象建立绑定', iotOverview.summary.soBindings > 0 && iotDeviceData.items.some((d) => d.soId), `${iotOverview.summary.soBindings} 个SO绑定`);
check('IoT点位血缘贯通数据治理', iotLineageData.items.length >= 100 && iotLineageData.items.every((l) => l.sourceId && l.entity && l.field));
const iotProbe = await post(`/api/iot/devices/${iotDeviceData.items[0].id}/test`, {});
check('IoT设备探测接口返回延迟与质量', iotProbe.body.ok && iotProbe.body.latencyMs >= 0 && iotProbe.body.device?.qualityScore >= 0, `${iotProbe.body.latencyMs}ms`);
const iotNew = await post('/api/iot/devices', { code: `IOT-TEST-${Date.now()}`, name: '验收临时接入设备', category: 'sensor', type: 'TEST', protocol: 'HTTP' });
const iotUpd = iotNew.body.item ? await post(`/api/iot/devices/${iotNew.body.item.id}/update`, { owner: '验收2' }) : { body: { ok: false } };
const iotDel = iotNew.body.item ? await post(`/api/iot/devices/${iotNew.body.item.id}/delete`, {}) : { body: { ok: false } };
check('IoT设备注册更新删除闭环', iotNew.status === 201 && iotNew.body.ok && iotUpd.body.ok && iotDel.body.ok);

const agentsOverview = await get('/api/agents/overview');
const agentTaskData = await get('/api/agents/tasks');
const agentMessageData = await get('/api/agents/messages');
const agentGraph = await get('/api/agents/graph');
check('多Agent角色覆盖九大管理领域', agentsOverview.summary.activeRoles >= 9 && agentsOverview.roles.length >= 9 && agentsOverview.summary.domains >= 8, `${agentsOverview.summary.activeRoles} Agent`);
check('Agent任务与协同消息可追踪', agentTaskData.items.length >= 9 && agentMessageData.items.length >= 8 && agentGraph.nodes.length >= 9 && agentGraph.links.length >= 8);
const agentTask = await post('/api/agents/tasks', { agentId: 'AG-DISPATCH', title: '验收任务：复核KPI异常', priority: '中' });
const agentDone = agentTask.body.task ? await post(`/api/agents/tasks/${agentTask.body.task.id}/respond`, { decision: 'approved', note: '验收确认' }) : { body: { ok: false } };
check('Agent任务派发与人工确认闭环', agentTask.status === 201 && agentTask.body.ok && agentDone.body.ok && agentDone.body.task.status === 'done');

const glyphCount = new Set(sceneData.geometry.objects.map((o) => o.glyph).filter(Boolean)).size;
const photoBound = sceneData.geometry.objects.filter((o) => o.params?.photoPageUrl && o.params?.photoSource && o.params?.photoCaption && o.params?.photoFeatures).length;
check('高保真场景62对象且布局合法', modelSummary.objectCount >= 62 && modelSummary.issues.length === 0 && glyphCount >= 20, `${modelSummary.objectCount} SO / ${glyphCount} glyph`);
check('桁架车间料仓沉淀池等照片结构齐备', ['corridor', 'transfer_tower', 'bag_filter', 'catwalk', 'silo', 'pond', 'pile', 'terrace_wall', 'water_tank'].every((g) => sceneData.geometry.objects.some((o) => o.glyph === g)));
check('建模照片绑定覆盖率≥65%', photoBound / Math.max(1, sceneData.geometry.objects.length) >= 0.65, `${photoBound}/${sceneData.geometry.objects.length}`);
check('建模照片参考清单已下发', (await get('/api/twin3d')).photoReferences.length >= 10, `${(await get('/api/twin3d')).photoReferences.length} 条公开资料`);
check('孪生库存绑定字段指向真实字段', sceneData.geometry.objects.every((o) => (o.bindings || []).every((b) => !b.source.includes('stockCapacityT'))));
const capture = modelSummary.captureBackends || [];
check('数字孪生技术路线覆盖倾斜摄影/3DGS/Unity', capture.length === 3 && ['OBLIQUE', '3DGS', 'UNITY'].every((id) => capture.some((b) => b.id === id)), `${capture.map((b) => b.id).join('/')}`);
check('当前主方案推荐倾斜摄影+语义对象', modelSummary.strategy?.primary === 'OBLIQUE' && String(modelSummary.strategy?.pattern || '').includes('语义对象'));
const appSource = await (await fetch(BASE + '/app.js')).text();
check('3D交互支持旋转缩放图层与镜头预设', ['scene-rotate-left', 'scene-zoom-in', 'data-layer-toggle', 'data-scene-preset', 'applySceneTransform'].every((token) => appSource.includes(token)));
check('无人化作业模块集成高精地图与实时坐标', ['hdmap-svg', 'data-geo-marker', 'data-geo-cell', 'updateAutoGeo', '高精度作业地图'].every((token) => appSource.includes(token)));

const lineData = await get('/api/production-line');
const qualityData = await get('/api/quality');
const greenData = await get('/api/green');
const healthData = await get('/api/equipment-health');
const dispatchData = await get('/api/dispatch');
const decisionData = await get('/api/decisions');
const prodKpi = await get('/api/production-summary');
const greenOverview = await get('/api/green/overview');
const greenCarbon = await get('/api/green/carbon');
const greenEnergy = await get('/api/green/energy');
const greenWater = await get('/api/green/water');
const qualityStatsData = await get('/api/quality/stats');
const flowData = await get('/api/production/flow');
const oeeData = await get('/api/oee');
check('砂石骨料生产线覆盖9道工序', lineData.stages.length >= 9 && lineData.line.designRate >= 4000, `${lineData.stages.length} 道工序 / ${lineData.line.designRate} t/h`);
check('生产线OEE≥80%', prodKpi.oee >= 80, `${prodKpi.oee}%`);
check('质量合格率≥98%且在线质检率≥90%', prodKpi.qualityPassRate >= 98 && prodKpi.onlineQcRate >= 90 && prodKpi.traceabilityRate === 100, `${prodKpi.qualityPassRate}% / ${prodKpi.onlineQcRate}%`);
check('配矿品位偏差≤3%', prodKpi.gradeDeviation <= 0.03, `${(prodKpi.gradeDeviation * 100).toFixed(1)}%`);
check('高端装备健康监测覆盖生产线设备', healthData.health.length >= 25 && healthData.health.every((h) => h.rulHours >= 0 && h.healthIndex > 0 && h.healthLevel && h.rulConfidence >= 0), `${healthData.health.length} 台`);
check('单位能耗≤3.6 kWh/t且碳排≤0.0032 tCO₂/t', prodKpi.energyIntensity <= 3.6 && prodKpi.carbonIntensity <= greenCarbon.carbon.warn, `${prodKpi.energyIntensity} / ${prodKpi.carbonIntensity}`);
check('碳强度按产量可复算', Math.abs(greenCarbon.carbon.intensity - greenCarbon.carbon.total / greenEnergy.energy.dailyOutputT) < 0.0001, `${greenCarbon.carbon.intensity}`);
check('碳核算边界固定范围一/二', greenCarbon.boundary.includes('范围一') && greenCarbon.boundary.includes('范围二'));
check('循环水利用率≥88%且绿色评分≥75', prodKpi.waterRecycleRate >= greenWater.water.recycleWarn && prodKpi.greenScore >= 75, `${prodKpi.waterRecycleRate}% / ${prodKpi.greenScore}`);
check('固废利用与危废闭环', (await get('/api/green/waste')).comprehensiveRate >= 85);
check('复垦率与绿化率达标', (await get('/api/green/reclamation')).reclamationRate >= 75 && (await get('/api/green/reclamation')).greenCoverRate >= 35);
check('环保联动规则≥8条且全部布防', greenData.metrics.linkage.length >= 8 && greenData.metrics.linkage.every((l) => l.status === 'armed'));
check('工序产能匹配度≥0.9', flowData.balanceRate >= 0.9, `${flowData.balanceRate}`);
check('OEE记录含环保折减护栏', oeeData.records[0].environmentalDerate !== undefined && oeeData.records[0].derateReview.capMinutes === 48);
check('绿色评分权重归一', Math.abs(Object.values(greenOverview.greenScore.weights).reduce((a, b) => a + b, 0) - 1) < 1e-6);
check('质量统计合格率≥98%', qualityStatsData.passRate >= 98, `${qualityStatsData.passRate}%`);
check('智能决策库已建立', decisionData.length >= 5 && decisionData.some((d) => d.status === 'pending'), `${decisionData.length} 条`);

const sample = await post('/api/quality/sample', { product: lineData.line.productStructure[0].product, result: 'qualified' });
const afterSample = await get('/api/quality');
check('质检样录入并纳入追溯', sample.status === 201 && afterSample.batches.some((b) => b.traceCode === sample.body.batch?.traceCode), sample.body.batch?.traceCode);
const dBefore = dispatchData.length;
const order = await post('/api/dispatch/order', { customer: '验收客户', product: '10-20mm 碎石', qty: 500 });
check('发运订单创建成功', order.status === 201 && (await get('/api/dispatch')).length === dBefore + 1, order.body.order?.id);
const pendingDecision = decisionData.find((d) => d.status === 'pending');
const applied = await post(`/api/decisions/${pendingDecision.id}/apply`, {});
check('智能决策应用状态生效', applied.body.ok && applied.body.decision.status === 'applied', pendingDecision.id);

const linkageTest = await post('/api/green/linkage/test', { ruleId: 'GR-02', value: 12 });
check('环保联动注入事件带测试标记', linkageTest.body.ok && linkageTest.body.event.test === true && linkageTest.body.event.excludable === false, linkageTest.body.event?.id);
const override = await post('/api/green/linkage/override', { linkageEventId: linkageTest.body.event.id, enabled: false });
check('联动解除后事件闭环', override.body.ok && override.body.event.clearedAt && override.body.event.applied === false);
const derateClear = await post('/api/production/derate/clear', { linkageEventId: linkageTest.body.event.id });
check('环保折减清除端点可用', derateClear.body.ok);

const groupCodes = ['A4-1', 'A4-2', 'A4-3', 'A4-4', 'A5-1', 'A6-1', 'A7-1'];
const oneGroup = await post('/api/compliance/assess', {
  statuses: Object.fromEntries(groupCodes.map((code) => [code, code === 'A4-1' ? 'met' : 'unmet']))
});
check('B2组选：仅1项达标时未通过', oneGroup.body.ok && oneGroup.body.items.find((c) => c.itemCode === 'B2').status === 'unmet'
  && oneGroup.body.items.find((c) => c.itemCode === 'B2').score === 50);
const hill = await post('/api/compliance/assess', { pitType: '山坡露天矿' });
check('A8-1山坡露天矿判定为不适用', hill.body.items.find((c) => c.itemCode === 'A8-1').status === 'na'
  && hill.body.poolSize === dash.complianceMeta.poolSize - 1);
const noFusion = await post('/api/compliance/assess', { statuses: { 'A9-3': 'unmet' } });
check('B3缺少多源融合时不通过', noFusion.body.items.find((c) => c.itemCode === 'B3').status === 'unmet');
check('合规重算不改变持久化状态', (await get('/api/compliance')).find((c) => c.itemCode === 'B2').status === 'met');

let pending = await get('/api/alarms');
let target = pending.find((a) => a.status === 'pending');
for (let i = 0; i < 20 && !target; i++) {
  await post('/api/simulate/tick', {});
  pending = await get('/api/alarms');
  target = pending.find((a) => a.status === 'pending');
}
if (target) {
  const a = await post('/api/alarms/ack', { id: target.id, handler: '验收脚本' });
  check('告警确认接口状态变更', a.body.ok && a.body.alarm.status === 'acknowledged', target.id);
} else check('存在待处置告警用于验证', false);

const h = await post('/api/hazards', { title: '验收脚本测试隐患', level: '一般', zone: '西部采区', owner: '验收', due: '2026-12-31' });
check('隐患登记接口创建成功', h.status === 201 && h.body.ok, h.body.hazard?.id);
const e = await post('/api/events', { title: '验收脚本测试事件', type: '综合', level: 'yellow' });
check('应急事件创建成功', e.status === 201 && e.body.ok, e.body.event?.id);
const opBefore = dash.automatedOperations[0].status;
const cmd = await post('/api/operations/command', { id: 'OP1', status: 'stop' });
check('作业远程控制指令生效', cmd.body.ok && cmd.body.operation.status === 'stopped', `原状态 ${opBefore}`);
await post('/api/operations/command', { id: 'OP1', status: 'start' });
const tickBefore = (await get('/api/overview')).mine.updatedAt;
const geoVehicle = (await get('/api/vehicles')).find((v) => v.status === 'running');
const geoBefore = geoVehicle?.geo;
const tickRes = await post('/api/simulate/tick', {});
const geoAfter = (await get('/api/vehicles')).find((v) => v.id === geoVehicle?.id)?.geo;
check('仿真时钟推进', tickRes.body.ok && tickRes.body.tick > dash.tick, `tick ${tickRes.body.tick}`);
check('矿山数据随仿真更新', (await get('/api/mine')).updatedAt >= tickBefore);
check('仿真推进刷新车辆实时坐标', Boolean(geoVehicle) && geoAfter?.updatedAt >= geoBefore?.updatedAt && (geoAfter?.lat !== geoBefore?.lat || geoAfter?.lng !== geoBefore?.lng), `${geoVehicle?.plate}: ${geoBefore?.lat},${geoBefore?.lng} → ${geoAfter?.lat},${geoAfter?.lng}`);

const page = await fetch(BASE + '/');
const html = await page.text();
check('前端首页可访问且含导航', page.status === 200 && html.includes('综合驾驶舱') && html.includes('数字孪生态势') && html.includes('设备接入管理') && html.includes('多Agent协同中心'));

let sseOk = false;
try {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 5000);
  const r = await fetch(BASE + '/api/stream', { signal: ac.signal });
  const reader = r.body.getReader();
  const chunk = await reader.read();
  const text = new TextDecoder().decode(chunk.value || new Uint8Array());
  sseOk = r.ok && text.includes('event: hello');
  clearTimeout(timer);
  ac.abort();
} catch { sseOk = false; }
check('SSE实时推送通道可用', sseOk);

console.log(`\n合计 ${results.length} 项，通过 ${results.length - failed} 项，失败 ${failed} 项。`);
process.exit(failed ? 1 : 0);
