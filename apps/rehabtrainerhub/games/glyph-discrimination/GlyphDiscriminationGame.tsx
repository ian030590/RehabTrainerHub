import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, ranges, ValidateSettings, type Settings } from './settings';
import { RestoreSettings } from './runtime/settingsMemory';
import { CreateTrials, type Trial } from './trials';
import { pairs } from './data/glyphs';
import { AnswerTrial, BuildGameScore, type Answer } from './score';
import { Glyph } from './Glyph';
import { TrialView, type Stage } from './TrialView';
import { GlyphDiscriminationTutorial } from './rules/GlyphDiscriminationTutorial';
import { SessionSummary } from './SessionSummary';
import { ScoreAnalysis } from './ScoreAnalysis';
import { JsPsychExternalLifecycle } from './runtime/jsPsychLifecycle';
import { ExitGame, GuardFullscreenPause, IsHubGame, OnSavedSettings, RegisterGameEscape, RetryGameSave, SaveGameSettings, SendGameEvent, SendGameResult } from './runtime/hubBridge';
import { DisposeAudioFeedback, PlayMidiMusic, StopMidiMusic } from './runtime/soundManager';
import { backgroundMusic, backgroundMusicOptions } from './music';

type Phase = 'menu' | 'rules' | 'confirm' | 'running' | 'edit' | 'paused' | 'results';
type SaveState = 'saving' | 'saved' | 'error';
const example: Trial = { pair: pairs[0], answer: pairs[0].a, options: [pairs[0].a, pairs[0].b] };

function LeaveFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}

