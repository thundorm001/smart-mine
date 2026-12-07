// 统一物联网/自动化设备感知接入管理：适配器、设备注册、点位目录、质量与血缘。
// 当前以现场仿真状态作为实时值源；生产环境只需替换适配器实现，不改变设备与点位契约。
import { state } from './data.js';
import { sceneObjects } from './twin3d.js';
import { query, list, create, update, remove, executeDb, audit, nowIso } from './database.js';

const adapterDefs = [
  { id: 'AD-OPCUA', name: 'OPC UA 加工区网关', protocol: 'OPC UA', mode: 'server', endpoint: 'opc.tcp://10.20.1.11:4840', auth_type: 'certificate', status: 'active', latency_ms: 24, success_rate: 99.4, description: '破碎、筛分、制砂、洗砂PLC数据' },
  { id: 'AD-MQTT', name: 'MQTT 感知中继', protocol: 'MQTT', mode: 'broker', endpoint: 'mqtt://10.20.1.12:1883', auth_type: 'token', status: 'active', latency_ms: 38, success_rate: 99.1, description: '边坡、环境、车辆定位传感网' },
  { id: 'AD-MODBUS', name: 'Modbus TCP 边缘网关', protocol: 'Modbus TCP', mode: 'polling', endpoint: 'modbus://10.20.1.21:502', auth_type: 'network', status: 'active', latency_ms: 52, success_rate: 98.7, description: '供配电、水泵、除尘设备寄存器' },
  { id: 'AD-HTTP', name: 'HTTP/Webhook 事件适配', protocol: 'HTTP', mode: 'push', endpoint: 'https://ai.mine.local/api/events', auth_type: 'hmac', status: 'active', latency_ms: 66, success_rate: 98.2, description: '视频AI、气象、人工台账事件' },
  { id: 'AD-PLC', name: 'PLC/SCADA 联动适配器', protocol: 'PLC Gateway', mode: 'bidirectional', endpoint: 'scada://pl01/edge', auth_type: 'allowlist', status: 'active', latency_ms: 31, success_rate: 99.0, description: '环保联动、皮带调速、远程启停' },
  { id: 'AD-UAV', name: '无人机巡检数据适配', protocol: 'MQTT+HTTP', mode: 'batch', endpoint: 'https://uav.mine.local/api/missions', auth_type: 'token', status: 'active', latency_ms: 120, success_rate: 97.6, description: '航线、影像、巡检缺陷和三维建模素材' }
];

const sensorProtocol = {
  GNSS: 'MQTT', SLOPE_RADAR: 'MQTT', CRACKMETER: 'MQTT', RAINFALL: 'MQTT',
  DUST: 'MQTT', NOISE: 'MQTT', WIND: 'MQTT', HYDRO: 'Modbus TCP', AI_CAMERA: 'HTTP'
};
const equipmentProtocol = {
  DRILL: 'OPC UA', EXCAVATOR: 'OPC UA', TRUCK: 'MQTT', CRUSHER: 'OPC UA', BELT: 'PLC Gateway',
  DOZER: 'OPC UA', UAV: 'MQTT+HTTP', SCREEN: 'OPC UA', VSI: 'OPC UA', WASHER: 'OPC UA',
  LOADER: 'PLC Gateway', CONE: 'OPC UA', VIB_SCREEN: 'OPC UA', SHAPER: 'OPC UA',
  DEWATER: 'Modbus TCP', FINE_REC: 'Modbus TCP', LOAD_BAY: 'PLC Gateway'
};
const gatewayOf = (protocol) => adapterDefs.find((a) => a.protocol === protocol || String(a.protocol).includes(protocol))?.id || 'AD-HTTP';
const soOf = (refType, refId) => sceneObjects.find((o) => o.refType === refType && o.refId === refId)?.id || '';
const equipmentStage = {
  DRILL: 'PS1', EXCAVATOR: 'PS2', TRUCK: 'PS3', BELT: 'BR-01', DOZER: 'Z5', UAV: 'Z5',
  CRUSHER: 'PS4', CONE: 'PS4', SCREEN: 'PS5', VIB_SCREEN: 'PS5', VSI: 'PS6', SHAPER: 'PS6',
  WASHER: 'PS7', DEWATER: 'PS7', FINE_REC: 'PS7', LOADER: 'PS9', LOAD_BAY: 'PS9'
};
const sensorStage = {
  GNSS: 'Z5', SLOPE_RADAR: 'Z5', CRACKMETER: 'Z5', RAINFALL: 'Z5', WIND: 'Z5',
  DUST: 'PS4', NOISE: 'PS5', HYDRO: 'PS7', AI_CAMERA: 'Z5'
};
function soForDevice(refType, refId, category, type) {
  const direct = soOf(refType, refId);
  if (direct) return direct;
  const key = category === 'equipment' ? equipmentStage[type] : category === 'sensor' ? sensorStage[type] : '';
  if (!key) return '';
  const mappedRef = key.startsWith('BR-') ? 'beltRoute' : key.startsWith('PS') ? 'stage' : 'zone';
  return soOf(mappedRef, key) || soOf('zone', 'Z5');
}
const hashSeed = (text) => [...String(text)].reduce((a, c) => a + c.charCodeAt(0), 0);
const probeLatency = (id) => 12 + hashSeed(id) % 88;

