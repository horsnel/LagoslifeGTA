export interface WebGLSupportInfo {
  supported: boolean;
  isSoftwareGl: boolean;
  reason?: string;
}

let cachedSupport: WebGLSupportInfo | null = null;

/**
 * Probes WebGL2 support at most once per page load so simultaneous mounts
 * (e.g. CityEngine + AvatarPreview) never burn extra throwaway GPU contexts.
 */
export function detectWebGLSupport(): WebGLSupportInfo {
  if (cachedSupport) return cachedSupport;

  if (typeof document === 'undefined') {
    cachedSupport = { supported: false, isSoftwareGl: true, reason: 'No DOM available' };
    return cachedSupport;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (!gl) {
      cachedSupport = {
        supported: false,
        isSoftwareGl: true,
        reason: 'WebGL2 is disabled or unavailable in this browser.',
      };
      return cachedSupport;
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSupport = { supported: true, isSoftwareGl };
    return cachedSupport;
  } catch (err) {
    cachedSupport = {
      supported: false,
      isSoftwareGl: true,
      reason: err instanceof Error ? err.message : 'Unable to initialize WebGL2.',
    };
    return cachedSupport;
  }
}
