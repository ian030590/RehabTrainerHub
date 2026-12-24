import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, options, ValidateSettings, type Settings } from './settings';
import { RestoreSettings } from './runtime/settingsMemory';
import { Advance, CreateSession, type Action, type Row, type Session } from './session';
import { BuildGameScore } from './score';
import { ObjectFor, StageView } from './StageView';
import { FindTheWordTutorial } from './rules/FindTheWordTutorial';
import { tutorialSessions } from './rules/tutorialSteps';
import { SessionSummary } from './SessionSummary';
import { ScoreAnalysis } from './ScoreAnalysis';
import { JsPsychExternalLifecycle } from './runtime/jsPsychLifecycle';
import { ExitGame, GuardFullscreenPause, IsHubGame, OnSavedSettings, RegisterGameEscape, RetryGameSave, SaveGameSettings, SendGameEvent, SendGameResult } from './runtime/hubBridge';
import { DisposeAudioFeedback, PlayMidiMusic, StopMidiMusic } from './runtime/soundManager';
import { backgroundMusic, backgroundMusicOptions } from './music';

type Phase = 'menu' | 'rules' | 'confirm' | 'running' | 'paused' | 'results';
type SaveState = 'saving' | 'saved' | 'error';
// A second tap of a double tap would land on whatever button the next step puts in the same place.
const repeatGuardMs = 350;

function LeaveFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}

function Choices<Value extends string | number>({ legend, name, values, selected, labelFor, helpFor, onSelect }: {
  legend: string; name: string; values: readonly Value[]; selected: Value;
  labelFor: (value: Value) => string; helpFor?: (value: Value) => string; onSelect: (value: Value) => void;
}) {
  return <fieldset className="choice-field"><legend>{legend}</legend>
    <div className={helpFor ? 'choice-list' : 'choice-row'}>{values.map(value => <label className="choice" key={value}>
      <input type="radio" name={name} value={value} checked={selected === value} onChange={() => onSelect(value)} />
      <span>{labelFor(value)}{helpFor && <small>{helpFor(value)}</small>}</span>
    </label>)}</div>
  </fieldset>;
}

