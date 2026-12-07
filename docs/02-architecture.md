# 系统架构设计

## 一、总体架构

```
浏览器（原生 HTML/CSS/JS + SVG）
   │  REST（初始化/写入）  │  SSE（实时推送）
   ▼                        ▼
Node.js 原生 HTTP 服务（零依赖）
   ├── api.js              路由 / 契约 / SSE 广播 / 合规重算
   ├── data.js             领域实体 / 仿真数据源 / 指标聚合
   ├── production.js       生产执行 / 质量 / 绿色 / 高端装备 / 决策
   ├── complianceRules.js  36项条款规则 / 组选与联动评分
   ├── video.js            2路公开HLS视频源 / 在线探测
   ├── twin3d.js           62对象高保真3D孪生 / 技术路线适配 / 版本回滚
   ├── iot.js              统一感知接入：适配器/设备/点位/质量/血缘/探测
   ├── hdmap.js            高精度地图：CGCS2000坐标转换/路线/围栏/车辆位姿推进
   ├── agents.js           运行期多Agent：角色/任务/消息/人工确认/审计
   ├── database.js         SQLite治理库 / 19张表 / 指标 / 审计
   └── index.js            静态资源 / 3 秒仿真时钟 / 视频探测
   ▲
现场网关适配器（生产替换 data.js 的 tick()）
   ├── OPC UA 网关 → PLC / SCADA（设备、供配电、排水）
   ├── MQTT Broker → 传感网（边坡雷达、GNSS、环境）
   ├── HTTP 回调   → 视频 AI 识别服务
   └── 数据库/MES  → 地测模型、生产计划、隐患台账
```

## 二、技术选型与理由

| 层 | 选型 | 理由 |
| --- | --- | --- |
| 运行时 | Node.js ≥18（实测 26） | 无需编译，内置 http/fetch，适合网关适配与实时推送 |
| 后端 | 原生 `node:http`，无框架 | 零依赖，避免供应链风险；接口契约简单稳定 |
| 前端 | 原生 ES Modules + CSS + SVG | 无 CDN、无构建步骤，打开即用；图表自绘避免第三方库 |
| 实时 | SSE (`EventSource`) | 单向遥测场景足够，自动重连，服务端实现简单 |
| 数据 | 内存领域模型 + 仿真时钟 | 可复现验收；生产替换为网关/数据库读写 |
| 合规 | 规则表 + 纯函数评分 | 条款与算法分离，支持临时试算与持久化重算 |
| 数字孪生 | 倾斜摄影底图 + 语义对象图层 + SVG/Canvas 适配 | 实景感由底图承担，业务对象保持可编辑可绑定；3DGS/Unity 作为适配器而非主链路 |
| 感知接入 | 统一设备/点位/适配器模型 | 把 OPC UA/MQTT/HTTP/PLC/UAV 归一为设备和点位，避免每个模块各接一套 |
| 车辆定位 | 高精地图路线 + CGCS2000 经纬度 + RTK状态 | 车辆作业、路线、围栏与实时位姿统一建模，定位源可替换为真实 RTK 网关 |
| 多Agent | 角色/任务/消息三层模型 | 业务模块提供事实，Agent 只产出建议与审计闭环，保留人在回路 |

## 三、核心实体

