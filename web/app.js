const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v, n = 1) => Number(v || 0).toFixed(n);
const time = (t) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
let D = null;
let currentView = 'dashboard';
let videoHlsInstances = [];

function destroyVideoPlayers() {
  for (const h of videoHlsInstances) { try { h.destroy(); } catch {} }
  videoHlsInstances = [];
}
function mountVideoPlayers() {
  for (const video of $$('video[data-hls]')) {
    const url = video.dataset.hls;
    if (window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({ lowLatencyMode: true, backBufferLength: 30 });
      hls.loadSource(url);
      hls.attachMedia(video);
      videoHlsInstances.push(hls);
    } else {
      video.src = url;
    }
  }
}

const SCENE_W = 1100, SCENE_H = 620;
let selectedSceneId = null;
const sceneView = { yaw: 0, zoom: 1, panX: 0, panY: 0, exploded: false };
const sceneLayers = new Set([0, 1, 2, 3, 4]);
const sceneLayerLabels = { 0: '地坪道路', 1: '堆场水体', 2: '皮带廊道', 3: '厂房设备', 4: '塔架环保' };
const scenePresets = {
  overview: { yaw: 0, zoom: 1, panX: 0, panY: 0 },
  crusher: { yaw: -16, zoom: 1.55, panX: 150, panY: 60 },
  screen: { yaw: 8, zoom: 1.6, panX: -80, panY: 40 },
  yard: { yaw: -8, zoom: 1.45, panX: 60, panY: -100 },
  green: { yaw: 12, zoom: 1.4, panX: -120, panY: -80 }
};
function applySceneTransform() {
  const root = $('#sceneRoot');
  if (!root) return;
  const cx = SCENE_W / 2, cy = SCENE_H / 2;
  root.setAttribute('transform', `translate(${sceneView.panX} ${sceneView.panY}) translate(${cx} ${cy}) scale(${sceneView.zoom}) rotate(${sceneView.yaw}) translate(${-cx} ${-cy})`);
  const hud = $('#sceneHud');
  if (hud) hud.textContent = `视角 ${Math.round(sceneView.yaw)}° · 缩放 ${Math.round(sceneView.zoom * 100)}%${sceneView.exploded ? ' · 分层展开' : ''}`;
}
function iso(x, y, z = 0) {
  return [x + y * 0.42, y * 0.58 - z * 0.8 + 120];
}
const pts = (arr) => arr.map((p) => p.map((v) => Number(v).toFixed(1)).join(',')).join(' ');
const shadowSvg = (o) => {
  const p = iso(o.x, o.y, 0), r = Math.max(12, Math.min(70, (o.w || o.r * 2 || 40) / 2));
  return `<ellipse cx="${p[0]}" cy="${p[1]}" rx="${r}" ry="${r * 0.32}" fill="#000" opacity=".28" filter="url(#softShadow)"/>`;
};
function cuboidSvg(o, ctx, detail = '') {
  const w = o.w || 90, h = o.h || 70, z = o.z || 40;
  const P = (dx, dy, zz) => iso(o.x + dx, o.y + dy, zz);
  const A = P(-w / 2, -h / 2, 0), B = P(w / 2, -h / 2, 0), C = P(w / 2, h / 2, 0), D = P(-w / 2, h / 2, 0);
  const A2 = P(-w / 2, -h / 2, z), B2 = P(w / 2, -h / 2, z), C2 = P(w / 2, h / 2, z), D2 = P(-w / 2, h / 2, z);
  return `${shadowSvg(o)}
    <polygon points="${pts([A, B, B2, A2])}" fill="${ctx.c}" opacity=".22" stroke="${ctx.stroke}" stroke-width="1"/>
    <polygon points="${pts([B, C, C2, B2])}" fill="${ctx.c}" opacity=".32" stroke="${ctx.stroke}" stroke-width="1"/>
    <polygon points="${pts([A2, B2, C2, D2])}" fill="${ctx.c}" opacity=".62" stroke="${ctx.stroke}" stroke-width="1.6"/>
    ${detail}`;
}
function steelFrameSvg(o, ctx) {
  const w = o.w || 100, h = o.h || 80, z = o.z || 40;
  const P = (dx, dy, zz) => iso(o.x + dx, o.y + dy, zz);
  const cols = [-w / 2, -w / 6, w / 6, w / 2].map((dx) => {
    const a = P(dx, -h / 2, 0), b = P(dx, -h / 2, z);
    return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${ctx.stroke}" stroke-width="2" opacity=".8"/>`;
  }).join('');
  const roofA = P(-w / 2, -h / 2, z), roofB = P(w / 2, -h / 2, z);
  const window = `<line x1="${roofA[0] + 12}" y1="${roofA[1] - 4}" x2="${roofB[0] - 12}" y2="${roofB[1] - 4}" stroke="#d9f6ff" stroke-width="2" opacity=".5"/>`;
  return cuboidSvg(o, ctx, `<polygon points="${pts([P(-w / 2, -h / 2, z), P(w / 2, -h / 2, z), P(w / 2, h / 2, z), P(-w / 2, h / 2, z)])}" fill="url(#corrugated)" opacity=".45"/>${cols}${window}`);
}
function gallerySvg(o, ctx) {
  const path = o.path || [{ x: o.x1, y: o.y1, z: o.z }, { x: o.x2, y: o.y2, z: o.z }];
  const pp = path.map((p) => iso(p.x, p.y, p.z));
  const d = pp.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const braces = pp.slice(1).map((p, i) => {
    const q = pp[i], len = Math.hypot(p[0] - q[0], p[1] - q[1]);
    const n = Math.max(3, Math.floor(len / 18));
    return `<line x1="${q[0]}" y1="${q[1] + 9}" x2="${p[0]}" y2="${p[1] + 9}" stroke="${ctx.stroke}" stroke-width="1.5" opacity=".75"/>
      ${Array.from({ length: n }, (_, k) => {
        const t = (k + 0.5) / n, mx = q[0] + (p[0] - q[0]) * t, my = q[1] + (p[1] - q[1]) * t + 4;
        return `<line x1="${mx - 6}" y1="${my - 8}" x2="${mx + 6}" y2="${my + 8}" stroke="${ctx.stroke}" stroke-width=".8" opacity=".65"/>
          <line x1="${mx}" y1="${my + 9}" x2="${mx}" y2="${my + 26}" stroke="#718096" stroke-width="1"/>`;
      }).join('')}`;
  }).join('');
  return `${shadowSvg(o)}<path d="${d}" fill="none" stroke="#06111f" stroke-width="18" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${ctx.c}" stroke-width="14" opacity=".25"/>
    ${braces}
    <path d="${d}" fill="none" stroke="${ctx.stroke}" stroke-width="3" class="belt-flow"/>
    <path d="${d}" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="6 8" opacity=".6"/>`;
}
function hopperSvg(o, ctx) {
  const top = iso(o.x, o.y, o.z), base = iso(o.x, o.y, 0), w = o.w || 60;
  return `${shadowSvg(o)}<polygon points="${top[0] - w / 2},${top[1]} ${top[0] + w / 2},${top[1]} ${base[0] + w / 5},${base[1]} ${base[0] - w / 5},${base[1]}" fill="${ctx.c}" opacity=".45" stroke="${ctx.stroke}" stroke-width="1.5"/>
    <line x1="${top[0] - w / 2}" y1="${top[1]}" x2="${top[0] + w / 2}" y2="${top[1]}" stroke="#e2e8f0" stroke-width="2" opacity=".6"/>
    <line x1="${base[0] - w / 5}" y1="${base[1]}" x2="${base[0] - w / 5}" y2="${base[1] - 16}" stroke="#718096"/>
    <line x1="${base[0] + w / 5}" y1="${base[1]}" x2="${base[0] + w / 5}" y2="${base[1] - 16}" stroke="#718096"/>`;
}
function pondSvg(o, ctx) {
  const p = iso(o.x, o.y, 0), r = o.r || 30;
  return `${shadowSvg(o)}<ellipse cx="${p[0]}" cy="${p[1]}" rx="${r}" ry="${r * 0.42}" fill="url(#waterGrad)" stroke="${ctx.stroke}" stroke-width="2"/>
    <line x1="${p[0] - r * 0.45}" y1="${p[1] - 5}" x2="${p[0] + r * 0.45}" y2="${p[1] + 5}" stroke="#bfe9ff" stroke-width="1" opacity=".8"/>
    <ellipse cx="${p[0]}" cy="${p[1]}" rx="${r * 0.78}" ry="${r * 0.32}" fill="none" stroke="#4fd1c5" stroke-width="1" opacity=".6"/>`;
}
function pileSvg(o, ctx) {
  const p = iso(o.x, o.y, 0), top = iso(o.x, o.y, o.z || 25), w = o.w || 120;
  return `${shadowSvg(o)}<path d="M${p[0] - w / 2} ${p[1]} Q${top[0]} ${top[1] - 30} ${p[0] + w / 2} ${p[1]} Z" fill="url(#pileGrad)" stroke="${ctx.stroke}" stroke-width="1.5"/>
    <path d="M${p[0] - w / 3} ${p[1] - 5} Q${top[0]} ${top[1] - 14} ${p[0] + w / 3} ${p[1] - 5}" fill="none" stroke="#ffe0a3" stroke-width="1" opacity=".6"/>`;
}
function contourSvg(o, ctx) {
  const p = iso(o.x, o.y, 0), w = o.w || 120;
  return `${shadowSvg(o)}${[1, 0.78, 0.55, 0.32].map((s, i) => `<ellipse cx="${p[0]}" cy="${p[1] - i * 5}" rx="${w / 2 * s}" ry="${w / 6 * s}" fill="none" stroke="${i === 0 ? ctx.stroke : '#ffd28a'}" stroke-width="${i === 0 ? 2 : 1}" opacity="${0.9 - i * 0.12}"/>`).join('')}
    <line x1="${p[0]}" y1="${p[1] - 18}" x2="${p[0]}" y2="${p[1] + 8}" stroke="#ffd28a" stroke-width="1" opacity=".7"/>`;
}
function wallSvg(o, ctx) {
  const a = iso(o.x - o.w / 2, o.y, 0), b = iso(o.x + o.w / 2, o.y, 0), z = o.z || 8;
  return `${shadowSvg(o)}<polygon points="${a[0]},${a[1]} ${b[0]},${b[1]} ${b[0]},${b[1] - z * 0.8} ${a[0]},${a[1] - z * 0.8}" fill="url(#concrete)" stroke="${ctx.stroke}" stroke-width="1.5"/>
    ${Array.from({ length: Math.max(2, Math.floor(o.w / 24)) }, (_, i) => { const t = (i + 1) / (Math.floor(o.w / 24) + 1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; return `<circle cx="${x}" cy="${y - z * 0.35}" r="1.5" fill="#0b1b2a"/>`; }).join('')}`;
}
function filterSvg(o, ctx) {
  const top = iso(o.x, o.y, o.z), base = iso(o.x, o.y, 0), w = o.w || 40;
  return `${shadowSvg(o)}<rect x="${top[0] - w / 2}" y="${top[1] - 20}" width="${w}" height="26" fill="${ctx.c}" opacity=".5" stroke="${ctx.stroke}"/>
    ${[0.25, 0.5, 0.75].map((t) => `<line x1="${top[0] - w / 2 + w * t}" y1="${top[1] - 18}" x2="${top[0] - w / 2 + w * t}" y2="${top[1] + 4}" stroke="#e2e8f0" stroke-width="1" opacity=".7"/>`).join('')}
    <path d="M${top[0] - w / 2} ${top[1] + 6} L${top[0]} ${base[1]} L${top[0] + w / 2} ${top[1] + 6} Z" fill="${ctx.c}" opacity=".35" stroke="${ctx.stroke}"/>`;
}
function siloSvg(o, ctx) {
  const base = iso(o.x, o.y, 0), top = iso(o.x, o.y, o.z), r = o.r || 28;
  return `${shadowSvg(o)}<path d="M${base[0] - r} ${base[1]} L${top[0] - r} ${top[1]} A${r} ${r * 0.4} 0 0 0 ${top[0] + r} ${top[1]} L${base[0] + r} ${base[1]} Z" fill="url(#corrugated)" opacity=".65" stroke="${ctx.stroke}" stroke-width="2"/>
    <ellipse cx="${top[0]}" cy="${top[1]}" rx="${r}" ry="${r * 0.4}" fill="${ctx.c}" opacity=".8" stroke="${ctx.stroke}"/>
    ${[0.3, 0.6].map((t) => `<line x1="${top[0] - r}" y1="${top[1] + (base[1] - top[1]) * t}" x2="${top[0] + r}" y2="${top[1] + (base[1] - top[1]) * t}" stroke="#e2e8f0" stroke-width="1" opacity=".5"/>`).join('')}
    <line x1="${top[0] + r}" y1="${top[1]}" x2="${top[0] + r}" y2="${base[1]}" stroke="#a0aec0" stroke-width="1"/>`;
}
const GLYPH_PAINTERS = {
  truss_gallery: gallerySvg, corridor: gallerySvg, belt: gallerySvg,
  steel_hall: (o, c) => steelFrameSvg(o, c), crusher_hall: (o, c) => steelFrameSvg(o, c),
  screen_hall: (o, c) => steelFrameSvg(o, c), screen: (o, c) => steelFrameSvg(o, c),
  vsi_hall: (o, c) => steelFrameSvg(o, c), vsi: (o, c) => steelFrameSvg(o, c),
  wash_hall: (o, c) => steelFrameSvg(o, c), washer: (o, c) => steelFrameSvg(o, c),
  shed: (o, c) => steelFrameSvg(o, c), transfer_tower: (o, c) => steelFrameSvg(o, c),
  feed_hopper: hopperSvg, feeder: hopperSvg, surge_bin: hopperSvg, cone_crusher: hopperSvg,
  settling_pond: pondSvg, pond: pondSvg, water_tank: pondSvg,
  stockpile_contour: contourSvg, pile: pileSvg, stockpile: pileSvg,
  terrace_wall: wallSvg, retaining_wall: wallSvg, wall: wallSvg,
  bag_filter: filterSvg, cartridge_filter: filterSvg, dust: filterSvg,
  cyclone_bank: (o, c) => filterSvg(o, c),
  steel_silo: siloSvg, silo: siloSvg
};
function sceneObjectSvg(o) {
  const c = o.color || '#00d4ff';
  const selected = o.id === selectedSceneId;
  const stroke = selected ? '#ffffff' : c;
  const label = `<text x="${iso(o.type === 'belt' ? (o.x1 + o.x2) / 2 : o.x, o.type === 'belt' ? (o.y1 + o.y2) / 2 : o.y, o.z + 20)[0]}" y="${iso(o.type === 'belt' ? (o.x1 + o.x2) / 2 : o.x, o.type === 'belt' ? (o.y1 + o.y2) / 2 : o.y, o.z + 20)[1]}" fill="#dceeff" font-size="11" text-anchor="middle" pointer-events="none">${esc(o.name)}</text>`;
  const layer = o.layer ?? 3;
  const layerShift = sceneView.exploded ? -layer * 18 : 0;
  const nodeAttrs = `class="scene-node" data-scene-id="${o.id}" data-so-id="${o.id}" data-kind="${o.refType || o.type}" data-locked="${o.locked}" data-layer="${layer}" transform="translate(0 ${layerShift})"`;
  const painter = GLYPH_PAINTERS[o.glyph] || GLYPH_PAINTERS[o.type];
  if (painter) {
    return `<g ${nodeAttrs} data-painter="${o.glyph || o.type}">${painter(o, { c, stroke, label, nodeAttrs })}${label}</g>`;
  }
  if (o.type === 'road') {
    const a = iso(o.x - o.w / 2, o.y, 0), b = iso(o.x + o.w / 2, o.y, 0);
    return `<g ${nodeAttrs}><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#2d3748" stroke-width="${Math.max(10, o.h)}" stroke-linecap="round"/>
      <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#e2e8f0" stroke-width="1.5" stroke-dasharray="12 10" opacity=".7"/>${label}</g>`;
  }
  if (o.type === 'corridor') {
    const path = o.path || [{ x: o.x1, y: o.y1, z: o.z }, { x: o.x2, y: o.y2, z: o.z }];
    const pp = path.map((p) => iso(p.x, p.y, p.z));
    const d = pp.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const braces = pp.slice(1).map((p, i) => {
      const q = pp[i], len = Math.hypot(p[0] - q[0], p[1] - q[1]);
      return `<line x1="${q[0]}" y1="${q[1]}" x2="${p[0]}" y2="${p[1]}" stroke="${c}" stroke-width="10" opacity=".25"/>
        <line x1="${q[0]}" y1="${q[1]}" x2="${p[0]}" y2="${p[1]}" stroke="${stroke}" stroke-width="1.2" stroke-dasharray="4 4"/>
        ${Array.from({ length: Math.max(2, Math.floor(len / 28)) }, (_, k) => {
          const t = (k + 1) / (Math.max(2, Math.floor(len / 28)) + 1), mx = q[0] + (p[0] - q[0]) * t, my = q[1] + (p[1] - q[1]) * t;
          return `<line x1="${mx}" y1="${my}" x2="${mx}" y2="${my + 18}" stroke="#718096" stroke-width="1"/>`;
        }).join('')}`;
    }).join('');
    return `<g ${nodeAttrs}><path d="${d}" fill="none" stroke="#06111f" stroke-width="14"/>${braces}
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="6" class="belt-flow"/>${label}</g>`;
  }
  if (o.type === 'pond') {
    const p = iso(o.x, o.y, 0), r = o.r || 30;
    return `<g ${nodeAttrs}><ellipse cx="${p[0]}" cy="${p[1]}" rx="${r}" ry="${r * 0.42}" fill="#0b3a4a" stroke="${stroke}" stroke-width="2"/>
      <ellipse cx="${p[0]}" cy="${p[1]}" rx="${r * 0.72}" ry="${r * 0.3}" fill="#1a7f8e" opacity=".5"/>
      <ellipse cx="${p[0]}" cy="${p[1]}" rx="${r * 0.38}" ry="${r * 0.16}" fill="#4fd1c5" opacity=".35"/>${label}</g>`;
  }
  if (o.glyph === 'dust' || o.glyph === 'spray' || o.glyph === 'tower') {
    const base = iso(o.x, o.y, 0), top = iso(o.x, o.y, o.z);
    if (o.glyph === 'dust') return `<g ${nodeAttrs}><path d="M${base[0] - 14} ${base[1]} L${top[0] - 10} ${top[1]} L${top[0] + 10} ${top[1]} L${base[0] + 14} ${base[1]} Z" fill="${c}" opacity=".35" stroke="${stroke}"/>
      <path d="M${top[0] - 12} ${top[1]} L${top[0]} ${top[1] - 18} L${top[0] + 12} ${top[1]} Z" fill="${c}" opacity=".7" stroke="${stroke}"/>${label}</g>`;
    if (o.glyph === 'spray') return `<g ${nodeAttrs}><line x1="${base[0]}" y1="${base[1]}" x2="${top[0]}" y2="${top[1]}" stroke="${stroke}" stroke-width="3"/>
      <path d="M${top[0] - 18} ${top[1]} Q${top[0]} ${top[1] - 16} ${top[0] + 18} ${top[1]}" fill="none" stroke="#90cdf4" stroke-width="1.5" stroke-dasharray="3 4"/>${label}</g>`;
    return `<g ${nodeAttrs}><line x1="${base[0]}" y1="${base[1]}" x2="${top[0]}" y2="${top[1]}" stroke="#718096" stroke-width="3"/>
      <circle cx="${top[0]}" cy="${top[1]}" r="6" fill="#fbd38d" opacity=".9"/>${label}</g>`;
  }
  if (o.type === 'platform') {
    const p = iso(o.x, o.y, o.z), w = o.w || 100, h = o.h || 50;
    return `<g ${nodeAttrs}><rect x="${p[0] - w / 2}" y="${p[1] - h / 4}" width="${w}" height="${h / 2}" fill="${c}" opacity=".45" stroke="${stroke}"/>
      <line x1="${p[0] - w / 2}" y1="${p[1] - h / 4 - 8}" x2="${p[0] + w / 2}" y2="${p[1] - h / 4 - 8}" stroke="#a0aec0"/>
      <line x1="${p[0] - w / 2}" y1="${p[1] - h / 4}" x2="${p[0] - w / 2}" y2="${p[1] - h / 4 - 8}" stroke="#a0aec0"/>
      <line x1="${p[0] + w / 2}" y1="${p[1] - h / 4}" x2="${p[0] + w / 2}" y2="${p[1] - h / 4 - 8}" stroke="#a0aec0"/>${label}</g>`;
  }
  if (o.type === 'zone') {
    const p = [[o.x - o.w / 2, o.y - o.h / 2, 0], [o.x + o.w / 2, o.y - o.h / 2, 0], [o.x + o.w / 2, o.y + o.h / 2, 0], [o.x - o.w / 2, o.y + o.h / 2, 0]].map((a) => iso(...a));
    return `<g ${nodeAttrs} data-painter="zone"><polygon points="${pts(p)}" fill="rgba(0,212,255,.05)" stroke="${c}" stroke-width="1.5" stroke-dasharray="6 5"/>${label}</g>`;
  }
  if (o.type === 'belt') {
    const a = iso(o.x1, o.y1, o.z), b = iso(o.x2, o.y2, o.z);
    return `<g ${nodeAttrs}>
      <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#06111f" stroke-width="13" stroke-linecap="round"/>
      <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${stroke}" stroke-width="8" stroke-linecap="round"/>
      <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#fff" stroke-width="1.5" stroke-dasharray="5 7" opacity=".7"/>
      ${label}</g>`;
  }
  if (o.type === 'silo' || o.type === 'stockpile') {
    const base = iso(o.x, o.y, 0), top = iso(o.x, o.y, o.z);
    const r = o.r || 45, ry = r * 0.42;
    return `<g ${nodeAttrs}>
      <ellipse cx="${base[0]}" cy="${base[1]}" rx="${r}" ry="${ry}" fill="${c}" opacity=".18" stroke="${stroke}" stroke-width="2"/>
      <path d="M${base[0] - r} ${base[1]} L${top[0] - r} ${top[1]} A${r} ${ry} 0 0 0 ${top[0] + r} ${top[1]} L${base[0] + r} ${base[1]} Z" fill="${c}" opacity=".35" stroke="${stroke}"/>
      <ellipse cx="${top[0]}" cy="${top[1]}" rx="${r}" ry="${ry}" fill="${c}" opacity=".7" stroke="${stroke}"/>
      ${label}</g>`;
  }
  const w = o.w || 100, h = o.h || 80, z = o.z || 40;
  const P = (dx, dy, zz) => iso(o.x + dx, o.y + dy, zz);
  const A = P(-w / 2, -h / 2, 0), B = P(w / 2, -h / 2, 0), C = P(w / 2, h / 2, 0), Dp = P(-w / 2, h / 2, 0);
  const A2 = P(-w / 2, -h / 2, z), B2 = P(w / 2, -h / 2, z), C2 = P(w / 2, h / 2, z), D2 = P(-w / 2, h / 2, z);
  return `<g ${nodeAttrs}>
    <polygon points="${pts([A, B, B2, A2])}" fill="${c}" opacity=".22" stroke="${stroke}" stroke-width="1"/>
    <polygon points="${pts([B, C, C2, B2])}" fill="${c}" opacity=".32" stroke="${stroke}" stroke-width="1"/>
    <polygon points="${pts([A2, B2, C2, D2])}" fill="${c}" opacity=".62" stroke="${stroke}" stroke-width="1.6"/>
    ${label}</g>`;
}

