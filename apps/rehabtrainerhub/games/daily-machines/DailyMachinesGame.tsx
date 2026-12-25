import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, masteredKeys, options, taskKeys, tasks, ValidateSettings, type Settings } from './settings';
import { RestoreSettings } from './runtime/settingsMemory';
import { Advance, CreateSession, Mastered, type Action, type Session } from './session';
import { BuildGameScore } from './score';
import { StepWords, TaskTitle } from './data/words';
import { MachineView } from './MachineView';
import { Spoken, VoiceFor } from './speech';
import { MachineTutorial } from './rules/MachineTutorial';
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

function Choices({ legend, name, values, selected, labelFor, onSelect }: {
  legend: string; name: string; values: readonly number[]; selected: number; labelFor: (value: number) => string; onSelect: (value: number) => void;
}) {
  return <fieldset className="choice-field"><legend>{legend}</legend>
    <div className="choice-row">{values.map(value => <label className="choice" key={value}>
      <input type="radio" name={name} value={value} checked={selected === value} onChange={() => onSelect(value)} />
      <span>{labelFor(value)}</span>
    </label>)}</div>
  </fieldset>;
}

function Say(text: string, voice: SpeechSynthesisVoice, lang: 'zh' | 'en') {
  const speech = window.speechSynthesis;
  speech.cancel();
  const words = new SpeechSynthesisUtterance(Spoken(text, lang));
  words.voice = voice;
  words.lang = voice.lang;
  words.rate = .9;
  speech.speak(words);
}
function Hush() { window.speechSynthesis?.cancel(); }

