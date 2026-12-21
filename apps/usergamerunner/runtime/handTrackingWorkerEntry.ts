import { CreateHandLandmarker } from './handLandmarker';
import { InstallHandTrackingWorker } from './handTrackingWorker.js';

InstallHandTrackingWorker(self, async (assetBase: string, hand: string, delegate: 'GPU' | 'CPU') => {
  if (delegate === 'CPU') return { landmarker: await CreateHandLandmarker(assetBase, hand, delegate), renderer: null };
  const canvas = new OffscreenCanvas(1, 1);
  const landmarker = await CreateHandLandmarker(assetBase, hand, delegate, canvas);
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  if (!gl) {
    landmarker.close();
    throw new Error('Worker WebGL unavailable');
  }
  let renderer = null;
  try {
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = gl.getParameter(extension?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  } catch {}
  return { landmarker, renderer };
});
