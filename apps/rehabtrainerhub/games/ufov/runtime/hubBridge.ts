import { version } from '../package.json';
import { DisposeAudioFeedback } from './soundManager';
const gameId = 'ufov';
const schema = 'trainerhub.game/v1';
let port: MessagePort | null = null;
let nonce = '';
let sequence = 0;
let resultPayload: unknown = null;
let resultFiles: { fileName: string; text: string }[] = [];
let standalone = false;
let savedSettings: Record<string, unknown> | null = null;
let gameLanguage: 'zh' | 'en' | null = null;

let handleEscape: (() => void) | null = null;
const escapeGuardMs = 500;
let lastAcceptedEscape = -Infinity;
let escapeKeyDown = false;
let recoverEscapeOnRelease = false;
let resultSaveState: 'saving' | 'saved' | 'error' | null = null;
type EscapeActions = { pause: () => void; confirmExit: () => void; focusRetry: () => void; exit: () => void };
let exitAfterSave: EscapeActions | null = null;

// A fullscreen interruption can pause play before the browser delivers an Escape keydown.
export function GuardFullscreenPause() { lastAcceptedEscape = performance.now(); }

// On an inactive screen, distinguish a swallowed Escape keydown from an unrelated fullscreen change.
export function RecoverFullscreenEscapeOnRelease() {
  recoverEscapeOnRelease = !escapeKeyDown && performance.now() - lastAcceptedEscape >= escapeGuardMs;
}

export function HandleGameEscape() { handleEscape?.(); }

export function RegisterGameEscape(getScreen: () => string, actions: EscapeActions) {
  const handle = () => {
    const now = performance.now();
    if (now - lastAcceptedEscape < escapeGuardMs) return;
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
    if (event.repeat) return;
    escapeKeyDown = true;
    recoverEscapeOnRelease = false;
    handle();
  };
  const keyup = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    escapeKeyDown = false;
    if (!recoverEscapeOnRelease) return;
    recoverEscapeOnRelease = false;
    handle();
  };
  const blur = () => {
    escapeKeyDown = false;
    recoverEscapeOnRelease = false;
  };
  handleEscape = handle;
  window.addEventListener('keydown', keydown, true);
  window.addEventListener('keyup', keyup, true);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', keydown, true);
    window.removeEventListener('keyup', keyup, true);
    window.removeEventListener('blur', blur);
    if (handleEscape === handle) { handleEscape = null; exitAfterSave = null; }
  };
}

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
    const supportsEscape = message.escapeCommand === true;
    let lastEscapeId = 0;
    standalone = message.mode === 'standalone';
    savedSettings = message.settings && typeof message.settings === 'object' && !Array.isArray(message.settings) ? message.settings : null;
    gameLanguage = message.language === 'en' ? 'en' : 'zh';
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
    if (resultPayload) SendResult();
    window.removeEventListener('message', initialize);
  };
  window.addEventListener('message', initialize);
}

export function SendGameEvent(type: string, payload: unknown = {}) {
  port?.postMessage({ schema, gameId, version, sessionNonce: nonce, sequence: sequence++, type, payload });
}
// Result files go to the container first, so they are in place by the time it shows the results page.
function SendResult() {
  for (const file of resultFiles) SendGameEvent('result-file', file);
  SendGameEvent('result', resultPayload);
}
export function SendGameResult(config: Record<string, string | number | boolean>, summary: Record<string, number | null>, rounds: Record<string, number | null>[],
  files: { fileName: string; text: string }[] = []) {
  exitAfterSave = null;
  resultSaveState = IsHubGame() ? 'saving' : null;
  resultPayload = { config, score: { schema: 'rehab-trainer.game-score/v1', gameId, summary, rounds } };
  resultFiles = files;
  if (port) SendResult();
}
// The sandboxed game cannot download; it asks the container to save a file it already holds.
export function CanDownloadResultFiles() { return port !== null; }
export function RequestResultDownload(fileName: string) { SendGameEvent('result-file-download', { fileName }); }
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
  const deliver = () => { if (savedSettings) listener(savedSettings); };
  deliver();
  window.addEventListener('game:settings', deliver);
  return () => window.removeEventListener('game:settings', deliver);
}
// The container keeps confirmed settings on this device; the sandboxed game cannot use storage itself.
export function SaveGameSettings(settings: object) { SendGameEvent('settings', { ...settings }); }