export function DailyMachinesGame() {
  const { lang, copy } = useT();
  const en = lang === 'en';
  const [phase, setPhase] = useState<Phase>('menu');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [settings, setSettings] = useState({ ...defaultSettings });
  const [ready, setReady] = useState(window.parent === window);
  const [session, setSession] = useState<Session | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const voice = VoiceFor(voices, lang);
  // The list of voices can arrive after the page, so it is read again whenever it changes.
  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const read = () => setVoices(speech.getVoices());
    read();
    speech.addEventListener('voiceschanged', read);
    return () => speech.removeEventListener('voiceschanged', read);
  }, []);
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
  const changedAt = useRef(0);
  const focusedAfterPause = useRef(false);
  const leaveLabel = IsHubGame() ? (en ? 'Back to lobby' : '返回大廳') : (en ? 'Back to entry' : '返回入口');
  const activeSettings = phase === 'running' || phase === 'paused' || phase === 'results' ? runSettings.current : settings;
  const shown = phase === 'running' || phase === 'paused' ? session : null;
  const chosenTasks = tasks.filter(task => activeSettings[taskKeys[task]]);
  const summaryItems = [
    { label: copy.tasksTitle, value: chosenTasks.map(task => TaskTitle(task, lang)).join(en ? ', ' : '、') },
    { label: copy.choices, value: copy.choiceCount(activeSettings.choices) },
    { label: copy.keepSheet, value: activeSettings.keepSheet ? copy.on : copy.off },
    { label: copy.voice, value: activeSettings.voice ? copy.on : copy.off },
  ];

  const reset = useCallback(() => {
    generation.current++;
    starting.current = false;
    phaseRef.current = 'menu';
    jsPsychLifecycleRef.current?.abort({ reason: 'configure' });
    DisposeAudioFeedback();
    Hush();
    LeaveFullscreen();
    setPhase('menu');
    setSession(null);
  }, []);
  const exit = useCallback(() => { reset(); void ExitGame(); }, [reset]);

  const pause = useCallback(() => {
    if (phaseRef.current !== 'running') return;
    phaseRef.current = 'paused';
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

  const card = session?.cards[session.card];
  const step = card?.steps[session!.step];
  const spoken = card && step && session!.stage === 'step' ? StepWords(card, step, lang) : null;
  const hear = () => { if (spoken && voice) Say(spoken.ask, voice, lang); };
  // Each new screen takes focus at its heading and, when chosen, is read aloud.
  useLayoutEffect(() => {
    if (phaseRef.current !== 'running' || !session) return;
    root.current?.querySelector<HTMLElement>('#stage-title')?.focus({ preventScroll: true });
    root.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [session?.stage, session?.card, session?.step]);

  useEffect(() => {
    if (phase !== 'running' || !runSettings.current.voice || !spoken || !voice) return Hush();
    const level = Math.min(session!.errors, 4);
    Say(level ? [spoken.repeat, spoken.hint, spoken.tell, spoken.tell][level - 1] : spoken.ask, voice, lang);
    return Hush;
  }, [phase, session?.stage, session?.card, session?.step, session?.errors, lang, voice]);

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
    void jsPsychLifecycleRef.current?.start({ moduleId: 'brain:daily-machines', onStart: () => {
      if (generation.current !== current) return;
      starting.current = false;
      SendGameEvent('active');
      runSettings.current = { ...settings };
      changedAt.current = performance.now();
      setSession(CreateSession(settings));
      phaseRef.current = 'running';
      setPhase('running');
    } }).then(started => { if (!started && generation.current === current) starting.current = false; });
  };
  const finish = (completed: Session) => {
    const result = BuildGameScore(runSettings.current, completed);
    phaseRef.current = 'results';
    jsPsychLifecycleRef.current?.finish({ rounds: result.score.rounds.length });
    DisposeAudioFeedback();
    Hush();
    LeaveFullscreen();
    setSaveState('saving');
    setPhase('results');
    SendGameResult(result.config, result.score.summary, result.score.rounds);
    const next = { ...settings };
    for (const task of tasks) {
      const learned = Mastered(completed)[task];
      if (learned !== undefined) next[masteredKeys[task]] = learned;
    }
    setSettings(next);
    SaveGameSettings(next);
  };
  const act = (type: Action['type'], value?: string) => {
    const now = performance.now();
    if (phaseRef.current !== 'running' || !session || now - changedAt.current < repeatGuardMs) return;
    const next = Advance(session, { type, value, now });
    if (next === session) return;
    if (next.stage !== session.stage || next.card !== session.card || next.step !== session.step) changedAt.current = now;
    setSession(next);
    if (next.stage === 'done') finish(next);
  };
  // The number keys on a real keyboard work wherever the machine has a keypad.
  useEffect(() => {
    if (phase !== 'running' || step?.kind !== 'keys' || session?.stage !== 'step') return;
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) act('key', event.key);
      else if (event.key === 'Backspace') act('erase');
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });
  const confirmSettings = () => {
    if (!ready || !formRef.current?.reportValidity() || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    setTutorialStep(0);
    setPhase('rules');
  };
  const resume = () => {
    setConfirmingExit(false);
    focusedAfterPause.current = true;
    setPhase('running');
    phaseRef.current = 'running';
    RequestFullscreen();
  };

  const result = phase === 'results' && session ? BuildGameScore(runSettings.current, session).score : null;
  const example = tutorialSessions[phase === 'rules' ? tutorialStep : 0];
  const current = shown ?? example;
  const noTask = !tasks.some(task => settings[taskKeys[task]]);
  return <main id="game" ref={root} className={`day-phase-${phase}`}>
    <div ref={display} className="jspsych-trial" hidden />
    {phase !== 'results' && <section className="practice-screen" inert={phase !== 'running'}>
      <header className="practice-header">
        <p className="day-progress">{copy.progress(current.card + 1, current.cards.length)}</p>
        <button ref={stopRef} type="button" id="stop" className="quiet-button" onClick={pause}>{en ? 'Stop' : '停止'}</button>
      </header>
      <MachineView key={current.card} session={current} settings={shown ? runSettings.current : settings} onAction={act}
        onHear={voice && activeSettings.voice ? hear : undefined} />
    </section>}
    {phase === 'menu' && <dialog className="game-settings-dialog" ref={dialogRef} aria-labelledby="settings-title" onCancel={event => event.preventDefault()}>
      <form className="training-config training-panel" ref={formRef}
        onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.repeat) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="settings-title" tabIndex={-1}>{copy.title}</h2><p>{copy.settingsHelp}</p></header>
        <div className="training-config-body">
          <section className="training-setting"><h3>{copy.tasksTitle}</h3>
            {tasks.map(task => <label className="switch-field" key={task}>
              <span>{TaskTitle(task, lang)}{settings[masteredKeys[task]] && <small>{copy.learned}</small>}</span>
              <input type="checkbox" role="switch" name={taskKeys[task]} checked={settings[taskKeys[task]]}
                onChange={event => setSettings({ ...settings, [taskKeys[task]]: event.currentTarget.checked })} />
            </label>)}
            {noTask && <p className="field-error" role="status">{copy.needTask}</p>}
          </section>
          <section className="training-setting">
            <Choices legend={copy.choices} name="choices" values={options.choices} selected={settings.choices}
              labelFor={copy.choiceCount} onSelect={choices => setSettings({ ...settings, choices })} />
            <p className="field-help">{copy.choicesHelp}</p>
          </section>
          <section className="training-setting">
            {(['keepSheet', 'voice'] as const).map(key => <label className="switch-field" key={key}><span>{copy[key]}<small>{key === 'voice' && !voice ? copy.noVoice : copy[`${key}Help`]}</small></span>
              <input type="checkbox" role="switch" name={key} checked={settings[key]} onChange={event => setSettings({ ...settings, [key]: event.currentTarget.checked })} />
            </label>)}
          </section>
        </div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready || noTask}>{copy.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <MachineTutorial title={copy.title} ready={phase === 'confirm'}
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
          <SessionSummary score={result} session={session} /></section>
        <p className="score-save-status" role="status">{IsHubGame() ? copy[saveState] : copy.localRecord}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button type="button" ref={retryRef} className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{copy.retry}</button>}
          <button className="btn btn-primary score-return-button" type="button" disabled={IsHubGame() && saveState === 'saving'} onClick={exit}>{leaveLabel}</button>
        </div>
        <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
          <section className="score-context"><h3>{copy.settings}</h3>
            <div className="training-config-summary">{summaryItems.map(item => <p key={item.label}><strong>{item.label}{en ? ': ' : '：'}</strong>{item.value}</p>)}</div>
          </section>
          <ScoreAnalysis language={lang} rounds={result.rounds} taskName={task => TaskTitle(tasks[task - 1], lang)} />
        </details>
      </div>
    </section>}
  </main>;
}
