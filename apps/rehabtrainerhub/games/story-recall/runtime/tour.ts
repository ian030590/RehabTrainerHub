export interface TourStep { target: string; title: string; text: string; place: string }

export function StartTour(steps: TourStep[], options: {
  onStep?: (index: number) => void;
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
  overlay.setAttribute('aria-labelledby', 'game-tour-title');
  overlay.setAttribute('aria-describedby', 'game-tour-text');
  const previousFocus = document.activeElement;
  const copy = document.createElement('div');
  copy.setAttribute('aria-live', 'polite');
  copy.setAttribute('aria-atomic', 'true');
  const title = document.createElement('h2');
  title.id = 'game-tour-title';
  const text = document.createElement('p');
  text.id = 'game-tour-text';
  const actions = document.createElement('footer');
  actions.className = 'game-tour-actions';
  const next = document.createElement('button');
  const skip = document.createElement('button');
  const back = document.createElement('button');
  const buttons = [next, skip, back];
  for (const button of buttons) {
    button.type = 'button';
    button.className = button === next ? 'btn btn-primary' : 'btn btn-ghost';
  }
  skip.textContent = options.lang === 'en' ? 'Skip tutorial' : '略過教學';
  back.textContent = options.lang === 'en' ? 'Back to settings' : '返回設定';
  const position = (event?: Event) => {
    // Scrolling inside the card must not lay it out again, which would jump back to the top.
    if (event?.type === 'scroll' && event.target === overlay) return;
    const target = document.querySelector<HTMLElement>(steps[index].target);
    const rect = target && !target.hidden ? target.getBoundingClientRect() : undefined;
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
    let panel = overlay.getBoundingClientRect();
    let left = rect ? rect.left + (rect.width - panel.width) / 2 : (window.innerWidth - panel.width) / 2;
    let top = (window.innerHeight - panel.height) / 2;
    if (rect) {
      const above = rect.top - 20 - panel.height;
      const below = rect.bottom + 20;
      const candidates = steps[index].place === 'bottom' ? [below, above] : [above, below];
      const vertical = candidates.find(value => value >= 8 && value + panel.height <= window.innerHeight - 8);
      const spaceBelow = window.innerHeight - rect.bottom - 28;
      const spaceAbove = rect.top - 28;
      if (vertical !== undefined) top = vertical;
      else if (Math.max(spaceAbove, spaceBelow) >= 160) {
        // A long explanation scrolls inside the larger free area so the target stays visible.
        overlay.style.maxHeight = `${Math.max(spaceAbove, spaceBelow)}px`;
        panel = overlay.getBoundingClientRect();
        top = spaceBelow >= spaceAbove ? rect.bottom + 20 : rect.top - 20 - panel.height;
      } else {
        const rightSpace = window.innerWidth - rect.right - 28;
        const leftSpace = rect.left - 28;
        const available = Math.max(rightSpace, leftSpace);
        if (available >= 220) {
          overlay.style.width = `${Math.min(panel.width, available)}px`;
          panel = overlay.getBoundingClientRect();
          left = rightSpace >= leftSpace ? rect.right + 20 : rect.left - 20 - panel.width;
          top = rect.top + (rect.height - panel.height) / 2;
        }
      }
    }
    overlay.style.left = `${Math.max(8, Math.min(window.innerWidth - panel.width - 8, left))}px`;
    overlay.style.top = `${Math.max(8, Math.min(window.innerHeight - panel.height - 8, top))}px`;
  };
  const render = () => {
    options.onStep?.(index);
    title.textContent = steps[index].title;
    text.textContent = steps[index].text;
    next.textContent = index === steps.length - 1 ? (options.lang === 'en' ? 'Done' : '完成') : (options.lang === 'en' ? 'Next' : '下一步');
    overlay.scrollTop = 0;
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
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(current + (event.shiftKey ? 2 : 1)) % buttons.length].focus();
    }
  };
  copy.append(title, text);
  actions.append(...buttons);
  overlay.append(copy, actions);
  document.body.append(blocker, spotlight, overlay);
  window.addEventListener('resize', position);
  window.addEventListener('game:tutorial-layout', position);
  window.addEventListener('scroll', position, true);
  render();
  next.focus();
  return dispose;
}
