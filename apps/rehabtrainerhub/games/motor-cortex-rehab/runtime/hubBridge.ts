import { version } from '../package.json';
import { DisposeAudioFeedback } from './soundManager';
import { AcceptHandInput } from './handInput';
const gameId = 'motor-cortex-rehab';
const schema = 'trainerhub.game/v1';
let port: MessagePort | null = null;
let nonce = '';
let sequence = 0;
let language: 'zh' | 'en' | null = null;
let standalone = true;
let resultPayload: unknown = null;
let savedSettings: Record<string, unknown> | null = null;
let cancelStart: (() => void) | null = null;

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

export function GetGameLanguage() { return language; }
export function InstallHubBridge() {
  if (window.parent === window) return;
  const initialize = (event: MessageEvent) => {
    const message = event.data;
    const parentOrigin = new URL(document.referrer || 'https://trainerhub.cc').origin;
    if (port || event.source !== window.parent || event.origin !== parentOrigin
      || message?.schema !== schema || message.type !== 'init' || message.gameId !== gameId
      || message.version !== version || !/^[a-f0-9]{64}$/.test(message.sessionNonce)
      || event.ports.length !== 1) return;
    nonce = message.sessionNonce;
    port = event.ports[0];
    standalone = message.mode === 'standalone';
    savedSettings = message.settings && typeof message.settings === 'object' && !Array.isArray(message.settings) ? message.settings : null;
    language = message.language === 'en' ? 'en' : 'zh';
    const supportsEscape = message.escapeCommand === true;
    let lastEscapeId = 0;
    const inputState = { sessionNonce: nonce, sequence: -1 };
    window.dispatchEvent(new CustomEvent('game:language', { detail: language }));
    window.dispatchEvent(new CustomEvent('game:theme', { detail: message.theme }));
    port.onmessage = ({ data }) => {
      if (AcceptHandInput(data, inputState)) {
        window.dispatchEvent(new CustomEvent('game:input', { detail: data }));
        return;
      }
      if (data?.schema !== schema || data.sessionNonce !== nonce) return;
      if (data.type === 'escape' && supportsEscape && Object.keys(data).length === 4
        && Number.isSafeInteger(data.requestId) && data.requestId > lastEscapeId) {
        lastEscapeId = data.requestId;
        SendGameEvent('escape-ack', { requestId: lastEscapeId });
        if (handleEscape) handleEscape();
        else void ExitGame();
        return;
      }
      if (data.type === 'saved' && ['saving', 'saved', 'error'].includes(data.state) && !standalone) {
        resultSaveState = data.state;
        window.dispatchEvent(new CustomEvent('game:saved', { detail: data.state }));
        if (resultSaveState !== 'saving') {
          const pending = exitAfterSave;
          exitAfterSave = null;
          if (resultSaveState === 'saved') pending?.exit();
          else pending?.focusRetry();
        }
      }
      if (data.type === 'configure' && standalone) window.dispatchEvent(new Event('game:configure'));
    };
    port.start();
    SendGameEvent('ready', supportsEscape ? { escapeCommand: true } : {});
    if (savedSettings) window.dispatchEvent(new Event('game:settings'));
    if (resultPayload) SendGameEvent('result', resultPayload);
    window.removeEventListener('message', initialize);
  };
  window.addEventListener('message', initialize);
}
export function SendGameEvent(type: string, payload: unknown = {}) {
  port?.postMessage({ schema, gameId, version, sessionNonce: nonce, sequence: sequence++, type, payload });
}
export function SendGameResult(config: Record<string, string | number | boolean>, summary: Record<string, number | null>, rounds: Record<string, number | null>[]) {
  exitAfterSave = null;
  resultSaveState = IsHubGame() ? 'saving' : null;
  resultPayload = { config, score: { schema: 'rehab-trainer.game-score/v1', gameId, summary, rounds } };
  SendGameEvent('result', resultPayload);
}
export function RetryGameSave() {
  if (resultSaveState !== 'error') return;
  resultSaveState = 'saving';
  window.dispatchEvent(new CustomEvent('game:saved', { detail: 'saving' }));
  SendGameEvent('retry');
}
export function IsHubGame() { return port !== null && !standalone; }
export async function ExitGame() {
  DisposeAudioFeedback();
  SendGameEvent('input-stop');
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
  if (port) SendGameEvent('exit'); else window.dispatchEvent(new Event('game:configure'));
}
export function StopHandInput() { cancelStart?.(); SendGameEvent('input-stop'); }
export function StartHandInput(hand: 'any' | 'left' | 'right' = 'any'): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!port) { reject(new Error('unsupported')); return; }
    const stop = () => { cancelStart = null; window.clearTimeout(timeout); window.removeEventListener('game:input', receive); };
    const receive = (event: Event) => {
      const message = (event as CustomEvent).detail;
      if (message.type === 'ready') { stop(); resolve(); }
      if (message.type === 'error') { stop(); reject(new Error(message.payload.reason)); }
    };
    const timeout = window.setTimeout(() => { stop(); StopHandInput(); reject(new Error('initialization')); }, 120000);
    cancelStart = () => { stop(); reject(new Error('cancelled')); };
    window.addEventListener('game:input', receive);
    SendGameEvent('input-start', { hand });
  });
}

// Delivers the device's last confirmed settings from the container, now or when they arrive.
export function OnSavedSettings(listener: (settings: Record<string, unknown>) => void) {
  const deliver = () => { if (savedSettings) listener(savedSettings); };
  deliver();
  window.addEventListener('game:settings', deliver);
  return () => window.removeEventListener('game:settings', deliver);
}
// The container keeps confirmed settings on this device; the sandboxed game cannot use storage itself.
export function SaveGameSettings(settings: object) { SendGameEvent('settings', { ...settings }); }