| 实体 | 关键字段 | 说明 |
| --- | --- | --- |
| `mine` | id, category, mineral, pitType, designCapacity, serviceLife, maxSlopeHeight, laborBaseline | 一矿一档；`pitType` 决定 A8-1 条件必选 |
| `zone` | id, name, type, center, radius, risk | 采区/排土场/破碎区/办公区 |
| `sensor` | id, type, zoneId, x, y, value, unit, warn, limit, status | 9 类监测，138 个点 |
| `equipment` | id, type, autoLevel, zoneId, status, health, load | 89 台设备（含 4 架 UAV 巡检无人机），L3/L4 自动化等级 |
| `vehicle` | plate, driverless, speed, route, x, y, operationId, hdMap, geo | 46 台无人矿卡，全部绑定高精路线与实时坐标 |
| `mobileUnit` | id, type, operationId, hdMap, geo, heading | 82 台车辆/移动装备统一高精定位视图 |
| `hdMap` | meta, routes[], geofences[] | CGCS2000 原点、7 条路线、3 个电子围栏，供车辆位姿推进与地图渲染 |
| `personnel` | id, role, zoneId, x, y, helmet, inFence | UWB 定位与安全状态 |
| `alarm` | id, type, level, zone, value, status, handler | 告警与处置闭环 |
| `risk` / `hazard` | level, measure / owner, due, status | 风险四色 + 隐患闭环 |
| `event` | title, type, level, actions, commander | 应急事件与联动 |
| `operation` | id, level, unmannedRate, status | 六大无人化作业环节 |
| `production` | dailyTarget, dailyActual, benchAdvance, trend | 生产计划与执行 |
| `platform` | fiveStageLinked, links, evidence | 地质→设计→计划→生产→安全五环节贯通证明，供 B1 判定 |
| `compliance` | standard, itemCode, category, requirement, mandatory, status, satisfied, score, evidence[], gap | 36 项条款级符合度（A=附件2 29项 / B=附件1 3项 / C=正文 4项） |
| `complianceMeta` | totalScore, blocking, gaps, poolSize, pitType, standardCounts, assessedAt | 合规评分元信息，`summarize().complianceScore` 取此总分 |
| `constructionPlan` | no, item, content, schedule, invest, effect | 附件2 建设方案表 10 大类 |

## 四、API / SSE 契约

见 `docs/03-api.md`。设计原则：

- `/api/dashboard` 一次请求返回首屏全部数据，含 `complianceMeta`、`platform`、`hdMap` 与 `mobileUnits`；
- `/api/hdmap` 返回地图元数据、路线、围栏、覆盖率统计及全部实时定位单元；
- 写入接口均返回 `{ok:true, ...}` 与变更后的实体，便于前端即时反馈；
- `/api/stream` 每 3 秒广播 `{kpi, alarms, tick, time}`，前端只更新 KPI 与告警列表，不重绘整页；
- `POST /api/compliance/assess` 默认**临时试算**（不改状态），传 `{persist:true}` 才写回 `state.compliance` 与 `complianceMeta`。

## 五、合规评分算法（`server/complianceRules.js`）

1. `RULES` 定义 36 项条款，编码前缀 A/B/C 唯一，不复用旧码。
2. `assessCompliance(ctx, options)` 对每项得出 `status` / `satisfied` / `score`：
   - `met=100`、`partial=80`、`unmet/unassessed=0`、`na` 不计入分母；
   - `mandatory='可选'` 不计入分母。
3. 联动规则：
   - **B2**：由 7 个组选项（A4-1~A4-4、A5-1、A6-1、A7-1）达标数推导，达标数 ≥2 才通过，`score=min(100, round(n/2*100))`；
   - **B3**：需 A9-3 达标 + 边坡雷达 + GNSS/裂缝计 + UAV + 最高边坡 ≥150m；
   - **B1**：需 A10-6 达标 + `platform.fiveStageLinked=true`；
   - **A8-1**：`pitType='山坡露天矿'` 时置 `na`，不扣分；默认“凹陷露天矿”为部分达标。
4. `totalScore` 为计分项平均分；`blocking` 为必选未达标项；`gaps` 供前端展示差距。

## 六、前端组件划分

