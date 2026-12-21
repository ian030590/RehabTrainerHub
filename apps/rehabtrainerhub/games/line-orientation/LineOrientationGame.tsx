import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initJsPsych } from 'jspsych';
import { useT } from './i18n/useT';
import { defaultSettings, ValidateSettings } from './settings';
import { AnswerKey, FeedbackDelay, MakeTrials, PreviewTrial, type Answer, type Trial } from './trials';
import { BuildGameScore } from './score';
import { LineBoard } from './LineBoard';
import { SettingControls } from './SettingControls';
import { SessionSummary } from './SessionSummary';
import { ScoreAnalysis } from './ScoreAnalysis';
import { LineOrientationTutorial } from './rules/LineOrientationTutorial';
import { RestoreSettings } from './runtime/settingsMemory';
import { JsPsychExternalLifecycle } from './runtime/jsPsychLifecycle';
import { RegisterGameEscape, ExitGame, GuardFullscreenPause, IsHubGame, OnSavedSettings,
  RetryGameSave, SaveGameSettings, SendGameEvent, SendGameResult } from './runtime/hubBridge';
import { DisposeAudioFeedback, PlayMidiMusic, PlaySuccessSound, PlayFailureSound, PrepareAudioFeedback, StopMidiMusic } from './runtime/soundManager';
import { backgroundMusic, backgroundMusicOptions } from './music';

type Phase = 'menu' | 'rules' | 'confirm' | 'running' | 'feedback' | 'paused' | 'results';
type SaveState = 'saving' | 'saved' | 'error';