async function api(path, options) {
  const res = await fetch(path, options);
  return res.json();
}
function post(path, body) {
  return api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function pageHead(title, sub, actions = '') {
  return `<div class="page-head"><div class="page-title">${title}<small>${sub}</small></div><div class="page-actions">${actions}</div></div>`;
}
function kpiCard(label, value, unit, foot, cls = '') {
  return `<div class="card kpi ${cls}"><div class="kpi-label"><span>${label}</span><span>实时</span></div>
    <div class="kpi-value" data-kpi="${label}">${value}<small>${unit}</small></div><div class="kpi-foot">${foot}</div></div>`;
}

/* ---------- 轻量 SVG 图表 ---------- */
function lineChart(data, { w = 640, h = 190, color = '#00d4ff', fill = 'rgba(0,212,255,.12)', unit = '', label = '' } = {}) {
  const vals = data.map((d) => d.value ?? d);
  const max = Math.max(...vals) * 1.25 || 1, min = Math.min(...vals) * 0.75;
  const pts = vals.map((v, i) => [30 + i * (w - 50) / Math.max(1, vals.length - 1), h - 24 - (v - min) / (max - min || 1) * (h - 50)]);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${path} L${pts.at(-1)?.[0] || 30},${h - 24} L${pts[0]?.[0] || 30},${h - 24} Z`;
  const grid = [0, 1, 2, 3].map((i) => `<line x1="30" y1="${24 + i * (h - 48) / 3}" x2="${w - 20}" y2="${24 + i * (h - 48) / 3}" stroke="#1b4062" stroke-dasharray="3 5"/>`).join('');
  const labels = data.map((d, i) => (i % Math.ceil(data.length / 6) === 0 ? `<text x="${pts[i][0]}" y="${h - 7}" fill="#7fa3c4" font-size="9" text-anchor="middle">${esc(d.hour ?? i)}</text>` : '')).join('');
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px">${grid}
    <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${area}" fill="url(#lg)"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2"/>
    ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="2.5" fill="${color}"><title>${esc(data[i].hour ?? i)}: ${num(vals[i])}${unit}</title></circle>`).join('')}
    ${labels}<text x="32" y="16" fill="#7fa3c4" font-size="10">${esc(label)}</text></svg>`;
}
function barChart(items, { w = 560, h = 200, color = '#00d4ff', planColor = '#3d8bff' } = {}) {
  const max = Math.max(...items.flatMap((i) => [i.value, i.plan ?? 0])) * 1.15 || 1;
  const bw = (w - 50) / items.length;
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px">
    ${[0, 1, 2, 3].map((i) => `<line x1="34" y1="${18 + i * (h - 46) / 3}" x2="${w - 10}" y2="${18 + i * (h - 46) / 3}" stroke="#1b4062" stroke-dasharray="3 5"/>`).join('')}
    ${items.map((it, i) => {
      const x = 40 + i * bw, bh = (it.value / max) * (h - 60), ph = ((it.plan || 0) / max) * (h - 60);
      return `<rect x="${x}" y="${h - 26 - ph}" width="${bw * 0.28}" height="${ph}" fill="${planColor}" opacity=".4" rx="2"/>
        <rect x="${x + bw * 0.32}" y="${h - 26 - bh}" width="${bw * 0.28}" height="${bh}" fill="${color}" rx="2"/>
        <text x="${x + bw * 0.3}" y="${h - 8}" font-size="10" fill="#7fa3c4" text-anchor="middle">${esc(it.bench ?? it.label)}</text>`;
    }).join('')}</svg>`;
}
function donut(parts, size = 150) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  let acc = 0;
  const r = size / 2 - 14, c = size / 2, circ = 2 * Math.PI * r;
  const arcs = parts.map((p) => {
    const len = p.value / total * circ, el = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${p.color}" stroke-width="14" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 ${c} ${c})"/>`;
    acc += len; return el;
  }).join('');
  return `<div style="display:flex;align-items:center;gap:18px"><svg viewBox="0 0 ${size} ${size}" style="width:${size}px;height:${size}px">${arcs}
    <text x="${c}" y="${c + 5}" text-anchor="middle" fill="#fff" font-size="20" font-weight="700">${total}</text></svg>
    <div class="mini-stat">${parts.map((p) => `<div><span class="dot" style="background:${p.color}"></span>${esc(p.label)} <b>${p.value}</b></div>`).join('')}</div></div>`;
}
function gauge(value, max, label, color = '#00d4ff') {
  const pct = Math.min(1, value / max), r = 46, c = 60, circ = Math.PI * r;
  return `<svg viewBox="0 0 120 76" style="width:130px"><path d="M14 60 A46 46 0 0 1 106 60" fill="none" stroke="#173a58" stroke-width="10" stroke-linecap="round"/>
    <path d="M14 60 A46 46 0 0 1 106 60" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${circ * pct} ${circ}"/>
    <text x="60" y="52" text-anchor="middle" fill="#fff" font-size="19" font-weight="700">${value}</text>
    <text x="60" y="70" text-anchor="middle" fill="#7fa3c4" font-size="9">${esc(label)}</text></svg>`;
}
function table(headers, rows) {
  return `<div class="scroll"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function alertList(alarms) {
  return `<div class="alert-list" id="alertList">${alarms.slice(0, 12).map((a) => `<div class="alert-item ${a.level}">
    <div><div class="t"><span class="tag ${a.level}">${esc(a.level === 'red' ? '红色' : a.level === 'orange' ? '橙色' : '黄色')}</span>${esc(a.type)}</div>
    <div class="m">${esc(a.zone)} · 数值 ${a.value} · ${time(a.time)} · ${a.status === 'pending' ? '待处置' : esc(a.handler)}</div></div>
    ${a.status === 'pending' ? `<span class="ack" data-ack="${a.id}">确认</span>` : ''}</div>`).join('')}</div>`;
}

const COMPLIANCE_CATEGORIES = {
  1: '信息基础', 2: '地质保障', 3: '开采设计与生产计划', 4: '采剥作业', 5: '运输作业',
  6: '破碎作业', 7: '排土作业', 8: '辅助生产系统', 9: '安全监控', 10: '综合管控平台'
};
function complianceTag(status) {
  const map = {
    met: ['green', '达标'], partial: ['orange', '部分达标'], unmet: ['red', '未达标'],
    na: ['gray', '不适用'], unassessed: ['yellow', '未评估']
  };
  return map[status] || ['gray', status];
}
function complianceItemHtml(item) {
  const [cls, label] = complianceTag(item.status);
  const mandatoryCls = item.mandatory === '可选' ? 'gray' : item.mandatory === '组选' ? 'blue' : item.mandatory === '条件必选' ? 'orange' : 'red';
  const ev = item.evidence?.length ? item.evidence.map(esc).join('；') : '待补';
  return `<div class="compliance-item"><span class="code">${item.itemCode}</span><div class="body">
    <div class="clause"><span class="tag ${mandatoryCls}">${esc(item.mandatory)}</span> ${esc(item.requirement)}</div>
    <div class="ev">证据：${ev}</div>
    ${item.gap ? `<div class="gap">差距：${esc(item.gap)}</div>` : ''}</div>
    <span class="tag ${cls}">${label}</span>
    <span class="score" style="color:${item.score >= 90 ? '#22d3a5' : item.score > 0 ? '#ffb020' : '#ff5470'}">${item.score}</span></div>`;
}
function complianceListHtml(items) {
  const groups = [
    { key: '附件1', title: '附件1 · Ⅰ类核心要求', open: true, test: (i) => i.standard === '附件1' },
    { key: '正文', title: '正文 · 重点任务', open: false, test: (i) => i.standard === '正文' },
    ...Array.from({ length: 10 }, (_, n) => ({
      key: `附件2-${n + 1}`, title: `附件2 · 第${n + 1}类 ${COMPLIANCE_CATEGORIES[n + 1]}`,
      open: false, test: (i) => i.standard === '附件2' && i.category === n + 1
    }))
  ];
  return groups.map((g) => {
    const list = items.filter(g.test);
    if (!list.length) return '';
    return `<details class="compliance-group" ${g.open ? 'open' : ''}><summary>${esc(g.title)} <span>${list.length} 项</span></summary>${list.map(complianceItemHtml).join('')}</details>`;
  }).join('');
}

/* ---------- 视图：综合驾驶舱 ---------- */
function renderDashboard() {
  const k = D.summary.kpi, p = D.production;
  const eqStatus = Object.entries(D.summary.equipmentByType).map(([type, v]) => ({ label: { DRILL: '钻机', EXCAVATOR: '电铲', TRUCK: '矿卡', CRUSHER: '破碎', BELT: '皮带', DOZER: '推土机', UAV: '无人机', SCREEN: '振动筛', VSI: '制砂机', WASHER: '洗砂机', LOADER: '装车楼' }[type], value: v.running || 0, plan: v.total || 0 }));
  $('#view').innerHTML = pageHead('综合驾驶舱', '全流程智能管控 · 地质 / 设计 / 计划 / 生产 / 安全一体化 · 数据每 3 秒刷新',
      `<button class="btn" data-act="refresh">刷新数据</button><button class="btn primary" data-act="tick">推进仿真</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('今日产量', num(k.dailyOutput, 2), '万吨', `计划 ${k.dailyTarget} 万吨 · <em>${Math.round(k.dailyOutput / k.dailyTarget * 100)}%</em>`, 'green')}
      ${kpiCard('现场作业人员', k.onSite, '人', `较定员 ${D.mine.laborBaseline} 人减少 <em>${k.reduction}%</em>`, 'green')}
      ${kpiCard('在线设备', k.onlineDevices, '台', `接入总数 ${k.totalDevices} 台 · 健康运行`) }
      ${kpiCard('待处置告警', k.pendingAlarms, '条', `异常传感点 ${k.abnormalSensors} 个`, k.pendingAlarms > 0 ? 'red' : '')}
    </div>
    <div class="grid g4 mb14">
      ${kpiCard('生产线OEE', k.oee, '%', `8 道工序综合效率 · 计划达成 ${D.productionKpi.planAchievement}%`, 'green')}
      ${kpiCard('质量合格率', k.qualityPassRate, '%', `在线质检追溯率 ${D.productionKpi.traceabilityRate}%`)}
      ${kpiCard('单位能耗', k.energyIntensity, 'kWh/t', `碳排强度 ${D.productionKpi.carbonIntensity} tCO₂/t`)}
      ${kpiCard('绿色评分', k.greenScore, '/100', `水循环 ${D.productionKpi.waterRecycleRate}% · 固废利用 ${D.productionKpi.wasteUtilization}%`, 'green')}
    </div>
    <div class="grid g21 mb14">
      <div class="card"><div class="card-title">24小时产量趋势 <span>单位：万吨/小时</span></div>${lineChart(p.trend, { label: '小时产量', unit: ' 万吨' })}</div>
      <div class="card"><div class="card-title">实时告警 <span>${k.pendingAlarms} 条待处置</span></div>${alertList(D.alarms)}</div>
    </div>
    <div class="grid g3 mb14">
      <div class="card"><div class="card-title">设备在线分布</div>${donut(eqStatus.map((e, i) => ({ label: e.label, value: e.value, color: ['#00d4ff', '#3d8bff', '#22d3a5', '#ffb020', '#a78bfa', '#ff8ea1', '#e8d44d', '#4fd1c5', '#f6ad55', '#b794f4', '#68d391'][i] })))}</div>
      <div class="card"><div class="card-title">风险四色分布</div>${donut([
        { label: '重大风险', value: D.summary.riskByLevel.red || 0, color: '#ff5470' },
        { label: '较大风险', value: D.summary.riskByLevel.orange || 0, color: '#ffb020' },
        { label: '一般风险', value: D.summary.riskByLevel.yellow || 0, color: '#e8d44d' },
        { label: '低风险', value: D.summary.riskByLevel.blue || 0, color: '#3d8bff' }])}</div>
      <div class="card"><div class="card-title">指南符合度评分 <span>${D.summary.complianceScore}/100 · 36项条款</span></div>
        <div class="progress-ring">${gauge(D.summary.complianceScore, 100, '综合达标率', '#22d3a5')}
        <div class="mini-stat"><div>附件2 <b>${D.complianceMeta?.standardCounts?.['附件2'] || 29} 项</b></div><div>附件1核心 <b>${D.complianceMeta?.standardCounts?.['附件1'] || 3} 项</b></div><div>正文任务 <b>${D.complianceMeta?.standardCounts?.['正文'] || 4} 项</b></div></div></div></div>
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-title">台阶推进计划 vs 实际 <span>单位：万m³</span></div>${barChart(p.benchAdvance.map((b) => ({ bench: b.bench, value: b.actual, plan: b.plan })))}</div>
      <div class="card"><div class="card-title">年度重点指标</div>
        ${[['年度产量', `${p.yearlyActual} / ${p.yearlyTarget} 万吨`, p.yearlyActual / p.yearlyTarget],
           ['月度产量', `${p.monthlyActual} / ${p.monthlyTarget} 万吨`, p.monthlyActual / p.monthlyTarget],
           ['智能化减员率', `${k.reduction}% / 目标 50%`, k.reduction / 50],
           ['无人化作业覆盖率', `${k.unmannedRatio}%`, k.unmannedRatio / 100]].map(([n, v, r]) =>
          `<div class="bar-row"><span class="name">${n}</span><div class="bar-track"><i style="width:${Math.min(100, r * 100)}%"></i></div><span class="val">${v}</span></div>`).join('')}
        <div class="mini-stat" style="margin-top:18px">剥采比 <b>${p.stripRatio}</b> ｜ 服务年限 <b>${D.mine.serviceLife} 年</b> ｜ 最高边坡 <b>${D.mine.maxSlopeHeight} m</b> ｜ 台阶数 <b>${D.mine.benchCount}</b></div>
      </div>
    </div>`;
  bindCommon();
}

/* ---------- 视图：数字孪生 ---------- */
function renderTwin() {
  const benches = Array.from({ length: 12 }, (_, i) => {
    const y = 90 + i * 40, inset = i * 7;
    return `<polygon points="${120 + inset},${y} ${880 - inset},${y} ${860 - inset},${y + 28} ${140 + inset},${y + 28}"
      fill="${i < 8 ? 'rgba(0,212,255,.07)' : 'rgba(61,139,255,.04)'}" stroke="${i < 8 ? '#1d6b93' : '#1b4062'}" stroke-width="1"/>`;
  }).join('');
  const roads = D.zones.filter((z) => z.type === 'mining').map((z) => `<path d="M${z.center[0]} ${z.center[1]} Q500 360 180 560" fill="none" stroke="#ffb020" stroke-width="3" stroke-dasharray="6 5" opacity=".65"/>`).join('');
  const zoneEls = D.zones.map((z) => `<g class="twin-node" data-tip="${esc(z.name)}|类型|${z.type}|风险|${z.risk}">
    <circle cx="${z.center[0]}" cy="${z.center[1]}" r="${z.radius * 0.38}" fill="rgba(0,212,255,.05)" stroke="${z.risk === 'red' ? '#ff5470' : z.risk === 'orange' ? '#ffb020' : '#3d8bff'}" stroke-dasharray="4 4"/>
    <text x="${z.center[0]}" y="${z.center[1] - z.radius * 0.42}" fill="#cbe5ff" font-size="12" text-anchor="middle">${z.name}</text></g>`).join('');
  const fenceEls = D.fences.map((f) => `<polygon points="${f.points.map((p) => p.join(',')).join(' ')}" fill="rgba(255,84,112,.08)" stroke="#ff5470" stroke-width="2" stroke-dasharray="8 4"/>`).join('');
  const eqColor = { DRILL: '#00d4ff', EXCAVATOR: '#a78bfa', TRUCK: '#22d3a5', CRUSHER: '#ffb020', BELT: '#3d8bff', DOZER: '#ff8ea1' };
  const eqEls = D.equipment.map((e) => `<circle class="twin-node" cx="${e.x}" cy="${e.y}" r="4" fill="${eqColor[e.type]}" opacity="${e.status === 'running' ? 1 : .35}" data-tip="${esc(e.name)}|状态|${e.status}|负载|${e.load}%|自动化|${e.autoLevel}"/>`).join('');
  const sensorEls = D.sensors.filter((s) => ['GNSS', 'SLOPE_RADAR', 'CRACKMETER'].includes(s.type)).map((s) =>
    `<rect class="twin-node" x="${s.x - 3}" y="${s.y - 3}" width="6" height="6" fill="${s.status === 'alarm' ? '#ff5470' : s.status === 'warn' ? '#ffb020' : '#00d4ff'}" data-tip="${s.label}-${s.id}|数值|${s.value}${s.unit}|状态|${s.status}"/>`).join('');
  $('#view').innerHTML = pageHead('数字孪生态势', '矿山三维数字化模型（二维投影）· 台阶 / 运输道路 / 设备 / 传感网 / 电子围栏一体呈现',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('台阶推进', D.mine.benchCount, '个', '+330m ~ +198m 台阶')}
      ${kpiCard('接入传感点', D.sensors.length, '个', 'GNSS / 雷达 / 裂缝 / 环境 / AI')}
      ${kpiCard('电子围栏', D.fences.length, '处', '越界自动报警与广播')}
      ${kpiCard('孪生同步', '3', '秒', '与现场网关保持同步', 'green')}
    </div>
    <div class="twin-wrap"><svg viewBox="0 0 1000 640">
      <defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0 L0 0 0 40" fill="none" stroke="#12334f" stroke-width=".7"/></pattern></defs>
      <rect width="1000" height="640" fill="url(#grid)"/>
      <text x="20" y="30" fill="#7fa3c4" font-size="12">+330m 台阶</text>
      <text x="20" y="610" fill="#7fa3c4" font-size="12">+198m 台阶</text>
      ${benches}${roads}${zoneEls}${fenceEls}${eqEls}${sensorEls}
      <text x="500" y="34" fill="#00d4ff" font-size="14" text-anchor="middle" letter-spacing="3">粤北超大型砂石骨料露天矿 · 数字孪生底座</text>
    </svg>
    <div class="twin-tip" id="twinTip"><h4>操作提示</h4><div class="mini-stat">点击地图中的区域、设备或传感点查看实时详情。台阶按 +330m 至 +198m 逐层推进。</div></div>
    <div class="twin-legend"><span><i class="dot" style="background:#00d4ff"></i>钻机/传感</span><span><i class="dot" style="background:#22d3a5"></i>无人矿卡</span><span><i class="dot" style="background:#ffb020"></i>破碎/道路</span><span><i class="dot" style="background:#ff5470"></i>危险围栏</span></div>
    </div>`;
  $('.twin-wrap').addEventListener('click', (ev) => {
    const node = ev.target.closest('.twin-node');
    if (!node) return;
    const [title, ...rest] = node.dataset.tip.split('|');
    $('#twinTip').innerHTML = `<h4>${esc(title)}</h4>` + rest.reduce((a, x, i) => a + `<div class="kv"><span>${i % 2 === 0 ? x : ''}</span><b>${i % 2 === 1 ? esc(x) : ''}</b></div>`, '');
  });
  bindCommon();
}

/* ---------- 视图：加工区3D孪生（可编辑） ---------- */
function renderScene3D() {
  const objects = D.scene3d?.objects || [], summary = D.scene3d?.summary || {}, ops = D.scene3d?.operations || [];
  const photoRefs = D.scene3d?.photoReferences || [];
  selectedSceneId = null;
  const visibleObjects = objects.filter((o) => sceneLayers.has(o.layer ?? 3));
  const grid = Array.from({ length: 14 }, (_, i) => `<line x1="${i * 85}" y1="80" x2="${i * 85 + 300}" y2="580" stroke="#12334f" stroke-width=".6"/>`).join('');
  const scene = [...visibleObjects].sort((a, b) => (a.layer ?? 3) - (b.layer ?? 3)).map(sceneObjectSvg).join('');
  const layerButtons = Object.entries(sceneLayerLabels).map(([layer, label]) => `<button class="scene-chip ${sceneLayers.has(Number(layer)) ? 'active' : ''}" data-layer-toggle="${layer}">${esc(label)}</button>`).join('');
  const strategy = summary.strategy || {};
  const backends = summary.captureBackends || [];
  $('#view').innerHTML = pageHead('加工区与生产线 3D 孪生', '倾斜摄影实景底图 + 语义对象图层 · 可旋转/缩放/分层/镜头预设 · 编辑回写生产模型',
      `<button class="btn primary" data-act="scene-add-building">新增设备</button><button class="btn" data-act="scene-add-belt">新增皮带</button><button class="btn" data-act="scene-undo">撤销</button><button class="btn" data-act="scene-reset">重置布局</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('孪生对象', summary.objectCount || 0, '个', `可编辑 ${summary.editable || 0} 个`, 'green')}
      ${kpiCard('生产模型联动', summary.linkedCount || 0, '个', '工序/设备双向绑定')}
      ${kpiCard('场景版本', `v${summary.version || 1}`, '', `更新 ${summary.updatedAt ? time(summary.updatedAt) : '--'}`)}
      ${kpiCard('操作记录', summary.operations || 0, '条', '支持撤销回滚', 'green')}
    </div>
    <div class="scene-toolbar">
      <span class="scene-toolbar-label">镜头</span>
      <button class="scene-chip" data-act="scene-rotate-left">↶ 旋转</button><button class="scene-chip" data-act="scene-rotate-right">旋转 ↷</button>
      <button class="scene-chip" data-act="scene-zoom-in">放大</button><button class="scene-chip" data-act="scene-zoom-out">缩小</button>
      <button class="scene-chip" data-act="scene-explode">${sceneView.exploded ? '收起分层' : '分层展开'}</button>
      <button class="scene-chip" data-scene-preset="overview">全景</button><button class="scene-chip" data-scene-preset="crusher">破碎区</button><button class="scene-chip" data-scene-preset="screen">筛分区</button><button class="scene-chip" data-scene-preset="yard">堆场</button><button class="scene-chip" data-scene-preset="green">环保区</button>
      <span class="scene-toolbar-label">图层</span>${layerButtons}
    </div>
    <div class="scene-wrap mb14"><svg id="sceneSvg" viewBox="0 0 ${SCENE_W} ${SCENE_H}">
      <defs>
        <pattern id="sceneGrid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0 L0 0 0 44" fill="none" stroke="#12334f" stroke-width=".6"/></pattern>
        <pattern id="hatchSteel" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#9fb8cc" stroke-width="1" opacity=".45"/></pattern>
        <pattern id="corrugated" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M2 0 L2 10 M6 0 L6 10" stroke="#dceeff" stroke-width="1" opacity=".35"/></pattern>
        <pattern id="grating" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0 H8 M0 0 V8" stroke="#cbd5e0" stroke-width=".7" opacity=".5"/></pattern>
        <pattern id="concrete" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" fill="#cbd5e0" opacity=".4"/></pattern>
        <linearGradient id="roofGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2e8f0"/><stop offset="1" stop-color="#4a5568"/></linearGradient>
        <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fd1c5" stop-opacity=".75"/><stop offset="1" stop-color="#0b3a4a" stop-opacity=".9"/></linearGradient>
        <linearGradient id="pileGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd28a"/><stop offset="1" stop-color="#b8760f"/></linearGradient>
        <filter id="softShadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
        <filter id="haze" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter>
      </defs>
      <rect width="${SCENE_W}" height="${SCENE_H}" fill="url(#sceneGrid)"/>
      <path d="M0 180 Q220 90 430 150 T900 120 L900 0 L0 0 Z" fill="#0b2238" stroke="#153f5e" stroke-width="1" opacity=".75"/>
      <path d="M0 210 Q260 130 470 185 T1100 145" fill="none" stroke="#1c4d6e" stroke-width="1.2" stroke-dasharray="8 6" opacity=".7"/>
      <g id="sceneRoot">${grid}${scene}</g>
      <text x="24" y="34" fill="#00d4ff" font-size="14" letter-spacing="2">Z5 破碎加工区 · PL-01 生产线数字孪生</text>
      <text x="24" y="54" fill="#7fa8c4" font-size="10">倾斜摄影底图策略：${esc(strategy.primary || 'OBLIQUE')} · 滚轮缩放 · 空白处拖拽旋转</text>
    </svg>
    <div class="scene-hud" id="sceneHud">视角 0° · 缩放 100%</div>
    <div class="scene-panel" id="scenePanel"><h4>操作提示</h4><div class="mini-stat">点击设备/皮带选中后可拖动；空白处拖拽旋转，滚轮缩放；镜头预设与图层开关可快速聚焦。</div></div>
    <div class="scene-legend"><span><i class="dot" style="background:#00d4ff"></i>破碎</span><span><i class="dot" style="background:#3d8bff"></i>筛分</span><span><i class="dot" style="background:#a78bfa"></i>制砂</span><span><i class="dot" style="background:#22d3a5"></i>洗砂</span><span><i class="dot" style="background:#ffb020"></i>皮带/堆场</span></div>
    </div>
    <div class="card mb14"><div class="card-title">数字孪生技术路线 <span>当前主链路：${esc(strategy.pattern || '实景底图 + 语义对象')}</span></div>
      <div class="grid g3">${backends.map((b) => `<div class="backend-card ${b.status === 'recommended' ? 'recommended' : ''}">
        <div class="backend-head"><b>${esc(b.name)}</b><span class="tag ${b.status === 'recommended' ? 'green' : b.status === 'pilot' ? 'orange' : 'gray'}">${esc(b.status)}</span></div>
        <div class="mini-stat"><div>维护难度：${esc(b.maintainability)}</div><div>定位：${esc(b.role)}</div><div>${esc(b.note)}</div></div>
      </div>`).join('')}</div>
      <div class="mini-stat" style="margin-top:10px">${esc(strategy.reason || '')} ${esc(strategy.migration || '')}</div>
    </div>
    <div class="grid g3">
      <div class="card"><div class="card-title">孪生对象台账 <span>${objects.length} 个SO</span></div>
        ${table(['对象', '类型', '位置', '高度', '关联', '参数'], objects.map((o) => [
          `<b>${esc(o.name)}</b>`, o.type, o.type === 'belt' ? `${o.x1},${o.y1}→${o.x2},${o.y2}` : `${Math.round(o.x)},${Math.round(o.y)}`,
          o.z || 0, `${o.refType || '-'}:${o.refId || '-'}`, Object.keys(o.params || {}).length]))}
      </div>
      <div class="card"><div class="card-title">编辑与联动日志</div><div class="timeline">
        ${ops.slice(0, 10).map((op) => `<div class="tl-item"><div class="time">${time(op.ts)} · v${op.revision || op.rev || op.version} · ${op.action || op.type}</div>${esc(op.detail || op.type)} · ${esc(op.targetId || op.objectId)}</div>`).join('') || '<div class="tl-item">暂无编辑操作</div>'}
      </div></div>
      <div class="card"><div class="card-title">建模照片参考 <span>互联网公开资料</span></div>
        <div class="timeline">${photoRefs.map((p) => `<div class="tl-item"><div class="time">${esc(p.source)}</div><a href="${esc(p.url)}" target="_blank" rel="noopener" style="color:#00d4ff">${esc(p.title)}</a><div class="mini-stat">${esc(p.features)}</div></div>`).join('')}</div>
      </div>
    </div>`;
  applySceneTransform();
  bindScenePointer();
  bindSceneControls();
  bindCommon();
}
function updateScenePanel(obj) {
  const panel = $('#scenePanel');
  if (!panel || !obj) return;
  const photoKeys = new Set(['photoPageUrl', 'photoSource', 'photoCaption', 'photoFeatures', 'structureNotes']);
  const fields = Object.entries(obj.params || {}).filter(([k]) => !photoKeys.has(k)).map(([k, v]) =>
    `<div class="field"><span>${esc(k)}</span><input data-scene-param="${esc(k)}" value="${esc(v)}"></div>`).join('');
  const p = obj.params || {};
  const photo = p.photoPageUrl ? `<div class="mini-stat" style="margin-top:8px"><div>照片来源：${esc(p.photoSource || '-')}</div><div>${esc(p.photoCaption || '')}</div><a href="${esc(p.photoPageUrl)}" target="_blank" rel="noopener" style="color:#00d4ff">打开参考页面</a></div>` : '';
  panel.innerHTML = `<h4>${esc(obj.name)}</h4>
    <div class="mini-stat"><div>类型：${esc(obj.type)} · 图元：${esc(obj.glyph || '-')} · ID：${esc(obj.id)}</div><div>联动：${esc(obj.refType || '-')}:${esc(obj.refId || '无')}</div></div>
    ${photo}${fields}
    <div class="btns"><button class="btn primary" data-act="scene-apply">应用参数</button><button class="btn danger" data-act="scene-delete">删除</button></div>`;
}
function bindScenePointer() {
  const svg = $('#sceneSvg');
  if (!svg) return;
  let drag = null;
  let orbit = null;
  svg.addEventListener('pointerdown', (ev) => {
    const node = ev.target.closest('[data-scene-id]');
    if (!node || node.dataset.locked === 'true') {
      orbit = { sx: ev.clientX, sy: ev.clientY, yaw: sceneView.yaw, panX: sceneView.panX, panY: sceneView.panY };
      svg.setPointerCapture(ev.pointerId);
      return;
    }
    const obj = (D.scene3d?.objects || []).find((o) => o.id === node.dataset.sceneId);
    if (!obj) return;
    selectedSceneId = obj.id;
    updateScenePanel(obj);
    drag = { id: obj.id, node, obj, sx: ev.clientX, sy: ev.clientY };
    svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener('pointermove', (ev) => {
    if (orbit) {
      const dx = ev.clientX - orbit.sx, dy = ev.clientY - orbit.sy;
      if (ev.shiftKey) { sceneView.panX = orbit.panX + dx; sceneView.panY = orbit.panY + dy; }
      else sceneView.yaw = orbit.yaw + dx * 0.22;
      applySceneTransform();
      return;
    }
    if (!drag) return;
    const rect = svg.getBoundingClientRect();
    const scale = SCENE_W / rect.width;
    const dx = (ev.clientX - drag.sx) * scale / sceneView.zoom;
    const dy = (ev.clientY - drag.sy) * scale / 0.58 / sceneView.zoom;
    drag.node.setAttribute('transform', `translate(${(ev.clientX - drag.sx) * scale / sceneView.zoom},${(ev.clientY - drag.sy) * scale / sceneView.zoom})`);
    const moveFootprint = drag.obj.type !== 'belt' && drag.obj.footprint?.type === 'poly'
      ? { footprint: { ...drag.obj.footprint, points: drag.obj.footprint.points.map(([px, py]) => [px + dx, py + dy]) } } : {};
    drag.preview = drag.obj.type === 'belt'
      ? { path: (drag.obj.path || [{ x: drag.obj.x1, y: drag.obj.y1, z: drag.obj.z }, { x: drag.obj.x2, y: drag.obj.y2, z: drag.obj.z }]).map((p) => ({ x: p.x + dx, y: p.y + dy, z: p.z })) }
      : { x: drag.obj.x + dx, y: drag.obj.y + dy, ...moveFootprint };
  });
  svg.addEventListener('pointerup', async () => {
    if (orbit) { orbit = null; return; }
    if (!drag) return;
    const id = drag.id, preview = drag.preview, isBelt = drag.obj.type === 'belt';
    drag = null;
    if (!preview) return;
    const r = await post('/api/twin/adjust', {
      kind: isBelt ? 'belt' : 'move', targetId: id, patches: preview,
      expectedRev: D.scene3d?.summary?.revision || D.scene3d?.summary?.version || 1,
      actor: 'dispatcher'
    });
    if (r.code === 'REV_CONFLICT') {
      toast(`版本冲突，当前为 v${r.revision}`);
      await refresh(); render(currentView); return;
    }
    await refresh(); render(currentView); toast('孪生对象已移动并同步');
  });
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const next = sceneView.zoom * (ev.deltaY > 0 ? 0.9 : 1.1);
    sceneView.zoom = Math.max(0.6, Math.min(2.6, Number(next.toFixed(2))));
    applySceneTransform();
  }, { passive: false });
}
function bindSceneControls() {
  $$('[data-layer-toggle]').forEach((b) => b.addEventListener('click', () => {
    const layer = Number(b.dataset.layerToggle);
    if (sceneLayers.has(layer)) sceneLayers.delete(layer); else sceneLayers.add(layer);
    render('scene3d');
  }));
  $$('[data-scene-preset]').forEach((b) => b.addEventListener('click', () => {
    Object.assign(sceneView, scenePresets[b.dataset.scenePreset] || scenePresets.overview);
    applySceneTransform();
  }));
}

/* ---------- 视图：边坡立体监测 ---------- */
function renderSlope() {
  const slopeSensors = D.sensors.filter((s) => ['GNSS', 'SLOPE_RADAR', 'CRACKMETER'].includes(s.type));
  const radar = slopeSensors.filter((s) => s.type === 'SLOPE_RADAR');
  const gnss = slopeSensors.filter((s) => s.type === 'GNSS');
  const trend = Array.from({ length: 20 }, (_, i) => ({ hour: `T-${20 - i}`, value: Math.max(0.2, 2.4 + Math.sin(i / 3) * 1.2 + (i > 15 ? 1.6 : 0)) }));
  $('#view').innerHTML = pageHead('边坡立体监测预警', '边坡雷达 + 无人机巡检 + 智能传感网 · 高陡边坡（≥150m）与排土场稳定性在线分析',
      `<button class="btn" data-act="refresh">刷新数据</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('边坡雷达', 2, '台', '覆盖率 100% · 毫米级形变', 'green')}
      ${kpiCard('GNSS监测点', gnss.length, '个', '西部采区 / 北排土场')}
      ${kpiCard('裂缝计', slopeSensors.filter((s) => s.type === 'CRACKMETER').length, '个', '重点部位布设')}
      ${kpiCard('最大变形速率', Math.max(...radar.map((s) => s.value)).toFixed(2), 'mm/h', '预警阈值 3.0 mm/h', 'orange')}
    </div>
    <div class="grid g21 mb14">
      <div class="card"><div class="card-title">边坡变形速率趋势 <span>雷达 + GNSS 融合反演</span></div>${lineChart(trend, { label: '变形速率 mm/h', unit: ' mm/h', color: '#ffb020' })}</div>
      <div class="card"><div class="card-title">稳定性诊断</div>
        <div class="progress-ring">${gauge(1.18, 2, '稳定系数', '#22d3a5')}${gauge(72, 100, '监测覆盖 %', '#00d4ff')}</div>
        <div class="mini-stat" style="margin-top:14px"><div>当前状态：<b style="color:#ffb020">橙色预警</b></div><div>建议：封闭+286m台阶并加密观测</div></div>
      </div>
    </div>
    <div class="card"><div class="card-title">监测点实时数据 <span>${slopeSensors.length} 个点位</span></div>
      ${table(['点位编号', '类型', '区域', '数值', '阈值', '状态', '更新时间'], slopeSensors.slice(0, 20).map((s) => [
        `<b>${s.id}</b>`, s.label, esc(s.zoneName), `${s.value} ${s.unit}`, `${s.warn}/${s.limit}`,
        `<span class="tag ${s.status === 'alarm' ? 'red' : s.status === 'warn' ? 'orange' : 'green'}">${s.status === 'alarm' ? '超限' : s.status === 'warn' ? '预警' : '正常'}</span>`, time(s.updatedAt)
      ]))}
    </div>`;
  bindCommon();
}

/* ---------- 视图：无人化作业 ---------- */
const HDMAP_VIEW = { x0: 40, y0: 26, sx: 1.02, sy: 0.88 };
const hx = (x) => HDMAP_VIEW.x0 + Number(x) * HDMAP_VIEW.sx;
const hy = (y) => HDMAP_VIEW.y0 + Number(y) * HDMAP_VIEW.sy;
let selectedGeoId = '';
const geoColor = (status) => status === 'running' ? '#22d3a5' : status === 'maintenance' ? '#ff5470' : '#94a3b8';
const geoCoord = (u) => u?.geo ? `${u.geo.lat.toFixed(6)}, ${u.geo.lng.toFixed(6)}` : '-';
const geoOffset = (id) => {
  const i = Math.max(0, (D.mobileUnits || []).findIndex((u) => u.id === id));
  return { dx: ((i % 6) - 2.5) * 11, dy: ((Math.floor(i / 6) % 3) - 1) * 11 };
};

function renderGeoDetail(unit) {
  if (!unit) return '<div class="mini-stat">暂无车辆定位数据</div>';
  const g = unit.geo || {}, h = unit.hdMap || {};
  return `<h4>${esc(unit.plate || unit.name || unit.id)} · 实时定位</h4>
    <div class="mini-stat">
      <div><b>关联作业：</b>${esc(unit.operationId || '-')} ${esc(unit.operationName || '')}</div>
      <div><b>高精地图：</b>${esc(h.mapId || '-')} / ${esc(h.mapVersion || '-')}</div>
      <div><b>路线车道：</b>${esc(h.routeId || '-')} · ${esc(h.lane || '-')}</div>
      <div><b>工程坐标：</b>X ${unit.x ?? '-'} / Y ${unit.y ?? '-'} · 里程 ${Number(unit.routeProgress || 0).toFixed(3)}</div>
      <div><b>经纬度：</b>${esc(geoCoord(unit))}</div>
      <div><b>高程：</b>${g.alt ?? '-'} m · <b>航向：</b>${g.heading ?? '-'}°</div>
      <div><b>定位精度：</b>${g.accuracyM ?? '-'} m · <b>RTK：</b><span class="tag ${g.rtkStatus === 'RTK_FIX' ? 'green' : 'orange'}">${esc(g.rtkStatus || '-')}</span></div>
      <div><b>卫星/ HDOP：</b>${g.satellites ?? '-'} / ${g.hdop ?? '-'} · <b>来源：</b>${esc(g.source || '-')}</div>
      <div><b>坐标时间：</b>${time(g.updatedAt)}</div>
    </div>`;
}
function updateGeoDetail(unit) {
  const p = $('#geoDetail');
  if (p && unit) p.innerHTML = renderGeoDetail(unit);
}
function bindGeoMap() {
  $$('[data-geo-unit]').forEach((el) => el.addEventListener('click', () => {
    selectedGeoId = el.dataset.geoUnit;
    const unit = (D.mobileUnits || []).find((u) => u.id === selectedGeoId);
    updateGeoDetail(unit);
    toast(`已锁定 ${unit?.plate || unit?.name || selectedGeoId} 的实时坐标`);
  }));
}
function updateAutoGeo(payload) {
  if (!payload) return;
  for (const key of ['units', 'vehicles']) {
    const incoming = new Map((payload[key] || []).map((u) => [u.id, u]));
    const target = key === 'units' ? D.mobileUnits : D.vehicles;
    (target || []).forEach((u) => {
      const next = incoming.get(u.id);
      if (!next) return;
      Object.assign(u, next);
    });
  }
  const all = [...(D.mobileUnits || []), ...(D.vehicles || [])];
  $$('[data-geo-marker]').forEach((el) => {
    const u = all.find((x) => x.id === el.dataset.geoMarker);
    if (!u) return;
    const off = geoOffset(u.id);
    el.setAttribute('transform', `translate(${hx(u.x) + off.dx} ${hy(u.y) + off.dy})`);
    const label = el.querySelector('[data-geo-label]');
    if (label) label.textContent = `${u.plate || u.id} ${geoCoord(u)}`;
  });
  $$('[data-geo-cell]').forEach((el) => {
    const u = all.find((x) => x.id === el.dataset.geoCell);
    if (u) el.textContent = geoCoord(u);
  });
  $$('[data-rtk-cell]').forEach((el) => {
    const u = all.find((x) => x.id === el.dataset.rtkCell);
    if (u) el.textContent = `${u.geo?.rtkStatus || '-'} / ${u.geo?.accuracyM ?? '-'}m`;
  });
  $$('[data-time-cell]').forEach((el) => {
    const u = all.find((x) => x.id === el.dataset.timeCell);
    if (u) el.textContent = time(u.geo?.updatedAt);
  });
  if (currentView === 'auto') updateGeoDetail(all.find((u) => u.id === selectedGeoId));
}
function renderAuto() {
  const hd = D.hdMap || { meta: {}, routes: [], geofences: [] };
  const hs = D.summary?.hdMap || {};
  const units = D.mobileUnits || [];
  if (!selectedGeoId && units.length) selectedGeoId = units[0].id;
  const selected = units.find((u) => u.id === selectedGeoId) || units[0];
  const routesSvg = (hd.routes || []).map((r) => `<g class="hdmap-bg"><polyline points="${r.points.map(([x, y]) => `${hx(x)},${hy(y)}`).join(' ')}" fill="none" stroke="${r.operationId === 'OP4' ? '#00d4ff' : '#a78bfa'}" stroke-width="${r.operationId === 'OP4' ? 2.5 : 1.6}" stroke-dasharray="${r.operationId === 'OP4' ? '' : '5 4'}" opacity=".75"/><text x="${hx(r.points[0][0]) + 6}" y="${hy(r.points[0][1]) - 6}" fill="#7fa8c4" font-size="9">${esc(r.id)}</text></g>`).join('');
  const fenceSvg = (hd.geofences || []).map((f) => `<polygon class="hdmap-bg" points="${f.points.map(([x, y]) => `${hx(x)},${hy(y)}`).join(' ')}" fill="${f.level === 'red' ? 'rgba(255,84,112,.08)' : 'rgba(255,176,32,.07)'}" stroke="${f.level === 'red' ? '#ff5470' : '#ffb020'}" stroke-width="1" stroke-dasharray="6 4"/>`).join('');
  const zoneSvg = (D.zones || []).map((z) => `<g class="hdmap-bg"><circle cx="${hx(z.center[0])}" cy="${hy(z.center[1])}" r="${z.radius * 0.85}" fill="none" stroke="#1b4a6b" stroke-width="1" opacity=".7"/><text x="${hx(z.center[0])}" y="${hy(z.center[1])}" fill="#4d7999" font-size="10" text-anchor="middle">${esc(z.name)}</text></g>`).join('');
  const markers = units.map((u) => {
    const off = geoOffset(u.id);
    return `<g class="geo-marker" data-geo-unit="${esc(u.id)}" data-geo-marker="${esc(u.id)}" transform="translate(${hx(u.x) + off.dx} ${hy(u.y) + off.dy})">
    <circle r="${u.id === selectedGeoId ? 8 : 6}" fill="${geoColor(u.status)}" stroke="#061521" stroke-width="1.5"/>
    <circle class="geo-core" r="2" fill="#061521"/>
    ${u.id === selectedGeoId ? `<text class="geo-label" data-geo-label x="10" y="-8" fill="#dceeff" font-size="9">${esc(u.plate || u.id)} ${esc(geoCoord(u))}</text>` : ''}
  </g>`;}).join('');
  $('#view').innerHTML = pageHead('少人化 / 无人化作业', '六大核心环节 · 所有车辆/移动装备关联高精度地图与实时坐标 · RTK+IMU 融合定位',
      `<button class="btn primary" data-act="refresh">刷新状态</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('达标环节', D.automatedOperations.filter((o) => o.unmannedRate >= 70).length, '/ 6', 'Ⅰ类要求 ≥ 2 个', 'green')}
      ${kpiCard('平均无人化率', D.summary.kpi.unmannedRatio, '%', '六大环节加权统计')}
      ${kpiCard('高精地图覆盖', `${hs.covered || 0}/${hs.units || 0}`, '台', `${esc(hd.meta.version || '-')} · ${hs.coverageRate || 0}%`, 'green')}
      ${kpiCard('RTK固定解', hs.rtkFix || 0, '台', `平均精度 ${hs.averageAccuracyM || 0} m`, 'green')}
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">高精度作业地图 <span>${esc(hd.meta.datum || 'CGCS2000')} · ${hd.routes?.length || 0}条路线 · ${hd.geofences?.length || 0}个电子围栏</span></div>
        <svg class="hdmap-svg" viewBox="0 0 1000 620">
          <defs><pattern id="hdGrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0 H0 V40" fill="none" stroke="#12334f" stroke-width=".6"/></pattern></defs>
          <rect width="1000" height="620" fill="url(#hdGrid)"/>
          ${zoneSvg}${fenceSvg}${routesSvg}${markers}
          <text x="20" y="28" fill="#00d4ff" font-size="12" letter-spacing="1">HDMAP · ${esc(hd.meta.id || '-')} 实时位姿</text>
          <text x="20" y="46" fill="#7fa8c4" font-size="9">点击车辆查看经纬度、航向、RTK状态与地图路线</text>
        </svg>
      </div>
      <div class="card" id="geoDetail">${renderGeoDetail(selected)}</div>
    </div>
    <div class="card mb14"><div class="card-title">车辆与移动装备实时坐标 <span>${units.length} 台全部纳入高精地图</span></div>
      <div class="geo-table-wrap">${table(['作业', '车辆/装备', '高精路线', '工程坐标', '经纬度', '精度/RTK', '坐标时间', '状态'], units.map((u) => [
        `<b>${esc(u.operationId || '-')}</b> ${esc(u.operationName || '')}`, esc(u.plate || u.name || u.id), esc(u.hdMap?.routeId || '-'),
        `${u.x ?? '-'}, ${u.y ?? '-'}`, `<span data-geo-cell="${esc(u.id)}">${esc(geoCoord(u))}</span>`,
        `<span data-rtk-cell="${esc(u.id)}">${esc(u.geo?.rtkStatus || '-')} / ${u.geo?.accuracyM ?? '-'}m</span>`,
        `<span data-time-cell="${esc(u.id)}">${time(u.geo?.updatedAt)}</span>`,
        `<span class="tag ${u.status === 'running' ? 'green' : 'gray'}">${u.status === 'running' ? '运行' : '待机'}</span>`
      ]))}</div>
    </div>
    <div class="op-grid">${D.automatedOperations.map((op) => `<div class="op-card">
      <div class="top"><h4>${op.name}</h4><span class="level">${op.level}</span></div>
      <div class="rate">${op.unmannedRate}<small style="font-size:12px">% 无人化率</small></div>
      <p>${op.note}<br/>接入设备 ${op.equipmentCount} 台 · 高精地图覆盖 ${op.hdMapCovered || 0} 台 · 状态 <b style="color:${op.status === 'running' ? '#22d3a5' : '#ff5470'}">${op.status === 'running' ? '运行中' : '已停机'}</b></p>
      <button class="btn ${op.status === 'running' ? 'danger' : 'primary'}" data-op="${op.id}" data-status="${op.status === 'running' ? 'stop' : 'start'}">${op.status === 'running' ? '远程停机' : '远程启动'}</button>
    </div>`).join('')}</div>
    <div class="card mt14" style="margin-top:14px"><div class="card-title">作业指令下发与执行日志</div>
      <div class="timeline">${D.events.slice(0, 5).map((e) => `<div class="tl-item"><div class="time">${time(e.startedAt)} · ${esc(e.type)}</div>${esc(e.title)} · ${esc(e.status)}</div>`).join('')}
      <div class="tl-item"><div class="time">系统日志</div>集控室远程指令通道正常，6 个作业环节控制链路在线；车辆坐标随 SSE 遥测实时刷新。</div></div>
    </div>`;
  bindGeoMap();
  $$('[data-op]').forEach((b) => b.addEventListener('click', async () => {
    await post('/api/operations/command', { id: b.dataset.op, status: b.dataset.status });
    toast(`已下发${b.dataset.status === 'stop' ? '停机' : '启动'}指令：${b.dataset.op}`);
    await refresh(); renderAuto();
  }));
  bindCommon();
}

/* ---------- 视图：生产调度 ---------- */
function renderProduction() {
  $('#view').innerHTML = pageHead('生产智能调度', '开采设计 / 生产计划 / 采剥运输破碎排土协同 · 产能与进度动态平衡',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('今日产量', num(D.production.dailyActual, 2), '万吨', `目标 ${D.production.dailyTarget}`, 'green')}
      ${kpiCard('月度完成率', Math.round(D.production.monthlyActual / D.production.monthlyTarget * 100), '%', `${D.production.monthlyActual} / ${D.production.monthlyTarget} 万吨`)}
      ${kpiCard('剥采比', D.production.stripRatio, '', '动态优化中')}
      ${kpiCard('运输车辆', D.vehicles.filter((v) => v.status === 'running').length, '台在线', `共 ${D.vehicles.length} 台`)}
    </div>
    <div class="card mb14"><div class="card-title">台阶推进：计划与实际 <span>单位：万m³</span></div>${barChart(D.production.benchAdvance.map((b) => ({ bench: b.bench, value: b.actual, plan: b.plan })), { h: 240 })}</div>
    <div class="card"><div class="card-title">无人矿卡实时运行状态</div>
      ${table(['车牌', '编队', '状态', '速度', '载重率', '位置', '路线'], D.vehicles.slice(0, 16).map((v) => [
        `<b>${v.plate}</b>`, 'L4 编队', `<span class="tag ${v.status === 'running' ? 'green' : 'gray'}">${v.status === 'running' ? '运行' : '待机'}</span>`,
        `${v.speed} km/h`, `${v.load}%`, `${v.x}, ${v.y}`, esc(v.route)]))}
    </div>`;
  bindCommon();
}

