import { version } from '../package.json';
import { DisposeAudioFeedback } from './soundManager';
const gameId = 'line-orientation';
const schema = 'trainerhub.game/v1';
let port: MessagePort | null = null;
let nonce = '';
let sequence = 0;
let resultSent = false;
let standalone = false;
let savedSettings: Record<string, unknown> | null = null;
let gameLanguage: 'zh' | 'en' | null = null;

let handleEscape: (() => void) | null = null;
let lastAcceptedEscape = -Infinity;
let resultSaveState: 'saving' | 'saved' | 'error' | null = null;
type EscapeActions = { pause: () => void; confirmExit: () => void; focusRetry: () => void; exit: () => void };
let exitAfterSave: EscapeActions | null = null;

// Browsers can consume the first Escape to leave fullscreen without delivering a keydown.
export function GuardFullscreenPause() { lastAcceptedEscape = performance.now(); }

export function RegisterGameEscape(getScreen: () => string, actions: EscapeActions) {
  const handle = () => {
    const now = performance.now();
    if (now - lastAcceptedEscape < 500) return;
    lastAcceptedEscape = now;
    const screen = getScreen();
    if (screen === 'playing') actions.pause();
    else if (screen === 'paused') actions.confirmExit();
    else if (screen === 'results' && resultSaveState === 'saving') exitAfterSave = actions;
    else if (screen === 'results' && resultSaveState === 'error') actions.focusRetry();
    else actions.exit();
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) handle();
  };
  handleEscape = handle;
  window.addEventListener('keydown', keydown, true);
  return () => {
    window.removeEventListener('keydown', keydown, true);
    if (handleEscape === handle) { handleEscape = null; exitAfterSave = null; }
  };
}

export function InstallHubBridge() {
  if (window.parent === window) return;
  const initialize = (event: MessageEvent) => {
    const message = event.data;
    if (!document.referrer) return;
    const parentOrigin = new URL(document.referrer).origin;
    if (port || event.source !== window.parent || event.origin !== parentOrigin
      || message?.schema !== schema || message.type !== 'init' || message.gameId !== gameId
      || message.version !== version || typeof message.sessionNonce !== 'string' || !/^[a-f0-9]{64}$/.test(message.sessionNonce)
      || event.ports.length !== 1) return;
    nonce = message.sessionNonce;
    port = event.ports[0];
    standalone = message.mode === 'standalone';
    savedSettings = message.settings && typeof message.settings === 'object' && !Array.isArray(message.settings) ? message.settings : null;
    gameLanguage = message.language === 'en' ? 'en' : 'zh';
    const supportsEscape = message.escapeCommand === true;
    let lastEscapeId = 0;
    window.dispatchEvent(new CustomEvent('game:language', { detail: gameLanguage }));
    window.dispatchEvent(new CustomEvent('game:theme', { detail: message.theme }));
    port.onmessage = ({ data }) => {
      if (data?.schema !== schema || data.sessionNonce !== nonce) return;
      if (data.type === 'escape' && supportsEscape && Object.keys(data).length === 4
        && Number.isSafeInteger(data.requestId) && data.requestId > lastEscapeId) {
        lastEscapeId = data.requestId;
        SendGameEvent('escape-ack', { requestId: lastEscapeId });
        if (handleEscape) handleEscape();
        else void ExitGame();
        return;
      }
      if (data.type === 'saved' && resultSent && ['saving', 'saved', 'error'].includes(data.state) && !standalone) {
        resultSaveState = data.state;
        window.dispatchEvent(new CustomEvent('game:saved', { detail: data.state }));
        if (resultSaveState !== 'saving') {
          const pending = exitAfterSave;
          exitAfterSave = null;
          if (resultSaveState === 'saved') pending?.exit();
          else pending?.focusRetry();
        }
      }
      if (data.type === 'configure' && standalone) {
        resultSent = false;
        resultSaveState = null;
        exitAfterSave = null;
        window.dispatchEvent(new Event('game:configure'));
      }
    };
    const disconnect = () => {
      if (!port) return;
      const disconnected = port;
      port = null;
      disconnected?.close();
      window.dispatchEvent(new Event('game:disconnect'));
    };
    port.onmessageerror = disconnect;
    port.addEventListener('close', disconnect, { once: true });
    port.start();
    SendGameEvent('ready', supportsEscape ? { escapeCommand: true } : {});
    window.dispatchEvent(new Event('game:settings'));
    window.removeEventListener('message', initialize);
  };
  window.addEventListener('message', initialize);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    window.removeEventListener('message', initialize);
    port?.close();
    port = null;
  });
}

export function SendGameEvent(type: string, payload: unknown = {}) {
  port?.postMessage({ schema, gameId, version, sessionNonce: nonce, sequence: sequence++, type, payload });
}
export function SendGameResult(config: Record<string, string | number | boolean>, summary: Record<string, number | null>, rounds: Record<string, number | null>[]) {
  if (!port || resultSent) return;
  exitAfterSave = null;
  resultSaveState = IsHubGame() ? 'saving' : null;
  resultSent = true;
  SendGameEvent('result', { config, score: { schema: 'rehab-trainer.game-score/v1', gameId, summary, rounds } });
}
export function RetryGameSave() {
  if (resultSaveState !== 'error') return;
  resultSaveState = 'saving';
  window.dispatchEvent(new CustomEvent('game:saved', { detail: 'saving' }));
  SendGameEvent('retry');
}
export function IsHubGame() { return port !== null && !standalone; }
export function GetGameLanguage() { return gameLanguage; }
export async function ExitGame() {
  DisposeAudioFeedback();
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
  if (port) SendGameEvent('exit'); else window.dispatchEvent(new Event('game:configure'));
}

// Delivers the device's last confirmed settings from the container, now or when they arrive.
export function OnSavedSettings(listener: (settings: Record<string, unknown>) => void) {
  const deliver = () => { if (port) listener(savedSettings ?? {}); };
  deliver();
  window.addEventListener('game:settings', deliver);
  return () => window.removeEventListener('game:settings', deliver);
}
// The container keeps confirmed settings on this device; the sandboxed game cannot use storage itself.
export function SaveGameSettings(settings: object) { SendGameEvent('settings', { ...settings }); }
