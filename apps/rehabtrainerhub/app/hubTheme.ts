// This runs before the stylesheet paints and before React hydrates the header.
export const themeScript = `(() => {
  const key = 'rehabtrainerhub.theme';
  const media = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  function apply(choice) {
    const preference = choice === 'light' || choice === 'dark' ? choice : 'system';
    const theme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    root.dataset.theme = theme;
    root.dataset.themePreference = preference;
    const meta = document.getElementById('hub-theme-color');
    if (meta) meta.content = theme === 'dark' ? '#2a241e' : '#f5eee2';
    window.dispatchEvent(new Event('hub-theme-applied'));
  }
  function restore() {
    let saved;
    try { saved = localStorage.getItem(key); } catch {}
    apply(saved);
  }
  restore();
  media.addEventListener('change', () => apply(root.dataset.themePreference));
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) restore();
  });
  window.addEventListener('hub-theme-change', event => {
    apply(event.detail);
    try { localStorage.setItem(key, root.dataset.themePreference); } catch {}
  });
})();`;