function insertRow(sql, params) { executeDb(sql, params); }

function ensureSeed() {
  const t = nowIso();
  if (!query('SELECT COUNT(*) AS n FROM iot_adapters')[0].n) {
    for (const a of adapterDefs) {
      insertRow('INSERT OR IGNORE INTO iot_adapters(id,name,protocol,mode,endpoint,auth_type,status,latency_ms,success_rate,description,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?,?)', [
        a.id, a.name, a.protocol, a.mode, a.endpoint, a.auth_type, a.status, a.latency_ms, a.success_rate, a.description, t, t
      ]);
    }
  }
  if (!query('SELECT COUNT(*) AS n FROM iot_devices')[0].n) {
    for (const s of state.sensors) {
      const protocol = sensorProtocol[s.type] || 'MQTT';
      insertRow('INSERT OR IGNORE INTO iot_devices(id,code,name,category,type,zone,protocol,gateway,so_id,ref_type,ref_id,status,online,latency_ms,quality_score,last_seen,owner,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)', [
        `IOT-${s.id}`, s.id, `${s.label}-${s.id}`, 'sensor', s.type, s.zoneName, protocol, gatewayOf(protocol), soForDevice('sensor', s.id, 'sensor', s.type), 'sensor', s.id,
        'active', s.status === 'alarm' ? 0 : 1, probeLatency(s.id), s.status === 'alarm' ? 82 : s.status === 'warn' ? 92 : 99, t, '安全设备部', t, t
      ]);
      insertRow('INSERT OR IGNORE INTO iot_points(id,device_id,code,name,signal_type,data_type,unit,address,frequency_hz,min_value,max_value,quality_rule,enabled,status,last_value,last_seen,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?)', [
        `IP-${s.id}-VALUE`, `IOT-${s.id}`, 'value', `${s.type}实时值`, 'analog', 'REAL', s.unit, `mine/${s.zoneId}/${s.type}/${s.id}`, 0.2, 0, s.limit, 'range', 'active', String(s.value), t, t, t
      ]);
    }
    for (const e of state.equipment) {
      const protocol = equipmentProtocol[e.type] || 'OPC UA';
      insertRow('INSERT OR IGNORE INTO iot_devices(id,code,name,category,type,zone,protocol,gateway,so_id,ref_type,ref_id,status,online,latency_ms,quality_score,last_seen,owner,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)', [
        `IOT-${e.id}`, e.id, e.name, 'equipment', e.type, e.zoneName, protocol, gatewayOf(protocol), soForDevice('equipment', e.id, 'equipment', e.type), 'equipment', e.id,
        'active', e.status === 'running' ? 1 : 0, probeLatency(e.id), e.status === 'maintenance' ? 80 : 96, t, '机电设备部', t, t
      ]);
      insertRow('INSERT OR IGNORE INTO iot_points(id,device_id,code,name,signal_type,data_type,unit,address,frequency_hz,min_value,max_value,quality_rule,enabled,status,last_value,last_seen,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?)', [
        `IP-${e.id}-LOAD`, `IOT-${e.id}`, 'load', '设备负载率', 'analog', 'REAL', '%', `plc/${e.type}/${e.id}/load`, 1, 0, 100, 'range', 'active', String(e.load), t, t, t
      ]);
      insertRow('INSERT OR IGNORE INTO iot_points(id,device_id,code,name,signal_type,data_type,unit,address,frequency_hz,min_value,max_value,quality_rule,enabled,status,last_value,last_seen,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?)', [
        `IP-${e.id}-HEALTH`, `IOT-${e.id}`, 'health', '设备健康度', 'analytics', 'REAL', '%', `plc/${e.type}/${e.id}/health`, 0.1, 0, 100, 'range', 'active', String(e.health), t, t, t
      ]);
    }
  }
  const unbound = query("SELECT * FROM iot_devices WHERE status!='deleted' AND (so_id IS NULL OR so_id='')");
  for (const d of unbound) {
    const soId = soForDevice(d.ref_type, d.ref_id, d.category, d.type);
    if (soId) executeDb('UPDATE iot_devices SET so_id=?, updated_at=? WHERE id=?', [soId, t, d.id]);
  }
  audit('system', 'seed', 'iot', `统一接入目录：${adapterDefs.length}适配器/${state.sensors.length}传感设备/${state.equipment.length}自动化设备，补齐${unbound.length}条孪生绑定`);
}
ensureSeed();

