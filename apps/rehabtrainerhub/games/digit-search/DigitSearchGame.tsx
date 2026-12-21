import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, options, ranges, ValidateSettings, type Settings } from './settings';
import { AdvanceRound, MakeField, SelectDigit, sizePixels, type Field, type Progress } from './search';
import { DigitGlyph } from './DigitGlyph';
import { BuildGameScore, type Row } from './score';
import { ScoreAnalysis } from './ScoreAnalysis';
import { SessionSummary } from './SessionSummary';
import { DigitSearchTutorial } from './rules/DigitSearchTutorial';
import { ExitGame, GuardFullscreenPause, IsHubGame, OnSavedSettings, RegisterGameEscape, RetryGameSave,
  SaveGameSettings, SendGameEvent, SendGameResult } from './runtime/hubBridge';
import { JsPsychExternalLifecycle } from './runtime/jsPsychLifecycle';
import { RestoreSettings } from './runtime/settingsMemory';
import { DisposeAudioFeedback, PlayMidiMusic, PrepareAudioFeedback, SetSoundEnabled, StopMidiMusic } from './runtime/soundManager';
import { backgroundMusic, backgroundMusicOptions } from './music';

type Phase = 'menu' | 'rules' | 'confirm' | 'fixation' | 'running' | 'feedback' | 'resting' | 'paused' | 'results';
type SaveState = 'saving' | 'error' | 'saved';
const emptyProgress: Progress = { found: [], wrongClicks: 0, elapsedMs: null };
const fieldOrder = Object.keys(defaultSettings) as (keyof Settings)[];

