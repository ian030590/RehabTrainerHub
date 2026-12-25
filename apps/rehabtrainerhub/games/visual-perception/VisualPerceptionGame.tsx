import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { adaptiveDefaults, defaultSettings, SettingErrors, stimulusTypes, ValidateSettings, type Settings } from './settings';
import { BuildGameScore, type Row } from './score';
import { ExitGame, GuardFullscreenPause, HasLauncher, IsHubGame, OnSavedSettings, RegisterGameEscape,
  RetryGameSave, SaveGameSettings, SendGameEvent, SendGameResult } from './runtime/hubBridge';
import { RestoreSettings } from './runtime/settingsMemory';
import { JsPsychExternalLifecycle } from './runtime/jsPsychLifecycle';
import { DisposeAudioFeedback, PlayMidiMusic, PrepareAudioFeedback, StopMidiMusic } from './runtime/soundManager';
import { backgroundMusic, backgroundMusicOptions } from './music';
import { VisualPerceptionTutorial } from './rules/VisualPerceptionTutorial';
import { ExampleScene, TrialScene } from './TrialScene';
import { SymbolsFor } from './trials';
import { SessionSummary } from './SessionSummary';
import { ScoreAnalysis } from './ScoreAnalysis';

type Phase = 'menu' | 'rules' | 'confirm' | 'running' | 'paused' | 'results';
type SaveState = 'saving' | 'saved' | 'error';
type NumericKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];

