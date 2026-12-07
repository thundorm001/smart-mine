# API 契约

Base URL：`http://localhost:8787`。所有响应均为 `application/json; charset=utf-8`，错误返回 `{ok:false, message}` 与非 2xx 状态码。

## 读取接口

| 路径 | 说明 | 关键字段 |
| --- | --- | --- |
| `GET /api/overview` | 矿山概况、KPI、风险/设备分布、符合度 | `mine`, `kpi`, `riskByLevel`, `complianceScore`, `complianceMeta` |
| `GET /api/dashboard` | 前端初始化聚合数据 | `summary`, `complianceMeta`, `platform`, `zones`, `sensors`, `equipment`, `vehicles`, `personnel`, `fences`, `risks`, `hazards`, `emergencyPlans`, `events`, `automatedOperations`, `production`, `compliance`, `construction`, `constructionPlan`, `alarms`, `tick` |
| `GET /api/mine` | 一矿一档基础档案 | `id`, `category`, `mineral`, `pitType`, `designCapacity`, `serviceLife`, `maxSlopeHeight` |
| `GET /api/zones` | 采区/排土场/破碎区/办公区 | `id`, `name`, `type`, `center`, `risk` |
| `GET /api/sensors` | 立体监测点 | `id`, `type`, `zoneId`, `x`, `y`, `value`, `unit`, `warn`, `limit`, `status` |
| `GET /api/equipment` | 设备台账 | `id`, `type`, `autoLevel`, `status`, `health`, `load` |
| `GET /api/vehicles` | 无人矿卡 | `plate`, `driverless`, `speed`, `route`, `operationId`, `hdMap`, `geo` |
| `GET /api/mobileUnits` | 全部车辆/移动装备定位台账 | `id`, `operationId`, `hdMap`, `geo`, `heading` |
| `GET /api/hdmap` | 高精度地图与实时定位总览 | `meta`, `routes[]`, `geofences[]`, `summary`, `units[]` |
| `GET /api/personnel` | 人员定位 | `id`, `role`, `zoneId`, `x`, `y`, `helmet`, `inFence` |
| `GET /api/fences` | 电子围栏 | `id`, `points`, `level` |
| `GET /api/alarms` | 实时告警 | `id`, `type`, `level`, `zone`, `status` |
| `GET /api/risks` | 风险分级管控 | `id`, `name`, `level`, `measure` |
| `GET /api/hazards` | 隐患台账 | `id`, `title`, `level`, `owner`, `status` |
| `GET /api/plans` | 应急预案库 | `id`, `name`, `level`, `drill` |
| `GET /api/events` | 应急事件 | `id`, `title`, `actions`, `commander` |
| `GET /api/operations` | 六环节无人化作业 | `id`, `level`, `unmannedRate`, `status` |
| `GET /api/production` | 生产计划/实际/趋势 | `dailyTarget`, `dailyActual`, `benchAdvance`, `trend` |
| `GET /api/production-line` | 生产线与9道工序 | `line`, `stages[]`（code/params/设计能力/实际/成品率/单耗/OEE/在线检测） |
| `GET /api/quality` | 质量与成品 | `batches[]`, `products[]`, `kpi` |
| `GET /api/green` | 绿色低碳 | `metrics`, `energyCarbon` |
| `GET /api/equipment-health` | 高端装备健康 | `health[]`, `orders[]` |
| `GET /api/dispatch` | 发运订单 | `id`, `customer`, `product`, `qty`, `loaded`, `status` |
| `GET /api/decisions` | 智能决策 | `id`, `title`, `type`, `priority`, `expectedBenefit`, `status` |
| `GET /api/production-summary` | 生产级聚合指标 | `oee`, `qualityPassRate`, `onlineQcRate`, `gradeDeviation`, `traceabilityRate`, `energyIntensity`, `carbonIntensity`, `waterRecycleRate`, `greenScore`, `highEndRatio`, `lineLinkageRate`, `healthCoverage` |
| `GET /api/green/overview` | 绿色总览 | `greenScore`, `kpi`, `updatedAt` |
| `GET /api/green/energy` | 能耗与计量 | `energy`, `energyMeters`, `trend` |
| `GET /api/green/carbon` | 碳排核算 | `carbon`, `factors`, `boundary` |
| `GET /api/green/water` | 水资源 | `water`, `pumps`, `sedimentPonds` |
| `GET /api/green/dust-noise` | 尘噪与联动 | `dustNoise`, `rules` |
| `GET /api/green/waste` | 固废与危废 | `streams`, `comprehensiveRate`, `hwComplianceRate` |
| `GET /api/green/reclamation` | 复垦与绿化 | `reclamationRate`, `greenCoverRate`, `cells` |
| `GET /api/green/score` | 绿色评分 | `total`, `grade`, `weights`, `items` |
| `GET /api/production/flow` | 工序流转 | `stages[]`, `balanceRate` |
| `GET /api/production/kpi` | 生产硬指标 | 同 `/api/production-summary` |
| `GET /api/quality/stats` | 质量统计 | `passRate`, `trend`, `byMetric`, `failReasons` |
| `GET /api/quality/blend` | 配矿配料方案 | `targets`, `actual`, `deviation`, `mix` |
| `GET /api/dispatch/orders` | 发运订单 | `status`, `planQty`, `loadedQty`, `weighbridge` |
| `GET /api/oee` | OEE记录 | `records[]`（含 `environmentalDerate`, `derateReview`）, `average` |
| `GET /api/compliance` | 36项指南条款符合度 | `standard`, `itemCode`, `category`, `requirement`, `mandatory`, `status`, `satisfied`, `score`, `evidence[]`, `gap` |
| `GET /api/complianceMeta` | 合规评分元信息 | `totalScore`, `blocking`, `gaps`, `poolSize`, `pitType`, `standardCounts`, `assessedAt` |
| `GET /api/construction` | 建设方案表（10类） | `no`, `item`, `content`, `schedule`, `invest`, `effect` |
| `GET /api/twin` | 数字孪生几何数据 | `benches`, `haulRoads`, `zones`, `fences`, `equipment`, `sensors` |
| `GET /api/video/sources` | 视频源与状态 | `sources[]`, `summary` |
| `GET /api/twin3d` | 加工区/生产线3D孪生 | `objects[]`, `summary`, `operations[]` |
| `GET /api/twin/scene` | 孪生场景统一快照 | `rev`, `nodes[]`（id/kind/x/y/z/status/load/health/params）, `beltRoutes[]`, `haulRoads[]`, `geometry` |
| `GET /api/twin/rev` | 全局版本探活 | `revision`, `rev`, `sceneVersion` |
| `GET /api/twin/ops` | 编辑操作日志 | `ops[]`, `total` |
| `GET /api/model3d/summary` | 3D模型摘要 | `revision`, `objectCount`, `beltCount`, `stageCoverage`, `issues`, `captureBackends`, `strategy` |
| `GET /api/model3d/validate` | 布局校验 | `ok`, `issues[]` |
| `GET /api/admin/info` | 数据库信息 | `file`, `tables[]`, `stats` |
| `GET /api/admin/stats` | 治理指标 | `sources`, `mappings`, `rules`, `openIssues`, `syncSuccessRate` 等 |
| `GET /api/admin/flow` | 六段互联互通链路 | `stage`, `name`, `count`, `status` |
| `GET /api/admin/governance` | 治理总览 | `stats`, `flow` |
| `GET /api/admin/:resource` | 治理资源列表 | `items[]`（sources/mappings/dictionary/rules/issues/tasks/logs/lineage/users/roles/audit/iotAdapters/iotDevices/iotPoints/agentRoles/agentTasks/agentMessages） |
| `GET /api/iot/overview` | IoT接入总览 | `summary`（devices/points/adapters/onlineRate/avgLatency/soBindings）, `adapters[]` |
| `GET /api/iot/devices` | 统一设备注册台账 | `items[]`, `summary`；含 `code/category/protocol/gateway/so_id/online/qualityScore` |
| `GET /api/iot/points` | 统一点位目录 | `items[]`；含 `address/unit/frequency_hz/quality_rule/lastValue` |
| `GET /api/iot/adapters` | 协议适配器 | `items[]`（OPC UA/MQTT/Modbus TCP/HTTP/PLC Gateway/MQTT+HTTP） |
| `GET /api/iot/lineage` | IoT点位到治理/孪生血缘 | `items[]`（pointId/sourceId/mappingId/entity/field/module/soId） |
| `GET /api/agents/overview` | 多Agent总览 | `summary`, `roles[]`, `graph` |
| `GET /api/agents/roles` | Agent角色定义 | `items[]`（mission/authority/inputs/outputs/linkedViews） |
| `GET /api/agents/tasks` | Agent任务队列 | `items[]`, `summary` |
| `GET /api/agents/messages` | Agent协同消息 | `items[]` |
| `GET /api/agents/graph` | Agent协同关系图 | `nodes[]`, `links[]` |
| `GET /api/agents/audit` | Agent人工确认审计 | `items[]` |