function liveOf(device) {
  const id = device.ref_id || device.code;
  if (device.category === 'sensor') return state.sensors.find((s) => s.id === id);
  if (device.category === 'equipment') return state.equipment.find((e) => e.id === id);
  return null;
}
function decorateDevice(row) {
  const live = liveOf(row);
  const online = live ? (live.status === 'running' || ['normal', 'warn', 'alarm'].includes(live.status)) : Boolean(row.online);
  const quality = live?.status === 'alarm' ? 82 : live?.status === 'warn' ? 92 : live?.status === 'maintenance' ? 80 : Number(row.quality_score || 99);
  return {
    ...row, online: Number(online), liveStatus: live?.status || 'unknown',
    lastValue: live?.value ?? live?.load ?? null, unit: live?.unit || (live ? '%' : ''),
    qualityScore: quality, soId: row.so_id, sourceRef: `${row.ref_type || ''}:${row.ref_id || ''}`
  };
}
function decoratePoint(row) {
  const device = query('SELECT * FROM iot_devices WHERE id=?', [row.device_id])[0];
  const live = device ? liveOf(device) : null;
  const key = row.code;
  const value = live ? (key === 'load' ? live.load : key === 'health' ? live.health : live.value) : row.last_value;
  return { ...row, lastValue: value ?? row.last_value, deviceCode: device?.code || '', deviceName: device?.name || '' };
}

export function protocolAdapters() { return query("SELECT * FROM iot_adapters WHERE status!='deleted' ORDER BY id"); }
export function devices() { return query("SELECT * FROM iot_devices WHERE status!='deleted' ORDER BY category,code").map(decorateDevice); }
export function points() { return query("SELECT * FROM iot_points WHERE status!='deleted' ORDER BY device_id,code").map(decoratePoint); }

export function iotSummary() {
  const ds = devices(), ps = points(), adapters = protocolAdapters();
  const online = ds.filter((d) => d.online).length;
  const avgLatency = ds.length ? Math.round(ds.reduce((a, d) => a + Number(d.latency_ms || 0), 0) / ds.length) : 0;
  const avgQuality = ds.length ? Number((ds.reduce((a, d) => a + Number(d.qualityScore || 0), 0) / ds.length).toFixed(1)) : 0;
  return {
    devices: ds.length, sensors: ds.filter((d) => d.category === 'sensor').length,
    automation: ds.filter((d) => d.category === 'equipment').length,
    points: ps.length, adapters: adapters.length, activeAdapters: adapters.filter((a) => a.enabled && a.status === 'active').length,
    online, offline: ds.length - online, onlineRate: ds.length ? Number((online / ds.length * 100).toFixed(1)) : 0,
    avgLatency, avgQuality, soBindings: ds.filter((d) => d.soId).length,
    lastProbe: ds.map((d) => d.last_seen).filter(Boolean).sort().at(-1) || null
  };
}

export function iotLineage() {
  const mappings = query("SELECT * FROM point_mappings WHERE enabled=1 AND status!='deleted'");
  return points().slice(0, 120).map((p) => {
    const m = mappings.find((x) => x.point_id === p.code || x.point_id === p.deviceCode);
    const device = query('SELECT * FROM iot_devices WHERE id=?', [p.device_id])[0];
    return {
      pointId: p.id, code: p.code, deviceCode: p.deviceCode,
      sourceId: m?.source_id || (device?.protocol === 'MQTT' ? 'SRC-MQTT-01' : device?.protocol === 'HTTP' ? 'SRC-HTTP-V01' : 'SRC-OPCUA-01'),
      mappingId: m?.id || '', entity: m?.entity || (device?.category === 'sensor' ? 'sensor' : 'equipment'),
      field: m?.field || p.code, module: m ? 'governance/dashboard' : 'iot-gateway',
      soId: device?.so_id || ''
    };
  });
}