/* ---------- 视图：生产线与质量管控 ---------- */
function renderLine() {
  const pk = D.productionKpi, line = D.productionLine;
  $('#view').innerHTML = pageHead('生产线与质量管控', '砂石骨料实际生产标准 · 穿孔爆破→铲装运输→破碎→筛分→制砂→洗砂→成品装车 · 在线质量闭环',
      `<button class="btn primary" data-act="add-sample">录入质检样</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('设计处理能力', line.designRate, 't/h', `实际 ${line.actualRate} t/h`)}
      ${kpiCard('生产线OEE', pk.oee, '%', `可用率 ${(line.availability * 100).toFixed(1)}% · 利用率 ${(line.utilization * 100).toFixed(1)}%`, 'green')}
      ${kpiCard('质量合格率', pk.qualityPassRate, '%', `${D.qualityBatches.length} 批次在线检测`, 'green')}
      ${kpiCard('产品可追溯率', pk.traceabilityRate, '%', '批次-堆场-装车全链追溯', 'green')}
    </div>
    <div class="card mb14"><div class="card-title">工序能力与实时负荷 <span>设计能力 / 实际处理 t/h</span></div>
      ${table(['工序', '设计能力', '实际处理', '负荷率', '成品率', '单耗 kWh/t', 'OEE', '在线检测'], D.processStages.map((s) => [
        `<b>${s.name}</b>`, s.capacity, s.actual,
        `<div class="bar-track" style="min-width:90px"><i style="width:${Math.min(100, s.actual / s.capacity * 100)}%"></i></div>`,
        `${(s.yield * 100).toFixed(1)}%`, s.energy, `${(s.oee * 100).toFixed(1)}%`, esc(s.onlineCheck)]))}
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">在线质量批次 <span>${D.qualityBatches.length} 批</span></div>
        ${table(['批次', '产品', '细度模数', '石粉%', '压碎值%', '级配分', '结论'], D.qualityBatches.slice(0, 14).map((b) => [
          `<b>${b.id}</b>`, esc(b.product), b.finenessModulus, b.stonePowder, b.crushValue, b.gradation,
          `<span class="tag ${b.result === 'qualified' ? 'green' : 'red'}">${b.result === 'qualified' ? '合格' : '不合格'}</span>`]))}
      </div>
      <div class="card"><div class="card-title">成品库存与发运 <span>${D.dispatchOrders.length} 单</span></div>
        ${table(['产品', '日产量 t', '库存 t', '等级', '追溯'], D.products.map((p) => [
          esc(p.name), p.dailyOutput.toLocaleString(), p.inventory.toLocaleString(),
          `<span class="tag ${p.grade === '高端' ? 'green' : 'blue'}">${p.grade}</span>`, p.traceable ? '已建档' : '待建档']))}
        <div style="margin-top:12px">${table(['订单', '客户', '产品', '已装/计划 t', '状态'], D.dispatchOrders.slice(0, 6).map((o) => [
          `<b>${o.id}</b>`, esc(o.customer), esc(o.product), `${o.loaded}/${o.qty}`,
          `<span class="tag ${o.status === 'completed' ? 'green' : o.status === 'loading' ? 'blue' : 'gray'}">${{ completed: '完成', loading: '装车中', pending: '待排产' }[o.status]}</span>`]))}</div>
      </div>
    </div>`;
  bindCommon();
}

/* ---------- 视图：绿色低碳矿山 ---------- */
function renderGreen() {
  const pk = D.productionKpi, m = D.greenMetrics, e = D.energyCarbon;
  $('#view').innerHTML = pageHead('绿色低碳矿山', '单位能耗 / 碳排放 / 循环水 / 粉尘噪声 / 固废利用 / 生态修复 · 环保联动自动控制',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('单位能耗', pk.energyIntensity, 'kWh/t', `日耗电 ${e.dailyEnergyKWh.toLocaleString()} kWh`, 'green')}
      ${kpiCard('碳排强度', pk.carbonIntensity, 'tCO₂/t', `日排放 ${e.dailyCarbonT} tCO₂e`)}
      ${kpiCard('循环水利用率', pk.waterRecycleRate, '%', `水耗 ${pk.waterIntensity} m³/t`, 'green')}
      ${kpiCard('绿色矿山评分', pk.greenScore, '/100', `固废利用 ${pk.wasteUtilization}%`, 'green')}
    </div>
    <div class="grid g3 mb14">
      <div class="card"><div class="card-title">环境达标率</div>${gauge(m.dustCompliance, 100, '粉尘达标 %', '#22d3a5')}${gauge(m.noiseCompliance, 100, '噪声达标 %', '#00d4ff')}</div>
      <div class="card"><div class="card-title">资源循环利用</div>${gauge(m.waterRecycleRate, 100, '水循环 %', '#00d4ff')}${gauge(m.wasteUtilization, 100, '固废利用 %', '#22d3a5')}</div>
      <div class="card"><div class="card-title">生态修复</div>${gauge(m.reclamationRate, 100, '土地复垦 %', '#a78bfa')}${gauge(m.greenCoverRate, 100, '绿化覆盖 %', '#22d3a5')}</div>
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">碳排放边界 <span>核算边界：范围一/二/三</span></div>
        ${barChart(e.scope.map((s) => ({ label: s.name, value: s.value })), { h: 180, color: '#22d3a5' })}
        <div class="mini-stat" style="margin-top:10px"><div>可再生电力占比 <b>${e.renewableShare}%</b></div><div>日新鲜水耗 <b>${e.dailyWaterM3.toLocaleString()} m³</b></div></div>
      </div>
      <div class="card"><div class="card-title">环保联动控制</div>
        ${table(['规则', '触发条件', '联动动作', '状态'], m.linkage.map((l) => [
          `<b>${l.id}</b>`, esc(l.condition), esc(l.action), `<span class="tag green">${l.status === 'armed' ? '已布防' : esc(l.status)}</span>`]))}
      </div>
    </div>
    <div class="card"><div class="card-title">绿色指标与目标 <span>目标值来自绿色矿山建设要求</span></div>
      ${table(['指标', '当前值', '目标值', '判定'], [
        ['粉尘达标率', `${m.dustCompliance}%`, `≥${m.targets.dust}%`, m.dustCompliance >= m.targets.dust ? '达标' : '待提升'],
        ['噪声达标率', `${m.noiseCompliance}%`, `≥${m.targets.noise}%`, m.noiseCompliance >= m.targets.noise ? '达标' : '待提升'],
        ['循环水利用率', `${m.waterRecycleRate}%`, `≥${m.targets.waterRecycle}%`, m.waterRecycleRate >= m.targets.waterRecycle ? '达标' : '待提升'],
        ['固废利用率', `${m.wasteUtilization}%`, `≥${m.targets.wasteUtilization}%`, m.wasteUtilization >= m.targets.wasteUtilization ? '达标' : '待提升'],
        ['土地复垦率', `${m.reclamationRate}%`, `≥${m.targets.reclamation}%`, m.reclamationRate >= m.targets.reclamation ? '达标' : '待提升'],
        ['绿化覆盖率', `${m.greenCoverRate}%`, `≥${m.targets.greenCover}%`, m.greenCoverRate >= m.targets.greenCover ? '达标' : '待提升']
      ].map((r) => [r[0], r[1], r[2], `<span class="tag ${r[3] === '达标' ? 'green' : 'orange'}">${r[3]}</span>`]))}
    </div>`;
  bindCommon();
}

/* ---------- 视图：双碳与能耗 ---------- */
function renderCarbon() {
  const en = D.energy, cb = D.carbon, gs = D.greenScore;
  $('#view').innerHTML = pageHead('双碳与能耗', '核算边界固定：范围一(柴油/爆破/乙炔) + 范围二(外购电力)，范围三仅披露不计强度',
      `<button class="btn primary" data-act="assess-green">重算绿色评分</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('单位能耗', en.intensity, 'kWh/t', `预警 ${en.warn} · 限值 ${en.limit}`)}
      ${kpiCard('碳排强度', cb.intensity, 'tCO₂/t', `预警 ${cb.warn} · 限值 ${cb.limit}`, 'green')}
      ${kpiCard('日碳排放', cb.total, 'tCO₂e', `范围一 ${cb.scope1} / 范围二 ${cb.scope2}`)}
      ${kpiCard('绿色评分', gs.total, '/100', `等级 ${gs.grade}`, 'green')}
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">能耗强度趋势 <span>kWh/t</span></div>
        ${lineChart((en.trend.length ? en.trend : [{ ts: Date.now(), value: en.intensity }]).map((p, i) => ({ hour: `T-${en.trend.length - i}`, value: p.value })), { label: '单位能耗', color: '#ffb020' })}
        <div class="mini-stat" style="margin-top:10px">破碎 ${en.breakdown.crushing} ｜ 运输 ${en.breakdown.haulage} ｜ 制砂等 ${en.breakdown.auxiliary} kWh/t</div>
      </div>
      <div class="card"><div class="card-title">碳排放构成 <span>tCO₂e/d</span></div>
        ${barChart([{ label: '范围一', value: cb.scope1 }, { label: '范围二', value: cb.scope2 }], { h: 180, color: '#22d3a5' })}
        <div class="mini-stat" style="margin-top:10px">绿电占比 ${cb.greenPowerRatio * 100}% ｜ 电网因子 ${en.factors.grid} kg/kWh</div>
      </div>
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-title">计量器具 <span>${D.energyMeters.length} 个</span></div>
        ${table(['编号', '名称', '载体', '单位', '当前值', '状态'], D.energyMeters.map((m) => [
          `<b>${m.id}</b>`, esc(m.name), esc(m.carrier), m.unit, m.value.toLocaleString(), `<span class="tag green">${m.status}</span>`]))}
      </div>
      <div class="card"><div class="card-title">绿色评分构成</div>
        ${table(['指标', '当前值', '得分', '权重'], gs.items.map((i) => [i.label, i.value, i.score, `${(i.weight * 100).toFixed(0)}%`]))}
      </div>
    </div>`;
  bindCommon();
}

/* ---------- 视图：高端装备与品质 ---------- */
function renderHighend() {
  const pk = D.productionKpi;
  $('#view').innerHTML = pageHead('高端装备与骨料品质', '智能破碎/筛分/制砂/洗砂/装车装备 · 振动温度油液监测 · 剩余寿命RUL · 预测性维护',
      `<button class="btn primary" data-act="add-maintenance">生成维护工单</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('高端装备占比', pk.highEndRatio, '%', '破碎/筛分/制砂/洗砂/装车', 'green')}
      ${kpiCard('预测性维护覆盖', pk.predictiveCoverage, '%', `${D.equipmentHealth.length} 台设备接入健康模型`, 'green')}
      ${kpiCard('RUL预警设备', D.equipmentHealth.filter((h) => h.status === 'warning').length, '台', '需安排换件或检修', 'orange')}
      ${kpiCard('待处理工单', pk.pendingMaintenance, '项', '预测性维护闭环')}
    </div>
    <div class="card mb14"><div class="card-title">装备健康与剩余寿命 <span>健康指数 & RUL</span></div>
      ${table(['设备', '类型', '振动 mm/s', '温度 ℃', '油液颗粒', '轴承磨损', 'RUL h', '健康指数', '状态'], D.equipmentHealth.slice(0, 18).map((h) => [
        `<b>${h.equipmentId}</b>`, esc(h.type), h.vibration, h.temperature, h.oilParticle, h.bearingWear,
        h.rulHours, `<span class="score" style="color:${h.healthIndex >= 85 ? '#22d3a5' : h.healthIndex >= 75 ? '#ffb020' : '#ff5470'}">${h.healthIndex}</span>`,
        `<span class="tag ${h.status === 'normal' ? 'green' : 'orange'}">${h.status === 'normal' ? '正常' : '预警'}</span>`]))}
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-title">预测性维护工单</div>
        ${table(['工单', '设备', '内容', '等级', '状态', '责任人'], D.maintenanceOrders.slice(0, 10).map((o) => [
          `<b>${o.id}</b>`, esc(o.equipmentId), esc(o.title), `<span class="tag ${o.level === '重要' ? 'red' : 'orange'}">${o.level}</span>`,
          `<span class="tag ${o.status === 'completed' ? 'green' : 'blue'}">${o.status}</span>`, esc(o.assignee)]))}
      </div>
      <div class="card"><div class="card-title">高端产品分级</div>
        ${table(['产品', '规格', '等级', '日产量 t', '库存 t'], D.products.map((p) => [
          `<b>${esc(p.name)}</b>`, esc(p.spec), `<span class="tag ${p.grade === '高端' ? 'green' : 'blue'}">${p.grade}</span>`,
          p.dailyOutput.toLocaleString(), p.inventory.toLocaleString()]))}
      </div>
    </div>`;
  bindCommon();
}

/* ---------- 视图：智能决策中心 ---------- */
function renderDecisions() {
  const pk = D.productionKpi;
  $('#view').innerHTML = pageHead('智能决策中心', 'AI 工艺优化 · 能耗错峰 · 环保联动 · 设备预换件 · 运输编队 · 数据驱动持续增效',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('待应用决策', pk.pendingDecisions, '条', '按优先级排序', 'orange')}
      ${kpiCard('生产线OEE', pk.oee, '%', '智能调度持续优化', 'green')}
      ${kpiCard('质量合格率', pk.qualityPassRate, '%', '配矿与级配闭环', 'green')}
      ${kpiCard('绿色评分', pk.greenScore, '/100', '能耗与环保协同优化', 'green')}
    </div>
    <div class="op-grid">${D.smartDecisions.map((d) => `<div class="op-card">
      <div class="top"><h4>${esc(d.title)}</h4><span class="level">${esc(d.type)} · ${esc(d.priority)}优先级</span></div>
      <p style="margin:10px 0">${esc(d.expectedBenefit)}<br/>生成时间：${time(d.createdAt)}</p>
      <span class="tag ${d.status === 'applied' ? 'green' : 'orange'}">${d.status === 'applied' ? '已应用' : '待应用'}</span>
      ${d.status === 'pending' ? `<button class="btn primary" style="margin-top:10px;width:100%" data-decision="${d.id}">应用决策</button>` : ''}
    </div>`).join('')}</div>`;
  $$('[data-decision]').forEach((b) => b.addEventListener('click', async () => {
    await post(`/api/decisions/${b.dataset.decision}/apply`, {});
    await refresh(); render(currentView); toast('决策已应用');
  }));
  bindCommon();
}

