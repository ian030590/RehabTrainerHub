import { HandednessCodes } from './handTrackingWorker.js';

export function CreateHandTrackingController(environment) {
  let generation = 0;
  let stream = null;
  let video = null;
  let landmarker = null;
  let stopWorker = null;
  let frame = null;
  let diagnostics = null;
  const Stop = () => {
    generation++;
    if (frame !== null) environment.cancelFrame(frame);
    frame = null;
    stopWorker?.();
    stopWorker = null;
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    if (video) { video.pause(); video.srcObject = null; video.remove?.(); }
    video = null;
    landmarker?.close();
    landmarker = null;
    diagnostics = null;
  };
  const Start = async (onFrame, onError, hand = 'any') => {
    Stop();
    const selected = generation;
    const fail = reason => {
      if (generation !== selected) return;
      Stop();
      onError(reason);
    };
    try {
      if (!environment.getUserMedia) { fail('unsupported'); return false; }
      const acquired = await environment.getUserMedia({ audio: false,
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } } });
      if (generation !== selected) { acquired.getTracks().forEach(track => track.stop()); return false; }
      stream = acquired;
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error('Camera track unavailable');
      track.addEventListener('ended', () => fail('disconnected'), { once: true });
      video = environment.createVideo();
      video.srcObject = stream;
      await video.play();
      if (generation !== selected) return false;

      const deliver = (timestamp, landmarks, handedness) => {
        const index = hand === 'any' ? 0 : handedness.indexOf(hand === 'left' ? 0 : 1);
        const points = landmarks[index] ?? [];
        if (points.length !== 0 && (points.length !== 21 || points.some(point =>
          ![point.x, point.y, point.z].every(value => Number.isFinite(value) && Math.abs(value) <= 10)))) {
          throw new Error('Invalid hand landmarks');
        }
        onFrame({ timestamp, landmarks: points.map(({ x, y, z }) => ({ x, y, z })) });
      };
      let worker;
      let capturedAt = null;
      let workerHasResult = false;
      let switchingToMain;
      let previousTime = -1;
      let previousDetection = -Infinity;
      const startMain = async () => {
        stopWorker?.();
        stopWorker = null;
        worker = null;
        capturedAt = null;
        diagnostics = null;
        if (frame !== null) environment.cancelFrame(frame);
        frame = null;
        try {
          const detector = await environment.createLandmarker(hand);
          if (generation !== selected) { detector.close(); return false; }
          landmarker = detector;
          diagnostics = { execution: 'main', delegate: 'CPU', renderer: null };
          frame = environment.requestFrame(process);
          return true;
        } catch { fail('initialization'); return false; }
      };
      const workerFailed = () => {
        if (generation !== selected || !worker) return;
        if (workerHasResult) fail('initialization');
        else switchingToMain = startMain();
      };
      const process = async timestamp => {
        if (generation !== selected) return;
        frame = environment.requestFrame(process);
        if (capturedAt !== null || video.readyState < 2 || video.currentTime === previousTime || timestamp - previousDetection < 66) return;
        previousTime = video.currentTime;
        previousDetection = timestamp;
        const activeWorker = worker;
        try {
          if (activeWorker) {
            capturedAt = timestamp;
            const bitmap = await environment.captureFrame(video);
            try {
              if (generation === selected && worker === activeWorker) {
                activeWorker.postMessage({ type: 'detect', timestamp, frame: bitmap }, [bitmap]);
              }
            } finally { bitmap.close(); }
          } else {
            const detection = landmarker.detectForVideo(video, timestamp);
            deliver(timestamp, detection.landmarks, HandednessCodes(detection));
          }
        } catch {
          if (activeWorker) workerFailed();
          else fail('initialization');
        }
      };
      try { worker = environment.createWorker?.(); }
      catch { worker = null; }
      if (worker) {
        const delegate = environment.preferredDelegate === 'GPU' ? 'GPU' : 'CPU';
        const session = ConnectHandWorker(worker, { type: 'init', hand, delegate, assetBase: environment.assetBase }, {
          status: ({ delegate, renderer }) => { diagnostics = { execution: 'worker', delegate, renderer }; },
          result: detection => {
            if (generation !== selected || !worker) return;
            if (capturedAt === null) throw new Error('Unexpected worker result');
            deliver(capturedAt, detection.landmarks, detection.handedness);
            workerHasResult = true;
            capturedAt = null;
          },
          error: workerFailed,
        });
        stopWorker = session.Stop;
        const ready = await session.ready;
        if (generation !== selected) return false;
        if (ready && worker) {
          frame = environment.requestFrame(process);
          return true;
        }
      }
      return switchingToMain ?? startMain();
    } catch (error) {
      fail(['NotAllowedError', 'SecurityError'].includes(error?.name) ? 'permission' : 'initialization');
      return false;
    }
  };
  return { Start, Stop, GetDiagnostics: () => diagnostics };
}

function ConnectHandWorker(worker, init, callbacks) {
  let initialized = false;
  let finish;
  const ready = new Promise(resolve => { finish = resolve; });
  const fail = () => {
    if (initialized) callbacks.error();
    else finish(false);
  };
  worker.onerror = worker.onmessageerror = fail;
  worker.onmessage = ({ data }) => {
    try {
      if (data.type === 'ready' && !initialized) {
        initialized = true;
        callbacks.status(data);
        finish(true);
      } else if (data.type === 'result' && initialized) {
        if (data.delegate) callbacks.status(data);
        callbacks.result(data.detection);
      } else { fail(); }
    } catch { fail(); }
  };
  try { worker.postMessage(init); }
  catch { fail(); }
  return { ready, Stop() {
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    finish(false);
  } };
}