| 视图 | 职责 |
| --- | --- |
| 综合驾驶舱 | KPI、趋势、告警、设备/风险分布、符合度、年度指标 |
| 数字孪生态势 | 台阶/道路/区域/围栏/设备/传感点 SVG 渲染与点选详情 |
| 加工区3D孪生 | Z5加工区/PL-01生产线伪3D构建、拖拽、参数实时调整、撤销/重置 |
| 边坡立体监测 | 雷达/GNSS/裂缝数据、变形趋势、稳定性诊断 |
| 无人化作业 | 六环节卡片、无人化率、远程启停 |
| 生产智能调度 | 台阶计划 vs 实际、无人矿卡运行状态 |
| 生产线与质量管控 | 9 道工序能力/OEE、质量批次与配矿偏差、成品库存与发运订单 |
| 绿色低碳矿山 | 能耗/碳排/水循环/粉尘噪声/固废复垦、8 条环保联动 |
| 双碳与能耗 | 能耗构成、范围一/二碳排、计量器具、绿色评分构成 |
| 高端装备与品质 | 破碎/圆锥/筛分/制砂/洗砂/装车装备健康、RUL、维护工单、产品分级 |
| 智能决策中心 | 工艺/能耗/环保/设备/运输/水回用决策与应用闭环 |
| 设备与车辆 | 设备台账、健康度、自动化等级（含无人机） |
| 设备接入管理 | 统一适配器、设备注册、点位目录、探测质量、SO绑定与治理血缘 |
| 多Agent协同中心 | 9类Agent角色卡、协同关系图、任务队列、人工确认与消息流 |
| 人员与AI安全 | 定位台账、AI 事件、人员分布、视频源入口 |
| 视频监控接入 | 2 路公开 HLS 视频播放、在线探测、启停与台账 |
| 环境监测 | 粉尘/噪声/水文/雨量趋势与点位 |
| 风险与隐患 | 风险四色清单、隐患台账与登记 |
| 应急指挥 | 事件处置时间线、预案库、应急资源 |
| 一矿一档与方案 | 基础档案、建设方案表、合规摘要与跳转 |
| 数据治理后台 | SQLite治理表CRUD、六段链路、质量评估、同步任务、血缘、用户审计 |
| 指南符合度评估 | 36 项按附件1/正文/附件2十大类折叠展示，重新评估按钮 |

## 七、仿真与真实接入适配

`server/data.js` 的 `tick()` 是唯一数据源替换点：

1. 保留实体字段与 API 契约；
2. 将 `tick()` 内的随机漂移改为从网关拉取，并写入相同字段；
3. 阈值判定（`warn`/`limit` → `status`）与告警生成逻辑保留在服务端；
4. 真实设备的控制指令通过 `/api/operations/command` 下发到 PLC/车端，需增加鉴权与安全联锁；
5. 统一连接接口已落地为 `server/iot.js`：`iot_adapters` 管协议、`iot_devices` 管设备、`iot_points` 管点位、`iotLineage()` 串接治理映射与孪生对象；生产环境只替换适配器读取实现，UI 与 API 不变。
6. `connector` 抽象应保持 `{connect,readPoints,writeCommand,subscribe,close}`，`pointMap` 由 `iot_points.address/unit/scale/quality_rule` 与 `point_mappings` 共同承载。

## 八、生产级模块（`server/production.js`）

新增领域实体：`productionLine`、`processStages`（9 工序）、`products`、`qualityBatches`（50+ 批，含国标 `tests` 与 `verdict`）、`blendPlans`、`oeRecords`（含 `environmentalDerate` 与 10% 封顶复核）、`dispatchOrders`、`energyMeters`、`energy`、`carbon`、`water`（含 `waterQuality`）、`dustNoise`（含 `linkageEvents`）、`waste`、`reclamation`、`greenScore`、`energyCarbon`、`greenMetrics`、`equipmentHealth`、`maintenanceOrders`、`smartDecisions`；另有 `videoSources`（2路公开HLS视频源）与 `sceneObjects`/`operationLog`（可编辑3D孪生场景与版本日志）。生产接入时由 `tickProduction(ctx, t)` 统一仿真/替换，指标经 `productionSummary(ctx)` 聚合后进入 `summarize().kpi` 与 SSE `productionKpi`/`green`/`linkageEvents`/`video`/`twin3d`。

