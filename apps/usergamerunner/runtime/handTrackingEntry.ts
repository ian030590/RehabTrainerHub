import { CreateHandLandmarker } from './handLandmarker';
import { CreateHandTrackingController } from './handTrackingController.js';
import { CreateHandTrackingBroker } from '../../../packages/ui/src/handTrackingBroker.js';

const inputScript = document.currentScript as HTMLScriptElement;
const assetBase = new URL('./', inputScript.src).href;
const scopedWorkerUrl = inputScript.dataset.workerUrl;

function CreateWorker() {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  const script = new URL('worker.js', assetBase);
  if (script.origin === location.origin) return new Worker(scopedWorkerUrl ?? script);
  // A Hub worker needs a local entry point to import the runner's versioned script.
  const bootstrap = new Blob(['importScripts(' + JSON.stringify(script.href) + ');'], { type: 'text/javascript' });
  const url = URL.createObjectURL(bootstrap);
  try { return new Worker(url); }
  finally { URL.revokeObjectURL(url); }
}

type BrokerOptions = Omit<Parameters<typeof CreateHandTrackingBroker>[0], 'createController'>;

export function CreateBroker(options: BrokerOptions) {
  return CreateHandTrackingBroker({ ...options, createController: async () => CreateController() });
}

export function CreateController({ preferredDelegate }: { preferredDelegate?: 'CPU' | 'GPU' } = {}) {
  return CreateHandTrackingController({
    getUserMedia: navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices),
    createVideo: () => {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.hidden = true;
      document.body.append(video);
      return video;
    },
    assetBase, preferredDelegate, createWorker: CreateWorker, captureFrame: (video: HTMLVideoElement) => createImageBitmap(video),
    createLandmarker: (hand: string) => CreateHandLandmarker(assetBase, hand, 'CPU'),
    requestFrame: requestAnimationFrame.bind(window), cancelFrame: cancelAnimationFrame.bind(window),
  });
}
