import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, options, ValidateSettings, type Settings } from './settings';
import { RestoreSettings } from './runtime/settingsMemory';
import { Advance, CreateSession, restMs, type Action, type Session } from './session';
import { BuildGameScore } from './score';
import { StageView } from './StageView';
import { stories } from './data/stories';
import { wordLists } from './data/lists';
import { ProgressLabel } from './progress';
import { StoryRecallTutorial } from './rules/StoryRecallTutorial';
import { TutorialSessions } from './rules/tutorialSteps';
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

export const MaterialFor = (lang: 'zh' | 'en') => lang === 'en'
  ? { stories: stories.en, lists: wordLists.en } : { stories: stories['zh-TW'], lists: wordLists['zh-TW'] };

function Options<Value extends string | number>({ legend, name, values, selected, labelFor, helpFor, onSelect }: {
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

export function StoryRecallGame() {
  const { lang, copy } = useT();
  const en = lang === 'en';
  const [phase, setPhase] = useState<Phase>('menu');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [settings, setSettings] = useState({ ...defaultSettings });
  const [ready, setReady] = useState(window.parent === window);
  const [session, setSession] = useState<Session | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [nextWords, setNextWords] = useState<number | null>(null);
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
  const restLeft = useRef(restMs);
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
    { label: copy.words, value: copy.wordsCount(activeSettings.words) },
    { label: copy.way, value: copy.ways[activeSettings.way] },
    { label: copy.answer, value: copy.answers[activeSettings.answer] },
    { label: copy.rest, value: copy.rests[activeSettings.rest] },
    { label: copy.text, value: copy.texts[activeSettings.text] },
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
    const result = BuildGameScore(runSettings.current, ended);
    phaseRef.current = 'results';
    jsPsychLifecycleRef.current?.finish({ rounds: ended.rows.length });
    DisposeAudioFeedback();
    LeaveFullscreen();
    setNextWords(null);
    setSaveState('saving');
    setSession(ended);
    setPhase('results');
    SendGameResult(result.config, result.score.summary, result.score.rounds);
  }, []);
  // Leaving part way keeps no record.
  const exit = useCallback(() => { reset(); void ExitGame(); }, [reset]);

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

  // The minute of rest only runs while the activity is on screen.
  const resting = phase === 'running' && session?.stage === 'rest' && !session.restOver;
  useEffect(() => {
    if (!resting) return;
    const since = performance.now();
    const timer = setTimeout(() => setSession(current => current && Advance(current, { type: 'restOver' })), restLeft.current);
    return () => {
      clearTimeout(timer);
      restLeft.current = Math.max(0, restLeft.current - (performance.now() - since));
    };
  }, [resting]);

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
  }, [session?.stage, session?.index, session?.revealed]);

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
    void jsPsychLifecycleRef.current?.start({ moduleId: 'brain:story-recall', onStart: () => {
      if (generation.current !== current) return;
      starting.current = false;
      SendGameEvent('active');
      const created = CreateSession(settings, MaterialFor(lang), Math.random, lang);
      // The story or list counts as used once it has been shown.
      const next = { ...settings, ...created.used };
      setSettings(next);
      SaveGameSettings(next);
      runSettings.current = next;
      changedAt.current = performance.now();
      restLeft.current = restMs;
      sessionRef.current = created;
      setSession(created);
      phaseRef.current = 'running';
      setPhase('running');
    } }).then(started => { if (!started && generation.current === current) starting.current = false; });
  };
  const apply = (from: Session, action: Action) => {
    const next = Advance(from, action);
    if (next === from) return false;
    sessionRef.current = next;
    if (next.stage === 'done') finish(next);
    else setSession(next);
    return true;
  };
  const act = (action: Action) => {
    const now = performance.now();
    if (phaseRef.current !== 'running' || !session || (action.type !== 'toggle' && now - changedAt.current < repeatGuardMs)) return;
    if (apply(session, action) && action.type !== 'toggle') changedAt.current = now;
  };
  useEffect(() => {
    if (phase !== 'running' || !session) return;
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const { stage, revealed } = session;
      // A focused button already answers the space bar itself.
      if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        if (stage === 'recall' && !revealed) act({ type: 'reveal' });
        else if (stage === 'study' || stage === 'finalIntro') act({ type: 'next' });
        else return;
      } else if (event.key === '1' || event.key === '2') {
        const value = Number(event.key === '1');
        if (stage === 'rest') act({ type: 'filler', value });
        else if (revealed && (stage === 'recall' || stage === 'check')) act({ type: 'judge', value });
        else return;
      } else return;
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
    focusedAfterPause.current = true;
    setPhase('running');
    phaseRef.current = 'running';
    RequestFullscreen();
  };
  const changeWords = (words: number) => {
    const next = { ...runSettings.current, words };
    setSettings(next);
    setNextWords(words);
    SaveGameSettings(next);
  };

  const result = phase === 'results' && session?.rows.length ? BuildGameScore(runSettings.current, session).score : null;
  const examples = TutorialSessions(settings, lang);
  const example = examples[phase === 'rules' ? tutorialStep : 0];
  const progress = shown ? ProgressLabel(shown, copy) : '';
  return <main id="game" ref={root} className={`story-phase-${phase} text-${activeSettings.text}`}>
    <div ref={display} className="jspsych-trial" hidden />
    {phase !== 'results' && <section className="practice-screen" inert={phase !== 'running'}>
      <header className="practice-header">
        <p className="round-progress">{progress}</p>
        <button ref={stopRef} type="button" id="stop" className="quiet-button" onClick={pause}>{en ? 'Stop' : '停止'}</button>
      </header>
      <StageView session={shown ?? example} onAction={act} />
    </section>}
    {phase === 'menu' && <dialog className="game-settings-dialog" ref={dialogRef} aria-labelledby="settings-title" onCancel={event => event.preventDefault()}>
      <form className="training-config training-panel" ref={formRef}
        onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.repeat) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="settings-title" tabIndex={-1}>{copy.title}</h2><p>{copy.settingsHelp}</p><p>{copy.stopNote}</p></header>
        <div className="training-config-body">
          <section className="training-setting"><h3>{en ? 'Practice' : '練習內容'}</h3>
            <Options legend={copy.way} name="way" values={options.way} selected={settings.way}
              labelFor={value => copy.ways[value]} helpFor={value => copy.wayHelp[value]} onSelect={way => setSettings({ ...settings, way })} />
            <Options legend={copy.words} name="words" values={options.words} selected={settings.words as 6 | 8 | 10 | 12}
              labelFor={copy.wordsCount} onSelect={words => setSettings({ ...settings, words })} />
            <Options legend={copy.answer} name="answer" values={options.answer} selected={settings.answer}
              labelFor={value => copy.answers[value]} helpFor={value => copy.answerHelp[value]} onSelect={answer => setSettings({ ...settings, answer })} />
          </section>
          <section className="training-setting"><h3>{en ? 'Break and text' : '休息與字級'}</h3>
            <Options legend={copy.rest} name="rest" values={options.rest} selected={settings.rest}
              labelFor={value => copy.rests[value]} onSelect={rest => setSettings({ ...settings, rest })} />
            <Options legend={copy.text} name="text" values={options.text} selected={settings.text}
              labelFor={value => copy.texts[value]} onSelect={text => setSettings({ ...settings, text })} />
            <p className="design-note">{copy.designValues}</p>
          </section>
        </div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready}>{copy.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <StoryRecallTutorial settings={settings} ready={phase === 'confirm'}
      summaryItems={summaryItems} onStep={setTutorialStep} onContinue={toConfirmation} onBack={toMenu} onStart={start} />}
    {phase === 'paused' && <dialog ref={pauseDialog} className="training-panel game-interrupt-panel" role="dialog" aria-modal="true"
      aria-labelledby="pause-title" onCancel={event => event.preventDefault()}>
      <header className="training-config-header"><h2 id="pause-title">{en ? 'Paused' : '已暫停'}</h2></header>
      <div className="training-config-body"><p>{copy.pausedHelp}</p>
        <p role="status">{confirmingExit && (en ? 'Press Esc again to end the game' : '再按一次 Esc 結束遊戲')}</p></div>
      <footer className="config-actions"><button type="button" className="btn btn-ghost" onClick={exit}>{en ? 'End activity' : '結束活動'}</button>
        <button type="button" className="btn btn-primary" id="resume" onClick={resume}>{en ? 'Continue' : '繼續'}</button></footer>
    </dialog>}
    {phase === 'results' && session && result && <section className="experiment-results" aria-labelledby="results-title">
      <header className="score-header training-config-header"><h1 id="results-title" tabIndex={-1}>{en ? 'Session results' : '當次成果'}</h1><p>{copy.title}</p></header>
      <div className="training-config-body">
        <section className="score-priority"><h2 className="score-complete">{copy.complete}</h2>
          <SessionSummary summary={result.summary} session={session} onWords={changeWords} /></section>
        <p className="next-note" role="status">{nextWords !== null && copy.wordsSaved(nextWords)}</p>
        <p className="score-save-status" role="status">{IsHubGame() ? copy[saveState] : copy.localRecord}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button type="button" ref={retryRef} className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{copy.retry}</button>}
          <button className="btn btn-primary score-return-button" type="button" disabled={IsHubGame() && saveState === 'saving'} onClick={exit}>{leaveLabel}</button>
        </div>
        <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
          <section className="score-context"><h3>{copy.settings}</h3>
            <div className="training-config-summary">{summaryItems.map(item => <p key={item.label}><strong>{item.label}{en ? ': ' : '：'}</strong>{item.value}</p>)}</div>
          </section>
          <ScoreAnalysis language={lang} answer={session.answer} rounds={result.rounds} nameOf={word => session.words[word - 1].text} />
        </details>
      </div>
    </section>}
  </main>;
}
