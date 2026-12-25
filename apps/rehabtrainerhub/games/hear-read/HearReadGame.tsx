import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, options, ValidateSettings, type Settings } from './settings';
import { RestoreSettings } from './runtime/settingsMemory';
import { Advance, CreateSession, DisplayMs, Progress, Shown, type Action, type Session } from './session';
import { BuildGameScore } from './score';
import { CurrentWord, StageView } from './StageView';
import { SoundCheck } from './SoundCheck';
import { Speak } from './voice';
import { WordFor } from './data/words';
import { HearReadTutorial } from './rules/HearReadTutorial';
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

export function HearReadGame() {
  const { lang, copy } = useT();
  const en = lang === 'en';
  const [phase, setPhase] = useState<Phase>('menu');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [settings, setSettings] = useState({ ...defaultSettings });
  const [ready, setReady] = useState(window.parent === window);
  const [session, setSession] = useState<Session | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [soundFailed, setSoundFailed] = useState(false);
  const [heard, setHeard] = useState(false);
  const [charVisible, setCharVisible] = useState(true);
  const [presented, setPresented] = useState(0);
  const sessionRef = useRef<Session | null>(null);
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
  const pausedAt = useRef(0);
  const changedAt = useRef(0);
  const focusedAfterPause = useRef(false);
  const leaveLabel = IsHubGame() ? (en ? 'Back to lobby' : '返回大廳') : (en ? 'Back to entry' : '返回入口');
  const activeSettings = phase === 'running' || phase === 'paused' || phase === 'results' ? runSettings.current : settings;
  const shown = phase === 'running' || phase === 'paused' ? session : null;
  const summaryItems = [
    { label: copy.groups, value: copy.groupCount(activeSettings.groups) },
    { label: copy.displayShort, value: copy.displays[activeSettings.display] },
    { label: copy.mode, value: copy.modes[activeSettings.mode] },
  ];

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
  const pause = useCallback(() => {
    if (phaseRef.current !== 'running') return;
    phaseRef.current = 'paused';
    pausedAt.current = performance.now();
    setConfirmingExit(false);
    StopMidiMusic();
    DisposeAudioFeedback();
    setPhase('paused');
  }, []);

  const finish = useCallback((ended: Session) => {
    const result = BuildGameScore(runSettings.current, ended.rows);
    const progress = Progress(ended, runSettings.current);
    const next = { ...runSettings.current, ...progress };
    setSettings(next);
    SaveGameSettings(next);
    phaseRef.current = 'results';
    jsPsychLifecycleRef.current?.finish({ rounds: ended.rows.length });
    DisposeAudioFeedback();
    LeaveFullscreen();
    setSaveState('saving');
    setSession(ended);
    setPhase('results');
    SendGameResult(result.config, result.score.summary, result.score.rounds);
  }, []);
  // Ending from the pause screen keeps what was answered. From anywhere else it leaves.
  const exit = useCallback(() => {
    const current = sessionRef.current;
    if (phaseRef.current === 'paused' && current?.rows.length) finish(current);
    else { reset(); void ExitGame(); }
  }, [reset, finish]);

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
    const hidden = () => { if (document.visibilityState === 'hidden') pause(); };
    document.addEventListener('visibilitychange', hidden);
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
      document.removeEventListener('visibilitychange', hidden);
      generation.current++;
      lifecycle.dispose();
      jsPsychLifecycleRef.current = null;
      DisposeAudioFeedback();
    };
  }, [pause, reset]);

  useLayoutEffect(() => { sessionRef.current = session; }, [session]);

  // A character stays for the chosen time, then covers itself. Pausing or leaving cancels the timer.
  const displayMs = session ? DisplayMs(runSettings.current.display, session.level) : null;
  useEffect(() => {
    if (phase !== 'running' || displayMs === null || !presented) return;
    const timer = setTimeout(() => setCharVisible(false), displayMs);
    return () => clearTimeout(timer);
  }, [phase, presented, displayMs]);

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

  // Each new step takes focus, so keyboard and screen reader users start at its text.
  useLayoutEffect(() => {
    if (phaseRef.current !== 'running') return;
    root.current?.querySelector<HTMLElement>('#stage-title')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [session?.index, session?.stage, session?.group, session?.lookOpen]);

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
  const Say = (next: Session) => {
    const word = CurrentWord(next);
    if (next.mode !== 'listen' || !word) return;
    const current = generation.current;
    void Speak(word.char).then(result => {
      if (result !== 'failed' || generation.current !== current || phaseRef.current !== 'running') return;
      setSoundFailed(true);
      pause();
    });
  };
  // Shows the character again, restarts its timer and speaks the word. Always called from a tap or key press.
  const Present = (next = sessionRef.current) => {
    if (!next) return;
    setCharVisible(true);
    setPresented(count => count + 1);
    Say(next);
  };
  const start = () => {
    if (starting.current || !ready || !ValidateSettings(settings) || !jsPsychLifecycleRef.current) return;
    starting.current = true;
    const current = ++generation.current;
    RequestFullscreen();
    void jsPsychLifecycleRef.current?.start({ moduleId: 'brain:hear-read', onStart: () => {
      if (generation.current !== current) return;
      starting.current = false;
      SendGameEvent('active');
      runSettings.current = { ...settings };
      changedAt.current = performance.now();
      const created = CreateSession(settings);
      sessionRef.current = created;
      setSession(created);
      setSoundFailed(false);
      phaseRef.current = 'running';
      setPhase('running');
    } }).then(started => { if (!started && generation.current === current) starting.current = false; });
  };
  const act = (action: Action) => {
    const now = performance.now();
    if (phaseRef.current !== 'running' || !session || now - changedAt.current < repeatGuardMs) return;
    let next = Advance(session, action, runSettings.current);
    if (next === session) return;
    changedAt.current = now;
    if (next.stage === 'done') { finish(next); return; }
    sessionRef.current = next;
    setSession(next);
    Present(next);
  };
  const usePictures = () => {
    setSettings(current => ({ ...current, mode: 'picture' }));
    SaveGameSettings({ ...settings, mode: 'picture' });
  };
  useEffect(() => {
    if (phase !== 'running') return;
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !session) return;
      const name = event.key.toLowerCase();
      if (session.stage === 'judge' && (name === 'f' || name === 'j')) act({ type: 'answer', value: Number(name === 'f') });
      else if (name === 'r' && CurrentWord(session)) Say(session);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const confirmSettings = () => {
    if (!ready || !formRef.current?.reportValidity() || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    setTutorialStep(0);
    setPhase('rules');
  };
  const resume = () => {
    setConfirmingExit(false);
    setSoundFailed(false);
    focusedAfterPause.current = true;
    setPhase('running');
    phaseRef.current = 'running';
    RequestFullscreen();
    Present();
  };
  const continueWithPictures = () => {
    if (session) {
      const next = Advance(session, { type: 'picture' }, runSettings.current);
      sessionRef.current = next;
      setSession(next);
    }
    resume();
  };

  const result = phase === 'results' && session?.rows.length ? BuildGameScore(runSettings.current, session.rows).score : null;
  const example = tutorialSessions[phase === 'rules' ? tutorialStep : 0];
  const listening = settings.mode === 'listen';
  const progress = !shown ? '' : shown.stage === 'look' ? copy.lookProgress(shown.lookOpen ? shown.index + 1 : 0, shown.words.length)
    : copy.judgeProgress(shown.index + 1, shown.trials.length);
  return <main id="game" ref={root} className={`word-phase-${phase}`}>
    <div ref={display} className="jspsych-trial" hidden />
    {phase !== 'results' && <section className="practice-screen" inert={phase !== 'running'}>
      <header className="practice-header">
        <p className="picture-progress">{shown && <>{progress}{activeSettings.groups > 1 && <span>{copy.groupProgress(shown.group + 1, activeSettings.groups)}</span>}</>}</p>
        <button ref={stopRef} type="button" id="stop" className="quiet-button" onClick={pause}>{en ? 'Stop' : '停止'}</button>
      </header>
      <StageView session={shown ?? { ...example, mode: settings.mode }} settings={activeSettings} visible={shown ? charVisible : true}
        onAction={act} onReplay={() => shown && Say(shown)} onShow={() => { setCharVisible(true); setPresented(count => count + 1); }} />
    </section>}
    {phase === 'menu' && <dialog className="game-settings-dialog" ref={dialogRef} aria-labelledby="settings-title" onCancel={event => event.preventDefault()}>
      <form className="training-config training-panel" ref={formRef}
        onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.repeat) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="settings-title" tabIndex={-1}>{copy.title}</h2><p>{copy.settingsHelp}</p>
          {copy.chineseNote && <p>{copy.chineseNote}</p>}</header>
        <div className="training-config-body">
          <section className="training-setting"><h3>{en ? 'Sound' : '聽詞或看圖'}</h3>
            <Choices legend={copy.mode} name="mode" values={options.mode} selected={settings.mode}
              labelFor={value => copy.modes[value]} helpFor={value => copy.modeHelp[value]} onSelect={mode => setSettings({ ...settings, mode })} />
          </section>
          <section className="training-setting"><h3>{en ? 'Session' : '份量與時間'}</h3>
            <Choices legend={copy.groups} name="groups" values={options.groups} selected={settings.groups as 1 | 2 | 4}
              labelFor={copy.groupCount} onSelect={groups => setSettings({ ...settings, groups })} />
            <Choices legend={copy.display} name="display" values={options.display} selected={settings.display}
              labelFor={value => copy.displays[value]} helpFor={value => copy.displayHelp[value]} onSelect={value => setSettings({ ...settings, display: value })} />
            <p className="design-note">{copy.designValues}</p>
          </section>
        </div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready}>{copy.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <HearReadTutorial mode={settings.mode} title={copy.title} ready={phase === 'confirm'} canStart={!listening || heard}
      summaryItems={summaryItems} onStep={setTutorialStep} onContinue={toConfirmation} onBack={toMenu} onStart={start}>
      {listening && <SoundCheck onHeard={setHeard} onPicture={usePictures} />}
    </HearReadTutorial>}
    {phase === 'paused' && <dialog ref={pauseDialog} className="training-panel game-interrupt-panel" role="dialog" aria-modal="true"
      aria-labelledby="pause-title" onCancel={event => event.preventDefault()}>
      <header className="training-config-header"><h2 id="pause-title">{soundFailed ? copy.soundFailedTitle : en ? 'Paused' : '已暫停'}</h2></header>
      <div className="training-config-body"><p>{soundFailed ? copy.soundFailedHelp : copy.pausedHelp}</p>
        <p role="status">{confirmingExit && (en ? 'Press Esc again to end the game' : '再按一次 Esc 結束遊戲')}</p></div>
      <footer className="config-actions"><button type="button" className="btn btn-ghost" onClick={exit}>{en ? 'End activity' : '結束活動'}</button>
        {soundFailed && <button type="button" className="btn btn-ghost" onClick={continueWithPictures}>{copy.usePicture}</button>}
        <button type="button" className="btn btn-primary" id="resume" onClick={resume}>{soundFailed ? copy.retrySound : en ? 'Continue' : '繼續'}</button></footer>
    </dialog>}
    {phase === 'results' && session && result && <section className="experiment-results" aria-labelledby="results-title">
      <header className="score-header training-config-header"><h1 id="results-title" tabIndex={-1}>{en ? 'Session results' : '當次成果'}</h1><p>{copy.title}</p></header>
      <div className="training-config-body">
        <section className="score-priority"><h2 className="score-complete">{copy.complete}</h2>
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
          <ScoreAnalysis language={lang} rounds={result.rounds} nameOf={(word, kind) => [WordFor(word).char, Shown({ word, kind })]} />
        </details>
      </div>
    </section>}
  </main>;
}