export function registerDevice(body = {}) {
  const t = nowIso();
  return create('iotDevices', {
    code: body.code || `IOT-${String(Date.now()).slice(-6)}`,
    name: body.name || body.code || '新增接入设备',
    category: body.category || 'sensor',
    type: body.type || 'GENERIC', zone: body.zone || '未指定',
    protocol: body.protocol || 'HTTP', gateway: body.gateway || gatewayOf(body.protocol || 'HTTP'),
    so_id: body.soId || '', ref_type: body.refType || 'zone', ref_id: body.refId || 'Z5',
    status: 'active', online: 1, latency_ms: Number(body.latencyMs || 36),
    quality_score: Number(body.qualityScore || 99), last_seen: t,
    owner: body.owner || '机电设备部', enabled: 1, created_at: t, updated_at: t
  }, body.actor || 'iot-admin');
}
export function updateDevice(id, patch = {}, actor = 'iot-admin') {
  const allowed = ['name', 'zone', 'protocol', 'gateway', 'so_id', 'ref_type', 'ref_id', 'status', 'online', 'latency_ms', 'quality_score', 'owner', 'enabled'];
  const data = {};
  for (const key of allowed) if (patch[key] !== undefined) data[key] = patch[key];
  if (patch.soId !== undefined) data.so_id = patch.soId;
  return update('iotDevices', id, data, actor);
}
export function removeDevice(id, actor = 'iot-admin') { return remove('iotDevices', id, actor); }

export function registerPoint(body = {}, actor = 'iot-admin') {
  const t = nowIso();
  return create('iotPoints', {
    device_id: body.deviceId || body.device_id, code: body.code || 'value',
    name: body.name || body.code || '新增点位', signal_type: body.signalType || 'analog',
    data_type: body.dataType || 'REAL', unit: body.unit || '-', address: body.address || '',
    frequency_hz: Number(body.frequencyHz || 1), min_value: Number(body.minValue || 0), max_value: Number(body.maxValue || 100),
    quality_rule: body.qualityRule || 'range', enabled: 1, status: 'active',
    last_value: body.lastValue ?? '', last_seen: t, created_at: t, updated_at: t
  }, actor);
}

export function testDevice(id, actor = 'iot-admin') {
  const row = query('SELECT * FROM iot_devices WHERE id=?', [id])[0];
  if (!row) return { ok: false, code: 'NOT_FOUND' };
  const latency = probeLatency(id);
  const ok = row.status !== 'deleted' && row.enabled !== 0;
  const t = nowIso();
  executeDb('UPDATE iot_devices SET latency_ms=?, last_seen=?, quality_score=?, status=? WHERE id=?', [
    latency, t, ok ? Math.max(90, Number(row.quality_score || 95)) : 60, ok ? 'active' : 'disabled', id
  ]);
  audit(actor, 'test', `iot-device:${id}`, `probe=${ok ? 'success' : 'blocked'}, latency=${latency}ms`);
  return { ok, device: decorateDevice({ ...row, latency_ms: latency, last_seen: t }), latencyMs: latency, testedAt: t };
}
export function testPoint(id, actor = 'iot-admin') {
  const row = query('SELECT * FROM iot_points WHERE id=?', [id])[0];
  if (!row) return { ok: false, code: 'NOT_FOUND' };
  const latency = probeLatency(id);
  const t = nowIso();
  executeDb('UPDATE iot_points SET last_seen=?, status=? WHERE id=?', [t, row.enabled ? 'active' : 'disabled', id]);
  audit(actor, 'test', `iot-point:${id}`, `probe=success, latency=${latency}ms`);
  return { ok: Boolean(row.enabled), point: decoratePoint({ ...row, last_seen: t }), latencyMs: latency, testedAt: t };
}
export function testAll(actor = 'iot-admin') {
  const ds = devices();
  const results = ds.map((d) => testDevice(d.id, actor));
  const ok = results.filter((r) => r.ok).length;
  const latency = results.length ? Math.round(results.reduce((a, r) => a + r.latencyMs, 0) / results.length) : 0;
  return { ok: ok === results.length, total: results.length, success: ok, failed: results.length - ok, avgLatency: latency, summary: iotSummary() };
}