export function LineOrientationGame() {
  const { lang, copy: t } = useT();
  const en = lang === 'en';
  const [phase, setPhase] = useState<Phase>('menu');
  const [settings, setSettings] = useState(defaultSettings);
  const [ready, setReady] = useState(window.parent === window);
  const [startError, setStartError] = useState(false);
  const [connectionLost, setConnectionLost] = useState(false);
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saving');
  const [trials, setTrials] = useState<Trial[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [index, setIndex] = useState(0);
  const game = useRef<HTMLElement>(null);
  const jsPsychDisplay = useRef<HTMLDivElement>(null);
  const jsPsychLifecycleRef = useRef<JsPsychExternalLifecycle | null>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const pauseDialog = useRef<HTMLDialogElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const returnStopFocus = useRef(false);
  const generation = useRef(0);
  const fullscreenRequest = useRef<{ entered: boolean } | null>(null);
  const fullscreenExit = useRef<Promise<void> | null>(null);
  const starting = useRef(false);
  const locked = useRef(false);
  const replay = useRef(false);
  const current = trials[index];
  const choice = answers[index]?.chosenIndex;

  const leaveFullscreen = useCallback(() => {
    fullscreenRequest.current = null;
    if (document.fullscreenElement) fullscreenExit.current = document.exitFullscreen().catch(() => undefined);
  }, []);

  function RequestFullscreen() {
    const target = game.current;
    if (!document.fullscreenEnabled || !target?.requestFullscreen) return;
    const request = { entered: false };
    fullscreenRequest.current = request;
    // Request in the click handler. The previous run may still be releasing the same element.
    void Promise.all([target.requestFullscreen(), fullscreenExit.current]).then(() => {
      if (fullscreenRequest.current === request) request.entered = document.fullscreenElement === target;
      else if (!fullscreenRequest.current && document.fullscreenElement === target) leaveFullscreen();
    }).catch(() => {
      if (fullscreenRequest.current === request) fullscreenRequest.current = null;
    });
  }

  const reset = useCallback(() => {
    generation.current++;
    starting.current = false;
    locked.current = false;
    jsPsychLifecycleRef.current?.abort({ reason: 'reset' });
    DisposeAudioFeedback();
    leaveFullscreen();
    setStartError(false);
    setTrials([]);
    setAnswers([]);
    setIndex(0);
    setConfirmingExit(false);
  }, [leaveFullscreen]);

  const backToSettings = useCallback(() => { reset(); setPhase('menu'); }, [reset]);
  const showConfirmation = useCallback(() => setPhase('confirm'), []);
  const exit = useCallback(() => {
    reset();
    setPhase('menu');
    void ExitGame();
  }, [reset]);

  useEffect(() => {
    const lifecycle = new JsPsychExternalLifecycle(initJsPsych({ display_element: jsPsychDisplay.current!, use_webaudio: false }));
    jsPsychLifecycleRef.current = lifecycle;
    const unsubscribe = OnSavedSettings(saved => {
      setSettings(RestoreSettings(saved, defaultSettings, ValidateSettings) ?? defaultSettings);
      setReady(true);
    });
    const configure = () => {
      reset();
      setPhase(replay.current ? 'confirm' : 'menu');
      replay.current = false;
    };
    const saved = (event: Event) => setSaveState((event as CustomEvent<SaveState>).detail);
    const disconnected = () => { backToSettings(); setReady(false); setConnectionLost(true); };
    window.addEventListener('game:configure', configure);
    window.addEventListener('game:disconnect', disconnected);
    window.addEventListener('game:saved', saved);
    window.addEventListener('pagehide', backToSettings);
    return () => {
      unsubscribe();
      window.removeEventListener('game:configure', configure);
      window.removeEventListener('game:disconnect', disconnected);
      window.removeEventListener('game:saved', saved);
      window.removeEventListener('pagehide', backToSettings);
      generation.current++;
      lifecycle.dispose();
      jsPsychLifecycleRef.current = null;
      DisposeAudioFeedback();
      leaveFullscreen();
    };
  }, [backToSettings, reset, leaveFullscreen]);

  useEffect(() => {
    if (phase === 'running' && backgroundMusic) void PlayMidiMusic(backgroundMusic, backgroundMusicOptions).catch(() => undefined);
    else StopMidiMusic();
    return StopMidiMusic;
  }, [phase]);

  const pause = useCallback(() => {
    locked.current = true;
    DisposeAudioFeedback();
    setConfirmingExit(false);
    setPhase('paused');
  }, []);

  useEffect(() => {
    if (phase !== 'running' && phase !== 'feedback') return;
    const fullscreenChanged = () => {
      const request = fullscreenRequest.current;
      if (request?.entered && !document.fullscreenElement) {
        request.entered = false;
        GuardFullscreenPause();
        pause();
      }
    };
    const visibilityChanged = () => { if (document.hidden) pause(); };
    document.addEventListener('fullscreenchange', fullscreenChanged);
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreenChanged);
      document.removeEventListener('visibilitychange', visibilityChanged);
    };
  }, [phase, pause]);

  useLayoutEffect(() => {
    if (phase === 'menu') settingsDialog.current?.showModal();
    if (phase === 'paused') { pauseDialog.current?.showModal(); resumeRef.current?.focus(); }
    if (phase === 'running') {
      if (returnStopFocus.current) stopRef.current?.focus();
      else game.current?.querySelector<HTMLElement>('.candidate')?.focus({ preventScroll: true });
      returnStopFocus.current = false;
    }
    if (phase === 'results') game.current?.querySelector<HTMLElement>('#results-title')?.focus();
  }, [phase]);

  useLayoutEffect(() => {
    if (phase === 'results' && saveState === 'error') retryRef.current?.focus();
  }, [phase, saveState]);

  useLayoutEffect(() => RegisterGameEscape(() => {
    if (phase === 'running') return 'playing';
    if (phase === 'paused' && confirmingExit) return 'confirm-exit';
    return phase;
  }, {
    pause, confirmExit: () => { setConfirmingExit(true); resumeRef.current?.focus(); },
    exit, focusRetry: () => retryRef.current?.focus(),
  }), [phase, confirmingExit, exit, pause]);

  const confirmSettings = () => {
    if (!ready || !form.current?.reportValidity() || !ValidateSettings(settings)) return;
    SaveGameSettings(settings);
    setPhase('rules');
  };

  function Start() {
    if (starting.current || !ready || !ValidateSettings(settings)) return;
    starting.current = true;
    setStartError(false);
    const ticket = ++generation.current;
    PrepareAudioFeedback();
    RequestFullscreen();
    const failed = () => {
      if (ticket !== generation.current) return;
      starting.current = false;
      setStartError(true);
      DisposeAudioFeedback();
      leaveFullscreen();
    };
    void jsPsychLifecycleRef.current?.start({
      moduleId: 'vision:line-orientation',
      onStart: () => {
        if (ticket !== generation.current) { jsPsychLifecycleRef.current?.abort({ reason: 'cancelled' }); return; }
        starting.current = false;
        locked.current = false;
        setTrials(MakeTrials(settings));
        setIndex(0);
        setAnswers([]);
        SendGameEvent('active');
        setPhase('running');
      },
    }).then(started => { if (!started) failed(); }).catch(failed);
  }

  const finish = useCallback(() => {
    if (answers.length === 0) { backToSettings(); return; }
    const { config, score } = BuildGameScore(settings, answers);
    locked.current = true;
    jsPsychLifecycleRef.current?.finish(score.summary);
    DisposeAudioFeedback();
    setSaveState('saving');
    setPhase('results');
    leaveFullscreen();
    SendGameResult(config, score.summary, score.rounds);
  }, [answers, settings, backToSettings, leaveFullscreen]);

  const answer = useCallback((position: number) => {
    if (locked.current || phase !== 'running' || !current || position < 0 || position >= current.angles.length) return;
    locked.current = true;
    setAnswers(previous => [...previous, { trial: current, chosenIndex: position }]);
    setPhase('feedback');
    try {
      if (position === current.correctIndex) PlaySuccessSound();
      else PlayFailureSound();
    } catch {
      DisposeAudioFeedback();
    }
    if (window.parent === window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigator.vibrate?.(position === current.correctIndex ? 16 : [10, 50, 10]);
    }
  }, [current, phase]);

  useEffect(() => {
    if (phase !== 'running') return;
    const keydown = (event: KeyboardEvent) => {
      const position = AnswerKey(event.key, current.angles.length);
      if (position === null) return;
      event.preventDefault();
      answer(position);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [phase, current, answer]);

  useEffect(() => {
    if (phase !== 'feedback') return;
    const timer = window.setTimeout(() => {
      if (index + 1 === trials.length) finish();
      else { setIndex(index + 1); locked.current = false; setPhase('running'); }
    }, FeedbackDelay(choice === current.correctIndex));
    return () => window.clearTimeout(timer);
  }, [phase, index, trials.length, choice, current, finish]);

  function Resume() {
    setConfirmingExit(false);
    returnStopFocus.current = true;
    locked.current = choice !== undefined;
    PrepareAudioFeedback();
    if (!document.fullscreenElement) RequestFullscreen();
    setPhase(choice === undefined ? 'running' : 'feedback');
  }

  const preview = PreviewTrial(settings);
  const live = phase === 'running' || phase === 'paused' || phase === 'feedback';
  const summaryItems = [
    { label: t.mode, value: t[settings.mode] },
    { label: t.choices, value: en ? String(settings.choiceCount) : settings.choiceCount + ' 選 1' },
    { label: t.angle, value: settings.angleDiff + '°' },
    { label: t.count, value: String(settings.totalQuestions) },
  ];
  const result = phase === 'results' && answers.length ? BuildGameScore(settings, answers) : null;
  const settingsLine = [
    settings.totalQuestions + (en ? ' questions' : ' 題'),
    en ? settings.choiceCount + ' choices' : settings.choiceCount + ' 選 1',
    settings.angleDiff + '°', t[settings.mode],
  ].join(' · ');
  const leaveLabel = IsHubGame() ? t.lobby : t.backSettings;
  return <main ref={game} id="game" className={'line-orientation-phase-' + (phase === 'running' ? 'playing' : phase)}>
    <div className="jspsych-trial" ref={jsPsychDisplay} aria-hidden="true" />
    {phase !== 'results' && <div className="practice-scene" inert={phase !== 'running' && phase !== 'feedback'} aria-hidden={!live}>
      <LineBoard mode={settings.mode} trial={live ? current : preview} count={settings.totalQuestions} index={live ? index : 0}
        choice={live ? choice : undefined} onAnswer={phase === 'running' ? answer : undefined}
        stop={<button ref={stopRef} id="stop" type="button" disabled={phase === 'feedback'} onClick={pause}>{en ? 'Stop' : '停止'}</button>} />
    </div>}
    {phase === 'menu' && <dialog ref={settingsDialog} className="game-settings-dialog training-panel" aria-labelledby="settings-title">
      <form className="training-config" ref={form} onSubmit={event => { event.preventDefault(); confirmSettings(); }}
        onKeyDown={event => { if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); confirmSettings(); } }}>
        <header className="training-config-header"><h2 id="settings-title">{t.titleFirst}{en ? ' ' : ''}<span>{t.titleLast}</span></h2>
          <p>{t.description}</p>
          {connectionLost && <p role="alert">{en ? 'The connection closed. Reopen the activity to continue.' : '連線已中斷，請重新開啟活動。'}</p>}</header>
        <div className="training-config-body"><section className="training-setting">
          <SettingControls settings={settings} onChange={setSettings} />
        </section>
        <p className="settings-audio-note">{en ? 'A tone plays after each answer.' : '每次作答後會播放提示音。'}</p></div>
        <footer className="config-actions"><p className="settings-overview">{settingsLine}</p>
          <div className="training-config-navigation-buttons">
          <button type="button" className="btn btn-ghost" onClick={exit}>{leaveLabel}</button>
          <button className="btn btn-primary" type="button" onClick={confirmSettings} id="confirm-settings" disabled={!ready}>{t.confirm}</button>
        </div></footer>
      </form>
    </dialog>}
    {(phase === 'confirm' || phase === 'rules') && <LineOrientationTutorial ready={phase === 'confirm'} settings={settings}
      summaryItems={summaryItems} onContinue={showConfirmation} onBack={backToSettings} onStart={Start} error={startError} />}
    {phase === 'paused' && <dialog className="training-panel game-interrupt-panel" role="dialog" aria-modal="true"
      aria-labelledby="pause-title" ref={pauseDialog} onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) Resume();
      }}>
      <h2 id="pause-title">{en ? 'Paused' : '已暫停'}</h2>
      <p>{t.pauseTitle}</p>
      <p>{answers.length === 0 ? t.zero : en ? `You have answered ${answers.length} questions. End now to see your results.` : `已作答 ${answers.length} 題。現在結束可查看當次結果。`}</p>
      {confirmingExit && <p role="status">{en ? 'Press Esc again to end the game' : '再按一次 Esc 結束遊戲'}</p>}
      <div className="pause-actions">
        <button className="btn btn-primary" ref={resumeRef} id="resume" type="button" onClick={Resume}>{en ? 'Continue' : '繼續'}</button>
        <button className="btn btn-ghost" type="button" title={en ? 'End activity' : '結束活動'} onClick={finish}>{answers.length ? t.endResults : t.backSettings}</button>
      </div>
    </dialog>}
    {result && <section className="experiment-results" data-mode={settings.mode} aria-labelledby="results-title">
      <header className="score-header training-config-header"><h2 id="results-title" tabIndex={-1}>{en ? 'Session results' : '當次成果'}</h2>
        <p>{settingsLine}</p></header>
      <div className="training-config-body">
        <section className="score-priority"><h3 className="score-complete">{result.score.summary.endedEarly ? t.early + ' · ' + result.score.summary.answered + ' / ' + settings.totalQuestions : t.full}</h3>
          <SessionSummary result={result} settings={settings} /></section>
        <p className="score-save-status" role="status">{IsHubGame() ? t[saveState] : t.local}</p>
        <div className="score-actions">
          {IsHubGame() && saveState === 'error' && <button type="button" ref={retryRef} className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{t.retry}</button>}
          <button type="button" className="btn btn-primary score-return-button" onClick={exit} disabled={IsHubGame() && saveState === 'saving'}>{leaveLabel}</button>
        </div>
        {!IsHubGame() && <button className="btn btn-ghost replay" type="button" onClick={() => { replay.current = true; void ExitGame(); }}>{t.again}</button>}
        <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
          <section className="score-context"><h3>{t.resultTitle}</h3><p>{t.progress} {result.score.summary.answered} / {settings.totalQuestions}</p></section>
          <ScoreAnalysis rounds={result.score.rounds} language={lang} />
        </details>
      </div>
    </section>}
  </main>;
}
