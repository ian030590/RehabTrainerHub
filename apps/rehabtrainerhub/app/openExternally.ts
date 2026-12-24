// LINE opens an address carrying this parameter in the phone's own browser.
// https://developers.line.biz/en/docs/line-login/using-line-url-scheme/
const parameter = 'openExternalBrowser';

export function ExternalBrowserUrl(address: string) {
  const url = new URL(address);
  url.searchParams.set(parameter, '1');
  return url.href;
}

/** The parameter has done its work once the page is open, so it leaves the address bar. */
export function DropExternalBrowserParameter() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(parameter)) return;
  url.searchParams.delete(parameter);
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}