export function FindTheWordGame() {
  const { lang, copy } = useT();
  const en = lang === 'en';
  const featureHelp: Record<number, string> = copy.featureHelp;
  const [phase, setPhase] = useState<Phase>('menu');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [settings, setSettings] = useState({ ...defaultSettings });
  const [ready, setReady] = useState(window.parent === window);
  const [session, setSession] = useState<Session | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [confirmingExit, setConfirmingExit] = useState(false);
  const runSettings = useRef<Settings>(settings);
  const root = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pauseDialog = useRef<HTMLDialogElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const focusRetry = useRef(false);
  const display = useRef<HTMLDivElement>(null);
  const jsPsychLifecycleRef = useRef<JsPsychExternalLifecycle | null>(null);
  const phaseRef = useRef<Phase>('menu');
  const generation = useRef(0);
  const starting = useRef(false);
  const startedAt = useRef(0);
  const pausedAt = useRef(0);
  const changedAt = useRef(0);
  const focusedAfterPause = useRef(false);
  const leaveLabel = IsHubGame() ? (en ? 'Back to lobby' : '返回大廳') : (en ? 'Back to entry' : '返回入口');
  const activeSettings = phase === 'running' || phase === 'paused' || phase === 'results' ? runSettings.current : settings;
  const shown = phase === 'running' || phase === 'paused' ? session : null;
  const summaryItems = [
    { label: copy.pictureCount, value: copy.pictures(activeSettings.pictureCount) },
    { label: copy.featureCount, value: en
      ? `${copy.features(activeSettings.featureCount)} (${featureHelp[activeSettings.featureCount]})`
      : `${copy.features(activeSettings.featureCount)}（${featureHelp[activeSettings.featureCount]}）` },
    { label: copy.hintMode, value: copy.hintModes[activeSettings.hintMode] },
    { label: copy.sentence, value: activeSettings.sentence ? copy.on : copy.off },
  ].map(item => en ? { ...item, value: item.value.replace('（', ' (').replace('）', ')') } : item);

  const reset = useCallback(() => {
    generation.current++;
    starting.current = false;
    phaseRef.current = 'menu';
    jsPsychLifecycleRef.current?.abort({ reason: 'configure' });
    DisposeAudioFeedback();
    LeaveFullscreen();
    setPhase('menu');
    setSession(null);
  }, []);
  const exit = useCallback(() => { reset(); void ExitGame(); }, [reset]);

  const pause = useCallback(() => {
    if (phaseRef.current !== 'running') return;
    phaseRef.current = 'paused';
    pausedAt.current = performance.now();
    setConfirmingExit(false);
    StopMidiMusic();
    setPhase('paused');
  }, []);

  useEffect(() => {
    const lifecycle = new JsPsychExternalLifecycle(initJsPsych({ display_element: display.current! }));
    jsPsychLifecycleRef.current = lifecycle;
    const unsubscribe = OnSavedSettings(saved => {
      setSettings(RestoreSettings(saved, defaultSettings, ValidateSettings) ?? { ...defaultSettings });
      setReady(true);
    });
    const saved = (event: Event) => setSaveState((event as CustomEvent<SaveState>).detail);
    const fullscreen = () => {
      if (phaseRef.current === 'running' && !document.fullscreenElement) {
        GuardFullscreenPause();
        pause();
      }
    };
    const disconnect = () => { reset(); setReady(false); };
    window.addEventListener('game:configure', reset);
    window.addEventListener('game:saved', saved);
    window.addEventListener('game:disconnected', disconnect);
    window.addEventListener('pagehide', reset);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => {
      unsubscribe();
      window.removeEventListener('game:configure', reset);
      window.removeEventListener('game:saved', saved);
      window.removeEventListener('game:disconnected', disconnect);
      window.removeEventListener('pagehide', reset);
      document.removeEventListener('fullscreenchange', fullscreen);
      generation.current++;
      lifecycle.dispose();
      jsPsychLifecycleRef.current = null;
      DisposeAudioFeedback();
    };
  }, [pause, reset]);

  useEffect(() => {
    if (phase === 'running' && backgroundMusic) void PlayMidiMusic(backgroundMusic, backgroundMusicOptions).catch(() => undefined);
    else StopMidiMusic();
    return StopMidiMusic;
  }, [phase]);

  useLayoutEffect(() => RegisterGameEscape(() => {
    if (phaseRef.current === 'running') return 'playing';
    if (phaseRef.current === 'paused' && confirmingExit) return 'confirm-exit';
    return phaseRef.current;
  }, {
    pause,
    confirmExit: () => {
      setConfirmingExit(true);
      pauseDialog.current?.querySelector<HTMLButtonElement>('#resume')?.focus();
    },
    exit,
    focusRetry: () => {
      focusRetry.current = true;
      if (retryRef.current) { retryRef.current.focus(); focusRetry.current = false; }
    },
  }), [confirmingExit, pause, exit]);

  useLayoutEffect(() => {
    phaseRef.current = phase;
    if (phase === 'menu') {
      dialogRef.current?.showModal();
      dialogRef.current?.querySelector<HTMLElement>('#settings-title')?.focus();
    }
    if (phase === 'paused') {
      pauseDialog.current?.showModal();
      pauseDialog.current?.querySelector<HTMLButtonElement>('#resume')?.focus();
    }
    if (phase === 'results') root.current?.querySelector<HTMLElement>('#results-title')?.focus();
    if (phase === 'running' && focusedAfterPause.current) {
      stopRef.current?.focus();
      focusedAfterPause.current = false;
    }
  }, [phase]);

  // Each new question takes focus, so keyboard and screen reader users start at its text.
  useLayoutEffect(() => {
    if (phaseRef.current !== 'running') return;
    root.current?.querySelector<HTMLElement>('#stage-title')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [session?.index, session?.stage, session?.feature]);

  // Opening hints or choosing removes the button that was pressed. Focus moves to what replaced it.
  useLayoutEffect(() => {
    if (phaseRef.current !== 'running' || !session || (!session.hint && session.choice === null)) return;
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && active.isConnected && !active.disabled) return;
    const next = root.current?.querySelector<HTMLElement>('[data-option]:not(:disabled)') ?? root.current?.querySelector<HTMLElement>('#next-step');
    next?.focus();
    next?.scrollIntoView({ block: 'nearest' });
  }, [session?.hint, session?.choice]);

  useLayoutEffect(() => {
    if (saveState === 'error' && focusRetry.current) {
      retryRef.current?.focus();
      focusRetry.current = false;
    }
  }, [saveState]);

  useLayoutEffect(() => {
    if (phase === 'rules') window.dispatchEvent(new Event('game:tutorial-layout'));
  }, [phase, tutorialStep]);

  const toConfirmation = useCallback(() => setPhase('confirm'), []);
  const toMenu = useCallback(() => setPhase('menu'), []);
  const RequestFullscreen = () => {
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      const current = generation.current;
      void root.current?.requestFullscreen().then(() => {
        if (generation.current !== current || !['running', 'paused', 'confirm'].includes(phaseRef.current)) LeaveFullscreen();
      }).catch(() => undefined);
    }
  };
  const start = () => {
    if (starting.current || !ready || !ValidateSettings(settings) || !jsPsychLifecycleRef.current) return;
    starting.current = true;
    const current = ++generation.current;
    RequestFullscreen();
    void jsPsychLifecycleRef.current?.start({ moduleId: 'brain:find-the-word', onStart: () => {
      if (generation.current !== current) return;
      starting.current = false;
      SendGameEvent('active');
      runSettings.current = { ...settings };
      startedAt.current = changedAt.current = performance.now();
      setSession(CreateSession(settings));
      phaseRef.current = 'running';
      setPhase('running');
    } }).then(started => { if (!started && generation.current === current) starting.current = false; });
  };
  const finish = (rows: Row[]) => {
    const result = BuildGameScore(runSettings.current, rows);
    phaseRef.current = 'results';
    jsPsychLifecycleRef.current?.finish({ rounds: rows.length });
    DisposeAudioFeedback();
    LeaveFullscreen();
    setSaveState('saving');
    setPhase('results');
    SendGameResult(result.config, result.score.summary, result.score.rounds);
  };
  const act = (action: Action) => {
    const now = performance.now();
    if (phaseRef.current !== 'running' || !session || now - changedAt.current < repeatGuardMs) return;
    const next = Advance(session, action, runSettings.current, (now - startedAt.current) / 1000);
    if (next === session) return;
    changedAt.current = now;
    if (next.stage === 'first' && session.stage !== 'first' || next.index !== session.index) startedAt.current = now;
    setSession(next);
    if (next.stage === 'done') finish(next.rows);
  };
  const confirmSettings = () => {
    if (!ready || !formRef.current?.reportValidity() || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    setTutorialStep(0);
    setPhase('rules');
  };
  const resume = () => {
    setConfirmingExit(false);
    startedAt.current += performance.now() - pausedAt.current;
    focusedAfterPause.current = true;
    setPhase('running');
    phaseRef.current = 'running';
    RequestFullscreen();
  };

  const result = phase === 'results' && session ? BuildGameScore(runSettings.current, session.rows).score : null;
  const example = tutorialSessions[phase === 'rules' ? tutorialStep : 0];
  return <main id="game" ref={root} className={`word-phase-${phase}`}>
    <div ref={display} className="jspsych-trial" hidden />
    {phase !== 'results' && <section className="practice-screen" inert={phase !== 'running'}>
      <header className="practice-header">
        <p className="picture-progress">{copy.progress((shown?.index ?? 0) + 1, shown?.trials.length ?? settings.pictureCount)}</p>
        <button ref={stopRef} type="button" id="stop" className="quiet-button" onClick={pause}>{en ? 'Stop' : '停止'}</button>
      </header>
      <StageView session={shown ?? example} settings={shown ? runSettings.current : { ...settings, hintMode: 'ask' }} onAction={act} />
    </section>}
    {phase === 'menu' && <dialog className="game-settings-dialog" ref={dialogRef} aria-labelledby="settings-title" onCancel={event => event.preventDefault()}>
      <form className="training-config training-panel" ref={formRef}
        onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.repeat) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="settings-title" tabIndex={-1}>{copy.title}</h2><p>{copy.settingsHelp}</p></header>
        <div className="training-config-body">
          <section className="training-setting"><h3>{en ? 'Session length' : '練習份量'}</h3>
            <Choices legend={copy.pictureCount} name="pictureCount" values={options.pictureCount} selected={settings.pictureCount}
              labelFor={copy.pictures} onSelect={pictureCount => setSettings({ ...settings, pictureCount })} />
            <Choices legend={copy.featureCount} name="featureCount" values={options.featureCount} selected={settings.featureCount}
              labelFor={copy.features} helpFor={value => featureHelp[value]} onSelect={featureCount => setSettings({ ...settings, featureCount })} />
          </section>
          <section className="training-setting"><h3>{en ? 'Hints and sentences' : '提示與造句'}</h3>
            <Choices legend={copy.hintMode} name="hintMode" values={options.hintMode} selected={settings.hintMode}
              labelFor={value => copy.hintModes[value]} helpFor={value => copy.hintHelp[value]} onSelect={hintMode => setSettings({ ...settings, hintMode })} />
            <label className="switch-field"><span>{copy.sentence}<small>{copy.sentenceHelp}</small></span>
              <input type="checkbox" role="switch" name="sentence" checked={settings.sentence} onChange={event => setSettings({ ...settings, sentence: event.currentTarget.checked })} />
            </label>
          </section>
        </div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready}>{copy.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <FindTheWordTutorial title={copy.title} ready={phase === 'confirm'}
      summaryItems={summaryItems} onStep={setTutorialStep} onContinue={toConfirmation} onBack={toMenu} onStart={start} />}
    {phase === 'paused' && <dialog ref={pauseDialog} className="training-panel game-interrupt-panel" role="dialog" aria-modal="true"
      aria-labelledby="pause-title" onCancel={event => event.preventDefault()}>
      <header className="training-config-header"><h2 id="pause-title">{en ? 'Paused' : '已暫停'}</h2></header>
      <div className="training-config-body"><p>{en ? 'Take your time. Ending now discards this session.' : '慢慢來。現在結束的話，這次的紀錄不會保存。'}</p>
        <p role="status">{confirmingExit && (en ? 'Press Esc again to end the game' : '再按一次 Esc 結束遊戲')}</p></div>
      <footer className="config-actions"><button type="button" className="btn btn-ghost" onClick={exit}>{en ? 'End activity' : '結束活動'}</button>
        <button type="button" className="btn btn-primary" id="resume" onClick={resume}>{en ? 'Continue' : '繼續'}</button></footer>
    </dialog>}
    {phase === 'results' && session && result && <section className="experiment-results" aria-labelledby="results-title">
      <header className="score-header training-config-header"><h1 id="results-title" tabIndex={-1}>{en ? 'Session results' : '當次成果'}</h1><p>{copy.title}</p></header>
      <div className="training-config-body">
        <section className="score-priority"><h2 className="score-complete">{en ? 'Practice complete' : '本次練習完成'}</h2>
          <SessionSummary summary={result.summary} rows={session.rows} /></section>
        <p className="score-save-status" role="status">{IsHubGame() ? copy[saveState] : copy.localRecord}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button type="button" ref={retryRef} className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{copy.retry}</button>}
          <button className="btn btn-primary score-return-button" type="button" disabled={IsHubGame() && saveState === 'saving'} onClick={exit}>{leaveLabel}</button>
        </div>
        <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
          <section className="score-context"><h3>{copy.settings}</h3>
            <div className="training-config-summary">{summaryItems.map(item => <p key={item.label}><strong>{item.label}{en ? ': ' : '：'}</strong>{item.value}</p>)}</div>
          </section>
          <ScoreAnalysis language={lang} rounds={result.rounds} nameOf={card => ObjectFor(card)[lang].names[0]} />
        </details>
      </div>
    </section>}
  </main>;
}
