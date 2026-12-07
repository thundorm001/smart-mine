// 视频监控接入源。当前两路均为厂商公开发布、供开发测试的 HLS 流；
// 生产环境只需把 url 替换为矿区摄像头的 HLS/RTSP 网关地址，实体契约保持不变。

export const videoSources = [
  {
    id: 'CAM-Z5-01',
    name: '破碎加工区 · 开放测试视频源',
    location: 'Z5 破碎加工区',
    provider: 'Mux 官方测试流',
    url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    protocol: 'HLS',
    purpose: '视频接入链路验证 / AI识别联调',
    enabled: true,
    status: 'checking',
    httpStatus: null,
    latencyMs: null,
    lastChecked: null,
    error: '',
    note: '公开测试流（Big Buck Bunny），非真实矿山监控画面'
  },
  {
    id: 'CAM-PL-02',
    name: '生产线皮带廊道 · 开放测试视频源',
    location: 'PL-01 生产线 / 皮带廊道',
    provider: 'Unified Streaming 官方测试流',
    url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    protocol: 'HLS',
    purpose: '视频接入链路验证 / 多码率自适应测试',
    enabled: true,
    status: 'checking',
    httpStatus: null,
    latencyMs: null,
    lastChecked: null,
    error: '',
    note: '公开测试流（Tears of Steel），非真实矿山监控画面'
  }
];

export async function checkVideoSource(id) {
  const src = videoSources.find((s) => s.id === id);
  if (!src) return null;
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(src.url, { signal: controller.signal, headers: { 'User-Agent': 'SmartMine-VideoProbe/1.0' } });
    const text = await res.text();
    const ok = res.ok && text.trimStart().startsWith('#EXTM3U');
    src.status = ok ? 'online' : 'offline';
    src.httpStatus = res.status;
    src.error = ok ? '' : `HTTP ${res.status} 或播放列表格式错误`;
  } catch (err) {
    src.status = 'offline';
    src.httpStatus = null;
    src.error = err.name === 'AbortError' ? '探测超时' : err.message;
  } finally {
    clearTimeout(timer);
    src.latencyMs = Date.now() - start;
    src.lastChecked = Date.now();
  }
  return src;
}

export async function checkAllVideoSources() {
  return Promise.all(videoSources.map((s) => checkVideoSource(s.id)));
}

export function videoSummary() {
  const online = videoSources.filter((s) => s.enabled && s.status === 'online').length;
  const checked = videoSources.filter((s) => s.lastChecked).length;
  const avgLatency = checked
    ? Math.round(videoSources.reduce((a, s) => a + (s.latencyMs || 0), 0) / checked)
    : null;
  return {
    total: videoSources.length,
    enabled: videoSources.filter((s) => s.enabled).length,
    online,
    offline: videoSources.filter((s) => s.enabled && s.status === 'offline').length,
    avgLatencyMs: avgLatency,
    protocol: 'HLS',
    lastChecked: videoSources.reduce((max, s) => Math.max(max, s.lastChecked || 0), 0) || null
  };
}
