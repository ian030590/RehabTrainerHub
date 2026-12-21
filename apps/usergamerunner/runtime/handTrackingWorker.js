export function HandednessCodes(detection) {
  return (detection.handedness ?? detection.handednesses ?? []).map(categories =>
    ['left', 'right'].indexOf(categories[0]?.categoryName?.toLowerCase()));
}

export function InstallHandTrackingWorker(scope, createDetector) {
  let assetBase;
  let hand;
  let delegate;
  let detector;
  let firstDetection = true;
  let lastTimestamp = -Infinity;

  const open = async next => {
    detector = await createDetector(assetBase, hand, next);
    delegate = next;
  };
  scope.onmessage = async ({ data }) => {
    try {
      if (data.type === 'init') {
        ({ assetBase, hand } = data);
        if (data.delegate === 'GPU') await open('GPU').catch(() => open('CPU'));
        else await open('CPU');
        scope.postMessage({ type: 'ready', delegate, renderer: detector.renderer });
        return;
      }
      if (data.type !== 'detect') return;
      const timestamp = Math.max(data.timestamp, lastTimestamp + 1);
      lastTimestamp = timestamp;
      let detection;
      let status;
      try {
        detection = detector.landmarker.detectForVideo(data.frame, timestamp);
      } catch (error) {
        if (!firstDetection || delegate !== 'GPU') throw error;
        // A failed GPU graph may also fail teardown.
        try { detector.landmarker.close(); } catch {}
        detector = null;
        await open('CPU');
        status = { delegate, renderer: detector.renderer };
        detection = detector.landmarker.detectForVideo(data.frame, timestamp);
      }
      firstDetection = false;
      scope.postMessage({ type: 'result', ...status, detection: {
        landmarks: detection.landmarks.map(points => points.map(({ x, y, z }) => ({ x, y, z }))),
        handedness: HandednessCodes(detection),
      } });
    } catch {
      try { detector?.landmarker.close(); }
      finally { scope.postMessage({ type: 'error' }); }
    } finally { data.frame?.close(); }
  };
}
