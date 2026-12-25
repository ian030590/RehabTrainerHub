import { version } from '../package.json';
import { DisposeAudioFeedback } from './soundManager';
const gameId = 'oculomotor-training';
const schema = 'trainerhub.game/v1';
let port: MessagePort | null = null;
let nonce = '';
let sequence = 0;
let inputSequence = -1;
let language: 'zh' | 'en' | null = null;
let standalone = true;
let savedSettings: Record<string, unknown> | null = null;

let handleEscape: (() => void) | null = null;
let lastAcceptedEscape = -Infinity;
let resultSaveState: 'saving' | 'saved' | 'error' | null = null;
type EscapeActions = { pause: () => void; confirmExit: () => void; focusRetry: () => void; exit: () => void };
let exitAfterSave: EscapeActions | null = null;

// A browser may leave fullscreen without delivering a keydown for the same press.
export function GuardFullscreenPause() { lastAcceptedEscape = performance.now(); }

export function HandleGameEscape() {
  const now = performance.now();
  if (now - lastAcceptedEscape < 500) return;
  lastAcceptedEscape = now;
  if (handleEscape) handleEscape();
  else void ExitGame();
}

export function RegisterGameEscape(getScreen: () => string, actions: EscapeActions) {
  const handle = () => {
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
    if (!event.repeat) HandleGameEscape();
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
    const origin = new URL(document.referrer || 'https://trainerhub.cc').origin;
    if (port || event.source !== window.parent || event.origin !== origin || event.ports.length !== 1
      || message?.schema !== schema || message.type !== 'init' || message.gameId !== gameId || message.version !== version
      || !/^[a-f0-9]{64}$/.test(message.sessionNonce)) return;
    port = event.ports[0]; nonce = message.sessionNonce; standalone = message.mode === 'standalone';
    language = message.language === 'en' ? 'en' : 'zh';
    savedSettings = message.settings && typeof message.settings === 'object' && !Array.isArray(message.settings) ? message.settings : null;
    const supportsEscape = message.escapeCommand === true;
    let lastEscapeId = 0;
    window.dispatchEvent(new CustomEvent('game:language', { detail: language }));
    window.dispatchEvent(new CustomEvent('game:theme', { detail: message.theme }));
    port.onmessage = ({ data }) => {
      if (data?.sessionNonce !== nonce) return;
      if (data.schema === schema) {
        if (data.type === 'escape' && supportsEscape && Object.keys(data).length === 4
          && Number.isSafeInteger(data.requestId) && data.requestId > lastEscapeId) {
          lastEscapeId = data.requestId;
          SendGameEvent('escape-ack', { requestId: lastEscapeId });
          HandleGameEscape();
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
        return;
      }
      if (data.schema !== 'trainerhub.input/v1' || !Number.isSafeInteger(data.sequence) || data.sequence <= inputSequence) return;
      const payload = data.payload;
      if (data.type === 'frame') {
        if (!payload || Object.keys(payload).length !== 4 || typeof payload.faceDetected !== 'boolean'
          || !Number.isFinite(payload.timestamp) || payload.timestamp < 0
          || !['x', 'y'].every(key => payload[key] === null || (Number.isFinite(payload[key]) && Math.abs(payload[key]) <= 10))) return;
      } else if (data.type === 'ready') { if (!payload || Object.keys(payload).length) return; }
      else if (data.type === 'error') { if (!payload || Object.keys(payload).length !== 1 || !['permission', 'initialization', 'disconnected'].includes(payload.reason)) return; }
      else return;
      inputSequence = data.sequence;
      window.dispatchEvent(new CustomEvent('game:input', { detail: { type: data.type, payload } }));
    };
    port.onmessageerror = () => window.dispatchEvent(new CustomEvent('game:input', { detail: { type: 'error', payload: { reason: 'disconnected' } } }));
    port.start(); SendGameEvent('ready', supportsEscape ? { escapeCommand: true } : {});
    if (savedSettings) window.dispatchEvent(new Event('game:settings'));
    window.removeEventListener('message', initialize);
  };
  window.addEventListener('message', initialize);
}
export function SendGameEvent(type: string, payload: unknown = {}) {
  port?.postMessage({ schema, gameId, version, sessionNonce: nonce, sequence: sequence++, type, payload });
}
export function SendGameResult(payload: { config: object; score: object }) {
  exitAfterSave = null;
  resultSaveState = IsHubGame() ? 'saving' : null;
  SendGameEvent('result', payload);
}
export function RetryGameSave() {
  if (resultSaveState !== 'error') return;
  resultSaveState = 'saving';
  window.dispatchEvent(new CustomEvent('game:saved', { detail: 'saving' }));
  SendGameEvent('retry');
}
export function IsHubGame() { return port !== null && !standalone; }
export function GetGameLanguage() { return language; }
export async function ExitGame() {
  DisposeAudioFeedback();
  SendGameEvent('input-stop');
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
  if (port) SendGameEvent('exit'); else window.dispatchEvent(new Event('game:configure'));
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