/* ---------- 视图：设备与车辆 ---------- */
function renderEquipment() {
  const rows = D.equipment.map((e) => [`<b>${e.id}</b>`, esc(e.name), e.autoLevel, esc(e.zoneName),
    `<span class="tag ${e.status === 'running' ? 'green' : e.status === 'maintenance' ? 'orange' : 'gray'}">${e.status === 'running' ? '运行' : e.status === 'maintenance' ? '检修' : '待机'}</span>`,
    `${e.load}%`, `${e.health}%`, e.hours, time(e.updatedAt)]);
  $('#view').innerHTML = pageHead('设备与车辆管理', '主要采运设备数字化接口接入 · 状态监测 / 健康诊断 / 远程控制',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('接入设备', D.equipment.length, '台', '钻机/电铲/矿卡/破碎/皮带/推土机')}
      ${kpiCard('数字化接口', 100, '%', 'OPC UA / MQTT 网关适配')}
      ${kpiCard('远程可控设备', D.equipment.filter((e) => e.autoLevel.includes('L3') || e.autoLevel.includes('L4')).length, '台', '具备远程控制基础')}
      ${kpiCard('平均健康度', Math.round(D.equipment.reduce((a, e) => a + e.health, 0) / D.equipment.length), '%', '预测性维护模型')}
    </div>
    <div class="card"><div class="card-title">设备台账 <span>${D.equipment.length} 台</span></div>${table(['编号', '名称', '自动化等级', '区域', '状态', '负载', '健康度', '运行小时', '更新'], rows)}</div>`;
  bindCommon();
}

/* ---------- 视图：人员与AI安全 ---------- */
function renderSafety() {
  const personRows = D.personnel.slice(0, 20).map((p) => [`<b>${p.id}</b>`, esc(p.name), esc(p.role), esc(p.zoneName),
    `<span class="tag ${p.helmet ? 'green' : 'red'}">${p.helmet ? '已佩戴' : '未佩戴'}</span>`,
    `<span class="tag ${p.inFence ? 'green' : 'red'}">${p.inFence ? '安全区' : '越界'}</span>`, `${p.x}, ${p.y}`]);
  $('#view').innerHTML = pageHead('人员定位与 AI 安全监测', 'UWB / 5G 定位 + AI 视频识别 + 电子围栏 · 高危区域人员管控',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('在岗人员', D.personnel.length, '人', 'UWB 定位全覆盖')}
      ${kpiCard('AI 摄像头', D.sensors.filter((s) => s.type === 'AI_CAMERA').length, '路', '安全帽/越界/烟火识别')}
      ${kpiCard('电子围栏', D.fences.length, '处', '越界自动报警')}
      ${kpiCard('未戴安全帽', D.personnel.filter((p) => !p.helmet).length, '人', 'AI 实时识别', 'red')}
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">AI 视频识别事件</div><div class="timeline">
        ${D.alarms.filter((a) => a.type.includes('安全帽') || a.type.includes('车辆')).slice(0, 6).map((a) => `<div class="tl-item"><div class="time">${time(a.time)} · ${esc(a.zone)}</div>${esc(a.type)} · ${a.status === 'pending' ? '待处置' : '已闭环'}</div>`).join('')}
      </div></div>
      <div class="card"><div class="card-title">人员分布</div>${donut(D.zones.map((z, i) => ({ label: z.name, value: D.personnel.filter((p) => p.zoneId === z.id).length, color: ['#00d4ff', '#3d8bff', '#22d3a5', '#ff5470', '#ffb020', '#a78bfa'][i] })), 160)}</div>
    </div>
    <div class="card mb14"><div class="card-title">开放视频源接入状态 <span>${D.videoSummary?.online || 0}/${D.videoSummary?.total || 0} 在线</span></div>
      <div class="mini-stat"><div>HLS 公开测试源已接入，用于视频链路与 AI 识别联调；真实摄像头可在服务端视频源配置中替换地址。</div></div>
      <button class="btn primary" style="margin-top:10px" data-goto="video">查看视频监控接入</button>
    </div>
    <div class="card"><div class="card-title">人员定位台账</div>${table(['编号', '姓名', '角色', '区域', '安全帽', '围栏状态', '坐标'], personRows)}</div>`;
  bindCommon();
}

