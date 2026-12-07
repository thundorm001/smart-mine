// 数据治理后台：Node 26 内置 SQLite，零 npm 依赖。数据库落盘于 data/smart-mine.db。
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
fs.mkdirSync(dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(dataDir, 'smart-mine.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA synchronous = NORMAL;');

const now = () => new Date().toISOString();
const uid = (prefix) => `${prefix}-${String(Date.now()).slice(-8)}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(String(password), salt, 32).toString('hex')}`;
};
const verifyPassword = (password, stored) => {
  if (!stored?.startsWith('scrypt$')) return false;
  const [, salt, hash] = stored.split('$');
  try { return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(String(password), salt, 32)); }
  catch { return false; }
};
const tokenSecret = process.env.MINE_GOV_TOKEN_SECRET || 'smart-mine-governance-demo';
function signToken(user) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, username: user.username, role: user.role_id, exp: Date.now() + 8 * 3600e3 })).toString('base64url');
  const sig = crypto.createHmac('sha256', tokenSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(token) {
  if (!token) return null;
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', tokenSecret).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try { const data = JSON.parse(Buffer.from(payload, 'base64url').toString()); return data.exp > Date.now() ? data : null; } catch { return null; }
}
function ensureColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

db.exec(`
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, permissions TEXT NOT NULL, description TEXT
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT, role_id TEXT, department TEXT,
  status TEXT DEFAULT 'active', created_at TEXT, FOREIGN KEY(role_id) REFERENCES roles(id)
);
CREATE TABLE IF NOT EXISTS data_sources (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, endpoint TEXT, protocol TEXT,
  owner TEXT, department TEXT, status TEXT DEFAULT 'active', enabled INTEGER DEFAULT 1,
  description TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS point_mappings (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL, point_id TEXT NOT NULL, address TEXT,
  unit TEXT, scale REAL DEFAULT 1, entity TEXT NOT NULL, field TEXT NOT NULL,
  enabled INTEGER DEFAULT 1, quality_rule TEXT, created_at TEXT, updated_at TEXT,
  FOREIGN KEY(source_id) REFERENCES data_sources(id), UNIQUE(source_id, point_id)
);
CREATE TABLE IF NOT EXISTS data_dictionary (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, entity TEXT NOT NULL, field TEXT NOT NULL,
  data_type TEXT, unit TEXT, standard TEXT, description TEXT, mandatory INTEGER DEFAULT 0, enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS quality_rules (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, entity TEXT, field TEXT, rule_type TEXT NOT NULL,
  expression TEXT, threshold TEXT, severity TEXT DEFAULT 'warning', enabled INTEGER DEFAULT 1, owner TEXT
);
CREATE TABLE IF NOT EXISTS quality_issues (
  id TEXT PRIMARY KEY, rule_id TEXT, entity TEXT, record_id TEXT, message TEXT, level TEXT,
  status TEXT DEFAULT 'open', found_at TEXT, resolved_at TEXT, owner TEXT
);
CREATE TABLE IF NOT EXISTS sync_tasks (
  id TEXT PRIMARY KEY, source_id TEXT, name TEXT NOT NULL, direction TEXT DEFAULT 'inbound',
  schedule TEXT, enabled INTEGER DEFAULT 1, last_run TEXT, status TEXT DEFAULT 'idle', records INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT, ts TEXT, status TEXT, records INTEGER,
  duration_ms INTEGER, message TEXT
);
CREATE TABLE IF NOT EXISTS lineage (
  id TEXT PRIMARY KEY, source_id TEXT, mapping_id TEXT, entity TEXT, field TEXT, module TEXT, enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS master_snapshots (
  id TEXT PRIMARY KEY, entity TEXT, code TEXT, payload TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, actor TEXT, action TEXT, target TEXT, detail TEXT, ip TEXT
);
CREATE TABLE IF NOT EXISTS iot_adapters (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, protocol TEXT NOT NULL, mode TEXT, endpoint TEXT,
  auth_type TEXT, status TEXT DEFAULT 'active', latency_ms INTEGER DEFAULT 0, success_rate REAL DEFAULT 0,
  description TEXT, enabled INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS iot_devices (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL,
  type TEXT, zone TEXT, protocol TEXT, gateway TEXT, so_id TEXT, ref_type TEXT, ref_id TEXT,
  status TEXT DEFAULT 'active', online INTEGER DEFAULT 1, latency_ms INTEGER DEFAULT 0,
  quality_score REAL DEFAULT 100, last_seen TEXT, owner TEXT, enabled INTEGER DEFAULT 1,
  created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS iot_points (
  id TEXT PRIMARY KEY, device_id TEXT NOT NULL, code TEXT NOT NULL, name TEXT, signal_type TEXT,
  data_type TEXT, unit TEXT, address TEXT, frequency_hz REAL DEFAULT 0, min_value REAL,
  max_value REAL, quality_rule TEXT, enabled INTEGER DEFAULT 1, status TEXT DEFAULT 'active',
  last_value TEXT, last_seen TEXT, created_at TEXT, updated_at TEXT,
  FOREIGN KEY(device_id) REFERENCES iot_devices(id), UNIQUE(device_id, code)
);
CREATE TABLE IF NOT EXISTS agent_roles (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, domain TEXT, mission TEXT, authority TEXT,
  inputs TEXT, outputs TEXT, linked_views TEXT, color TEXT, status TEXT DEFAULT 'active',
  enabled INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS agent_tasks (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, title TEXT NOT NULL, type TEXT, priority TEXT,
  trigger TEXT, status TEXT DEFAULT 'pending', input TEXT, output TEXT, created_at TEXT, completed_at TEXT,
  FOREIGN KEY(agent_id) REFERENCES agent_roles(id)
);
CREATE TABLE IF NOT EXISTS agent_messages (
  id TEXT PRIMARY KEY, from_agent TEXT, to_agent TEXT, topic TEXT, content TEXT, level TEXT,
  status TEXT DEFAULT 'sent', ts TEXT
);
CREATE INDEX IF NOT EXISTS idx_iot_device_status ON iot_devices(status);
CREATE INDEX IF NOT EXISTS idx_iot_point_device ON iot_points(device_id);
CREATE INDEX IF NOT EXISTS idx_agent_task_agent ON agent_tasks(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_message_ts ON agent_messages(ts);
CREATE INDEX IF NOT EXISTS idx_mapping_source ON point_mappings(source_id);
CREATE INDEX IF NOT EXISTS idx_mapping_entity ON point_mappings(entity);
CREATE INDEX IF NOT EXISTS idx_issue_status ON quality_issues(status);
CREATE INDEX IF NOT EXISTS idx_sync_task ON sync_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(ts);
CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL
);
`);

function migrate() {
  ensureColumn('users', 'password_hash', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('users', 'last_login_at', "TEXT");
  ensureColumn('users', 'failed_attempts', "INTEGER NOT NULL DEFAULT 0");
  ensureColumn('audit_logs', 'actor_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('audit_logs', 'result', "TEXT NOT NULL DEFAULT 'success'");
  ensureColumn('audit_logs', 'before_json', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('audit_logs', 'after_json', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('master_snapshots', 'entity_type', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('master_snapshots', 'entity_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('master_snapshots', 'version', "INTEGER NOT NULL DEFAULT 1");
  ensureColumn('master_snapshots', 'hash', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('master_snapshots', 'is_current', "INTEGER NOT NULL DEFAULT 1");
  ensureColumn('master_snapshots', 'valid_from', "TEXT");
  ensureColumn('master_snapshots', 'valid_to', "TEXT");
  ensureColumn('master_snapshots', 'source_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('master_snapshots', 'task_id', "TEXT NOT NULL DEFAULT ''");
  for (const table of ['roles', 'data_dictionary', 'quality_rules', 'lineage', 'master_snapshots', 'point_mappings', 'sync_tasks', 'sync_logs']) {
    ensureColumn(table, 'status', "TEXT NOT NULL DEFAULT 'active'");
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ms_current ON master_snapshots(entity_type,entity_id,is_current);
    CREATE INDEX IF NOT EXISTS idx_al_result ON audit_logs(result,ts);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pm_source_addr ON point_mappings(source_id,address);`);
  const defaults = { admin: 'admin123', data01: 'data123', dispatch: 'ops123', viewer: 'view123' };
  for (const [username, password] of Object.entries(defaults)) {
    execute("UPDATE users SET password_hash=? WHERE username=? AND (password_hash='' OR password_hash IS NULL)", [hashPassword(password), username]);
  }
  execute("INSERT OR REPLACE INTO schema_meta(key,value,updated_at) VALUES('schema_version','3',?)", [now()]);
  db.exec('PRAGMA user_version = 3;');
}
migrate();

export const resources = {
  sources: { table: 'data_sources', pk: 'id', columns: ['id', 'name', 'type', 'endpoint', 'protocol', 'owner', 'department', 'status', 'enabled', 'description', 'created_at', 'updated_at'], required: ['name', 'type'] },
  mappings: { table: 'point_mappings', pk: 'id', columns: ['id', 'source_id', 'point_id', 'address', 'unit', 'scale', 'entity', 'field', 'enabled', 'quality_rule', 'created_at', 'updated_at'], required: ['source_id', 'point_id', 'entity', 'field'] },
  dictionary: { table: 'data_dictionary', pk: 'id', columns: ['id', 'code', 'entity', 'field', 'data_type', 'unit', 'standard', 'description', 'mandatory', 'enabled'], required: ['code', 'entity', 'field'] },
  rules: { table: 'quality_rules', pk: 'id', columns: ['id', 'name', 'entity', 'field', 'rule_type', 'expression', 'threshold', 'severity', 'enabled', 'owner'], required: ['name', 'rule_type'] },
  issues: { table: 'quality_issues', pk: 'id', columns: ['id', 'rule_id', 'entity', 'record_id', 'message', 'level', 'status', 'found_at', 'resolved_at', 'owner'], required: ['message'] },
  tasks: { table: 'sync_tasks', pk: 'id', columns: ['id', 'source_id', 'name', 'direction', 'schedule', 'enabled', 'last_run', 'status', 'records'], required: ['name'] },
  logs: { table: 'sync_logs', pk: 'id', columns: ['id', 'task_id', 'ts', 'status', 'records', 'duration_ms', 'message'], required: ['task_id'] },
  lineage: { table: 'lineage', pk: 'id', columns: ['id', 'source_id', 'mapping_id', 'entity', 'field', 'module', 'enabled'], required: ['entity', 'field', 'module'] },
  snapshots: { table: 'master_snapshots', pk: 'id', columns: ['id', 'entity', 'code', 'payload', 'entity_type', 'entity_id', 'version', 'hash', 'is_current', 'valid_from', 'valid_to', 'source_id', 'task_id', 'updated_at'], required: ['entity', 'code', 'payload'] },
  users: { table: 'users', pk: 'id', columns: ['id', 'username', 'name', 'role_id', 'department', 'status', 'created_at'], required: ['username'] },
  roles: { table: 'roles', pk: 'id', columns: ['id', 'name', 'permissions', 'description'], required: ['name'] },
  audit: { table: 'audit_logs', pk: 'id', columns: ['id', 'ts', 'actor', 'action', 'target', 'detail', 'ip'], required: [] },
  iotAdapters: { table: 'iot_adapters', pk: 'id', columns: ['id', 'name', 'protocol', 'mode', 'endpoint', 'auth_type', 'status', 'latency_ms', 'success_rate', 'description', 'enabled', 'created_at', 'updated_at'], required: ['name', 'protocol'] },
  iotDevices: { table: 'iot_devices', pk: 'id', columns: ['id', 'code', 'name', 'category', 'type', 'zone', 'protocol', 'gateway', 'so_id', 'ref_type', 'ref_id', 'status', 'online', 'latency_ms', 'quality_score', 'last_seen', 'owner', 'enabled', 'created_at', 'updated_at'], required: ['code', 'name', 'category'] },
  iotPoints: { table: 'iot_points', pk: 'id', columns: ['id', 'device_id', 'code', 'name', 'signal_type', 'data_type', 'unit', 'address', 'frequency_hz', 'min_value', 'max_value', 'quality_rule', 'enabled', 'status', 'last_value', 'last_seen', 'created_at', 'updated_at'], required: ['device_id', 'code'] },
  agentRoles: { table: 'agent_roles', pk: 'id', columns: ['id', 'name', 'domain', 'mission', 'authority', 'inputs', 'outputs', 'linked_views', 'color', 'status', 'enabled', 'created_at', 'updated_at'], required: ['name'] },
  agentTasks: { table: 'agent_tasks', pk: 'id', columns: ['id', 'agent_id', 'title', 'type', 'priority', 'trigger', 'status', 'input', 'output', 'created_at', 'completed_at'], required: ['agent_id', 'title'] },
  agentMessages: { table: 'agent_messages', pk: 'id', columns: ['id', 'from_agent', 'to_agent', 'topic', 'content', 'level', 'status', 'ts'], required: ['topic', 'content'] }
};

export function query(sql, params = []) { return db.prepare(sql).all(...params); }
export function execute(sql, params = []) { return db.prepare(sql).run(...params); }
export function audit(actor, action, target, detail = '', ip = '', meta = {}) {
  execute('INSERT INTO audit_logs(ts,actor,action,target,detail,ip,actor_id,result,before_json,after_json) VALUES(?,?,?,?,?,?,?,?,?,?)', [
    now(), actor, action, target, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 1000), ip,
    meta.actorId || '', meta.result || 'success', JSON.stringify(meta.before || {}), JSON.stringify(meta.after || {})
  ]);
}
export function list(resource, limit = 200) {
  const r = resources[resource];
  if (!r) return [];
  const cols = db.prepare(`PRAGMA table_info(${r.table})`).all().map((c) => c.name);
  const where = cols.includes('status') ? "WHERE status!='deleted'" : '';
  return query(`SELECT * FROM ${r.table} ${where} ORDER BY rowid DESC LIMIT ?`, [limit]);
}
export function create(resource, data, actor = 'admin') {
  const r = resources[resource];
  if (!r) return { ok: false, code: 'BAD_RESOURCE' };
  for (const key of r.required) if (data[key] === undefined || data[key] === '') return { ok: false, code: 'MISSING_FIELD', field: key };
  const item = { ...data };
  item[r.pk] = item[r.pk] || uid(resource.slice(0, 3));
  if (r.columns.includes('created_at') && !item.created_at) item.created_at = now();
  if (r.columns.includes('updated_at')) item.updated_at = now();
  if (r.columns.includes('found_at') && !item.found_at) item.found_at = now();
  const cols = r.columns.filter((c) => item[c] !== undefined);
  try {
    execute(`INSERT INTO ${r.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, cols.map((c) => item[c]));
  } catch (e) {
    audit(actor, 'create', `${resource}:${item[r.pk]}`, e.message, '', { result: 'failed' });
    return { ok: false, code: String(e.code || 'CONFLICT').includes('CONSTRAINT') ? 'CONFLICT' : 'DB_ERROR', message: e.message };
  }
  audit(actor, 'create', `${resource}:${item[r.pk]}`, '', '', { after: item });
  return { ok: true, item };
}
export function update(resource, id, data, actor = 'admin') {
  const r = resources[resource];
  if (!r) return { ok: false, code: 'BAD_RESOURCE' };
  const old = query(`SELECT * FROM ${r.table} WHERE ${r.pk}=?`, [id])[0];
  if (!old) return { ok: false, code: 'NOT_FOUND' };
  const patch = {};
  for (const c of r.columns) if (data[c] !== undefined && c !== r.pk) patch[c] = data[c];
  if (r.columns.includes('updated_at')) patch.updated_at = now();
  const keys = Object.keys(patch);
  if (!keys.length) return { ok: true, item: old };
  try {
    execute(`UPDATE ${r.table} SET ${keys.map((k) => `${k}=?`).join(',')} WHERE ${r.pk}=?`, [...keys.map((k) => patch[k]), id]);
  } catch (e) {
    audit(actor, 'update', `${resource}:${id}`, e.message, '', { result: 'failed' });
    return { ok: false, code: 'DB_ERROR', message: e.message };
  }
  audit(actor, 'update', `${resource}:${id}`, '', '', { before: old, after: patch });
  return { ok: true, item: query(`SELECT * FROM ${r.table} WHERE ${r.pk}=?`, [id])[0] };
}
export function remove(resource, id, actor = 'admin') {
  const r = resources[resource];
  if (!r) return { ok: false, code: 'BAD_RESOURCE' };
  const item = query(`SELECT * FROM ${r.table} WHERE ${r.pk}=?`, [id])[0];
  if (!item) return { ok: false, code: 'NOT_FOUND' };
  const cols = db.prepare(`PRAGMA table_info(${r.table})`).all().map((c) => c.name);
  try {
    if (cols.includes('status')) execute(`UPDATE ${r.table} SET status='deleted' WHERE ${r.pk}=?`, [id]);
    else execute(`DELETE FROM ${r.table} WHERE ${r.pk}=?`, [id]);
  } catch (e) {
    audit(actor, 'delete', `${resource}:${id}`, e.message, '', { result: 'failed' });
    return { ok: false, code: String(e.code || '').includes('CONSTRAINT') ? 'REFERENCED' : 'DB_ERROR', message: e.message };
  }
  audit(actor, 'delete', `${resource}:${id}`, '', '', { before: item, after: { status: 'deleted' } });
  return { ok: true, item, deleted: true };
}

export function stats() {
  const count = (table) => query(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;
  const sources = count('data_sources'), activeSources = query('SELECT COUNT(*) AS n FROM data_sources WHERE enabled=1')[0].n;
  const mappings = count('point_mappings'), enabledMappings = query('SELECT COUNT(*) AS n FROM point_mappings WHERE enabled=1')[0].n;
  const rules = count('quality_rules'), enabledRules = query('SELECT COUNT(*) AS n FROM quality_rules WHERE enabled=1')[0].n;
  const openIssues = query("SELECT COUNT(*) AS n FROM quality_issues WHERE status='open'")[0].n;
  const allIssues = count('quality_issues');
  const logs = query('SELECT status, records, duration_ms FROM sync_logs ORDER BY id DESC LIMIT 100');
  const syncSuccess = logs.length ? Math.round(logs.filter((l) => l.status === 'success').length / logs.length * 1000) / 10 : 0;
  const dict = count('data_dictionary');
  const lineageCount = count('lineage');
  const mappedFields = query("SELECT COUNT(DISTINCT entity || '.' || field) AS n FROM point_mappings WHERE enabled=1")[0].n;
  const errorIssues = query("SELECT COUNT(*) AS n FROM quality_issues WHERE level='error' AND status='open'")[0].n;
  return {
    sources, activeSources, mappings, enabledMappings, rules, enabledRules,
    openIssues, allIssues, issueClosureRate: allIssues ? Math.round((allIssues - openIssues) / allIssues * 1000) / 10 : 100,
    syncSuccessRate: syncSuccess, syncRuns: logs.length,
    mappingCoverage: Math.min(100, Math.round(mappedFields / Math.max(1, dict) * 1000) / 10),
    mappedFields, dictionaryCount: dict, lineageCount,
    lineageCoverage: Math.min(100, Math.round(lineageCount / Math.max(1, mappings) * 1000) / 10),
    masterConsistency: Math.max(0, Math.round((1 - errorIssues / Math.max(1, allIssues)) * 1000) / 10),
    auditCount: count('audit_logs'),
    lastSync: logs[0]?.ts || null
  };
}

export function interopFlow() {
  const s = stats();
  return [
    { stage: '采集', name: 'OPC UA / MQTT / HTTP / 视频 / 人工', count: s.activeSources, status: 'online' },
    { stage: '映射', name: 'pointMap 点位归一', count: s.mappings, status: s.mappings ? 'online' : 'warn' },
    { stage: '治理', name: '字典 / 质量规则 / 血缘', count: s.rules + s.dictionaryCount, status: s.rules ? 'online' : 'warn' },
    { stage: '入库', name: 'SQLite 主数据与日志', count: s.mappings, status: 'online' },
    { stage: '服务', name: 'REST / SSE', count: 18, status: 'online' },
    { stage: '应用', name: '驾驶舱 / 3D孪生 / 管理后台', count: 19, status: 'online' }
  ];
}

export function runSyncTask(taskId, actor = 'system') {
  const task = query('SELECT * FROM sync_tasks WHERE id=?', [taskId])[0];
  if (!task) return { ok: false, code: 'NOT_FOUND' };
  const started = Date.now();
  const records = 120 + (stateTickSeed() % 280);
  const status = 'success';
  const logId = execute('INSERT INTO sync_logs(task_id,ts,status,records,duration_ms,message) VALUES(?,?,?,?,?,?)', [taskId, now(), status, records, Date.now() - started, '仿真同步完成']).lastInsertRowid;
  execute('UPDATE sync_tasks SET last_run=?, status=?, records=? WHERE id=?', [now(), status, records, taskId]);
  const lines = query('SELECT * FROM point_mappings WHERE source_id=? AND enabled=1 LIMIT 5', [task.source_id]);
  const snapshots = [];
  for (const line of lines) {
    const key = `${line.entity}:${line.target_id || line.point_id}`;
    const prev = query('SELECT * FROM master_snapshots WHERE entity_type=? AND entity_id=? AND is_current=1', [line.entity, line.target_id || line.point_id])[0];
    if (prev) execute('UPDATE master_snapshots SET is_current=0, valid_to=? WHERE id=?', [now(), prev.id]);
    const snapshot = {
      id: uid('MS'), entity: line.entity, code: key, entity_type: line.entity,
      entity_id: line.target_id || line.point_id, payload: JSON.stringify({ pointId: line.point_id, field: line.field, unit: line.unit, value: null, ts: started }),
      version: (prev?.version || 0) + 1, hash: crypto.createHash('sha256').update(key + started).digest('hex').slice(0, 16),
      is_current: 1, valid_from: now(), valid_to: '', source_id: line.source_id, task_id: taskId, updated_at: now()
    };
    create('snapshots', snapshot, actor);
    const lineageId = uid('LN');
    execute('INSERT INTO lineage(id,source_id,mapping_id,entity,field,module,enabled) VALUES(?,?,?,?,?,?,1)', [lineageId, line.source_id, line.id, line.entity, line.field, `sync:${taskId}:log:${logId}`]);
    snapshots.push({ snapshot, lineageId });
  }
  audit(actor, 'sync', `task:${taskId}`, `records=${records}, snapshots=${snapshots.length}`);
  return { ok: true, task: query('SELECT * FROM sync_tasks WHERE id=?', [taskId])[0], records, snapshots, logId };
}
function stateTickSeed() { return Math.floor(Date.now() / 1000) % 280; }

function parseMaxAge(threshold) {
  const n = Number(String(threshold || '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? (n < 1000 ? n * 1000 : n) : 60000;
}
export function evaluateQuality(state, actor = 'system') {
  const found = [], inserted = [];
  const rules = query("SELECT * FROM quality_rules WHERE enabled=1 AND status!='deleted'");
  for (const rule of rules) {
    if (rule.rule_type === 'range' && rule.entity === 'sensor') {
      for (const s of (state?.sensors || []).slice(0, 200)) {
        const upper = rule.threshold === 'limit' ? s.limit : rule.threshold === 'warn' ? s.warn : Number(rule.threshold) || s.limit;
        if (s.value > upper) found.push({ rule_id: rule.id, entity: 'sensor', record_id: s.id, message: `${s.type} 数值 ${s.value} 超出规则阈值 ${upper}`, level: rule.severity || 'warning' });
      }
    }
    if (rule.rule_type === 'freshness' && rule.entity === 'sensor') {
      const maxAge = parseMaxAge(rule.threshold);
      const stale = (state?.sensors || []).filter((s) => Date.now() - Number(s.updatedAt || 0) > maxAge).slice(0, 20);
      for (const s of stale) found.push({ rule_id: rule.id, entity: 'sensor', record_id: s.id, message: `数据更新时间超过 ${maxAge}ms`, level: rule.severity || 'warning' });
    }
    if (rule.rule_type === 'reference' && rule.entity === 'mapping') {
      const orphan = query('SELECT m.* FROM point_mappings m LEFT JOIN data_sources s ON m.source_id=s.id WHERE s.id IS NULL');
      for (const m of orphan) found.push({ rule_id: rule.id, entity: 'mapping', record_id: m.id, message: '点位映射到不存在的数据源', level: rule.severity || 'error' });
    }
    if (rule.rule_type === 'unique' && rule.entity === 'dictionary') {
      const dup = query('SELECT code,COUNT(*) n FROM data_dictionary GROUP BY code HAVING n>1');
      for (const d of dup) found.push({ rule_id: rule.id, entity: 'dictionary', record_id: d.code, message: `数据字典编码 ${d.code} 重复`, level: rule.severity || 'error' });
    }
  }
  for (const f of found) {
    const dup = query('SELECT id FROM quality_issues WHERE rule_id=? AND record_id=? AND status=?', [f.rule_id, f.record_id, 'open'])[0];
    if (dup) continue;
    const r = create('issues', { id: uid('qi'), ...f, status: 'open', found_at: now(), owner: '数据管家' }, actor);
    if (r.ok) inserted.push(r.item);
  }
  audit(actor, 'evaluate', 'quality', `命中 ${found.length} 条，新增 ${inserted.length} 条`);
  return { ok: true, found: found.length, inserted: inserted.length, issues: list('issues', 50), stats: stats() };
}

function seed() {
  if (query("SELECT value FROM schema_meta WHERE key='seeded'")[0]?.value === '1' || query('SELECT COUNT(*) AS n FROM roles')[0].n > 0) {
    execute("INSERT OR REPLACE INTO schema_meta(key,value,updated_at) VALUES('seeded','1',?)", [now()]);
    return;
  }
  const t = now();
  const adminPassword = process.env.MINE_ADMIN_PASSWORD || 'admin123';
  execute("INSERT INTO roles(id,name,permissions,description) VALUES('R-ADMIN','系统管理员','[\"*\"]','全部权限')");
  execute("INSERT INTO roles(id,name,permissions,description) VALUES('R-DATA','数据管家','[\"source\",\"mapping\",\"dictionary\",\"rule\",\"quality\"]','数据治理')");
  execute("INSERT INTO roles(id,name,permissions,description) VALUES('R-OPS','调度员','[\"dashboard\",\"twin\",\"production\",\"video\"]','生产调度')");
  execute("INSERT INTO roles(id,name,permissions,description) VALUES('R-VIEW','访客','[\"dashboard\"]','只读')");
  execute("INSERT INTO users(id,username,name,role_id,department,status,created_at,password_hash) VALUES('U-001','admin','系统管理员','R-ADMIN','信息中心','active',?,?)", [t, hashPassword(adminPassword)]);
  execute("INSERT INTO users(id,username,name,role_id,department,status,created_at,password_hash) VALUES('U-002','data01','数据管家','R-DATA','数据治理部','active',?,?)", [t, hashPassword('data123')]);
  execute("INSERT INTO users(id,username,name,role_id,department,status,created_at,password_hash) VALUES('U-003','dispatch','调度员','R-OPS','生产调度中心','active',?,?)", [t, hashPassword('ops123')]);
  execute("INSERT INTO users(id,username,name,role_id,department,status,created_at,password_hash) VALUES('U-004','viewer','访客','R-VIEW','信息中心','active',?,?)", [t, hashPassword('view123')]);
  const srcs = [
    ['SRC-OPCUA-01', '破碎加工区SCADA网关', 'OPC UA', 'opc.tcp://10.20.1.11:4840', 'OPC UA', '李工', '机电部'],
    ['SRC-MQTT-01', '边坡与环境中继', 'MQTT', 'mqtt://10.20.1.12:1883', 'MQTT', '陈工', '安全部'],
    ['SRC-HTTP-V01', '视频AI识别服务', 'HTTP', 'https://ai.mine.local/api/events', 'HTTP', '张工', '信息中心'],
    ['SRC-HTTP-W01', '气象服务', 'HTTP', 'https://weather.mine.local/api/current', 'HTTP', '王工', '安全部'],
    ['SRC-ERP-01', 'ERP/MES生产系统', 'DB', 'jdbc:mysql://10.20.2.20:3306/mes', 'JDBC', '赵工', '生产部'],
    ['SRC-MAN-01', '人工录入台账', 'MANUAL', 'local://manual-entry', 'FORM', '刘工', '质检部']
  ];
  for (const [id, name, type, endpoint, protocol, owner, department] of srcs) {
    execute('INSERT INTO data_sources(id,name,type,endpoint,protocol,owner,department,status,enabled,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [id, name, type, endpoint, protocol, owner, department, 'active', 1, '', t, t]);
  }
  const maps = [
    ['MP-001', 'SRC-MQTT-01', 'S-0001', 'mine/z1/gnss/S-0001', 'mm', 1, 'sensor', 'value'],
    ['MP-002', 'SRC-MQTT-01', 'S-0006', 'mine/z1/radar/S-0006', 'mm/h', 1, 'sensor', 'value'],
    ['MP-003', 'SRC-MQTT-01', 'S-0021', 'mine/z5/dust/S-0021', 'mg/m³', 1, 'sensor', 'value'],
    ['MP-004', 'SRC-MQTT-01', 'S-0023', 'mine/z5/noise/S-0023', 'dB', 1, 'sensor', 'value'],
    ['MP-005', 'SRC-OPCUA-01', 'E-0069', 'ns=2;s=CRUSHER/01/Power', 'kW', 1, 'equipment', 'load'],
    ['MP-006', 'SRC-OPCUA-01', 'E-0075', 'ns=2;s=SCREEN/01/Vibration', 'mm/s', 1, 'equipment', 'health'],
    ['MP-007', 'SRC-OPCUA-01', 'PS4', 'ns=2;s=PL01/CRUSH/Throughput', 't/h', 1, 'processStage', 'actual'],
    ['MP-008', 'SRC-OPCUA-01', 'PS5', 'ns=2;s=PL01/SCREEN/Efficiency', '%', 1, 'processStage', 'params.sieveEfficiency'],
    ['MP-009', 'SRC-HTTP-V01', 'AI-CAM-Z5', 'video/z5/events', 'event', 1, 'alarm', 'type'],
    ['MP-010', 'SRC-ERP-01', 'QB-0001', 'mes/quality/batch', 'batch', 1, 'qualityBatch', 'verdict'],
    ['MP-011', 'SRC-HTTP-W01', 'WX-01', 'weather/current', 'mm/h', 1, 'sensor', 'value'],
    ['MP-012', 'SRC-MAN-01', 'H-001', 'manual/hazard', 'item', 1, 'hazard', 'status']
  ];
  for (const [id, source_id, point_id, address, unit, scale, entity, field] of maps) {
    execute('INSERT INTO point_mappings(id,source_id,point_id,address,unit,scale,entity,field,enabled,quality_rule,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [id, source_id, point_id, address, unit, scale, entity, field, 1, 'range', t, t]);
  }
  const dict = [
    ['DD-001', 'mine.id', 'mine', 'id', 'TEXT', '-', 'GB/T 矿山编码', '矿山唯一编码', 1],
    ['DD-002', 'sensor.type', 'sensor', 'type', 'ENUM', '-', '内部枚举', '传感类型', 1],
    ['DD-003', 'sensor.value', 'sensor', 'value', 'REAL', '按类型', 'SI单位', '传感实时值', 1],
    ['DD-004', 'equipment.id', 'equipment', 'id', 'TEXT', '-', 'E-####', '设备唯一编码', 1],
    ['DD-005', 'processStage.code', 'processStage', 'code', 'ENUM', '-', 'PS1-PS9', '工序编码', 1],
    ['DD-006', 'product.id', 'product', 'id', 'TEXT', '-', 'PRD-##', '产品编码', 1],
    ['DD-007', 'qualityBatch.verdict', 'qualityBatch', 'verdict', 'ENUM', '-', 'pass/hold/fail', '质量判定', 1],
    ['DD-008', 'energy.intensity', 'energy', 'intensity', 'REAL', 'kWh/t', 'SI单位', '单位能耗', 1],
    ['DD-009', 'carbon.intensity', 'carbon', 'intensity', 'REAL', 'tCO₂/t', 'SI单位', '碳排强度', 1],
    ['DD-010', 'video.source', 'video', 'id', 'TEXT', '-', 'HLS URL', '视频源编码', 1],
    ['DD-011', 'twin.soId', 'twin3d', 'soId', 'TEXT', '-', 'SO-xxx', '孪生几何主键', 1],
    ['DD-012', 'revision', 'system', 'revision', 'INTEGER', '-', '单调递增', '全局版本', 1]
  ];
  for (const [id, code, entity, field, data_type, unit, standard, description, mandatory] of dict) {
    execute('INSERT INTO data_dictionary(id,code,entity,field,data_type,unit,standard,description,mandatory,enabled) VALUES(?,?,?,?,?,?,?,?,?,1)', [id, code, entity, field, data_type, unit, standard, description, mandatory]);
  }
  const rules = [
    ['QR-001', '传感数值范围校验', 'sensor', 'value', 'range', '0<=value<=limit', 'limit', 'warning', '陈工'],
    ['QR-002', '数据新鲜度校验', 'sensor', 'updatedAt', 'freshness', 'now-updatedAt<=60s', '60s', 'warning', '陈工'],
    ['QR-003', '点位映射参照完整性', 'mapping', 'source_id', 'reference', 'source_id ∈ data_sources', 'exists', 'error', '数据管家'],
    ['QR-004', '主数据唯一性', 'dictionary', 'code', 'unique', 'count(code)=1', '1', 'error', '数据管家'],
    ['QR-005', '告警级别枚举', 'alarm', 'level', 'enum', 'level∈{red,orange,yellow,blue}', 'enum', 'warning', '张工']
  ];
  for (const [id, name, entity, field, rule_type, expression, threshold, severity, owner] of rules) {
    execute('INSERT INTO quality_rules(id,name,entity,field,rule_type,expression,threshold,severity,enabled,owner) VALUES(?,?,?,?,?,?,?,?,1,?)', [id, name, entity, field, rule_type, expression, threshold, severity, owner]);
  }
  const tasks = [
    ['TSK-001', 'SRC-OPCUA-01', 'SCADA实时点位同步', 'inbound', '*/3s'],
    ['TSK-002', 'SRC-MQTT-01', '传感网数据同步', 'inbound', '*/3s'],
    ['TSK-003', 'SRC-HTTP-V01', '视频AI事件同步', 'inbound', '*/5s'],
    ['TSK-004', 'SRC-ERP-01', '生产批次同步', 'inbound', '*/5m'],
    ['TSK-005', 'SRC-MAN-01', '人工台账归集', 'inbound', 'manual']
  ];
  for (const [id, source_id, name, direction, schedule] of tasks) {
    execute('INSERT INTO sync_tasks(id,source_id,name,direction,schedule,enabled,last_run,status,records) VALUES(?,?,?,?,?,1,?,?,?)', [id, source_id, name, direction, schedule, t, 'idle', 0]);
  }
  for (const [id, source_id, mapping_id, entity, field, module] of maps) {
    execute('INSERT INTO lineage(id,source_id,mapping_id,entity,field,module,enabled) VALUES(?,?,?,?,?,?,1)', [`LN-${id}`, source_id, mapping_id, entity, field, 'dashboard/twin3d/admin']);
  }
  execute("INSERT INTO quality_issues(id,rule_id,entity,record_id,message,level,status,found_at,owner) VALUES('QI-001','QR-001','sensor','S-0021','粉尘瞬时值接近预警阈值','warning','open',?,'陈工')", [t]);
  execute("INSERT OR REPLACE INTO schema_meta(key,value,updated_at) VALUES('seeded','1',?)", [t]);
  audit('system', 'init', 'database', '初始化数据治理库结构与种子数据');
}

seed();

export function databaseInfo() {
  const tables = query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((r) => r.name);
  const counts = {};
  for (const t of tables) counts[t] = query(`SELECT COUNT(*) AS n FROM ${t}`)[0].n;
  let integrityCheck = 'ok';
  try { integrityCheck = query('PRAGMA integrity_check')[0]?.integrity_check || 'ok'; } catch { integrityCheck = 'unknown'; }
  return {
    engine: 'node:sqlite', file: path.join(dataDir, 'smart-mine.db'), tables, counts, integrityCheck,
    journalMode: query('PRAGMA journal_mode')[0]?.journal_mode || 'unknown',
    foreignKeys: query('PRAGMA foreign_keys')[0]?.foreign_keys || 0,
    userVersion: query('PRAGMA user_version')[0]?.user_version || 0,
    stats: stats()
  };
}
export function login(username, password) {
  const user = query('SELECT * FROM users WHERE username=? AND status=?', [username, 'active'])[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    audit(username || 'anonymous', 'login', 'auth', '登录失败', '', { result: 'denied' });
    return { ok: false, code: 'DENIED', message: '用户名或密码错误' };
  }
  const token = signToken(user);
  execute('UPDATE users SET last_login_at=? WHERE id=?', [now(), user.id]);
  audit(user.username, 'login', 'auth', '登录成功');
  return { ok: true, token, user: publicUser(user) };
}
export function publicUser(user) {
  const { password_hash, ...rest } = user;
  return rest;
}
export const nowIso = now;
export const queryOne = (sql, params = []) => db.prepare(sql).get(...params);
export const executeDb = execute;
export const hashAdminPassword = hashPassword;
export function currentActor(token) {
  return verifyToken(token);
}

