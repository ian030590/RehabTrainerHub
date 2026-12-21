import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export async function CreateHandLandmarker(assetBase: string, hand: string, delegate: 'GPU' | 'CPU', canvas?: OffscreenCanvas) {
  const vision = await FilesetResolver.forVisionTasks(assetBase + 'wasm');
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: assetBase + 'hand_landmarker.task', delegate },
    ...(canvas && { canvas }), runningMode: 'VIDEO', numHands: hand === 'any' ? 1 : 2,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
}