关键设计：
- 生产线与质量：9 工序能力/实际/成品率/单耗/OEE 与工艺参数；质量批次含国标 `tests`、细度模数、石粉、MB、压碎值、针片状、含泥量、含水率、级配得分、`verdict` 与追溯码；配矿/配料偏差 ≤3%。
- 绿色低碳：能耗/碳排/水耗强度可复算（碳强度=范围一+范围二总排放/日产量 tCO₂/t），范围三仅披露；循环水、固废利用、危废闭环、复垦与绿化；8 条联动规则随传感状态布防。
- tick 顺序：sensors → equipment → vehicles → `evaluateGreenTriggers()` → `applyEnvironmentalLinkage()` → throughput/production → `updateGreenAccounting()` → alarms → SSE。
- 环保折减护栏：只有 `excludable && !test && mode==='auto'` 且有关联事件 ID 的分钟数可从 OEE 分母剔除，单班封顶 `plannedTime*10%`；`clearProductionDerate()` 只清生产侧，`clearGreenLinkage()` 是绿色侧唯一事件写入口。
- 高端装备：63 台产线装备接入振动/温度/电流/油液/轴承/RUL/置信度/健康等级，低于阈值自动生成维护工单。
- 智能决策：6 条决策含优先级、预期收益、应用状态；`POST /api/decisions/:id/apply` 使状态即时生效并自动补充滚动建议。
- 3D/孪生冻结契约：`state.revision` 是唯一版本计数器（`revision`/`rev`/`sceneVersion` 同值）；`POST /api/twin/adjust` 是唯一编辑入口，`expectedRev`（兼容 `baseRev`）不匹配返回 409 `REV_CONFLICT` 且不落库；几何主键 `SO-xxx` 通过 `refType/refId` 关联领域节点，DOM 使用 `data-so-id`/`data-kind`；皮带拓扑 `BR-01..06` 仅存 `shapeRef`，折线几何在 `SO-BELT-01..06`；编辑只发 `event: model3d`，动态值走 overlay，参数白名单仅 `closedSideSetting`/`screenDeck`/`sieveEfficiency`/`washWater` 写入 `processStages.params`，`capacity` 写顶层。

## 九、验证策略

- 纯函数/指标聚合：通过 `/api/overview`、`/api/production-summary` 实际请求核对；
- 业务流程：验收脚本执行告警确认、隐患登记、应急发起、远程启停、仿真推进、质检取样、发运下单、决策应用、环保联动注入/解除/折减清除、视频源探测、3D孪生对象创建/移动/调参/撤销/重置，检查状态变化；
- 合规联动：验收脚本验证 36 项齐全、编码无冲突、B2 组选、B3 联动、A8-1 条件必选与临时试算不落库；
- 生产硬指标：9 工序、OEE ≥80%、质量合格率 ≥98%、在线质检率 ≥90%、追溯率 100%、配矿偏差 ≤3%、能耗 ≤3.6 kWh/t、碳排 ≤0.0032 tCO₂/t、水循环 ≥88%、绿色评分 ≥75、工序匹配度 ≥0.9；
- 视频与孪生：2 路公开 HLS 视频源在线、单路探测可用；3D 孪生对象 62、工序覆盖 9、皮带拓扑 6、场景节点 ≥300、布局校验 0 问题；旋转/缩放/图层/镜头预设前端契约检查；唯一版本/乐观锁/409/撤销/重置/SSE `model3d` 事件均纳入验收；
- 实时链路：SSE 握手与遥测帧检查，payload 含 `kpi`、`productionKpi`、`green`、`linkageEvents`、`video` 与 `twin3d`；
- 数据治理：SQLite 19 张表、种子数据、CRUD、登录鉴权、同步快照与血缘、质量规则引擎、审计日志与 6 段链路检查；
- 感知接入：281 台设备、424 个点位、6 类适配器、探测延迟/质量、注册更新删除闭环、SO绑定与治理血缘；
- 车辆定位：82 台移动单元 100% 覆盖、46 台矿卡全部绑定路线/坐标、CGCS2000经纬度范围、RTK状态、坐标随 tick 更新；
- 多Agent：9类角色、任务与消息、协同图、任务派发与人工确认闭环；
- 页面：Playwright 浏览器实测 22 视图切换、HLS 播放、62 对象高保真 3D 与 34 种 glyph、治理后台 CRUD/登录/同步/评估、统一接入与多Agent视图、决策应用与控制台错误检查。
