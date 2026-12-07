// 加工区与生产线轻量3D孪生场景。唯一版本取 state.revision；所有编辑经 applyAdjustment 落库。
import { state, equipment, sensors } from './data.js';
import {
  processStages, productionLine, productionSummary,
  evaluateGreenTriggers, applyEnvironmentalLinkage, updateGreenAccounting
} from './production.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const STAGE_PARAM_WHITELIST = new Set(['closedSideSetting', 'screenDeck', 'sieveEfficiency', 'washWater']);
const BOUNDS = { minX: 20, maxX: 900, minY: 20, maxY: 620, maxZ: 200 };

const initialObjects = [
  { id: 'SO-Z5', name: 'Z5 破碎加工区地坪', type: 'zone', refType: 'zone', refId: 'Z5', glyph: 'floor', x: 500, y: 310, z: 0, w: 860, h: 360, r: 0, rotation: 0, color: '#123a5a', locked: true, visible: true, params: { area: '18600 m²', floor: '+120m', heightM: 0 }, footprint: { type: 'rect', points: [[70, 130], [930, 130], [930, 490], [70, 490]] }, transform: { position: [500, 310, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#123a5a', left: '#0a2b45', right: '#071e33', stroke: '#1b4062' }, bindings: [] },
  { id: 'SO-DRILL', name: '穿孔爆破作业区', type: 'building', refType: 'stage', refId: 'PS1', glyph: 'crusher_hall', x: 140, y: 130, z: 35, w: 90, h: 70, r: 0, rotation: 0, color: '#00d4ff', locked: false, visible: true, params: { capacity: 5200, heightM: 35 }, footprint: { type: 'rect', points: [[95, 95], [185, 95], [185, 165], [95, 165]] }, transform: { position: [140, 130, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#00d4ff', left: '#006b8c', right: '#004d66', stroke: '#00d4ff' }, bindings: [{ field: 'params.capacityTph', source: 'processStages[PS1].capacity' }] },
  { id: 'SO-LOAD', name: '铲装作业区', type: 'building', refType: 'stage', refId: 'PS2', glyph: 'loader', x: 250, y: 130, z: 30, w: 85, h: 65, r: 0, rotation: 0, color: '#3d8bff', locked: false, visible: true, params: { capacity: 5000, heightM: 30 }, footprint: { type: 'rect', points: [[208, 98], [293, 98], [293, 162], [208, 162]] }, transform: { position: [250, 130, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#3d8bff', left: '#245bb0', right: '#1a427f', stroke: '#3d8bff' }, bindings: [{ field: 'params.capacityTph', source: 'processStages[PS2].capacity' }] },
  { id: 'SO-HAUL', name: '运输调度节点', type: 'building', refType: 'stage', refId: 'PS3', glyph: 'truck', x: 360, y: 130, z: 25, w: 85, h: 65, r: 0, rotation: 0, color: '#22d3a5', locked: false, visible: true, params: { capacity: 5000, heightM: 25 }, footprint: { type: 'rect', points: [[318, 98], [403, 98], [403, 162], [318, 162]] }, transform: { position: [360, 130, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#22d3a5', left: '#158a6c', right: '#0f6250', stroke: '#22d3a5' }, bindings: [{ field: 'params.capacityTph', source: 'processStages[PS3].capacity' }] },
  { id: 'SO-CRUSH-01', name: '智能破碎站', type: 'building', refType: 'stage', refId: 'PS4', glyph: 'crusher_hall', x: 230, y: 230, z: 60, w: 120, h: 90, r: 0, rotation: 0, color: '#00d4ff', locked: false, visible: true, params: { capacity: 4500, feedSize: 1000, closedSideSetting: 120, heightM: 60 }, footprint: { type: 'rect', points: [[170, 185], [290, 185], [290, 275], [170, 275]] }, transform: { position: [230, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#00d4ff', left: '#006b8c', right: '#004d66', stroke: '#00d4ff' }, bindings: [{ field: 'params.capacityTph', source: 'processStages[PS4].capacity' }, { field: 'params.closedSideSetting', source: 'processStages[PS4].params.closedSideSetting' }] },
  { id: 'SO-SCREEN-01', name: '多层振动筛', type: 'building', refType: 'stage', refId: 'PS5', glyph: 'screen', x: 430, y: 230, z: 45, w: 130, h: 80, r: 0, rotation: 0, color: '#3d8bff', locked: false, visible: true, params: { capacity: 4100, screenDeck: 4, sieveEfficiency: 92, heightM: 45 }, footprint: { type: 'rect', points: [[365, 190], [495, 190], [495, 270], [365, 270]] }, transform: { position: [430, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#3d8bff', left: '#245bb0', right: '#1a427f', stroke: '#3d8bff' }, bindings: [{ field: 'params.sieveEfficiency', source: 'processStages[PS5].params.sieveEfficiency' }] },
  { id: 'SO-VSI-01', name: '立轴制砂机', type: 'building', refType: 'stage', refId: 'PS6', glyph: 'vsi', x: 620, y: 230, z: 55, w: 110, h: 90, r: 0, rotation: 0, color: '#a78bfa', locked: false, visible: true, params: { capacity: 1800, rotorSpeed: 70, heightM: 55 }, footprint: { type: 'rect', points: [[565, 185], [675, 185], [675, 275], [565, 275]] }, transform: { position: [620, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#a78bfa', left: '#6b4fb0', right: '#4a3780', stroke: '#a78bfa' }, bindings: [{ field: 'params.capacityTph', source: 'processStages[PS6].capacity' }] },
  { id: 'SO-WASH-01', name: '洗砂脱水车间', type: 'building', refType: 'stage', refId: 'PS7', glyph: 'washer', x: 800, y: 230, z: 40, w: 110, h: 90, r: 0, rotation: 0, color: '#22d3a5', locked: false, visible: true, params: { capacity: 1700, washWater: 2.0, heightM: 40 }, footprint: { type: 'rect', points: [[745, 185], [855, 185], [855, 275], [745, 275]] }, transform: { position: [800, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#22d3a5', left: '#158a6c', right: '#0f6250', stroke: '#22d3a5' }, bindings: [{ field: 'params.washWater', source: 'processStages[PS7].params.washWater' }] },
  { id: 'SO-YARD-01', name: '成品堆场', type: 'stockpile', refType: 'stage', refId: 'PS8', glyph: 'pile', x: 260, y: 430, w: 170, h: 110, z: 30, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { product: '10-20mm 碎石', levelPct: 68, stockCapacityT: 120000, heightM: 30 }, footprint: { type: 'rect', points: [[175, 375], [345, 375], [345, 485], [175, 485]] }, transform: { position: [260, 430, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [{ field: 'params.stockCapacityT', source: 'products[PRD-03].inventory' }] },
  { id: 'SO-SILO-01', name: '机制砂筒仓', type: 'silo', refType: 'productPile', refId: 'PRD-01', glyph: 'silo', x: 510, y: 430, r: 28, z: 60, w: 90, h: 90, rotation: 0, color: '#4fd1c5', locked: false, visible: true, params: { product: '0-5mm 机制砂', levelPct: 72, stockCapacityT: 30000, heightM: 60 }, footprint: { type: 'circle', points: [[510, 430]], radius: 28 }, transform: { position: [510, 430, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#4fd1c5', left: '#2c8f85', right: '#1d6b63', stroke: '#4fd1c5' }, bindings: [{ field: 'params.stockCapacityT', source: 'products[PRD-01].inventory' }] },
  { id: 'SO-LOADOUT-01', name: '自动装车楼', type: 'building', refType: 'stage', refId: 'PS9', glyph: 'load_bay', x: 760, y: 430, z: 55, w: 100, h: 80, r: 0, rotation: 0, color: '#ff8ea1', locked: false, visible: true, params: { capacity: 4200, heightM: 55 }, footprint: { type: 'rect', points: [[710, 390], [810, 390], [810, 470], [710, 470]] }, transform: { position: [760, 430, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ff8ea1', left: '#b3546a', right: '#853e50', stroke: '#ff8ea1' }, bindings: [{ field: 'params.capacityTph', source: 'processStages[PS9].capacity' }] },
  { id: 'SO-BELT-01', name: '破碎→筛分皮带', type: 'belt', refType: 'beltRoute', refId: 'BR-01', glyph: 'belt', x: 290, y1: 230, y: 230, x1: 290, x2: 430, y2: 230, z: 25, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { speed: 2.5, capacity: 4500, widthM: 1.4, heightM: 25 }, path: [{ x: 290, y: 230, z: 25 }, { x: 430, y: 230, z: 25 }], direction: 'forward', status: 'running', footprint: { type: 'poly', points: [[290, 230], [430, 230]] }, transform: { position: [360, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [] },
  { id: 'SO-BELT-02', name: '筛分→制砂皮带', type: 'belt', refType: 'beltRoute', refId: 'BR-02', glyph: 'belt', x: 495, y1: 230, y: 230, x1: 495, x2: 620, y2: 230, z: 25, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { speed: 2.2, capacity: 1800, widthM: 1.2, heightM: 25 }, path: [{ x: 495, y: 230, z: 25 }, { x: 620, y: 230, z: 25 }], direction: 'forward', status: 'running', footprint: { type: 'poly', points: [[495, 230], [620, 230]] }, transform: { position: [557, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [] },
  { id: 'SO-BELT-03', name: '制砂→洗砂皮带', type: 'belt', refType: 'beltRoute', refId: 'BR-03', glyph: 'belt', x: 675, y1: 230, y: 230, x1: 675, x2: 800, y2: 230, z: 25, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { speed: 2.0, capacity: 1700, widthM: 1.2, heightM: 25 }, path: [{ x: 675, y: 230, z: 25 }, { x: 800, y: 230, z: 25 }], direction: 'forward', status: 'running', footprint: { type: 'poly', points: [[675, 230], [800, 230]] }, transform: { position: [737, 230, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [] },
  { id: 'SO-BELT-04', name: '洗砂→成品堆场皮带', type: 'belt', refType: 'beltRoute', refId: 'BR-04', glyph: 'belt', x: 800, y1: 270, y: 350, x1: 800, x2: 330, y2: 430, z: 22, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { speed: 2.1, capacity: 1700, widthM: 1.2, heightM: 22 }, path: [{ x: 800, y: 270, z: 22 }, { x: 560, y: 350, z: 22 }, { x: 330, y: 430, z: 22 }], direction: 'forward', status: 'running', footprint: { type: 'poly', points: [[800, 270], [560, 350], [330, 430]] }, transform: { position: [565, 350, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [] },
  { id: 'SO-BELT-05', name: '装车楼→成品堆场皮带', type: 'belt', refType: 'beltRoute', refId: 'BR-05', glyph: 'belt', x: 760, y1: 390, y: 410, x1: 760, x2: 510, y2: 430, z: 20, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { speed: 2.0, capacity: 4200, widthM: 1.4, heightM: 20 }, path: [{ x: 760, y: 390, z: 20 }, { x: 510, y: 430, z: 20 }], direction: 'forward', status: 'running', footprint: { type: 'poly', points: [[760, 390], [510, 430]] }, transform: { position: [635, 410, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [] },
  { id: 'SO-BELT-06', name: '成品堆场外运皮带', type: 'belt', refType: 'beltRoute', refId: 'BR-06', glyph: 'belt', x: 330, y1: 430, y: 470, x1: 330, x2: 120, y2: 480, z: 18, r: 0, rotation: 0, color: '#ffb020', locked: false, visible: true, params: { speed: 1.8, capacity: 3000, widthM: 1.2, heightM: 18 }, path: [{ x: 330, y: 430, z: 18 }, { x: 120, y: 480, z: 18 }], direction: 'forward', status: 'running', footprint: { type: 'poly', points: [[330, 430], [120, 480]] }, transform: { position: [225, 455, 0], rotation: 0, scale: [1, 1, 1] }, appearance: { top: '#ffb020', left: '#b8760f', right: '#8a570b', stroke: '#ffb020' }, bindings: [] }
];

export const beltRoutes = [
  { id: 'BR-01', from: 'PS4', to: 'PS5', through: [], speed: 2.5, shapeRef: 'SO-BELT-01' },
  { id: 'BR-02', from: 'PS5', to: 'PS6', through: [], speed: 2.2, shapeRef: 'SO-BELT-02' },
  { id: 'BR-03', from: 'PS6', to: 'PS7', through: [], speed: 2.0, shapeRef: 'SO-BELT-03' },
  { id: 'BR-04', from: 'PS7', to: 'PS8', through: [], speed: 2.1, shapeRef: 'SO-BELT-04' },
  { id: 'BR-05', from: 'PS9', to: 'PS8', through: [], speed: 2.0, shapeRef: 'SO-BELT-05' },
  { id: 'BR-06', from: 'PS8', to: 'LOADOUT', through: [], speed: 1.8, shapeRef: 'SO-BELT-06' }
];

export const photoReferences = [
  { id: 'PR-01', title: '大型采石场生产线颚破/反击破现场', url: 'https://www.hxjiqi.com/art/20213999.html', source: '红星机器', features: 'PE1500×1200颚破2台、PF1820反击破2台、2YK3072振动筛4台、皮带输送机' },
  { id: 'PR-02', title: '冀东铜川二期骨料项目鸟瞰图', url: 'https://www.ccement.com/news/11912169843745001.html', source: '水泥网', features: '整形式破碎机、振动筛、脉冲袋式除尘器、皮带廊道、智能矿山管理系统' },
  { id: 'PR-03', title: '年产300万吨精品骨料生产线俯视图', url: 'https://zgssglw.org.cn/zixun/zhuti/17400.html', source: '中国砂石骨料网', features: '卸车棚、破碎站、除泥系统、筛分车间、立磨制砂、骨料储存间、发运系统' },
  { id: 'PR-04', title: '苍南990万吨绿色智能砂石生产线全景', url: 'https://mp.weixin.qq.com/s?__biz=Mzg5MDEyMzg4Mw==&mid=2247565985&idx=1&sn=c2822d9456e1039ab9092b85f32bbd1e', source: '中国砂石骨料网', features: '硬岩破碎组合、山地布置、绿色智能生产线全景' },
  { id: 'PR-05', title: '宁波黄家埠建筑石料矿“未来工厂”', url: 'https://www.toutiao.com/article/7126178802220139011/', source: '今日头条', features: '全封闭生产环境、总控室、工厂化开采、精品机制砂一体化工艺' },
  { id: 'PR-06', title: '金隅冀东磐石3.8km桁架全封闭曲线输送机', url: 'http://zoomry.cn/industry/186.html', source: '中瑞重工', features: '一体式桁架+彩钢全封闭罩、41°空间转弯、驱动站、检修走道' },
  { id: 'PR-07', title: '组装式皮带廊道实拍', url: 'http://m.xxdlks.com/langdao/', source: '中誉鼎力', features: '波纹腹板侧板、采光板、电缆桥架、人行通道与检修走道' },
  { id: 'PR-08', title: '阳西绿智矿山大直径钢板仓与长胶廊道', url: 'https://www.cet.com.cn/cms/show-10676472.html', source: '中国经济新闻网', features: '40m大直径钢板仓、半球穹顶、2.5万吨储量、1346m成品料仓地廊' },
  { id: 'PR-09', title: '陆川石场四个雨水沉淀池与封闭输送带', url: 'https://gxylnews.com.cn/xwk/xsq/lcxw/202010/t20201023_165876.html', source: '玉林新闻网', features: '沉淀池蓄水→道路喷淋/洗车循环、封闭廊道、台阶式开采面' },
  { id: 'PR-10', title: '平南石英砂项目破碎筛分与水洗车间现场照片', url: 'http://www.pnxzf.gov.cn/zfxxgk/fdzdgknr//zdlyxxgk/shgysyjslygk/hjbhly/hjhcsp/P020201204401647308851.pdf', source: '平南县人民政府', features: '一级/二级破碎筛分车间、一次水洗车间、钢棚架与皮带系统' },
  { id: 'PR-11', title: 'Wikimedia Commons 采石场皮带与料堆', url: 'https://commons.wikimedia.org/wiki/Category:Crabtree_Quarry', source: 'Wikimedia Commons', features: '皮带+堆料体组合、台阶式岩面、自然光照下的体积感' }
];

export const captureBackends = [
  { id: 'OBLIQUE', name: '倾斜摄影实景底图', status: 'recommended', maintainability: 'high', role: '实景底图与外形复核', note: '重建批次化、成果为OSGB/3D Tiles/影像；语义对象另层维护，最适合当前零依赖Web架构' },
  { id: '3DGS', name: '3D Gaussian Splatting', status: 'pilot', maintainability: 'medium', role: '局部高真实感 photographed tile', note: '真实感最好，但训练流程、查看器与语义绑定仍在演进，建议先做加工区局部试点并保留退出路径' },
  { id: 'UNITY', name: 'Unity实时三维引擎', status: 'reserved', maintainability: 'lower', role: '沉浸式培训与复杂交互', note: '交互与工程化能力强，但引擎版本、插件、构建与专业维护成本高，不作为当前主链路' }
];

export const twinStrategy = {
  primary: 'OBLIQUE',
  pattern: '实景底图 + 轻量语义对象 + 业务数据绑定',
  reason: '底图负责真实感，语义层负责编辑、联动和维护；避免把生产业务对象锁死在难改的重型模型里',
  migration: '保留captureBackend适配字段，3DGS/Unity可作为局部渲染插件接入，不改变SO对象与业务绑定契约'
};

const DEFAULT_PHOTO = {
  photoPageUrl: 'https://www.hxjiqi.com/art/20213999.html',
  photoSource: '红星机器',
  photoCaption: '砂石骨料生产线现场实拍',
  photoFeatures: '破碎/筛分/皮带廊道/成品堆场按功能分区布置'
};
function layerOf(o) {
  if (['floor', 'road', 'terrace_wall', 'retaining_wall'].includes(o.glyph) || o.type === 'zone') return 0;
  if (['pond', 'pile', 'silo', 'stockpile_contour'].includes(o.glyph) || o.type === 'pond') return 1;
  if (['corridor', 'truss_gallery', 'belt'].includes(o.glyph) || o.type === 'corridor') return 2;
  if (['bag_filter', 'cartridge_filter', 'catwalk', 'transfer_tower', 'spray', 'tower'].includes(o.glyph)) return 4;
  return 3;
}
function decorate(o) {
  return { ...o, layer: o.layer ?? layerOf(o), params: { ...DEFAULT_PHOTO, ...(o.params || {}) } };
}
function detailObj(id, name, type, glyph, x, y, z, w, h, color, extra = {}) {
  return {
    id, name, type, refType: extra.refType || 'zone', refId: extra.refId || 'Z5', glyph,
    x, y, z, w, h, r: extra.r || 0, rotation: extra.rotation || 0, color,
    locked: false, visible: true,
    params: { heightM: z, ...(extra.params || {}) },
    footprint: extra.footprint || { type: 'rect', points: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]] },
    transform: { position: [x, y, 0], rotation: extra.rotation || 0, scale: [1, 1, 1] },
    appearance: { top: color, left: '#123a5a', right: '#071e33', stroke: color },
    bindings: [], path: extra.path, direction: extra.direction || 'forward', status: extra.status || 'running'
  };
}
const detailObjects = [
  detailObj('SO-ROAD-01', '厂区运输主干道', 'road', 'road', 480, 540, 0, 780, 80, '#4a5568', { params: { heightM: 0, widthM: 14 } }),
  detailObj('SO-WALL-01', '加工区挡墙', 'wall', 'wall', 120, 520, 8, 240, 18, '#718096', { params: { heightM: 8 } }),
  detailObj('SO-UNLOAD-01', '卸车棚', 'building', 'shed', 160, 100, 30, 140, 80, '#63b3ed'),
  detailObj('SO-FEED-01', '振动给料机', 'equipment', 'feeder', 200, 180, 25, 70, 45, '#90cdf4', { refType: 'stage', refId: 'PS1' }),
  detailObj('SO-CRUSH2-01', '二破车间', 'building', 'crusher_hall', 330, 230, 50, 100, 80, '#00b5d8', { refType: 'stage', refId: 'PS4' }),
  detailObj('SO-SCREEN2-01', '筛分二车间', 'building', 'screen', 520, 290, 42, 110, 70, '#4299e1', { refType: 'stage', refId: 'PS5' }),
  detailObj('SO-DUST-01', '一级脉冲袋式除尘器', 'equipment', 'dust', 250, 290, 45, 45, 45, '#b794f4', { r: 20 }),
  detailObj('SO-DUST-02', '二级脉冲袋式除尘器', 'equipment', 'dust', 650, 290, 42, 45, 45, '#b794f4', { r: 20 }),
  detailObj('SO-SPRAY-01', '破碎区喷淋抑尘点', 'equipment', 'spray', 430, 190, 18, 20, 20, '#38b2ac', { r: 8 }),
  detailObj('SO-SPRAY-02', '堆场喷淋抑尘点', 'equipment', 'spray', 760, 330, 16, 20, 20, '#38b2ac', { r: 8 }),
  detailObj('SO-SETTLE-01', '一级沉淀池', 'pond', 'pond', 600, 500, 2, 90, 50, '#319795', { r: 30 }),
  detailObj('SO-SETTLE-02', '二级沉淀池', 'pond', 'pond', 700, 500, 2, 90, 50, '#319795', { r: 30 }),
  detailObj('SO-SETTLE-03', '清水回用池', 'pond', 'pond', 800, 500, 2, 90, 50, '#4fd1c5', { r: 30 }),
  detailObj('SO-SUB-01', '供配电房', 'building', 'substation', 120, 300, 22, 80, 60, '#f6ad55'),
  detailObj('SO-PUMP-01', '排水泵房', 'building', 'pump', 180, 480, 18, 70, 55, '#4fd1c5'),
  detailObj('SO-CORRIDOR-01', '破碎筛分封闭皮带廊道', 'corridor', 'corridor', 350, 190, 35, 160, 24, '#ffb020', { path: [{ x: 290, y: 230, z: 25 }, { x: 430, y: 230, z: 25 }] }),
  detailObj('SO-CORRIDOR-02', '制砂洗砂封闭皮带廊道', 'corridor', 'corridor', 700, 190, 32, 160, 24, '#ffb020', { path: [{ x: 675, y: 230, z: 25 }, { x: 800, y: 230, z: 25 }] }),
  detailObj('SO-CORRIDOR-03', '筛分制砂封闭皮带廊道', 'corridor', 'corridor', 557, 190, 30, 130, 24, '#ffb020', { path: [{ x: 495, y: 230, z: 25 }, { x: 620, y: 230, z: 25 }] }),
  detailObj('SO-PLATFORM-01', '筛分检修平台', 'platform', 'platform', 430, 260, 25, 120, 50, '#a0aec0'),
  detailObj('SO-TOWER-01', '西侧照明塔', 'equipment', 'tower', 100, 180, 40, 12, 12, '#fbd38d', { r: 5 }),
  detailObj('SO-TOWER-02', '东侧照明塔', 'equipment', 'tower', 850, 180, 40, 12, 12, '#fbd38d', { r: 5 }),
  detailObj('SO-SILO-02', '10-20mm成品筒仓', 'silo', 'silo', 580, 480, 55, 60, 60, '#68d391', { r: 25 }),
  detailObj('SO-SILO-03', '20-31.5mm成品筒仓', 'silo', 'silo', 650, 480, 52, 60, 60, '#68d391', { r: 25 }),
  detailObj('SO-YARD-02', '5-10mm成品堆区', 'stockpile', 'pile', 200, 480, 20, 120, 80, '#f6ad55'),
  detailObj('SO-YARD-03', '土石粉堆区', 'stockpile', 'pile', 350, 480, 18, 120, 80, '#d69e2e'),
  detailObj('SO-GATE-01', '车辆冲洗平台', 'equipment', 'washbay', 840, 540, 5, 70, 40, '#90cdf4'),
  detailObj('SO-TRANSFER-01', '破碎筛分转运站', 'building', 'transfer_tower', 430, 288, 30, 40, 34, '#90cdf4', { refType: 'beltRoute', refId: 'BR-01', params: { heightM: 30, photoPageUrl: 'http://m.xxdlks.com/langdao/', photoSource: '中誉鼎力', photoCaption: '组装式皮带廊道', photoFeatures: '检修走道、电缆桥架与采光板' } }),
  detailObj('SO-TRANSFER-02', '制砂转运站', 'building', 'transfer_tower', 620, 290, 30, 40, 34, '#90cdf4', { refType: 'beltRoute', refId: 'BR-03', params: { heightM: 30, photoPageUrl: 'http://zoomry.cn/industry/186.html', photoSource: '中瑞重工', photoCaption: '桁架全封闭曲线输送机', photoFeatures: '驱动站与空间转弯' } }),
  detailObj('SO-TRANSFER-03', '装车转运站', 'building', 'transfer_tower', 800, 292, 30, 40, 34, '#90cdf4', { refType: 'beltRoute', refId: 'BR-04', params: { heightM: 30, photoPageUrl: 'https://www.cet.com.cn/cms/show-10676472.html', photoSource: '中国经济新闻网', photoCaption: '加工区航拍与长胶廊道', photoFeatures: '廊道—仓储—装车链' } }),
  detailObj('SO-CRUSH-DUST-01', '破碎车间袋式除尘器', 'building', 'bag_filter', 172, 200, 46, 30, 30, '#b794f4', { refType: 'stage', refId: 'PS4', params: { heightM: 46, photoPageUrl: 'https://finance.sina.cn/2026-04-04/detail-inhtipvt9353326.d.html', photoSource: '新浪财经/砂石骨料网', photoCaption: '半干法智能化工厂', photoFeatures: '全封闭厂房+高效除尘器+高压喷雾' } }),
  detailObj('SO-CRUSH-PLAT-01', '破碎检修平台', 'building', 'catwalk', 230, 292, 28, 120, 24, '#a0aec0', { refType: 'stage', refId: 'PS4', params: { heightM: 28, photoPageUrl: 'http://www.hnssxh.com/article52.html', photoSource: '湖南省砂石协会', photoCaption: '桁架集成检修廊道', photoFeatures: '钢格栅平台、栏杆与楼梯' } }),
  detailObj('SO-CHUTE-01', '筛分分料溜槽', 'building', 'chute', 505, 255, 30, 36, 28, '#f6ad55', { refType: 'stage', refId: 'PS5', params: { heightM: 30, photoPageUrl: 'https://www.findzd.com/news/125956.html', photoSource: '振动机械网', photoCaption: '成品筛分与分料系统', photoFeatures: '分料器与料流方向' } }),
  detailObj('SO-SURGE-01', '制砂调节料仓', 'building', 'surge_bin', 620, 165, 36, 58, 38, '#68d391', { refType: 'stage', refId: 'PS6', params: { heightM: 36, photoPageUrl: 'http://liming-posuiji.com/investzhisha/71.html', photoSource: '黎明重工', photoCaption: '制砂生产线调节料仓', photoFeatures: '方形料仓+锥斗+料位计' } }),
  detailObj('SO-CYCLONE-01', '洗砂旋流器组', 'building', 'cyclone_bank', 752, 190, 34, 44, 32, '#4fd1c5', { refType: 'stage', refId: 'PS7', params: { heightM: 34, photoPageUrl: 'https://m.hnhxjq.com/news/news4261.htm', photoSource: '红星矿山机器', photoCaption: '湿法制砂生产线', photoFeatures: '洗砂机+水力除粉+沉淀池' } }),
  detailObj('SO-CONTROL-01', '独立数控室', 'building', 'control_room', 120, 360, 12, 52, 38, '#cbd5e0', { params: { heightM: 12, photoPageUrl: 'https://www.peopleapp.com/rmharticle/30022955374', photoSource: '人民日报客户端', photoCaption: '自动化生产车间与数控室', photoFeatures: '独立数控室+全封闭大跨车间' } }),
  detailObj('SO-YARD-WALL-01', '堆场挡墙', 'zone', 'retaining_wall', 260, 494, 8, 180, 14, '#718096', { params: { heightM: 8, photoPageUrl: 'https://gxylnews.com.cn/xwk/xsq/lcxw/202010/t20201023_165876.html', photoSource: '玉林新闻网', photoCaption: '石场堆场与水保设施', photoFeatures: '堆场挡墙+泄水孔+沉淀池' } }),
  detailObj('SO-LOADOUT-PLAT-01', '装车检修平台', 'building', 'catwalk', 760, 472, 40, 100, 22, '#a0aec0', { refType: 'stage', refId: 'PS9', params: { heightM: 40, photoPageUrl: 'https://www.agg-net.com/resources/articles/site-reports/sandvik-processing-plant-for-borals-peppertree-quarry', photoSource: 'AGG-NET', photoCaption: 'Peppertree Quarry 处理厂', photoFeatures: '缓冲仓+转运点+装车混料' } }),
  detailObj('SO-QUARRY-BENCH-01', '北侧首采台阶', 'bench', 'terrace_wall', 250, 70, 18, 300, 18, '#8a6a4f', { params: { heightM: 18, bench: '+330m', photoPageUrl: 'https://commons.wikimedia.org/wiki/Category:Crabtree_Quarry', photoSource: 'Wikimedia Commons', photoCaption: '台阶式露天采场岩面', photoFeatures: '分层台阶+安全平台+岩壁纹理' } }),
  detailObj('SO-QUARRY-BENCH-02', '北侧第二台阶', 'bench', 'terrace_wall', 520, 70, 24, 300, 18, '#a07a5b', { params: { heightM: 24, bench: '+318m', photoPageUrl: 'https://commons.wikimedia.org/wiki/Category:Crabtree_Quarry', photoSource: 'Wikimedia Commons', photoCaption: '台阶式露天采场岩面', photoFeatures: '分层台阶+安全平台+岩壁纹理' } }),
  detailObj('SO-QUARRY-BENCH-03', '北侧第三台阶', 'bench', 'terrace_wall', 790, 70, 30, 240, 18, '#b58a68', { params: { heightM: 30, bench: '+306m', photoPageUrl: 'https://commons.wikimedia.org/wiki/Category:Crabtree_Quarry', photoSource: 'Wikimedia Commons', photoCaption: '台阶式露天采场岩面', photoFeatures: '分层台阶+安全平台+岩壁纹理' } }),
  detailObj('SO-QUARRY-RAMP-01', '采区运输斜坡道', 'road', 'road', 880, 240, 0, 34, 280, '#5a6572', { params: { heightM: 0, widthM: 16, photoPageUrl: 'https://www.cet.com.cn/cms/show-10676472.html', photoSource: '中国经济新闻网', photoCaption: '绿色矿山运输道路', photoFeatures: '矿区道路+排水沟+回头曲线' } }),
  detailObj('SO-WATER-TANK-01', '生产消防水池', 'pond', 'water_tank', 110, 410, 20, 70, 50, '#4fd1c5', { r: 22, params: { heightM: 20, photoPageUrl: 'https://gxylnews.com.cn/xwk/xsq/lcxw/202010/t20201023_165876.html', photoSource: '玉林新闻网', photoCaption: '雨水沉淀与回用系统', photoFeatures: '蓄水池+回用泵+沉淀池串联' } }),
  detailObj('SO-RECLAIM-PLOT-01', '生态修复试验片', 'stockpile', 'pile', 880, 430, 12, 90, 70, '#38b2ac', { params: { heightM: 12, photoPageUrl: 'https://www.cet.com.cn/cms/show-10676472.html', photoSource: '中国经济新闻网', photoCaption: '绿色矿山生态修复区', photoFeatures: '覆土、复绿与排水设施' } }),
  detailObj('SO-SECURITY-GATE-01', '门禁与人车分流棚', 'building', 'shed', 880, 580, 16, 90, 40, '#90cdf4', { params: { heightM: 16, photoPageUrl: 'https://www.peopleapp.com/rmharticle/30022955374', photoSource: '人民日报客户端', photoCaption: '智慧门禁与人员定位', photoFeatures: '人车分流+车牌识别+定位卡' } }),
  detailObj('SO-CRANE-01', '检修起重设备', 'equipment', 'tower', 300, 330, 36, 14, 14, '#f6ad55', { r: 6, params: { heightM: 36, photoPageUrl: 'https://www.agg-net.com/resources/articles/site-reports/sandvik-processing-plant-for-borals-peppertree-quarry', photoSource: 'AGG-NET', photoCaption: '处理厂检修吊装点', photoFeatures: '钢结构立柱+吊装梁+检修平台' } })
];

const defaultScene = clone([...initialObjects, ...detailObjects]).map(decorate);
export const sceneObjects = clone(defaultScene);
export const operationLog = [];
export const twin = { opLog: operationLog, locks: {} };
let lastUpdatedAt = Date.now();

function find(id) { return sceneObjects.find((o) => o.id === id); }
function revision() { return state.revision; }
function conflict(expectedRev) {
  if (expectedRev === undefined || expectedRev === null || expectedRev === '') return null;
  const expected = Number(expectedRev);
  if (expected === state.revision) return null;
  return { ok: false, code: 'REV_CONFLICT', revision: state.revision, rev: state.revision, conflicts: [`expectedRev=${expected}, current=${state.revision}`] };
}
function bump() { state.revision += 1; lastUpdatedAt = Date.now(); return state.revision; }
function opId() { return `OP-${String(Date.now()).slice(-8)}-${state.revision}`; }
function record(type, targetId, patch, before, after, actor, id) {
  const op = {
    id: id || opId(), opId: id || opId(), type, targetId, patch: clone(patch || {}),
    before: before ? clone(before) : null, after: after ? clone(after) : null,
    actor: actor || 'system', at: new Date().toISOString(), ts: Date.now(),
    expectedRev: state.revision, revision: state.revision, rev: state.revision, applied: true
  };
  operationLog.unshift(op);
  operationLog.length = Math.min(operationLog.length, 200);
  return op;
}

export function validateLayout() {
  const issues = [];
  const ids = new Set();
  for (const o of sceneObjects) {
    if (ids.has(o.id)) issues.push({ code: 'DUP_ID', id: o.id });
    ids.add(o.id);
    if (!o.refType || !o.refId) issues.push({ code: 'MISSING_REF', id: o.id });
    const x = o.x, y = o.y, z = o.z || 0;
    if (x < BOUNDS.minX || x > BOUNDS.maxX || y < BOUNDS.minY || y > BOUNDS.maxY || z < 0 || z > BOUNDS.maxZ) {
      issues.push({ code: 'OUT_OF_BOUNDS', id: o.id });
    }
    const height = Number(o.params?.heightM || 0);
    if (height < 0 || height > 60) issues.push({ code: 'BAD_HEIGHT', id: o.id });
    if (o.type === 'silo' && (o.r < 2 || o.r > 30)) issues.push({ code: 'BAD_RADIUS', id: o.id });
    const scale = o.transform?.scale?.[0] ?? 1;
    if (scale < 0.5 || scale > 2) issues.push({ code: 'BAD_SCALE', id: o.id });
    if (o.type === 'belt' && (!Array.isArray(o.path) || o.path.length < 2)) issues.push({ code: 'BAD_PATH', id: o.id });
  }
  for (const b of beltRoutes) {
    if (!find(b.shapeRef)) issues.push({ code: 'BELT_ORPHAN', id: b.id });
  }
  return issues;
}
export function model3dSummary() {
  const byType = sceneObjects.reduce((a, o) => { a[o.type] = (a[o.type] || 0) + 1; return a; }, {});
  const stageRefs = sceneObjects.filter((o) => o.refType === 'stage').map((o) => o.refId);
  return {
    revision: state.revision, rev: state.revision, version: state.revision,
    updatedAt: lastUpdatedAt, objectCount: sceneObjects.length,
    beltCount: beltRoutes.length, stageCoverage: new Set(stageRefs).size,
    linkedCount: sceneObjects.filter((o) => o.refType && o.refId).length,
    byType, operations: operationLog.length,
    issues: validateLayout(), editable: sceneObjects.filter((o) => !o.locked).length,
    captureBackends, strategy: twinStrategy,
    lastOperation: operationLog[0] || null
  };
}

function normalizePatches(patches) {
  if (!patches) return {};
  if (Array.isArray(patches)) return patches.reduce((a, p) => { a[p.field] = p.value; return a; }, {});
  return patches;
}
function syncLinked(object, patches) {
  if (object.refType === 'stage') {
    const stage = processStages.find((s) => s.code === object.refId);
    if (stage) {
      for (const key of STAGE_PARAM_WHITELIST) {
        if (patches[key] !== undefined || object.params?.[key] !== undefined) {
          if (object.params?.[key] !== undefined) stage.params[key] = object.params[key];
        }
      }
      if (object.params?.capacity !== undefined) stage.capacity = Number(object.params.capacity);
    }
  }
  if (object.refType === 'equipment') {
    const e = equipment.find((x) => x.id === object.refId);
    if (e) {
      if (patches.x !== undefined) e.x = Number(patches.x);
      if (patches.y !== undefined) e.y = Number(patches.y);
    }
  }
  if (object.type === 'line' && object.params?.actualRate) productionLine.actualRate = Number(object.params.actualRate);
}

export function applyAdjustment(payload = {}) {
  const cf = conflict(payload.expectedRev ?? payload.baseRev);
  if (cf) return cf;
  const kind = payload.kind || 'param';
  const id = payload.targetId || payload.id;
  const actor = payload.actor || 'dispatcher';
  let patches = normalizePatches(payload.patches || payload.object || payload);
  const beforeKpi = productionSummary(state);
  let object = null, before = null, after = null, detail = '';

  if (kind === 'add') {
    if (patches.id && find(patches.id)) return { ok: false, code: 'DUP_ID', revision: state.revision, rev: state.revision, message: '对象ID已存在' };
    object = {
      id: patches.id || `SO-${String(Date.now()).slice(-6)}`, name: patches.name || '新建对象',
      type: patches.type || 'building', refType: patches.refType || 'zone', refId: patches.refId || 'Z5',
      glyph: patches.glyph || 'box', x: Number(patches.x || 500), y: Number(patches.y || 300), z: Number(patches.z || 0),
      w: Number(patches.w || 90), h: Number(patches.h || 70), r: Number(patches.r || 0), rotation: Number(patches.rotation || 0),
      color: patches.color || '#00d4ff',       locked: false, visible: true, layer: patches.layer ?? 3,
      params: { ...DEFAULT_PHOTO, ...clone(patches.params || { heightM: 30 }) },
      footprint: patches.footprint || { type: 'rect', points: [] },
      transform: patches.transform || { position: [Number(patches.x || 500), Number(patches.y || 300), 0], rotation: 0, scale: [1, 1, 1] },
      appearance: patches.appearance || { top: '#00d4ff', left: '#006b8c', right: '#004d66', stroke: '#00d4ff' },
      bindings: patches.bindings || [], path: patches.path || undefined,
      direction: patches.direction || 'forward', status: patches.status || 'running'
    };
    const issues = validateLayout();
    if (issues.some((i) => i.id === object.id && (i.code === 'OUT_OF_BOUNDS' || i.code === 'BAD_HEIGHT'))) {
      return { ok: false, code: 'INVALID_OBJECT', revision: state.revision, rev: state.revision, message: '对象位置或高度越界' };
    }
    sceneObjects.push(object);
    detail = '新增孪生对象';
  } else {
    object = find(id);
    if (!object || object.locked) return { ok: false, code: 'NOT_FOUND', revision: state.revision, rev: state.revision, message: '孪生对象不存在或已锁定' };
    before = clone(object);
    if (kind === 'delete') {
      const idx = sceneObjects.findIndex((o) => o.id === id);
      if (beltRoutes.some((b) => b.shapeRef === id)) return { ok: false, code: 'OBJECT_IN_USE', revision: state.revision, rev: state.revision, message: '对象被皮带引用' };
      sceneObjects.splice(idx, 1);
      detail = '删除孪生对象';
    } else {
      const allowed = ['name', 'x', 'y', 'z', 'w', 'h', 'r', 'x1', 'y1', 'x2', 'y2', 'rotation', 'color', 'visible', 'direction', 'status', 'path', 'footprint', 'transform', 'appearance', 'bindings', 'glyph', 'layer'];
      for (const key of allowed) if (patches[key] !== undefined) object[key] = patches[key];
      if (patches.params && typeof patches.params === 'object') object.params = { ...object.params, ...patches.params };
      else if (patches.key !== undefined) object.params[patches.key] = patches.value;
      if (object.transform && patches.x !== undefined) object.transform.position = [object.x, object.y, object.z];
      if (object.type === 'belt' && Array.isArray(object.path)) {
        object.x1 = object.path[0].x; object.y1 = object.path[0].y;
        object.x2 = object.path.at(-1).x; object.y2 = object.path.at(-1).y;
      }
      if (object.z < 0 || object.z > BOUNDS.maxZ || Number(object.params?.heightM || 0) > 60) {
        Object.assign(object, before);
        return { ok: false, code: 'INVALID_OBJECT', revision: state.revision, rev: state.revision, message: '高度越界' };
      }
      syncLinked(object, patches);
      detail = `孪生对象${kind}`;
    }
    after = object ? clone(object) : null;
  }

  const rev = bump();
  const op = record(kind, object?.id || id, patches, before, after, actor, payload.opId);
  updateGreenAccounting(state);
  evaluateGreenTriggers(state);
  applyEnvironmentalLinkage(state);
  const afterKpi = productionSummary(state);
  const kpiDelta = {};
  for (const key of ['oee', 'qualityPassRate', 'energyIntensity', 'carbonIntensity', 'waterRecycleRate', 'greenScore']) {
    const d = Number((afterKpi[key] - beforeKpi[key]).toFixed(3));
    if (d) kpiDelta[key] = d;
  }
  return {
    ok: true, revision: rev, rev, opId: op.opId, object: object ? clone(object) : null,
    entity: object ? { id: object.id, kind: object.refType, type: object.type } : null,
    kpiDelta, alarms: state.alarms.slice(0, 3), summary: model3dSummary()
  };
}

export function undoOperation(payload = {}) {
  const cf = conflict(payload.expectedRev ?? payload.baseRev);
  if (cf) return cf;
  const wanted = payload.opId || payload.id || operationLog[0]?.opId || operationLog[0]?.id;
  const op = operationLog.find((o) => (o.opId || o.id) === wanted);
  if (!op) return { ok: false, code: 'NOT_FOUND', revision: state.revision, rev: state.revision, message: '操作不存在' };
  if (op.before) {
    const idx = sceneObjects.findIndex((o) => o.id === op.targetId);
    if (idx >= 0) sceneObjects[idx] = clone(op.before);
    else if (op.type !== 'add') sceneObjects.push(clone(op.before));
  } else if (op.type === 'add') {
    const idx = sceneObjects.findIndex((o) => o.id === op.targetId);
    if (idx >= 0) sceneObjects.splice(idx, 1);
  }
  const rev = bump();
  const undoOp = record('undo', op.targetId, { refOpId: op.opId || op.id }, op.after, op.before ? clone(op.before) : null, payload.actor || 'dispatcher');
  return { ok: true, revision: rev, rev, opId: undoOp.opId, object: find(op.targetId) ? clone(find(op.targetId)) : null, summary: model3dSummary() };
}
export function redoOperation(payload = {}) {
  const cf = conflict(payload.expectedRev ?? payload.baseRev);
  if (cf) return cf;
  const op = operationLog.find((o) => o.type === 'undo' && (payload.opId ? (o.opId || o.id) === payload.opId : true));
  if (!op) return { ok: false, code: 'NOT_FOUND', revision: state.revision, rev: state.revision, message: '没有可重做的撤销' };
  if (op.before) {
    const idx = sceneObjects.findIndex((o) => o.id === op.targetId);
    if (idx >= 0) sceneObjects[idx] = clone(op.before);
    else sceneObjects.push(clone(op.before));
  }
  const rev = bump();
  const redoOp = record('redo', op.targetId, { refOpId: op.opId || op.id }, op.after, op.before ? clone(op.before) : null, payload.actor || 'dispatcher');
  return { ok: true, revision: rev, rev, opId: redoOp.opId, object: find(op.targetId) ? clone(find(op.targetId)) : null, summary: model3dSummary() };
}
export function commitScene(payload = {}) {
  const cf = conflict(payload.expectedRev ?? payload.baseRev);
  if (cf) return cf;
  const issues = validateLayout();
  if (issues.length) return { ok: false, code: 'INVALID_LAYOUT', revision: state.revision, rev: state.revision, issues };
  const rev = bump();
  record('commit', '*', { message: payload.message || '' }, null, null, payload.actor || 'dispatcher');
  return { ok: true, revision: rev, rev, summary: model3dSummary() };
}
export function rollback(targetRev, payload = {}) {
  const cf = conflict(payload.expectedRev ?? payload.baseRev);
  if (cf) return cf;
  const target = Number(targetRev);
  if (!Number.isFinite(target)) return { ok: false, code: 'INVALID_REV', revision: state.revision, rev: state.revision };
  const undone = [];
  for (const op of operationLog) {
    if ((op.revision || 0) <= target) continue;
    if (!op.before) continue;
    const idx = sceneObjects.findIndex((o) => o.id === op.targetId);
    if (idx >= 0) sceneObjects[idx] = clone(op.before);
    undone.push(op.opId || op.id);
  }
  const rev = bump();
  record('rollback', '*', { targetRev: target, undone }, null, null, payload.actor || 'dispatcher');
  return { ok: true, revision: rev, rev, undone, summary: model3dSummary() };
}

export function sceneNodes() {
  const byId = new Map(sceneObjects.map((o) => [o.id, o]));
  const nodes = [];
  for (const o of sceneObjects) {
    if (!o.refType || !o.refId) continue;
    const ref = o.refType === 'stage' ? processStages.find((s) => s.code === o.refId)
      : o.refType === 'equipment' ? equipment.find((e) => e.id === o.refId)
        : o.refType === 'sensor' ? sensors.find((s) => s.id === o.refId) : null;
    nodes.push({
      id: o.refId, soId: o.id, kind: o.refType, type: o.type,
      x: o.x, y: o.y, z: o.z || 0, heightM: Number(o.params?.heightM || 0),
      status: ref?.status || o.status || 'normal', load: ref?.load || 0,
      health: ref?.health || 0, params: clone(o.params || {})
    });
  }
  return nodes;
}

// 兼容旧端点的薄包装
export function createObject(def) {
  const r = applyAdjustment({ kind: 'add', patches: def, expectedRev: def.expectedRev, actor: def.actor });
  return r.ok ? r.object : null;
}
export function updateObject(id, patch) {
  const r = applyAdjustment({ kind: 'param', targetId: id, patches: patch, expectedRev: patch.expectedRev, actor: patch.actor });
  return r.ok ? r.object : null;
}
export function moveObject(id, x, y) { return updateObject(id, { x, y }); }
export function adjustParam(id, key, value) { return updateObject(id, { key, value }); }
export function deleteObject(id) {
  const r = applyAdjustment({ kind: 'delete', targetId: id });
  return r.ok ? r.before : null;
}
export function undo() {
  const r = undoOperation({ opId: operationLog[0]?.opId });
  return r.ok ? r.object : null;
}
export function resetScene() {
  sceneObjects.splice(0, sceneObjects.length, ...clone(defaultScene));
  const rev = bump();
  record('reset', '*', { to: 'initial' }, null, null, 'dispatcher');
  return sceneObjects;
}
export function twinSummary() { return model3dSummary(); }