export function DigitSearchGame() {
  const { copy: t, lang } = useT();
  const en = lang === 'en';
  const [settings, setSettings] = useState(defaultSettings);
  const [ready, setReady] = useState(window.parent === window);
  const [phase, setPhase] = useState<Phase>('menu');
  const [rows, setRows] = useState<Row[]>([]);
  const [field, setField] = useState<Field | null>(null);
  const [progress, setProgress] = useState(emptyProgress);
  const [fullscreen, setFullscreen] = useState(false);
  const [sound, setSound] = useState(true);
  const [confirmExit, setConfirmExit] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const form = useRef<HTMLFormElement>(null);
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const focusRetry = useRef(false);
  const pausedPhase = useRef<Phase>('fixation');
  const restoreStop = useRef(false);
  const phaseRef = useRef<Phase>('menu');
  const startedAt = useRef(0);
  const pausedAt = useRef(0);
  const progressRef = useRef(emptyProgress);
  const generation = useRef(0);
  const starting = useRef(false);
  const intentionallyWindowed = useRef(false);
  const jsPsychDisplay = useRef<HTMLDivElement>(null);
  const jsPsychLifecycleRef = useRef<JsPsychExternalLifecycle>(null);
  const preview = phase === 'rules' || phase === 'confirm' || phase === 'menu';
  const displayedPhase = phase === 'paused' ? pausedPhase.current : phase;
  const round = Math.max(1, rows.length + (['feedback', 'resting', 'results'].includes(displayedPhase) ? 0 : 1));
  const lastRound = rows.length === settings.totalRounds;
  const roundLabel = en ? `Round ${round} / ${settings.totalRounds}` : `第 ${round} / ${settings.totalRounds} 輪`;
  const leaveLabel = IsHubGame() ? t.lobby : t.standaloneExit;
  const backToSettings = useCallback(() => setPhase('menu'), []);
  const showConfirmation = useCallback(() => setPhase('confirm'), []);

  useLayoutEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => {
    const lifecycle = new JsPsychExternalLifecycle(initJsPsych({ display_element: jsPsychDisplay.current! }));
    jsPsychLifecycleRef.current = lifecycle;
    const unsubscribe = OnSavedSettings(saved => {
      setSettings(RestoreSettings(saved, defaultSettings, ValidateSettings) ?? defaultSettings);
      setReady(true);
    });
    const reset = () => {
      generation.current++;
      starting.current = false;
      lifecycle.abort({ reason: 'configure' });
      DisposeAudioFeedback();
      setField(null);
      setRows([]);
      setPhase('menu');
    };
    const saved = (event: Event) => setSaveState((event as CustomEvent<SaveState>).detail);
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) reset(); };
    window.addEventListener('game:saved', saved);
    window.addEventListener('game:configure', reset);
    window.addEventListener('pagehide', reset);
    window.addEventListener('pageshow', onShow);
    return () => {
      generation.current++;
      unsubscribe();
      window.removeEventListener('game:saved', saved);
      window.removeEventListener('game:configure', reset);
      window.removeEventListener('pagehide', reset);
      window.removeEventListener('pageshow', onShow);
      lifecycle.dispose();
      jsPsychLifecycleRef.current = null;
      DisposeAudioFeedback();
    };
  }, []);

  useEffect(() => {
    if (phase === 'running' && backgroundMusic) void PlayMidiMusic(backgroundMusic, backgroundMusicOptions).catch(() => undefined);
    else StopMidiMusic();
    return StopMidiMusic;
  }, [phase, sound]);

  const pause = useCallback(() => {
    const current = phaseRef.current;
    if (current !== 'fixation' && current !== 'running' && current !== 'resting' && current !== 'feedback') return;
    pausedPhase.current = current;
    pausedAt.current = performance.now();
    phaseRef.current = 'paused';
    DisposeAudioFeedback();
    setConfirmExit(false);
    setPhase('paused');
  }, []);

  useEffect(() => {
    const changed = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement && !intentionallyWindowed.current && phaseRef.current === 'running') {
        GuardFullscreenPause();
        pause();
      }
      intentionallyWindowed.current = false;
    };
    const hidden = () => { if (document.hidden && phaseRef.current === 'running') pause(); };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [pause]);

  function ToggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) {
      intentionallyWindowed.current = true;
      void document.exitFullscreen().catch(() => { intentionallyWindowed.current = false; });
    } else void root.current?.requestFullscreen().catch(() => undefined);
  }

  const exit = useCallback(() => {
    generation.current++;
    starting.current = false;
    focusRetry.current = false;
    jsPsychLifecycleRef.current?.abort({ reason: 'exit' });
    setField(null);
    setRows([]);
    setPhase('menu');
    void ExitGame();
  }, []);

  useLayoutEffect(() => RegisterGameEscape(() => {
    if (phase === 'paused') return confirmExit ? 'confirm-exit' : 'paused';
    if (phase === 'running') return 'playing';
    return phase;
  }, {
    pause,
    confirmExit: () => { setConfirmExit(true); resumeRef.current?.focus(); },
    focusRetry: () => {
      focusRetry.current = true;
      retryRef.current?.focus();
    },
    exit,
  }), [phase, confirmExit, pause, exit]);

  useLayoutEffect(() => {
    if (phase === 'menu') settingsDialog.current?.showModal();
    else if (restoreStop.current) {
      restoreStop.current = false;
      stopRef.current?.focus();
    } else {
      const first = [...(root.current?.querySelectorAll<HTMLElement>('[data-initial-focus]') ?? [])]
        .find(element => !element.closest('[inert]'));
      first?.focus({ preventScroll: true });
    }
  }, [phase]);
  useLayoutEffect(() => {
    if (saveState === 'error' && focusRetry.current) {
      retryRef.current?.focus();
      focusRetry.current = false;
    }
  }, [saveState]);

  const confirmSettings = () => {
    if (!ready || !form.current?.reportValidity() || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    setPhase('rules');
  };

  function Start() {
    if (!ValidateSettings(settings) || starting.current) return;
    starting.current = true;
    const token = ++generation.current;
    void jsPsychLifecycleRef.current?.start({
      moduleId: 'vision:digit-search',
      onStart: () => {
        if (token !== generation.current) return;
        starting.current = false;
        setRows([]);
        setField(null);
        SendGameEvent('active');
        setPhase('fixation');
      },
    }).then(ok => { if (!ok && generation.current === token) starting.current = false; })
      .catch(() => { if (generation.current === token) starting.current = false; });
  }

  function Search() {
    if (phaseRef.current !== 'fixation' || !stage.current) return;
    const generated = MakeField(settings, stage.current.clientWidth, stage.current.clientHeight);
    if (!generated.items.length) return;
    SetSoundEnabled(sound);
    PrepareAudioFeedback();
    progressRef.current = emptyProgress;
    setField(generated);
    setProgress(emptyProgress);
    startedAt.current = performance.now();
    phaseRef.current = 'running';
    setPhase('running');
  }

  function Select(id: number) {
    if (phaseRef.current !== 'running' || !field) return;
    const next = SelectDigit(field.items, settings.targetDigit, progressRef.current, id, performance.now() - startedAt.current);
    progressRef.current = next;
    setProgress(next);
    if (next.elapsedMs === null) return;
    phaseRef.current = 'feedback';
    DisposeAudioFeedback();
    const row = { completionSeconds: next.elapsedMs / 1000, targetCount: settings.targetCount, wrongClicks: next.wrongClicks };
    setRows(previous => [...previous, row]);
    setPhase('feedback');
  }

  function Resume() {
    if (document.hidden) return;
    if (pausedPhase.current === 'running') {
      startedAt.current += performance.now() - pausedAt.current;
      PrepareAudioFeedback();
    }
    restoreStop.current = true;
    setConfirmExit(false);
    setPhase(pausedPhase.current);
  }

  function Advance() {
    setField(null);
    if (AdvanceRound(rows.length, settings.totalRounds) === 'fixation') {
      setPhase('fixation');
      return;
    }
    const { config, score } = BuildGameScore(settings, rows);
    jsPsychLifecycleRef.current?.finish(score.summary);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setSaveState('saving');
    setPhase('results');
    SendGameResult(config, score.summary, score.rounds);
  }

  const summaryItems = fieldOrder.map(key => {
    const value = settings[key];
    return { label: t[key], value: typeof value === 'number' ? String(value) : t[value] };
  });
  const fixed = preview || displayedPhase === 'fixation';
  const feedback = displayedPhase === 'feedback';
  const resting = displayedPhase === 'resting';
  const minimumFieldHeight = Math.ceil(Math.sqrt(settings.targetCount + settings.distractorCount) * (sizePixels[settings.digitSize] + 10));
  const boardStyle = field ? {
    '--glyph-size': `min(${field.size}px, ${field.size / field.width * 100}cqw, ${field.size / field.height * 100}cqh)`,
  } as CSSProperties : undefined;

  function Control(key: keyof Settings) {
    if (key === 'targetDigit' || Object.hasOwn(options, key)) {
      const values = key === 'targetDigit' ? Array.from({ length: 10 }, (_, digit) => digit) : options[key as keyof typeof options];
      return <select id={key} name={key} value={settings[key]} onChange={event => {
        const value = key === 'targetDigit' ? Number(event.target.value) : event.target.value;
        setSettings(previous => ({ ...previous, [key]: value }));
      }}>{values.map(value => <option key={value} value={value}>{typeof value === 'number' ? value : t[value]}</option>)}</select>;
    }
    const [min, max] = ranges[key as keyof typeof ranges];
    return <input id={key} name={key} type="number" inputMode="numeric" min={min} max={max} step="1" required
      value={Number.isFinite(settings[key]) ? settings[key] : ''} onChange={event => {
        const value = event.target.valueAsNumber;
        setSettings(previous => ({ ...previous, [key]: value }));
      }} />;
  }

  return <main id="game" ref={root} className={`digit-search-phase-${phase === 'running' ? 'playing' : phase}`}>
    <div ref={jsPsychDisplay} className="jspsych-trial" aria-hidden="true" />
    {phase !== 'results' && <section className="activity" inert={preview || phase === 'paused'} aria-hidden={preview || phase === 'paused'}>
      <header className="board-header"><p className="round-counter">{roundLabel}</p>
        {!preview && <div className="board-controls">
          <button type="button" className="btn btn-ghost" id="stop" ref={stopRef} onClick={pause}>{en ? 'Stop' : '停止'}</button>
          <button type="button" className="btn btn-ghost" aria-pressed={sound} onClick={() => {
            SetSoundEnabled(!sound);
            if (!sound && phase === 'running') PrepareAudioFeedback();
            setSound(!sound);
          }}>{t.sound}</button>
          {document.fullscreenEnabled && <button type="button" className="btn btn-ghost fullscreen" aria-label={fullscreen ? t.leaveFullscreen : t.enterFullscreen}
            title={fullscreen ? t.leaveFullscreen : t.enterFullscreen} onClick={ToggleFullscreen}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d={fullscreen ? 'M8 2v6H2m14-6v6h6M2 16h6v6m8 0v-6h6' : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5'} />
            </svg>
          </button>}
        </div>}
      </header>
      <div className="search-field" ref={stage} style={{ '--packed-height': `${minimumFieldHeight}px` } as CSSProperties}>
        <span className="fixation-dot" aria-hidden="true" />
        {phase === 'rules' && <span className="example-digit" style={{ width: sizePixels[settings.digitSize], fontSize: Math.round(sizePixels[settings.digitSize] * .8) }}>
          <DigitGlyph appearance={settings.digitAppearance} value={settings.targetDigit} />
        </span>}
        {fixed && <div className="stage-prompt">
          <header><h2>{roundLabel}</h2><p>{t.fixation}</p></header>
          <button type="button" className="btn search-start" data-initial-focus onClick={Search}>{t.search}</button>
        </div>}
        {field && !resting && <div className="digits" style={boardStyle} inert={feedback}>
          {field.items.map(item => <button type="button" className="digit-item" key={item.id} data-value={item.value}
            aria-label={String(item.value)} aria-pressed={progress.found.includes(item.id)} data-initial-focus={item.id === 0 ? true : undefined}
            style={{ left: `${item.x / field.width * 100}%`, top: `${item.y / field.height * 100}%` }}
            onClick={() => Select(item.id)}><DigitGlyph value={item.value} appearance={settings.digitAppearance} /></button>)}
        </div>}
        {feedback && <div className="feedback-layer"><section className="round-feedback training-panel" aria-labelledby="round-title">
          <h2 id="round-title" tabIndex={-1} data-initial-focus>{t.complete}</h2><h3>{t.roundResult}</h3>
          <dl><div><dt>{t.time}</dt><dd>{rows.at(-1)?.completionSeconds.toFixed(2)} {t.seconds}</dd></div>
            <div><dt>{t.targets}</dt><dd>{settings.targetCount}</dd></div>
            <div><dt>{t.wrong}</dt><dd data-errors>{progress.wrongClicks} {t.times}</dd></div></dl>
          <footer><button type="button" className="btn" onClick={Advance}>{lastRound ? t.end : t.next}</button>
            <button type="button" className="btn btn-ghost" id="rest" onClick={() => setPhase('resting')}>{t.rest}</button></footer>
        </section></div>}
        {resting && <div className="stage-prompt">
          <header><h2>{t.resting}</h2><p>{t.noLimit}</p></header>
          <button type="button" className="btn" id="rest-continue" data-initial-focus onClick={Advance}>{lastRound ? t.end : t.readyNext}</button>
        </div>}
      </div>
    </section>}
    {phase === 'menu' && <dialog ref={settingsDialog} className="game-settings-dialog training-panel" aria-labelledby="title"
      onCancel={event => event.preventDefault()}>
      <form ref={form} className="training-config" onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="title">{t.title}</h2><p>{t.setup}</p></header>
        <div className="training-config-body">
          <section className="training-setting"><h3 className="sr-only">{t.settings}</h3>
            {fieldOrder.map(key => <div className="field-row" key={key}><p><label htmlFor={key}>{t[key]}</label></p>{Control(key)}</div>)}
          </section>
        </div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready}>{t.start}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <DigitSearchTutorial title={t.title} ready={phase === 'confirm'} settings={settings}
      summaryItems={summaryItems} onStart={Start} onBack={backToSettings} onContinue={showConfirmation} />}
    {phase === 'paused' && <section className="game-interrupt-panel training-panel" role="dialog" aria-modal="true" aria-labelledby="pause-title"
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const buttons = event.currentTarget.querySelectorAll('button');
        event.preventDefault();
        (document.activeElement === buttons[0] ? buttons[1] : buttons[0]).focus();
      }}>
      <header className="training-config-header"><h2 id="pause-title">{en ? 'Paused' : '已暫停'}</h2></header>
      <div className="training-config-body">
        <p>{en ? 'Ending now discards this session.' : '現在結束就不會保存這次紀錄。'}</p>
        <p role="status">{confirmExit && (en ? 'Press Esc again to end the activity.' : '再按一次 Esc 結束活動。')}</p>
      </div>
      <footer className="config-actions"><button className="btn btn-ghost" type="button" onClick={exit}>{en ? 'End activity' : '結束活動'}</button>
        <button className="btn btn-primary" id="resume" ref={resumeRef} type="button" data-initial-focus onClick={Resume}>{en ? 'Continue' : '繼續'}</button></footer>
    </section>}
    {phase === 'results' && <section className="experiment-results" aria-labelledby="result-title">
      <header className="score-header training-config-header"><h1 id="result-title" tabIndex={-1} data-initial-focus>{en ? 'Session results' : '當次成果'}</h1><p>{t.title}</p></header>
      <div className="training-config-body">
        <section className="score-priority training-panel"><h2 className="score-complete">{en ? 'Practice complete' : '已完成練習'}</h2>
          <SessionSummary summary={BuildGameScore(settings, rows).score.summary} />
        </section>
        <p className="score-save-status" role="status">{IsHubGame() ? t[saveState] : t.localRecord}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button type="button" ref={retryRef} className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{t.retry}</button>}
          <button className="btn btn-primary score-return-button" type="button" disabled={IsHubGame() && saveState === 'saving'} onClick={exit}>{leaveLabel}</button>
        </div>
        <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
          <section className="score-context"><h3>{t.settings}</h3>
            <div className="training-config-summary">{summaryItems.map(item => <p key={item.label}><strong>{item.label} </strong>{item.value}</p>)}</div>
          </section>
          <ScoreAnalysis language={lang} rounds={rows} />
        </details>
      </div>
    </section>}
  </main>;
}