export function VisualPerceptionGame() {
  const { copy, lang } = useT();
  const en = lang === 'en';
  const [phase, setPhase] = useState<Phase>('menu');
  const [settings, setSettings] = useState(defaultSettings);
  const [result, setResult] = useState<ReturnType<typeof BuildGameScore>>();
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [ready, setReady] = useState(window.parent === window);
  const [fullscreen, setFullscreen] = useState(false);
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [startError, setStartError] = useState(false);
  const active = useRef(false);
  const startingRef = useRef(false);
  const generation = useRef(0);
  const intentionalExit = useRef(false);
  const focusRetry = useRef(false);
  const root = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const restoreStopFocus = useRef(false);
  const stopRef = useRef<HTMLButtonElement>(null);
  const pauseDialog = useRef<HTMLDialogElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const jsPsychDisplay = useRef<HTMLDivElement>(null);
  const jsPsychLifecycleRef = useRef<JsPsychExternalLifecycle>(null);
  const canFullscreen = HasLauncher() && document.fullscreenEnabled;
  const leaveLabel = IsHubGame() ? copy.lobby : copy.entry;
  const errors = SettingErrors(settings);

  const reset = useCallback(() => {
    generation.current++;
    active.current = false;
    startingRef.current = false;
    restoreStopFocus.current = false;
    setStartError(false);
    jsPsychLifecycleRef.current?.abort({ reason: 'reset' });
    DisposeAudioFeedback();
    setPhase('menu');
    setResult(undefined);
  }, []);
  const exit = useCallback(() => {
    reset();
    void ExitGame();
  }, [reset]);
  const backToSettings = useCallback(() => reset(), [reset]);
  const showConfirmation = useCallback(() => setPhase('confirm'), []);

  useEffect(() => {
    const lifecycle = new JsPsychExternalLifecycle(initJsPsych({ display_element: jsPsychDisplay.current! }));
    jsPsychLifecycleRef.current = lifecycle;
    const unsubscribe = OnSavedSettings(saved => {
      setSettings(RestoreSettings(saved, defaultSettings, ValidateSettings) ?? defaultSettings);
      setReady(true);
    });
    const configure = () => {
      reset();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
    const saved = (event: Event) => setSaveState((event as CustomEvent<SaveState>).detail);
    window.addEventListener('game:saved', saved);
    window.addEventListener('game:configure', configure);
    window.addEventListener('pagehide', configure);
    return () => {
      generation.current++;
      active.current = false;
      unsubscribe();
      window.removeEventListener('game:saved', saved);
      window.removeEventListener('game:configure', configure);
      window.removeEventListener('pagehide', configure);
      lifecycle.dispose();
      jsPsychLifecycleRef.current = null;
      DisposeAudioFeedback();
    };
  }, [reset]);

  useEffect(() => {
    if (phase === 'running' && backgroundMusic) void PlayMidiMusic(backgroundMusic, backgroundMusicOptions).catch(() => undefined);
    else StopMidiMusic();
    return StopMidiMusic;
  }, [phase]);

  const pause = useCallback(() => {
    if (!active.current) return;
    setConfirmingExit(false);
    DisposeAudioFeedback();
    setPhase('paused');
  }, []);
  useEffect(() => {
    const changed = () => {
      const full = Boolean(document.fullscreenElement);
      setFullscreen(full);
      if (!full && !intentionalExit.current && active.current) {
        GuardFullscreenPause();
        pause();
      }
      intentionalExit.current = false;
    };
    const hidden = () => { if (document.hidden) pause(); };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [pause]);

  useLayoutEffect(() => {
    if (phase === 'menu') settingsDialog.current?.showModal();
    if (phase === 'paused') {
      pauseDialog.current?.showModal();
      pauseDialog.current?.querySelector<HTMLButtonElement>('#resume')?.focus();
    }
    if (phase === 'results') root.current?.querySelector<HTMLElement>('#results-title')?.focus();
  }, [phase]);
  useLayoutEffect(() => {
    if (phase === 'results' && saveState === 'error' && focusRetry.current) {
      retryRef.current?.focus();
      focusRetry.current = false;
    }
  }, [phase, saveState]);
  useLayoutEffect(() => RegisterGameEscape(() => {
    if (phase === 'running') {
      const scene = root.current?.querySelector<HTMLElement>('[data-stage]');
      return scene?.dataset.stage === 'feedback' ? 'feedback' : 'playing';
    }
    return phase === 'paused' && confirmingExit ? 'confirm-exit' : phase;
  }, {
    pause,
    confirmExit: () => {
      setConfirmingExit(true);
      pauseDialog.current?.querySelector<HTMLButtonElement>('#resume')?.focus();
    },
    exit,
    focusRetry: () => {
      if (retryRef.current) retryRef.current.focus(); else focusRetry.current = true;
    },
  }), [phase, confirmingExit, pause, exit]);

  const onControlsReady = useCallback(() => {
    if (!restoreStopFocus.current || !stopRef.current) return false;
    restoreStopFocus.current = false;
    stopRef.current?.focus();
    return true;
  }, []);
  const confirmSettings = () => {
    if (!formRef.current?.reportValidity() || !ready || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    setPhase('rules');
  };
  async function Start() {
    if (startingRef.current || !ValidateSettings(settings)) return;
    startingRef.current = true;
    setStartError(false);
    if (backgroundMusic) PrepareAudioFeedback();
    const token = ++generation.current;
    try {
      if (settings.fullscreen && canFullscreen) await root.current?.requestFullscreen().catch(() => undefined);
      if (generation.current !== token) {
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
        return;
      }
      await jsPsychLifecycleRef.current?.start({
        moduleId: 'vision:visual-perception',
        onStart: () => {
          if (generation.current !== token) return;
          active.current = true;
          SendGameEvent('active');
          setPhase('running');
          if (document.hidden) pause();
        },
      });
    } catch {
      if (generation.current === token) {
        reset();
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
        setStartError(true);
      }
    } finally {
      if (generation.current === token) {
        startingRef.current = false;
      }
    }
  }
  function ToggleFullscreen() {
    if (!canFullscreen) return;
    if (document.fullscreenElement) {
      intentionalExit.current = true;
      void document.exitFullscreen().catch(() => { intentionalExit.current = false; });
    } else {
      const token = generation.current;
      void root.current?.requestFullscreen().then(() => {
        if ((generation.current !== token || !active.current) && document.fullscreenElement) return document.exitFullscreen();
      }).catch(() => undefined);
    }
  }
  const finish = useCallback((rows: Row[]) => {
    if (!active.current) return;
    active.current = false;
    const completed = BuildGameScore(settings, rows);
    jsPsychLifecycleRef.current?.finish({ ...completed.score.summary });
    DisposeAudioFeedback();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setResult(completed);
    setSaveState('saving');
    setPhase('results');
    SendGameResult(completed.config, completed.score.summary, completed.score.rounds);
  }, [settings]);

  function NumberField(key: NumericKey, label: string, error?: string) {
    const value = settings[key];
    return <div className="number-field">
      <p><label htmlFor={key}>{label}</label></p>
      <input type="number" id={key} name={key} step={key === 'trialCount' ? 1 : 'any'}
        value={Number.isFinite(value) ? value : ''} aria-invalid={Boolean(error)}
        aria-describedby={error ? key + '-error' : undefined} required
        onChange={event => setSettings({ ...settings, [key]: event.target.valueAsNumber })}/>
      {error && <p className="field-error" id={key + '-error'}>{error}</p>}
    </div>;
  }
  const axisName = en ? settings.adaptiveParam : settings.adaptiveParam === 'size' ? '大小' : '距離';
  const axisLabel = (label: string) => label + ' (' + axisName + ', px)';
  const summaryItems = [
    { label: copy.stimulusType, value: copy[settings.stimulusType] },
    { label: copy.fixationDuration, value: String(settings.fixationDuration) },
    { label: copy.targetDuration, value: String(settings.targetDuration) },
    { label: copy.adaptiveParam, value: copy[settings.adaptiveParam] },
    ...(['initialValue','step','minValue','maxValue'] as const).map(key => ({ label: copy[key], value: settings[key] + ' px' })),
    { label: copy.trialCount, value: String(settings.trialCount) },
    { label: copy.fullscreen, value: settings.fullscreen && canFullscreen ? copy.enabled : copy.disabled },
  ];

  return <main id="game" ref={root} className={phase === 'results' ? 'visual-perception-phase-results' : undefined}>
    <div className="jspsych-trial" ref={jsPsychDisplay} aria-hidden="true" />
    {(phase === 'menu' || phase === 'rules' || phase === 'confirm') && <ExampleScene settings={settings}/>}
    {phase === 'menu' && <dialog ref={settingsDialog} className="game-settings-dialog training-panel" aria-labelledby="title">
      <form ref={formRef} className="training-config" onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="title">{copy.title}</h2><p>{copy.intro}</p></header>
        <div className="training-config-body">
          {startError && <p className="field-error" role="alert">{en ? 'Practice could not start. Confirm your settings to try again.' : '未能開始練習，請確認設定後重試。'}</p>}
          <section className="training-setting">
            <h3>{copy.stimulusType}</h3>
            <div className="radio-row" role="radiogroup" aria-label={copy.stimulusType}>{stimulusTypes.map(type => <label key={type}>
              <input type="radio" name="stimulusType" value={type} checked={type === settings.stimulusType}
                onChange={() => setSettings({ ...settings, stimulusType: type })}/>{copy[type]}
            </label>)}</div>
            <div className="field-grid">
              {NumberField('fixationDuration', copy.fixationDuration, errors.fixationDuration ? copy.durationError : undefined)}
              {NumberField('targetDuration', copy.targetDuration, errors.targetDuration ? copy.durationError : undefined)}
            </div>
          </section>
          <section className="training-setting">
            <h3>{copy.adaptiveParam}</h3>
            <div className="radio-row" role="radiogroup" aria-label={copy.adaptiveParam}>{(['size','distance'] as const).map(axis => <label key={axis}>
              <input type="radio" name="adaptiveParam" value={axis} checked={axis === settings.adaptiveParam}
                onChange={() => setSettings({ ...settings, adaptiveParam: axis, ...adaptiveDefaults[axis] })}/>{copy[axis]}
            </label>)}</div>
            <p className="hint">{copy.fixed}</p>
            <div className="field-grid">
              {NumberField('initialValue', axisLabel(copy.initialValue))}
              {NumberField('step', copy.step + ' (px)', errors.step ? copy.stepError : undefined)}
              {NumberField('minValue', axisLabel(copy.minValue))}
              {NumberField('maxValue', axisLabel(copy.maxValue))}
            </div>
            {errors.range && <p role="status" className="field-error">{copy.rangeError}</p>}
            {NumberField('trialCount', copy.trialCount, errors.trialCount ? copy.trialError : undefined)}
            {canFullscreen && <label className="check-label"><input type="checkbox" checked={settings.fullscreen}
              onChange={event => setSettings({ ...settings, fullscreen: event.target.checked })}/>{copy.fullscreenSetting}</label>}
          </section>
        </div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready || !ValidateSettings(settings)}>{copy.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <VisualPerceptionTutorial title={copy.title} ready={phase === 'confirm'}
      summaryItems={summaryItems} onStart={() => void Start()} onBack={backToSettings} onContinue={showConfirmation}/>}
    {(phase === 'running' || phase === 'paused') && <TrialScene settings={settings} paused={phase === 'paused'}
      pauseControl={<button className="field-action pause-practice" id="stop" ref={stopRef} onClick={pause}>{en ? 'Stop' : '停止'}</button>}
      onControlsReady={onControlsReady} canFullscreen={canFullscreen} fullscreen={fullscreen} onFullscreen={ToggleFullscreen} onFinish={finish}/>}
    {phase === 'paused' && <dialog className="training-panel game-interrupt-panel" role="dialog" aria-modal="true" ref={pauseDialog} aria-labelledby="pause-title">
      <div className="training-config">
        <header className="training-config-header"><h2 id="pause-title">{en ? 'Paused' : '已暫停'}</h2></header>
        <div className="training-config-body"><p role="status">{confirmingExit ? copy.confirmExit : copy.interrupted}</p></div>
        <footer className="config-actions">
          <button className="btn btn-ghost" onClick={exit}>{en ? 'End activity' : '結束活動'}</button>
          <button className="btn btn-primary" id="resume" onClick={() => { restoreStopFocus.current = true; setConfirmingExit(false); pauseDialog.current?.close(); setPhase('running'); }}>{en ? 'Continue' : '繼續'}</button>
        </footer>
      </div>
    </dialog>}
    {phase === 'results' && result && <section className="experiment-results" aria-labelledby="results-title">
      <header className="score-header training-config-header"><h2 id="results-title" tabIndex={-1}>{copy.results}</h2></header>
      <div className="training-config-body">
        <section className="score-priority" aria-label={copy.results}>
          <SessionSummary summary={result.score.summary}/>
          <p className="score-complete">{copy.onPage} {result.score.rounds.length} / {settings.trialCount}</p>
        </section>
        <p className="score-save-status" role="status" data-save-state={IsHubGame() ? saveState : 'local'}>{IsHubGame() ? copy[saveState] : copy.local}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button className="btn btn-ghost score-retry-button" ref={retryRef} onClick={RetryGameSave}>{copy.retry}</button>}
          <button className="btn btn-primary score-return-button" disabled={IsHubGame() && saveState === 'saving'} onClick={exit}>{leaveLabel}</button>
        </div>
        <details className="score-details"><summary>{copy.detail}</summary>
          <section className="score-context"><h3>{copy.settings}</h3>
            {summaryItems.map(item => <p key={item.label}><strong>{item.label}：</strong>{item.value}</p>)}
            <p>{copy.displayRatio}</p>
          </section>
          <ScoreAnalysis language={lang} rounds={result.score.rounds}
            symbols={SymbolsFor(settings.stimulusType).map(symbol => copy.symbols[symbol as keyof typeof copy.symbols] ?? symbol)}/>
        </details>
      </div>
    </section>}
  </main>;
}
