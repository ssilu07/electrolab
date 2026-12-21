/**
 * Lightweight device performance tier detection.
 * Used to gracefully scale down GPU-heavy effects (2048px shadows, multi-pass
 * WebGL transmission, 24px CSS backdrop-blur) on budget and mid-range Android
 * devices (e.g. Mali-G72/G52, PowerVR, Adreno 5xx/61x) to prevent frame drops
 * and Unresponsive GPU ANRs.
 */

export type PerfTier = 'low' | 'mid' | 'high';

let cachedTier: PerfTier | null = null;
let cachedLowEnd: boolean | null = null;

function detectWeakGpuTier(): PerfTier | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'low';

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) {
      const loseExt = gl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();
      return null;
    }

    const renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    // Clean up temporary probe context & canvas backing store immediately
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
    canvas.width = 0;
    canvas.height = 0;

    // Very weak / software / legacy GPUs
    if (
      /swiftshader|llvmpipe|software|mali-4|mali-t|mali-g3|mali-g51|powervr|ge8\d{3}|rogue|adreno\s*\(tm\)\s*[234]|adreno\s*[234]\d{2}|video\s*core/i.test(
        renderer
      )
    ) {
      return 'low';
    }

    // Mid-range mobile GPUs (e.g. Samsung Galaxy M30s Mali-G72 MP3, Helio G85 Mali-G52, SD 6xx/71x Adreno 61x)
    if (
      /mali-g52|mali-g57|mali-g68|mali-g71|mali-g72|mali-g76|adreno\s*\(tm\)\s*5|adreno\s*5\d{2}|adreno\s*\(tm\)\s*61|adreno\s*61\d|adreno\s*60\d|immortalis-g715/i.test(
        renderer
      )
    ) {
      return 'mid';
    }

    return null;
  } catch {
    return null;
  }
}

export function getPerfTier(): PerfTier {
  if (cachedTier !== null) return cachedTier;
  if (typeof navigator === 'undefined') {
    cachedTier = 'high';
    return cachedTier;
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined;
  const isAndroid = /Android/i.test(nav.userAgent || '');

  // Budget Android devices (<=3GB RAM, or <=4 CPU cores on Android)
  if ((mem !== undefined && mem <= 3) || (isAndroid && cores !== undefined && cores <= 4)) {
    cachedTier = 'low';
    return cachedTier;
  }

  const gpuTier = detectWeakGpuTier();
  if (gpuTier === 'low') {
    cachedTier = 'low';
    return cachedTier;
  }
  if (gpuTier === 'mid') {
    cachedTier = 'mid';
    return cachedTier;
  }

  // Fallback heuristic: 4GB RAM Android phones are generally mid-tier
  if (isAndroid && mem !== undefined && mem <= 4) {
    cachedTier = 'mid';
    return cachedTier;
  }

  cachedTier = 'high';
  return cachedTier;
}

export function isLowEndDevice(): boolean {
  if (cachedLowEnd !== null) return cachedLowEnd;
  cachedLowEnd = getPerfTier() === 'low';
  return cachedLowEnd;
}

export function applyDevicePerfAttribute(): void {
  if (typeof document === 'undefined') return;
  const tier = getPerfTier();
  if (tier === 'low') {
    document.documentElement.dataset.perf = 'low';
  } else if (tier === 'mid') {
    document.documentElement.dataset.perf = 'mid';
  } else {
    delete document.documentElement.dataset.perf;
  }
}
