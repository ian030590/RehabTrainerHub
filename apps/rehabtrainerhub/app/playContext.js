/** Counts the time a page is visible between Start and Stop. */
export function CreatePlayClock(page, now = () => performance.now()) {
  let total = 0, visibleSince = null, running = false;
  const Update = () => {
    if (visibleSince !== null) total += now() - visibleSince;
    visibleSince = running && page.visibilityState !== 'hidden' ? now() : null;
  };
  return {
    /** Visible milliseconds so far. The clock keeps running. */
    Read() {
      if (!running) return null;
      Update();
      return Math.round(total);
    },
    Start() {
      if (running) return;
      total = 0; running = true;
      Update();
      page.addEventListener('visibilitychange', Update);
    },
    Stop() {
      if (!running) return null;
      running = false;
      Update();
      page.removeEventListener('visibilitychange', Update);
      return Math.round(total);
    },
  };
}

/** Coarse device facts only: no model, browser version or exact screen size. */
export function DescribePlayDevice(view) {
  const Matches = query => view.matchMedia?.(query).matches === true;
  const touch = Matches('(pointer: coarse)');
  const shortSide = Math.min(view.screen?.width ?? Infinity, view.screen?.height ?? Infinity);
  return {
    device_class: !touch ? 'computer' : shortSide < 600 ? 'phone' : 'tablet',
    primary_input: touch ? 'touch' : Matches('(pointer: fine)') ? 'mouse' : 'other',
  };
}