export function GlyphDiscriminationGame() {
  const { lang, copy } = useT();
  const en = lang === 'en';
  const [phase, setPhase] = useState<Phase>('menu');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [stage, setStage] = useState<Stage>('cue');
  const [settings, setSettings] = useState({ ...defaultSettings });
  const [ready, setReady] = useState(window.parent === window);
  const [index, setIndex] = useState(0);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [rows, setRows] = useState<Answer[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [confirmingExit, setConfirmingExit] = useState(false);
  const runSettings = useRef(settings);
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
  const revealedAt = useRef(0);
  const pausedAt = useRef(0);
  const locked = useRef(false);
  const focusedAfterPause = useRef(false);
  const trial = trials[index] ?? example;
  const playingView = phase === 'running' || phase === 'edit' || phase === 'paused';
  const leaveLabel = IsHubGame() ? (en ? 'Back to lobby' : '返回大廳') : (en ? 'Back to entry' : '返回入口');
  const summarySettings = phase === 'results' ? runSettings.current : settings;
  const summaryItems = [
    { label: copy.level, value: summarySettings.level + '・' + copy.levels[summarySettings.level - 1] },
    { label: copy.glyphSize, value: summarySettings.glyphSize + ' px' },
    { label: copy.optionGap, value: summarySettings.optionGap + ' px' },
    { label: copy.questionCount, value: summarySettings.questionCount.toString() },
    { label: copy.shuffle, value: summarySettings.shuffle ? copy.on : copy.off },
    { label: copy.feedback, value: summarySettings.feedback ? copy.on : copy.off },
  ];

  const reset = useCallback(() => {
    generation.current++;
    starting.current = false;
    phaseRef.current = 'menu';
    jsPsychLifecycleRef.current?.abort({ reason: 'configure' });
    DisposeAudioFeedback();
    LeaveFullscreen();
    setPhase('menu');
    setTrials([]);
    setRows([]);
    setStage('cue');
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
    if (phaseRef.current === 'running') return stage === 'feedback' ? 'feedback' : 'playing';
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
  }), [stage, confirmingExit, pause, exit]);

  useLayoutEffect(() => {
    phaseRef.current = phase;
    if (phase === 'menu' || phase === 'edit') dialogRef.current?.showModal();
    if (phase === 'paused') {
      pauseDialog.current?.showModal();
      pauseDialog.current?.querySelector<HTMLButtonElement>('#resume')?.focus();
    }
    if (phase === 'results') root.current?.querySelector<HTMLElement>('#results-title')?.focus();
    if (phase === 'running') {
      if (focusedAfterPause.current) {
        stopRef.current?.focus();
        focusedAfterPause.current = false;
      } else {
        const selector = stage === 'cue' ? '#reveal' : stage === 'feedback' ? '#next-question' : '[data-glyph]';
        root.current?.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
      }
    }
  }, [phase, stage, index]);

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
  const requestFullscreen = () => {
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      const current = generation.current;
      void root.current?.requestFullscreen().then(() => {
        if (generation.current !== current || !['running', 'paused', 'confirm'].includes(phaseRef.current)) LeaveFullscreen();
      }).catch(() => undefined);
    }
  };
  const newTrials = () => {
    runSettings.current = { ...settings };
    setTrials(CreateTrials(settings));
    setRows([]);
    setIndex(0);
    setStage('cue');
    locked.current = false;
    setPhase('running');
  };
  const start = () => {
    if (starting.current || !ready || !ValidateSettings(settings)) return;
    if (!jsPsychLifecycleRef.current) return;
    starting.current = true;
    const current = ++generation.current;
    requestFullscreen();
    void jsPsychLifecycleRef.current?.start({ moduleId: 'vision:glyph-discrimination', onStart: () => {
      if (generation.current !== current) return;
      starting.current = false;
      SendGameEvent('active');
      newTrials();
    } }).then(started => { if (!started && generation.current === current) starting.current = false; });
  };
  const advance = (answers: Answer[]) => {
    if (index + 1 < trials.length) {
      setIndex(index + 1);
      setStage('cue');
      return;
    }
    const result = BuildGameScore(runSettings.current, answers);
    phaseRef.current = 'results';
    jsPsychLifecycleRef.current?.finish({ rounds: answers.length });
    DisposeAudioFeedback();
    LeaveFullscreen();
    setSaveState('saving');
    setPhase('results');
    SendGameResult(result.config, result.score.summary, result.score.rounds);
  };
  const reveal = () => {
    if (phaseRef.current !== 'running' || stage !== 'cue') return;
    revealedAt.current = performance.now();
    locked.current = false;
    setStage('options');
  };
  const answer = (char: string) => {
    if (phaseRef.current !== 'running' || stage !== 'options' || locked.current) return;
    locked.current = true;
    const response = AnswerTrial(trial, char, revealedAt.current, performance.now(), settings);
    const answers = [...rows, response];
    setRows(answers);
    if (settings.feedback) setStage('feedback');
    else advance(answers);
  };
  const confirmSettings = () => {
    if (!ready || !formRef.current?.reportValidity() || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    if (phase === 'edit') {
      setPhase('running');
      if (stage === 'feedback' && !settings.feedback) advance(rows);
      return;
    }
    setTutorialStep(0);
    setPhase('rules');
  };
  const edit = () => {
    phaseRef.current = 'edit';
    setPhase('edit');
    LeaveFullscreen();
  };
  const resume = () => {
    setConfirmingExit(false);
    if (stage === 'options') revealedAt.current += performance.now() - pausedAt.current;
    focusedAfterPause.current = true;
    setPhase('running');
    phaseRef.current = 'running';
    requestFullscreen();
  };

  const result = phase === 'results' ? BuildGameScore(runSettings.current, rows).score : null;
  return <main id="game" ref={root} className={'glyph-phase-' + (phase === 'running' ? 'playing' : phase)}>
    <div ref={display} className="jspsych-trial" hidden />
    {phase !== 'results' && <section className="practice-screen" inert={phase !== 'running'}>
      <header className="practice-header">
        <div className="practice-heading"><h2>{copy.title}</h2><p>{summaryItems[0].label} {summaryItems[0].value}</p></div>
        <div className="practice-controls">
          <button ref={stopRef} type="button" id="stop" onClick={pause}>{en ? 'Stop' : '停止'}</button>
          <button type="button" id="edit-settings" onClick={edit}><span aria-hidden="true">⚙︎ </span>{copy.openSettings}</button></div>
      </header>
      <div className="practice-field">
        <TrialView trial={playingView ? trial : example} settings={settings}
          stage={playingView ? stage : phase === 'menu' || (phase === 'rules' && tutorialStep === 0) ? 'cue' : 'options'} answer={stage === 'feedback' && playingView ? rows[index] : null}
          isLast={index + 1 === trials.length} onReveal={reveal} onAnswer={answer} onNext={() => advance(rows)} />
      </div>
      <p className="question-progress">{copy.progress(playingView ? index + 1 : 1, playingView ? trials.length : settings.questionCount)}</p>
    </section>}
    {(phase === 'menu' || phase === 'edit') && <dialog className="game-settings-dialog" ref={dialogRef} aria-labelledby="settings-title" onCancel={event => event.preventDefault()}>
      <form className="training-config training-panel" ref={formRef}
        onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.repeat) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="settings-title">{copy.settings}</h2><p>{copy.settingsHelp}</p></header>
        <div className="training-config-body"><section className="training-setting"><h3 id="level-label">{copy.level}</h3>
          <div className="levels" role="radiogroup" aria-labelledby="level-label">
            {copy.levels.map((label, i) => <label key={i} className="level-option">
              <input type="radio" name="level" value={i + 1} checked={settings.level === i + 1} onChange={() => setSettings({ ...settings, level: i + 1 })} />
              <span><span>{copy.level} {i + 1}・{label}</span><small>{copy.descriptions[i]}</small></span>
            </label>)}
          </div></section>
          <section className="training-setting"><h3>{en ? 'Characters and questions' : '文字與題目'}</h3>
            {(Object.keys(ranges) as (keyof typeof ranges)[]).map(key => <label className="range-field" key={key}>
              <span>{copy[key]} <output>{settings[key]} {key === 'questionCount' ? copy.questions : 'px'}</output></span>
              <input type="range" name={key} {...ranges[key]} value={settings[key]}
                onChange={event => setSettings({ ...settings, [key]: Number(event.currentTarget.value) })} />
            </label>)}
            {(['shuffle', 'feedback'] as const).map(key => <label key={key} className="switch-field">
              <span>{copy[key]}<small>{key === 'shuffle' ? copy.shuffleHelp : copy.feedbackHelp}</small></span>
              <input type="checkbox" role="switch" name={key} checked={settings[key]} onChange={event => setSettings({ ...settings, [key]: event.currentTarget.checked })} />
            </label>)}
          </section></div>
        <footer className="config-actions"><div className="training-config-navigation-buttons">
          {phase === 'edit' ? <button className="btn btn-ghost" type="button" onClick={() => {
            if (ValidateSettings(settings)) { SaveGameSettings(settings); newTrials(); }
          }}>{copy.restart}</button> : <button className="btn btn-ghost" type="button" onClick={exit}>{leaveLabel}</button>}
          <button className="btn btn-primary" type="button" onClick={confirmSettings} disabled={!ready}>{phase === 'edit' ? copy.done : copy.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'rules' || phase === 'confirm') && <GlyphDiscriminationTutorial title={copy.title} ready={phase === 'confirm'}
      summaryItems={summaryItems} onStep={setTutorialStep} onContinue={toConfirmation} onBack={toMenu} onStart={start} />}
    {phase === 'paused' && <dialog ref={pauseDialog} className="training-panel game-interrupt-panel" role="dialog" aria-modal="true"
      aria-labelledby="pause-title" onCancel={event => event.preventDefault()}>
      <header className="training-config-header"><h2 id="pause-title">{en ? 'Paused' : '已暫停'}</h2></header>
      <div className="training-config-body"><p>{en ? 'Ending now discards this session.' : '現在結束就不會保存這次紀錄。'}</p>
        <p role="status">{confirmingExit && (en ? 'Press Esc again to end the game' : '再按一次 Esc 結束遊戲')}</p></div>
      <footer className="config-actions"><button className="btn btn-ghost" onClick={exit}>{en ? 'End activity' : '結束活動'}</button>
        <button className="btn btn-primary" id="resume" onClick={resume}>{en ? 'Continue' : '繼續'}</button></footer>
    </dialog>}
    {phase === 'results' && result && <section className="experiment-results" aria-labelledby="results-title">
      <header className="score-header training-config-header"><h2 id="results-title" tabIndex={-1}>{en ? 'Session results' : '當次成果'}</h2><p>{copy.title}</p></header>
      <div className="training-config-body">
        <section className="score-priority"><p className="score-complete">{en ? 'Practice complete' : '本次練習完成'}</p>
          <SessionSummary summary={result.summary} /></section>
        <p className="score-save-status" role="status">{IsHubGame() ? copy[saveState] : en ? 'Results for this session only.' : '此處顯示本次練習結果。'}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button ref={retryRef} className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{copy.retry}</button>}
          <button className="btn btn-primary score-return-button" disabled={IsHubGame() && saveState !== 'saved'} onClick={exit}>{leaveLabel}</button>
        </div>
        <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
          <section className="score-context"><h3>{copy.settings}</h3>
            {summaryItems.map(item => <p key={item.label}><strong>{item.label}：</strong>{item.value}</p>)}
          </section>
          <ScoreAnalysis language={lang} rounds={result.rounds} renderGlyph={char => <span className="result-glyph"><Glyph char={char} /></span>} />
        </details>
      </div>
    </section>}
  </main>;
}
