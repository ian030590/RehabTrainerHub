// The Hub sends its own light or dark choice. Opened on its own, the game follows the device.
export function InstallPanelTheme() {
  const device = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let hubChose = false;
  const followDevice = () => { if (!hubChose) root.dataset.theme = device.matches ? 'dark' : 'light'; };
  followDevice();
  device.addEventListener('change', followDevice);
  window.addEventListener('game:theme', event => {
    const theme: unknown = (event as CustomEvent).detail;
    if (theme !== 'light' && theme !== 'dark') return;
    hubChose = true;
    root.dataset.theme = theme;
  });
}
