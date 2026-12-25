/** An answer given on touch-down can open the next screen under the finger. Without this, lifting the finger also clicks that screen. */
export function KeepTapHere(event: { pointerType: string; currentTarget: EventTarget }) {
  if (event.pointerType !== 'touch') return;
  event.currentTarget.addEventListener('touchend', end => end.preventDefault(), { once: true, passive: false });
}