/* ---------- 视图：视频监控接入 ---------- */
function renderVideo() {
  const vs = D.videoSources || [], sum = D.videoSummary || {};
  $('#view').innerHTML = pageHead('视频监控接入', '已接入 2 路互联网公开发布 HLS 测试流 · 用于视频链路验证，生产环境可替换为矿区摄像头地址',
      `<button class="btn primary" data-act="video-check-all">全部重新检测</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('接入视频源', sum.total || 0, '路', `启用 ${sum.enabled || 0} 路`, 'green')}
      ${kpiCard('在线视频源', sum.online || 0, '路', `离线 ${sum.offline || 0} 路`, sum.online === sum.total ? 'green' : 'red')}
      ${kpiCard('平均探测延迟', sum.avgLatencyMs ?? '--', 'ms', '播放列表 HEAD/GET 探测')}
      ${kpiCard('接入协议', 'HLS', '', '浏览器 hls.js / 原生 HLS 回退')}
    </div>
    <div class="video-grid mb14">${vs.map((s) => `<div class="card video-card">
      <div class="card-title">${esc(s.name)} <span class="tag ${s.status === 'online' ? 'green' : s.status === 'checking' ? 'blue' : 'red'}">${{ online: '在线', offline: '离线', checking: '检测中' }[s.status] || s.status}</span></div>
      <video controls muted playsinline data-hls="${esc(s.url)}"></video>
      <div class="meta"><span>${esc(s.location)} · ${esc(s.provider)}</span><span>HTTP ${s.httpStatus ?? '--'} · ${s.latencyMs ?? '--'} ms</span></div>
      <div class="src-url">${esc(s.url)}</div>
      <div class="mini-stat" style="margin-top:8px"><div>用途：${esc(s.purpose)}</div><div>说明：${esc(s.note)}</div></div>
      <div class="actions"><button class="btn" data-video-check="${s.id}">重新检测</button><button class="btn" data-video-toggle="${s.id}">${s.enabled ? '停用' : '启用'}</button><a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">打开原始流</a></div>
    </div>`).join('')}</div>
    <div class="card"><div class="card-title">视频源台账</div>
      ${table(['编号', '名称', '位置', '协议', '状态', 'HTTP', '延迟', '最近检测', '错误'], vs.map((s) => [
        `<b>${s.id}</b>`, esc(s.name), esc(s.location), s.protocol,
        `<span class="tag ${s.status === 'online' ? 'green' : 'red'}">${s.status}</span>`, s.httpStatus ?? '--',
        `${s.latencyMs ?? '--'} ms`, s.lastChecked ? time(s.lastChecked) : '--', esc(s.error || '无')]))}
    </div>`;
  mountVideoPlayers();
  bindCommon();
}

/* ---------- 视图：环境监测 ---------- */
function renderEnvironment() {
  const envTypes = ['DUST', 'NOISE', 'WIND', 'HYDRO', 'RAINFALL'];
  const env = D.sensors.filter((s) => envTypes.includes(s.type));
  const byType = envTypes.map((t) => ({ type: t, label: env.find((s) => s.type === t)?.label || t, items: env.filter((s) => s.type === t) }));
  $('#view').innerHTML = pageHead('环境与职业危害监测', '粉尘 / 噪声 / 气象 / 水文 / 雨量在线监测 · 超标联动喷雾抑尘与排水系统',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">${byType.slice(0, 4).map((g, i) => kpiCard(g.label, num(g.items.reduce((a, s) => a + s.value, 0) / Math.max(1, g.items.length), 1), g.items[0]?.unit || '', `${g.items.length} 个监测点`, i === 0 ? 'orange' : '')).join('')}</div>
    <div class="card mb14"><div class="card-title">粉尘浓度趋势 <span>联动喷雾抑尘</span></div>${lineChart(Array.from({ length: 18 }, (_, i) => ({ hour: `T-${18 - i}`, value: 2.5 + Math.sin(i / 2.5) * 1.4 + (i > 13 ? 2.2 : 0) })), { label: 'mg/m³', color: '#22d3a5' })}</div>
    <div class="card"><div class="card-title">环境监测点实时数据</div>${table(['编号', '类型', '区域', '数值', '预警值', '限值', '状态'], env.map((s) => [
      `<b>${s.id}</b>`, s.label, esc(s.zoneName), `${s.value} ${s.unit}`, s.warn, s.limit,
      `<span class="tag ${s.status === 'alarm' ? 'red' : s.status === 'warn' ? 'orange' : 'green'}">${s.status === 'alarm' ? '超限' : s.status === 'warn' ? '预警' : '正常'}</span>`
    ]))}</div>`;
  bindCommon();
}

/* ---------- 视图：风险与隐患 ---------- */
function renderRisk() {
  $('#view').innerHTML = pageHead('安全风险分级管控与隐患排查', '风险四色管控 · 隐患闭环治理 · 重大风险在线监测预警',
      `<button class="btn primary" data-act="add-hazard">登记隐患</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('重大风险', D.summary.riskByLevel.red || 0, '项', '在线管控中', 'red')}
      ${kpiCard('较大风险', D.summary.riskByLevel.orange || 0, '项', '专项管控措施')}
      ${kpiCard('待整改隐患', D.hazards.filter((h) => h.status !== '已整改').length, '条', '闭环管理')}
      ${kpiCard('风险管控率', 100, '%', '管控措施全部落地', 'green')}
    </div>
    <div class="card mb14"><div class="card-title">风险分级管控清单</div>${table(['编号', '风险名称', '等级', '区域', '管控措施', '状态'], D.risks.map((r) => [
      `<b>${r.id}</b>`, `<b>${esc(r.name)}</b>`, `<span class="tag ${r.level}">${{ red: '重大', orange: '较大', yellow: '一般', blue: '低' }[r.level]}</span>`,
      esc(r.zone), esc(r.measure), `<span class="tag green">受控</span>`]))}</div>
    <div class="card"><div class="card-title">隐患排查治理台账</div>${table(['编号', '隐患描述', '等级', '区域', '责任人', '发现时间', '状态', '期限'], D.hazards.map((h) => [
      `<b>${h.id}</b>`, esc(h.title), `<span class="tag ${h.level === '重大' ? 'red' : 'orange'}">${h.level}</span>`, esc(h.zone), esc(h.owner), h.foundAt,
      `<span class="tag ${h.status === '已整改' ? 'green' : h.status === '整改中' ? 'orange' : 'yellow'}">${h.status}</span>`, h.due]))}</div>`;
  bindCommon();
}

/* ---------- 视图：应急指挥 ---------- */
function renderEmergency() {
  $('#view').innerHTML = pageHead('应急指挥与联动', '监测预警 → 自动广播 → 人员撤离 → 应急响应 → 复盘改进 · 多灾种联动',
      `<button class="btn primary" data-act="add-event">发起应急响应</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('活跃事件', D.events.filter((e) => e.status === '处置中').length, '起', '实时跟踪', 'orange')}
      ${kpiCard('应急预案', D.emergencyPlans.length, '套', '专项预案 + 现场处置方案')}
      ${kpiCard('年度演练', D.emergencyPlans.filter((p) => p.drill).length, '次', '完成率 100%', 'green')}
      ${kpiCard('联动设备', 32, '台', '广播/门禁/泵站/车辆')}
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">应急事件处置</div><div class="timeline">
        ${D.events.slice(0, 8).map((e) => `<div class="tl-item"><div class="time">${time(e.startedAt)} · ${esc(e.type)} · ${esc(e.level)}</div>
          <b>${esc(e.title)}</b><div class="mini-stat">状态：${esc(e.status)} ｜ 指挥：${esc(e.commander)}<br/>处置：${e.actions.map(esc).join(' → ')}</div></div>`).join('')}
      </div></div>
      <div class="card"><div class="card-title">应急预案库</div>${table(['编号', '预案名称', '级别', '修订日期', '最近演练'], D.emergencyPlans.map((p) => [
        `<b>${p.id}</b>`, esc(p.name), `<span class="tag ${p.level === 'Ⅰ级' ? 'red' : 'orange'}">${p.level}</span>`, p.updated, p.drill]))}
        <div class="mini-stat" style="margin-top:14px">联动逻辑：边坡雷达超阈值 → 自动广播 → 电子围栏封闭 → 人员撤离清点 → 应急指挥中心接管。</div>
      </div>
    </div>
    <div class="card"><div class="card-title">应急资源</div><div class="grid g4">
      ${[['应急救援队', '2 支 / 48 人'], ['应急物资库', '6 处 / 充足'], ['应急指挥车', '3 台'], ['无人机巡检', '4 架 / 在线']].map(([n, v]) => `<div class="mini-stat"><div>${n}</div><b>${v}</b></div>`).join('')}
    </div></div>`;
  bindCommon();
}

/* ---------- 视图：统一设备接入管理 ---------- */
function renderIot() {
  const s = D.iot || {}, devices = D.iotDevices || [], points = D.iotPoints || [], adapters = D.iotAdapters || [], lineage = D.iotLineage || [];
  $('#view').innerHTML = pageHead('物联网与自动化设备统一接入管理', '适配器 → 设备注册 → 点位目录 → 数据质量 → 3D绑定 → 治理血缘 · 所有感知接入统一纳管',
      `<button class="btn primary" data-act="iot-add-device">注册设备</button><button class="btn" data-act="iot-test-all">全量探测</button><button class="btn" data-goto="admin">查看数据治理</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('接入设备', s.devices || 0, '台', `传感 ${s.sensors || 0} · 自动化 ${s.automation || 0}`, 'green')}
      ${kpiCard('接入点位', s.points || 0, '点', `平均质量 ${s.avgQuality || 0}%`)}
      ${kpiCard('在线率', s.onlineRate || 0, '%', `在线 ${s.online || 0} / 离线 ${s.offline || 0}`, s.offline ? 'orange' : 'green')}
      ${kpiCard('适配器', s.activeAdapters || 0, '个', `平均延迟 ${s.avgLatency || 0} ms · 3D绑定 ${s.soBindings || 0}`, 'green')}
    </div>
    <div class="card mb14"><div class="card-title">统一接入链路 <span>物联接入是互联互通的“采集入口”，治理后台承接映射、质量与血缘</span></div>
      <div class="flow-chain">${[
        ['适配器', adapters.length, 'OPC UA / MQTT / Modbus / HTTP / PLC / UAV'],
        ['设备注册', s.devices || 0, '传感设备与自动化设备同一台账'],
        ['点位目录', s.points || 0, '地址 / 单位 / 频率 / 阈值 / 质量规则'],
        ['实时探测', `${s.avgLatency || 0}ms`, '在线状态、延迟与质量评分'],
        ['孪生绑定', s.soBindings || 0, 'device ↔ SO 对象双向定位'],
        ['治理血缘', lineage.length, '点位映射、实体字段、应用模块']
      ].map((f, i, arr) => `<div class="flow-node"><b>${esc(f[0])}</b><span>${esc(f[2])}</span><em>${esc(f[1])}</em></div>${i < arr.length - 1 ? '<span class="flow-arrow">→</span>' : ''}`).join('')}</div>
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">协议适配器 <span>${adapters.length} 个</span></div>
        ${table(['适配器', '协议', '模式', '状态', '延迟', '成功率'], adapters.map((a) => [`<b>${esc(a.name)}</b>`, a.protocol, a.mode, `<span class="tag ${a.status === 'active' ? 'green' : 'gray'}">${esc(a.status)}</span>`, `${a.latency_ms} ms`, `${a.success_rate}%`]))}
      </div>
      <div class="card"><div class="card-title">接入质量告警 <span>${s.offline || 0} 台离线</span></div>
        <div class="timeline">${devices.filter((d) => !d.online || d.qualityScore < 90).slice(0, 10).map((d) => `<div class="tl-item"><div class="time">${esc(d.code)} · ${esc(d.protocol)} · 质量 ${d.qualityScore}</div>${esc(d.name)} · ${esc(d.zone)} · 实时状态 ${esc(d.liveStatus)}</div>`).join('') || '<div class="tl-item">当前无离线或低质量设备</div>'}</div>
      </div>
    </div>
    <div class="card mb14"><div class="card-title">设备注册表 <span>${devices.length} 台 · 点击探测验证接入链路</span></div>
      ${table(['设备编码', '名称', '类别', '协议', '网关', 'SO绑定', '状态', '延迟', '质量', '操作'], devices.slice(0, 80).map((d) => [
        `<b>${esc(d.code)}</b>`, esc(d.name), d.category, d.protocol, d.gateway, d.soId || '-',
        `<span class="tag ${d.online ? 'green' : 'orange'}">${d.online ? '在线' : '离线'}</span>`, `${d.latency_ms} ms`, `${d.qualityScore}`,
        `<button class="btn" data-iot-test="${esc(d.id)}">探测</button>`
      ]))}
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-title">统一点位目录 <span>${points.length} 点</span></div>
        ${table(['点位', '设备', '名称', '类型', '地址', '单位', '实时值', '状态'], points.slice(0, 80).map((p) => [
          `<b>${esc(p.code)}</b>`, esc(p.deviceCode), esc(p.name), p.signal_type, esc(p.address), p.unit || '-',
          esc(p.lastValue ?? '-'), `<span class="tag ${p.status === 'active' ? 'green' : 'gray'}">${esc(p.status)}</span>`
        ]))}
      </div>
      <div class="card"><div class="card-title">点位到治理血缘 <span>${lineage.length} 条</span></div>
        ${table(['点位', '数据源', '映射', '实体.字段', '应用模块', 'SO对象'], lineage.slice(0, 80).map((l) => [
          `<b>${esc(l.code)}</b>`, esc(l.sourceId), esc(l.mappingId || '待映射'), `${esc(l.entity)}.${esc(l.field)}`, esc(l.module), esc(l.soId || '-')
        ]))}
      </div>
    </div>`;
  $$('[data-iot-test]').forEach((b) => b.addEventListener('click', async () => {
    const r = await post(`/api/iot/devices/${b.dataset.iotTest}/test`, {});
    await refresh(); render(currentView); toast(r.ok ? `探测成功：${r.latencyMs}ms` : '设备不可用，请检查网关');
  }));
  bindCommon();
}

/* ---------- 视图：多 Agent 协同中心 ---------- */
function renderAgents() {
  const a = D.agents || {}, roles = D.agentRoles || [], tasks = D.agentTasks || [], messages = D.agentMessages || [], graph = D.agentGraph || { nodes: [], links: [] };
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const links = graph.links.slice(0, 18).map((l) => {
    const s = nodeMap.get(l.source), t = nodeMap.get(l.target);
    if (!s || !t) return '';
    const color = l.level === 'critical' ? '#ff5470' : l.level === 'warning' ? '#ffb020' : '#00d4ff';
    return `<line x1="${s.x}" y1="${s.y}" x2="${t.x}" y2="${t.y}" stroke="${color}" stroke-width="${l.level === 'critical' ? 2 : 1}" opacity=".55" marker-end="url(#agentArrow)"/>`;
  }).join('');
  const nodes = graph.nodes.map((n) => `<g class="agent-node" data-agent-node="${esc(n.id)}"><circle cx="${n.x}" cy="${n.y}" r="18" fill="#0d2942" stroke="${n.color}" stroke-width="2"/><text x="${n.x}" y="${n.y + 4}" fill="#dceeff" font-size="10" text-anchor="middle">${esc(n.name.replace(' Agent', ''))}</text></g>`).join('');
  $('#view').innerHTML = pageHead('多 Agent 协同管理中心', '生产、安全、设备、能源、质量、环保、应急、治理、孪生九类运行 Agent · 任务可派发 / 建议可人工确认 / 全过程可审计',
      `<button class="btn primary" data-act="agent-dispatch">派发任务</button><button class="btn" data-goto="decisions">查看智能决策</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('运行 Agent', a.activeRoles || 0, '个', `覆盖 ${a.domains || 0} 个领域`, 'green')}
      ${kpiCard('待处理任务', a.pending || 0, '条', `执行中 ${a.running || 0} 条`, a.pending ? 'orange' : 'green')}
      ${kpiCard('协同消息', a.messages || 0, '条', `关键消息 ${a.critical || 0} 条`)}
      ${kpiCard('人工确认', a.humanOverrides || 0, '次', '建议保留人在回路', 'green')}
    </div>
    <div class="card mb14"><div class="card-title">Agent 协同关系图 <span>消息驱动的跨领域协同</span></div>
      <svg class="agent-graph" viewBox="0 0 1000 380">
        <defs><marker id="agentArrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#00d4ff"/></marker></defs>
        ${links}${nodes}
      </svg>
    </div>
    <div class="grid g3 mb14">${roles.map((r) => `<div class="card agent-card" style="border-top-color:${r.color}">
      <div class="card-title">${esc(r.name)} <span class="tag green">${esc(r.domain)}</span></div>
      <div class="mini-stat"><div>${esc(r.mission)}</div><div><b>权限：</b>${esc(r.authority)}</div><div><b>输入：</b>${(r.inputs || []).join(' / ')}</div><div><b>输出：</b>${(r.outputs || []).join(' / ')}</div><div><b>联动视图：</b>${(r.linkedViews || []).join(' / ')}</div></div>
    </div>`).join('')}</div>
    <div class="grid g2">
      <div class="card"><div class="card-title">Agent 任务队列 <span>${tasks.length} 条</span></div>
        ${table(['任务', 'Agent', '类型', '优先级', '触发', '状态', '操作'], tasks.slice(0, 40).map((t) => {
          const role = roles.find((r) => r.id === t.agent_id);
          return [`<b>${esc(t.title)}</b>`, esc(role?.name || t.agent_id), t.type, `<span class="tag ${t.priority === '高' ? 'red' : 'orange'}">${esc(t.priority)}</span>`, esc(t.trigger), `<span class="tag ${t.status === 'done' ? 'green' : t.status === 'pending' ? 'orange' : 'gray'}">${esc(t.status)}</span>`, t.status === 'pending' || t.status === 'running' ? `<button class="btn" data-agent-respond="${esc(t.id)}">确认</button>` : '-'];
        }))}
      </div>
      <div class="card"><div class="card-title">协同消息流 <span>${messages.length} 条</span></div>
        <div class="timeline">${messages.slice(0, 20).map((m) => `<div class="tl-item"><div class="time">${time(m.ts)} · ${esc(m.level)} · ${esc(m.topic)}</div>${esc(m.from_agent)} → ${esc(m.to_agent)}：${esc(m.content)}</div>`).join('')}</div>
      </div>
    </div>`;
  $$('[data-agent-respond]').forEach((b) => b.addEventListener('click', async () => {
    const decision = confirm('确认采用该 Agent 建议并闭环任务？取消则记为驳回。') ? 'approved' : 'rejected';
    const r = await post(`/api/agents/tasks/${b.dataset.agentRespond}/respond`, { decision, note: '多Agent协同中心人工确认', result: decision === 'approved' ? '建议已采纳' : '建议被驳回' });
    await refresh(); render(currentView); toast(r.ok ? 'Agent任务已闭环' : '任务状态更新失败');
  }));
  bindCommon();
}

/* ---------- 视图：数据治理后台 ---------- */
async function renderAdmin() {
  $('#view').innerHTML = pageHead('数据治理与管理后台', 'SQLite 持久化 · 主数据 / 点位映射 / 质量规则 / 同步任务 / 血缘 / 用户审计',
      `<button class="btn primary" data-act="quality-evaluate">评估数据质量</button><button class="btn" data-act="refresh">刷新</button>`) +
    '<div class="loading">正在加载治理数据…</div>';
  const names = ['sources', 'mappings', 'dictionary', 'rules', 'issues', 'tasks', 'lineage', 'users', 'roles', 'audit'];
  const responses = await Promise.all(names.map((n) => api(`/api/admin/${n}`)));
  const A = Object.fromEntries(names.map((n, i) => [n, responses[i].items || []]));
  const g = D.governance || {}, flow = D.interopFlow || [];
  $('#view').innerHTML = pageHead('数据治理与管理后台', 'SQLite 持久化 · 主数据 / 点位映射 / 质量规则 / 同步任务 / 血缘 / 用户审计',
      `<button class="btn primary" data-act="quality-evaluate">评估数据质量</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('数据源', g.sources || 0, '个', `启用 ${g.activeSources || 0} 个`, 'green')}
      ${kpiCard('点位映射', g.mappings || 0, '条', `覆盖率 ${g.mappingCoverage || 0}%`)}
      ${kpiCard('质量规则', g.rules || 0, '条', `启用 ${g.enabledRules || 0} 条`)}
      ${kpiCard('未闭环问题', g.openIssues || 0, '条', `闭环率 ${g.issueClosureRate || 0}%`, g.openIssues ? 'red' : 'green')}
    </div>
    <div class="card mb14"><div class="card-title">数据互联互通链路 <span>同步成功率 ${g.syncSuccessRate || 0}% · 最近同步 ${g.lastSync ? time(g.lastSync) : '--'}</span></div>
      <div class="flow-chain">${flow.map((f, i) => `<div class="flow-node"><b>${esc(f.stage)}</b><span>${esc(f.name)}</span><em>${f.count}</em></div>${i < flow.length - 1 ? '<span class="flow-arrow">→</span>' : ''}`).join('')}</div>
      <div class="mini-stat" style="margin-top:12px"><div>查看路径：左侧导航 → 数据治理后台 → 数据互联互通链路；设备侧入口：左侧导航 → 设备接入管理。</div><div>接口路径：<code>/api/admin/info</code>、<code>/api/admin/stats</code>、<code>/api/admin/flow</code>、<code>/api/admin/governance</code>、<code>/api/iot/overview</code>。</div></div>
      <button class="btn" style="margin-top:10px" data-goto="iot">前往设备接入管理</button>
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">数据源 <span>${A.sources.length} 个</span></div>
        ${table(['编码', '名称', '类型', '协议', '负责人', '状态'], A.sources.slice(0, 12).map((s) => [`<b>${s.id}</b>`, esc(s.name), s.type, s.protocol, esc(s.owner), `<span class="tag ${s.enabled ? 'green' : 'gray'}">${s.enabled ? '启用' : '停用'}</span>`]))}
        <button class="btn" style="margin-top:10px" data-act="add-source">新增数据源</button>
      </div>
      <div class="card"><div class="card-title">点位映射 <span>${A.mappings.length} 条</span></div>
        ${table(['映射ID', '数据源', '点位', '实体.字段', '单位', '状态'], A.mappings.slice(0, 12).map((m) => [`<b>${m.id}</b>`, m.source_id, m.point_id, `${m.entity}.${m.field}`, m.unit || '-', `<span class="tag ${m.enabled ? 'green' : 'gray'}">${m.enabled ? '启用' : '停用'}</span>`]))}
        <button class="btn" style="margin-top:10px" data-act="add-mapping">新增映射</button>
      </div>
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">数据字典 <span>${A.dictionary.length} 项</span></div>
        ${table(['编码', '实体.字段', '类型', '单位', '标准'], A.dictionary.slice(0, 12).map((d) => [`<b>${d.code}</b>`, `${d.entity}.${d.field}`, d.data_type, d.unit || '-', esc(d.standard || '-')]))}
      </div>
      <div class="card"><div class="card-title">质量规则与问题 <span>${A.rules.length} 规则 / ${A.issues.length} 问题</span></div>
        ${table(['规则', '类型', '对象', '级别', '状态'], A.rules.slice(0, 10).map((r) => [`<b>${r.name}</b>`, r.rule_type, `${r.entity || '*'}.${r.field || '*'}`, `<span class="tag ${r.severity === 'error' ? 'red' : 'orange'}">${r.severity}</span>`, r.enabled ? '启用' : '停用']))}
        <div style="margin-top:10px">${table(['问题', '对象', '级别', '状态'], A.issues.slice(0, 6).map((i) => [esc(i.message), i.record_id, i.level, `<span class="tag ${i.status === 'open' ? 'orange' : 'green'}">${i.status}</span>`]))}</div>
        <button class="btn" style="margin-top:10px" data-act="add-rule">新增规则</button>
      </div>
    </div>
    <div class="grid g2 mb14">
      <div class="card"><div class="card-title">同步任务 <span>${A.tasks.length} 项</span></div>
        ${table(['任务', '数据源', '周期', '状态', '记录数', '操作'], A.tasks.slice(0, 10).map((t) => [`<b>${t.name}</b>`, t.source_id, t.schedule, `<span class="tag ${t.status === 'success' ? 'green' : 'gray'}">${t.status}</span>`, t.records, `<button class="btn" data-sync-run="${t.id}">执行</button>`]))}
        <button class="btn" style="margin-top:10px" data-act="add-task">新增任务</button>
      </div>
      <div class="card"><div class="card-title">数据血缘 <span>${A.lineage.length} 条</span></div>
        ${table(['链路ID', '数据源', '实体.字段', '应用模块'], A.lineage.slice(0, 10).map((l) => [`<b>${l.id}</b>`, l.source_id, `${l.entity}.${l.field}`, esc(l.module)]))}
      </div>
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-title">用户与角色 <span>${A.users.length} 用户 / ${A.roles.length} 角色</span></div>
        ${table(['用户', '姓名', '角色', '部门', '状态'], A.users.map((u) => [`<b>${u.username}</b>`, esc(u.name), u.role_id, esc(u.department), u.status]))}
      </div>
      <div class="card"><div class="card-title">审计日志 <span>${A.audit.length} 条</span></div>
        ${table(['时间', '操作者', '动作', '对象'], A.audit.slice(0, 12).map((a) => [time(a.ts), a.actor, a.action, esc(a.target)]))}
      </div>
    </div>`;
  $$('[data-sync-run]').forEach((b) => b.addEventListener('click', async () => {
    await post(`/api/admin/sync/${b.dataset.syncRun}/run`, {});
    await refresh(); render(currentView); toast('同步任务已执行');
  }));
  bindCommon();
}

/* ---------- 视图：一矿一档与建设方案 ---------- */
function renderArchive() {
  const m = D.mine;
  $('#view').innerHTML = pageHead('一矿一档与“一矿一策”建设方案', '粤应急〔2026〕41号 · 建设方案表（2026—2028年）· 指南符合度自评',
      `<button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('矿山类别', m.category.split('/')[0].trim(), '', `${m.category.split('/')[1]?.trim() || ''}`)}
      ${kpiCard('设计产能', m.designCapacity, '万吨/年', `服务年限 ${m.serviceLife} 年`)}
      ${kpiCard('建设投资概算', (D.construction.reduce((a, c) => a + c.invest, 0) / 10000).toFixed(2), '亿元', '2026—2028 分年度安排')}
      ${kpiCard('减员目标', D.summary.kpi.reduction, '%', `基线 ${m.laborBaseline} → 当前 ${m.currentOnSite} 人`, 'green')}
    </div>
    <div class="card mb14"><div class="card-title">矿山基础档案 <span>${m.id}</span></div>
      <div class="grid g3">${[
        ['矿山名称', m.name], ['所在地', m.location], ['开采矿种', m.mineral], ['开采方式', m.miningMethod],
        ['最高边坡', `${m.maxSlopeHeight} m`], ['台阶数量', `${m.benchCount} 个`],
        ['坑型', esc(m.pitType || '凹陷露天矿')], ['智能化等级', 'Ⅰ类 / 引领示范'],
        ['数字孪生', m.digitalTwin ? '已建成' : '规划中'], ['建设依据', m.acceptanceBasis]
      ].map(([k, v]) => `<div class="mini-stat"><div>${k}</div><b>${v}</b></div>`).join('')}</div>
    </div>
    <div class="card mb14"><div class="card-title">金属非金属矿山智能化建设方案表（露天矿山）</div>
      ${table(['序号', '建设项目', '建设内容', '实施时间', '投资概算(万元)', '建设成效（减人）'], D.construction.map((c) => [
        c.no, `<b>${c.item}</b>`, esc(c.content), c.schedule, c.invest.toLocaleString(), esc(c.effect)]))}
    </div>
    <div class="card"><div class="card-title">指南符合度自评 <span>${D.summary.complianceScore}/100 · 36项条款</span></div>
      <div class="mini-stat"><div>评分口径：A=附件2（29项） / B=附件1（3项） / C=正文（4项）</div>
        <div>阻断项：<b>${D.complianceMeta?.blocking?.length || 0}</b> ｜ 坑型：<b>${esc(D.complianceMeta?.pitType || '凹陷露天矿')}</b></div></div>
      <button class="btn primary" style="margin-top:12px" data-goto="compliance">查看36项条款明细并重新评估</button>
    </div>`;
  bindCommon();
}

/* ---------- 视图：指南符合度评估 ---------- */
function renderCompliance() {
  const meta = D.complianceMeta || {};
  const items = D.compliance || [];
  const metCount = items.filter((i) => i.status === 'met').length;
  const blocking = meta.blocking || [];
  $('#view').innerHTML = pageHead('指南符合度评估', '36项条款级自评 · A=附件2 / B=附件1 / C=正文 · 组选与联动规则自动判定',
      `<button class="btn primary" data-act="assess">重新评估</button><button class="btn" data-act="refresh">刷新</button>`) +
    `<div class="grid g4 mb14">
      ${kpiCard('综合得分', D.summary.complianceScore, '/100', `计分项 ${meta.poolSize || 0} 项`, 'green')}
      ${kpiCard('达标条款', metCount, `/${items.length}`, '按条款级口径统计')}
      ${kpiCard('阻断项', blocking.length, '项', blocking.length ? '需补充证据或整改' : '无阻断项', blocking.length ? 'red' : 'green')}
      ${kpiCard('坑型判定', esc(meta.pitType || D.mine.pitType || '凹陷露天矿'), '', 'A8-1条件必选依据')}
    </div>
    <div class="card mb14"><div class="card-title">评分说明 <span>${esc(meta.assessedAt || '')}</span></div>
      <div class="mini-stat">
        <div>标准分布：附件2 <b>${meta.standardCounts?.['附件2'] || 29}</b> 项 ｜ 附件1 <b>${meta.standardCounts?.['附件1'] || 3}</b> 项 ｜ 正文 <b>${meta.standardCounts?.['正文'] || 4}</b> 项</div>
        <div>联动规则：B2 由 7 个组选项达标数（≥2）推导；B3 需边坡雷达 + 无人机 + 智能传感网 + ≥150m 高陡边坡；B1 需 A10-6 与地质→设计→计划→生产→安全五环节贯通。</div>
        <div>条件必选：山坡露天矿的 A8-1 自动标记为“不适用”，不计入评分分母。</div>
      </div>
    </div>
    <div class="card">${complianceListHtml(items)}</div>`;
  bindCommon();
}

/* ---------- 交互 ---------- */
async function refresh() {
  D = await api('/api/dashboard');
  $('#mineName').textContent = D.mine.name;
  $('#sideReduction').textContent = D.summary.kpi.reduction + '%';
}
function bindCommon() {
  $$('[data-act]').forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.act;
    if (act === 'refresh') { await refresh(); render(currentView); toast('数据已刷新'); }
    if (act === 'tick') { await post('/api/simulate/tick', {}); await refresh(); render(currentView); toast('已推进一个仿真周期'); }
    if (act === 'assess') {
      const r = await post('/api/compliance/assess', { persist: true });
      await refresh(); render(currentView);
      toast(`36项条款重算完成：${r.totalScore}分，阻断 ${r.blocking.length} 项`);
    }
    if (act === 'assess-green') {
      const r = await post('/api/green/score/assess', {});
      await refresh(); render(currentView);
      toast(`绿色评分重算完成：${r.total}分（${r.grade}）`);
    }
    if (act === 'add-hazard') {
      const title = prompt('隐患描述：', '示例：+270m台阶局部浮石未清理');
      if (!title) return;
      await post('/api/hazards', { title, level: '一般', zone: '西部采区', owner: '待分配', due: '2026-12-15' });
      await refresh(); render(currentView); toast('隐患已登记');
    }
    if (act === 'add-event') {
      const title = prompt('事件标题：', '示例：北排土场位移异常预警');
      if (!title) return;
      await post('/api/events', { title, type: '综合', level: 'orange', actions: ['启动应急预案', '通知应急队伍'] });
      await refresh(); render(currentView); toast('应急响应已启动');
    }
    if (act === 'add-sample') {
      const product = prompt('产品名称：', D.products[0].name);
      if (!product) return;
      await post('/api/quality/sample', { product, result: 'qualified' });
      await refresh(); render(currentView); toast('质检样已录入并纳入追溯');
    }
    if (act === 'add-maintenance') {
      const equipmentId = prompt('设备健康编号：', D.equipmentHealth[0]?.id || 'EH-E-0069');
      if (!equipmentId) return;
      await post('/api/maintenance/order', { equipmentId, title: '预测性维护工单', level: '一般' });
      await refresh(); render(currentView); toast('维护工单已生成');
    }
    if (act === 'video-check-all') {
      await post('/api/video/check-all', {});
      await refresh(); render(currentView); toast('2 路视频源已重新检测');
    }
    if (act === 'quality-evaluate') {
      const r = await post('/api/admin/quality/evaluate', { actor: 'data01' });
      await refresh(); render(currentView); toast(`质量评估完成，发现 ${r.found} 条问题`);
    }
    if (act === 'add-source') {
      const name = prompt('数据源名称：', '新增测试数据源');
      if (!name) return;
      const type = prompt('类型：', 'HTTP') || 'HTTP';
      const endpoint = prompt('接入地址：', 'https://example.test/api') || '';
      await post('/api/admin/sources', { name, type, endpoint, protocol: type, owner: '数据管家', department: '数据治理部', status: 'active', enabled: 1 });
      await refresh(); render(currentView); toast('数据源已创建');
    }
    if (act === 'add-mapping') {
      const sourceId = prompt('数据源ID：', 'SRC-OPCUA-01');
      if (!sourceId) return;
      const pointId = prompt('点位ID：', 'S-9999');
      const entity = prompt('实体：', 'sensor');
      const field = prompt('字段：', 'value');
      await post('/api/admin/mappings', { source_id: sourceId, point_id: pointId || 'S-9999', entity: entity || 'sensor', field: field || 'value', unit: '-', scale: 1, enabled: 1 });
      await refresh(); render(currentView); toast('点位映射已创建');
    }
    if (act === 'add-rule') {
      const name = prompt('规则名称：', '新增质量规则');
      if (!name) return;
      const ruleType = prompt('规则类型：', 'range') || 'range';
      const entity = prompt('实体：', 'sensor') || 'sensor';
      await post('/api/admin/rules', { name, rule_type: ruleType, entity, severity: 'warning', enabled: 1, owner: '数据管家' });
      await refresh(); render(currentView); toast('质量规则已创建');
    }
    if (act === 'add-task') {
      const name = prompt('任务名称：', '新增同步任务');
      if (!name) return;
      const sourceId = prompt('数据源ID：', 'SRC-OPCUA-01') || 'SRC-OPCUA-01';
      await post('/api/admin/tasks', { name, source_id: sourceId, direction: 'inbound', schedule: '*/5m', enabled: 1, status: 'idle' });
      await refresh(); render(currentView); toast('同步任务已创建');
    }
    if (act === 'iot-add-device') {
      const code = prompt('设备编码：', `IOT-${String(Date.now()).slice(-6)}`);
      if (!code) return;
      const name = prompt('设备名称：', '新增感知设备') || code;
      const category = prompt('类别（sensor/equipment）：', 'sensor') || 'sensor';
      const protocol = prompt('协议：', 'MQTT') || 'MQTT';
      const r = await post('/api/iot/devices', { code, name, category, protocol, zone: '待分配', owner: '机电设备部' });
      await refresh(); render(currentView); toast(r.ok ? '设备已注册到统一接入目录' : `注册失败：${r.code || r.message}`);
    }
    if (act === 'iot-test-all') {
      const r = await post('/api/iot/test-all', {});
      await refresh(); render(currentView); toast(`全量探测完成：${r.success}/${r.total} 成功，平均 ${r.avgLatency}ms`);
    }
    if (act === 'agent-dispatch') {
      const agentId = prompt('Agent编号：', D.agentRoles?.[0]?.id || 'AG-DISPATCH');
      if (!agentId) return;
      const title = prompt('任务标题：', '复核关键KPI异常') || '复核关键KPI异常';
      const priority = prompt('优先级（高/中/低）：', '中') || '中';
      const r = await post('/api/agents/tasks', { agentId, title, priority, trigger: '人工下发' });
      await refresh(); render(currentView); toast(r.ok ? 'Agent任务已派发' : `派发失败：${r.code || r.message}`);
    }
    const sceneRev = D.scene3d?.summary?.revision || D.scene3d?.summary?.version || 1;
    if (act === 'scene-add-building') {
      const r = await post('/api/twin/adjust', { kind: 'add', patches: { name: '新增工艺设备', type: 'building', refType: 'zone', refId: 'Z5', x: 420, y: 340, w: 90, h: 70, z: 45, color: '#00d4ff', params: { capacity: 1200, heightM: 45 } }, expectedRev: sceneRev });
      await refresh(); render(currentView); toast(r.ok ? '已新增3D设备对象' : `新增失败：${r.message || r.code}`);
    }
    if (act === 'scene-add-belt') {
      const r = await post('/api/twin/adjust', { kind: 'add', patches: { name: '新增皮带廊道', type: 'belt', refType: 'beltRoute', refId: `BR-${String(7 + (D.scene3d?.objects?.length || 0)).padStart(2, '0')}`, x1: 180, y1: 380, x2: 420, y2: 340, z: 22, color: '#ffb020', path: [{ x: 180, y: 380, z: 22 }, { x: 420, y: 340, z: 22 }], params: { speed: 2.0, capacity: 1200, heightM: 22 } }, expectedRev: sceneRev });
      await refresh(); render(currentView); toast(r.ok ? '已新增3D皮带对象' : `新增失败：${r.message || r.code}`);
    }
    if (act === 'scene-apply' && selectedSceneId) {
      const params = {};
      for (const input of $$('[data-scene-param]')) params[input.dataset.sceneParam] = input.value;
      const r = await post('/api/twin/adjust', { kind: 'param', targetId: selectedSceneId, patches: { params }, expectedRev: sceneRev });
      await refresh(); render(currentView); toast(r.ok ? '参数已应用并回写生产模型' : `参数失败：${r.message || r.code}`);
    }
    if (act === 'scene-delete' && selectedSceneId) {
      const r = await post('/api/twin/adjust', { kind: 'delete', targetId: selectedSceneId, expectedRev: sceneRev });
      selectedSceneId = null;
      await refresh(); render(currentView); toast(r.ok ? '孪生对象已删除（可撤销）' : `删除失败：${r.message || r.code}`);
    }
    if (act === 'scene-rotate-left') { sceneView.yaw -= 12; applySceneTransform(); }
    if (act === 'scene-rotate-right') { sceneView.yaw += 12; applySceneTransform(); }
    if (act === 'scene-zoom-in') { sceneView.zoom = Math.min(2.6, Number((sceneView.zoom + 0.15).toFixed(2))); applySceneTransform(); }
    if (act === 'scene-zoom-out') { sceneView.zoom = Math.max(0.6, Number((sceneView.zoom - 0.15).toFixed(2))); applySceneTransform(); }
    if (act === 'scene-explode') { sceneView.exploded = !sceneView.exploded; render('scene3d'); }
    if (act === 'scene-reset-view') { Object.assign(sceneView, scenePresets.overview); applySceneTransform(); }
    if (act === 'scene-undo') {
      const r = await post('/api/twin/adjust/undo', { expectedRev: sceneRev });
      await refresh(); render(currentView); toast(r.ok ? '已撤销上一次编辑' : `撤销失败：${r.message || r.code}`);
    }
    if (act === 'scene-reset') {
      await post('/api/twin3d/reset', { expectedRev: sceneRev });
      await refresh(); render(currentView); toast('已恢复默认加工区布局');
    }
  }));
  $$('[data-video-check]').forEach((el) => el.addEventListener('click', async () => {
    await post(`/api/video/sources/${el.dataset.videoCheck}/check`, {});
    await refresh(); render(currentView); toast('视频源已重新检测');
  }));
  $$('[data-video-toggle]').forEach((el) => el.addEventListener('click', async () => {
    await post(`/api/video/sources/${el.dataset.videoToggle}/toggle`, {});
    await refresh(); render(currentView); toast('视频源启停状态已更新');
  }));
  $$('[data-ack]').forEach((el) => el.addEventListener('click', async () => {
    await post('/api/alarms/ack', { id: el.dataset.ack, handler: '调度中心' });
    await refresh(); render(currentView); toast('告警已确认');
  }));
  $$('[data-goto]').forEach((el) => el.addEventListener('click', () => {
    const nav = document.querySelector(`[data-view="${el.dataset.goto}"]`);
    if (nav) nav.click();
  }));
}
const views = {
  dashboard: renderDashboard, twin: renderTwin, scene3d: renderScene3D, slope: renderSlope, auto: renderAuto,
  production: renderProduction, line: renderLine, green: renderGreen, carbon: renderCarbon,
  highend: renderHighend, decisions: renderDecisions,
  equipment: renderEquipment, iot: renderIot, agents: renderAgents, safety: renderSafety, video: renderVideo,
  environment: renderEnvironment, risk: renderRisk, emergency: renderEmergency,
  archive: renderArchive, admin: renderAdmin, compliance: renderCompliance
};
function render(view) {
  destroyVideoPlayers();
  currentView = view;
  views[view]();
  $('#statusLeft').textContent = `当前视图：${$('.nav-item.active')?.textContent.trim() || view} ｜ 仿真周期 ${D.tick}`;
}
$('#nav').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (!btn) return;
  $$('.nav-item').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  render(btn.dataset.view);
});
setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false }); }, 1000);

(async function init() {
  try {
    await refresh();
    render('dashboard');
    $('#clock').textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const es = new EventSource('/api/stream');
    es.addEventListener('telemetry', (e) => {
      const d = JSON.parse(e.data);
      $('#linkStatus').innerHTML = '<i></i> 数据链路正常';
      $('#statusRight').textContent = `SSE 实时推送 · 周期 ${d.tick}`;
      if (currentView === 'dashboard') {
        const k = d.kpi;
        const map = {
          '今日产量': [num(k.dailyOutput, 2), '万吨'], '现场作业人员': [k.onSite, '人'],
          '在线设备': [k.onlineDevices, '台'], '待处置告警': [k.pendingAlarms, '条'],
          '生产线OEE': [k.oee, '%'], '质量合格率': [k.qualityPassRate, '%'],
          '单位能耗': [k.energyIntensity, 'kWh/t'], '绿色评分': [k.greenScore, '/100']
        };
        for (const [label, [v, u]] of Object.entries(map)) {
          const el = document.querySelector(`[data-kpi="${label}"]`);
          if (el) el.innerHTML = `${v}<small>${u}</small>`;
        }
        const list = $('#alertList');
        if (list) list.innerHTML = alertList(d.alarms);
      }
      if (currentView === 'auto') updateAutoGeo(d.hdmap);
    });
    es.addEventListener('model3d', (e) => {
      const m = JSON.parse(e.data);
      if (D?.scene3d?.summary) {
        D.scene3d.summary.revision = m.revision;
        D.scene3d.summary.rev = m.rev;
        D.scene3d.summary.version = m.version;
      }
      if (currentView === 'scene3d') $('#statusRight').textContent = `SSE 实时推送 · 孪生版本 v${m.revision}`;
    });
    es.onerror = () => { $('#linkStatus').innerHTML = '<i style="background:#ff5470;box-shadow:0 0 8px #ff5470"></i> 链路重连中'; };
  } catch (err) {
    $('#view').innerHTML = `<div class="card"><h3>数据装载失败</h3><p>${esc(err.message)}</p></div>`;
  }
})();
