import { PlaceTourPanel } from './tourPlacement';

export interface TourStep { target: string; title: string; text: string; place: string }

// The game owns this spotlight implementation; it never imports another game.
export function StartTour(steps: TourStep[], options: {
  lang: string; onEvent: (name: string) => void; onBack: () => void;
}) {
  let index = 0;
  let disposed = false;
  const blocker = document.createElement('div');
  blocker.className = 'game-tour-blocker';
  blocker.setAttribute('aria-hidden', 'true');
  const spotlight = document.createElement('div');
  spotlight.className = 'game-tour-spotlight';
  spotlight.setAttribute('aria-hidden', 'true');
  const overlay = document.createElement('section');
  overlay.className = 'game-tour';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'reading-training-tour-title');
  const previousFocus = document.activeElement;
  const title = document.createElement('h2');
  title.id = 'reading-training-tour-title';
  const text = document.createElement('p');
  const next = document.createElement('button');
  const skip = document.createElement('button');
  const back = document.createElement('button');
  for (const button of [next, skip, back]) button.type = 'button';
  skip.textContent = options.lang === 'en' ? 'Skip tutorial' : '略過教學';
  back.textContent = options.lang === 'en' ? 'Back to settings' : '返回設定';
  const position = (event?: Event) => {
    // Scrolling inside the card must not lay it out again, which would jump back to the top.
    if (event?.type === 'scroll' && event.target === overlay) return;
    const rect = document.querySelector(steps[index].target)?.getBoundingClientRect();
    spotlight.hidden = !rect;
    if (rect) {
      const left = Math.max(0, rect.left - 8);
      const top = Math.max(0, rect.top - 8);
      Object.assign(spotlight.style, {
        left: `${left}px`, top: `${top}px`,
        width: `${Math.max(0, Math.min(window.innerWidth, rect.right + 8) - left)}px`,
        height: `${Math.max(0, Math.min(window.innerHeight, rect.bottom + 8) - top)}px`,
      });
    }
    overlay.style.width = '';
    overlay.style.maxHeight = '';
    const panel = overlay.getBoundingClientRect();
    const placement = PlaceTourPanel({ width: window.innerWidth, height: window.innerHeight }, rect ?? null, panel, steps[index].place);
    overlay.style.width = placement.width < panel.width ? `${placement.width}px` : '';
    overlay.style.maxHeight = placement.width < panel.width || placement.height < panel.height ? `${placement.maxHeight}px` : '';
    overlay.style.left = `${placement.left}px`;
    overlay.style.top = `${placement.top}px`;
  };
  const render = () => {
    title.textContent = steps[index].title;
    text.textContent = steps[index].text;
    next.textContent = index === steps.length - 1 ? (options.lang === 'en' ? 'Done' : '完成') : (options.lang === 'en' ? 'Next' : '下一步');
    position();
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('resize', position);
    window.removeEventListener('game:tutorial-layout', position);
    window.removeEventListener('scroll', position, true);
    blocker.remove();
    overlay.remove();
    spotlight.remove();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
  };
  const finish = (event: string) => { dispose(); options.onEvent(event); };
  next.onclick = () => { if (index === steps.length - 1) finish('tour_done'); else { index++; render(); } };
  skip.onclick = () => finish('tour_skip');
  back.onclick = () => { dispose(); options.onBack(); };
  overlay.onkeydown = event => {
    if (event.key === 'Tab') {
      event.preventDefault();
      const buttons = [next, skip, back];
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(current + (event.shiftKey ? 2 : 1)) % buttons.length].focus();
    }
  };
  overlay.append(title, text, next, skip, back);
  document.body.append(blocker, spotlight, overlay);
  window.addEventListener('resize', position);
  window.addEventListener('game:tutorial-layout', position);
  window.addEventListener('scroll', position, true);
  render();
  next.focus();
  return dispose;
}