## 写入接口

| 路径 | 请求体 | 说明 |
| --- | --- | --- |
| `POST /api/simulate/tick` | `{}` | 推进一个仿真周期（3 秒自动推进） |
| `POST /api/alarms/ack` | `{id, handler}` | 确认告警，状态改为 `acknowledged` |
| `POST /api/hazards` | `{title, level, zone, owner, due}` | 登记隐患，返回 201 |
| `POST /api/events` | `{title, type, level, actions}` | 发起应急响应，返回 201 |
| `POST /api/operations/command` | `{id, status: "start"|"stop"}` | 远程启停作业环节 |
| `POST /api/compliance/assess` | `{statuses?, evidence?, pitType?, fiveStageLinked?, persist?}` | 36项条款重算；默认临时试算，`persist:true` 才写回状态。返回 `{ok, items, totalScore, blocking, gaps, poolSize, standardCounts}` |
| `POST /api/quality/sample` | `{product, result, finenessModulus?, stonePowder?, mbValue?, crushValue?, flaky?, mud?, moisture?, gradation?}` | 录入质检批次，生成追溯码，返回 201 |
| `POST /api/dispatch/order` | `{customer, product, qty, eta?}` | 创建发运订单，返回 201 |
| `POST /api/maintenance/order` | `{equipmentId, title, level?, assignee?}` | 创建预测性维护工单，返回 201 |
| `POST /api/decisions/:id/apply` | `{}` | 应用智能决策，状态改为 `applied`，无待决策时自动补充滚动建议 |
| `POST /api/green/score/assess` | `{}` | 重算绿色评分与能耗碳排 |
| `POST /api/green/linkage/test` | `{ruleId, value}` | 注入测试联动事件，`test:true, excludable:false` |
| `POST /api/green/linkage/override` | `{linkageEventId?, ruleId?, enabled?, mode?}` | 人工解除/恢复联动，串联清除生产折减 |
| `POST /api/production/derate/clear` | `{linkageEventId}` | 清除环保折减，重算 OEE 分母，恢复车速 |
| `POST /api/quality/blend/optimize` | `{type, targets?}` | 重算配矿/配料偏差并返回方案 |
| `POST /api/dispatch/orders/load` | `{id, loadedQty, weighbridge}` | 装车过磅并更新订单状态 |
| `POST /api/video/check-all` | `{}` | 重新探测全部视频源 |
| `POST /api/video/sources/:id/check` | `{}` | 重新探测单路视频源 |
| `POST /api/video/sources/:id/toggle` | `{enabled?}` | 启停视频源 |
| `POST /api/twin3d/objects` | `{name,type,x,y,z,w,h,...params}` | 新增3D孪生对象，返回 201 |
| `POST /api/twin3d/objects/:id/update` | `{x,y,z,w,h,rotation,params...}` | 更新对象属性/位置 |
| `POST /api/twin3d/objects/:id/move` | `{x,y}` | 拖动移动对象 |
| `POST /api/twin3d/objects/:id/param` | `{key,value}` 或 `{params:{...}}` | 调整工艺参数并回写生产模型 |
| `POST /api/twin3d/objects/:id/delete` | `{}` | 删除对象（可撤销） |
| `POST /api/twin3d/undo` | `{}` | 撤销上一次编辑 |
| `POST /api/twin3d/reset` | `{}` | 恢复默认加工区布局（兼容端点） |
| `POST /api/twin/adjust` | `{kind,targetId,patches,expectedRev,actor}` | 唯一编辑入口（move/rotate/scale/add/delete/belt/param/bind），冲突返回 409 `REV_CONFLICT` |
| `POST /api/twin/adjust/undo` | `{opId?,expectedRev}` | 撤销指定或最近一次操作，本身生成新 op |
| `POST /api/twin/rollback` | `{targetRev,expectedRev}` | 回滚到指定版本 |
| `POST /api/model3d/objects` | `{kind:'add',...}` | structure 薄别名，委托同一编辑核心 |
| `POST /api/model3d/undo` | `{opId?,expectedRev}` | 委托同一撤销核心 |
| `POST /api/model3d/redo` | `{opId?,expectedRev}` | 委托同一重做核心 |
| `POST /api/model3d/commit` | `{message,expectedRev}` | 提交版本并检查布局 |
| `POST /api/model3d/validate` | `{}` | 布局校验 |
| `POST /api/iot/devices` | `{code,name,category,protocol,zone?,soId?}` | 注册统一接入设备，返回 201 |
| `POST /api/iot/devices/:id/update` | 更新字段 | 更新设备注册信息并写审计 |
| `POST /api/iot/devices/:id/delete` | `{}` | 软删设备并写审计 |
| `POST /api/iot/devices/:id/test` | `{}` | 单台探测，返回延迟、质量与在线状态 |
| `POST /api/iot/points` | `{deviceId,code,name,address,unit,...}` | 注册点位，返回 201 |
| `POST /api/iot/points/:id/test` | `{}` | 点位探测与时间戳刷新 |
| `POST /api/iot/test-all` | `{}` | 全量设备探测并汇总成功率/平均延迟 |
| `POST /api/agents/tasks` | `{agentId,title,priority?,trigger?,payload?}` | 派发Agent任务并写入协同消息，返回 201 |
| `POST /api/agents/tasks/:id/respond` | `{decision:"approved"|"rejected",note?,result?}` | 人工确认/驳回并闭环任务，写入审计 |
| `POST /api/admin/:resource` | 资源字段 | 创建治理记录，返回 201 |
| `POST /api/admin/:resource/:id/update` | 更新字段 | 更新治理记录并写审计 |
| `POST /api/admin/:resource/:id/delete` | `{}` | 删除治理记录并写审计 |
| `POST /api/admin/sync/:id/run` | `{}` | 执行同步任务并写日志 |
| `POST /api/admin/quality/evaluate` | `{actor?}` | 按质量规则评估当前状态并落问题 |
| `POST /api/admin/login` | `{username,password}` | 治理后台登录，签发 HMAC 令牌；失败写审计并返回 401 |
| `POST /api/admin/issues/:id/assign` | `{assignee}` | 质量问题指派 |
| `POST /api/admin/issues/:id/resolve` | `{resolution}` | 质量问题闭环 |
| `POST /api/admin/snapshots/:id/activate` | `{}` | 将指定主数据快照设为当前版本 |

`statuses` 按 `itemCode` 覆盖单项状态（`met`/`partial`/`unmet`/`unassessed`），用于试算；`pitType` 可传 `山坡露天矿` 验证 A8-1 自动判为 `na`。


## 实时推送（SSE）

`GET /api/stream`

- `event: hello`：连接建立，payload 含 `time`, `tick`
- `event: telemetry`：每 3 秒推送，payload 含 `kpi`, `productionKpi`, `green`, `linkageEvents`, `video`, `hdmap`, `twin3d`, `alarms`, `tick`, `time`；`hdmap` 内含 `summary`、`units[]`、`vehicles[]` 实时坐标

前端使用原生 `EventSource` 订阅；生产环境可替换为 WebSocket 或 MQTT over WebSocket，保持 payload 契约不变。
