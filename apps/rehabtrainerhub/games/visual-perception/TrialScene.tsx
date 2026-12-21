import { useLayoutEffect, useRef, useState } from 'react';
import { useT } from './i18n/useT';
import type { Settings } from './settings';
import type { Row } from './score';
import { Stimulus } from './Stimulus';
import { AdvanceLevel, Dimensions, FitTarget, MakeTrial, ScoreChoice, SymbolCode, feedbackDuration, positions, targetPools } from './trials';

type Stage = 'fixation' | 'target' | 'response' | 'feedback';

export function ExampleScene({ settings }: { settings: Settings }) {
  const { copy } = useT();
  const type = settings.stimulusType;
  const [target, other] = targetPools[type];
  return <section className="stimulus-field example-scene" inert aria-hidden="true">
    <span className="example-end field-action">{copy.end}</span>
    <span className="fixation-dot" />
    <span className="example-target"><Stimulus type={type} symbol={target} size={60}/></span>
    <div className="response-choices">{[target, type === 'vehicle' ? 'truck' : other].map(value =>
      <span className="response-choice" key={value}><Stimulus type={type} symbol={value} size={80}/></span>)}</div>
  </section>;
}

export function TrialScene({ settings, paused, fullscreen, canFullscreen, pauseControl, onControlsReady, onFullscreen, onFinish }: {
  settings: Settings; paused: boolean; fullscreen: boolean; canFullscreen: boolean; onFullscreen: () => void;
  pauseControl: React.ReactNode; onControlsReady: () => boolean; onFinish: (rows: Row[]) => void;
}) {
  const { copy } = useT();
  const [stage, setStage] = useState<Stage>('fixation');
  const [trial, setTrial] = useState(() => MakeTrial(settings.stimulusType));
  const [level, setLevel] = useState({ value: settings.initialValue, streak: 0 });
  const [correct, setCorrect] = useState(false);
  const [field, setField] = useState({ width: 0, height: 0 });
  const fieldRef = useRef<HTMLElement>(null);
  const answerRef = useRef<HTMLButtonElement>(null);
  const rows = useRef<Row[]>([]);
  const recorded = useRef(false);
  const displayed = useRef({ size: 0, distance: 0 });
  const dimensions = Dimensions(settings.adaptiveParam, level.value);
  const shown = FitTarget(dimensions.size, dimensions.distance, field.width, field.height, settings.stimulusType === 'vehicle');
  const [x, y] = positions[trial.position];
  useLayoutEffect(() => {
    const element = fieldRef.current!;
    const measure = () => setField({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (stage === 'target') displayed.current = { size: shown.size, distance: shown.distance };
  }, [stage, shown.size, shown.distance]);
  useLayoutEffect(() => {
    if (paused) {
      if (stage !== 'feedback') setStage('fixation');
      return;
    }
    if (stage === 'response') {
      if (!onControlsReady()) answerRef.current?.focus({ preventScroll: true });
      return;
    }
    if (stage === 'feedback') onControlsReady();
    const duration = stage === 'feedback' ? feedbackDuration : stage === 'fixation' ? settings.fixationDuration : settings.targetDuration;
    const timer = window.setTimeout(() => {
      if (stage === 'fixation') setStage('target');
      else if (stage === 'target') setStage('response');
      else if (rows.current.length >= settings.trialCount) onFinish(rows.current);
      else {
        recorded.current = false;
        setTrial(MakeTrial(settings.stimulusType));
        setStage('fixation');
      }
    }, duration);
    return () => window.clearTimeout(timer);
  }, [stage, paused, settings, onFinish, onControlsReady]);

  function Answer(side: 0 | 1) {
    if (recorded.current || paused || stage !== 'response') return;
    recorded.current = true;
    const match = ScoreChoice(trial, side);
    rows.current.push({ ...dimensions, shownSize: displayed.current.size, shownDistance: displayed.current.distance,
      position: trial.position, target: SymbolCode(settings.stimulusType, trial.target),
      choice: SymbolCode(settings.stimulusType, trial.choices[side]), correct: Number(match) });
    setCorrect(match);
    setLevel(AdvanceLevel(settings, level.value, level.streak, match));
    setStage('feedback');
  }
  return <section className={paused ? 'stimulus-field' : 'stimulus-field visual-perception-phase-playing'}
    ref={fieldRef} aria-label={copy.field} inert={paused} data-stage={stage}>
    {(stage === 'response' || stage === 'feedback') && <div className="field-toolbar">
      {canFullscreen && <button className="field-action" onClick={onFullscreen} aria-pressed={fullscreen}>{fullscreen ? copy.leaveFullscreen : copy.fullscreen}</button>}
      {pauseControl}
      <button className="field-action end-practice" onClick={() => onFinish(rows.current)}>{copy.end}</button>
    </div>}
    {stage === 'fixation' && <span className="fixation-dot" />}
    {stage === 'target' && <span className="target-symbol" data-symbol={trial.target} style={{
      left: 'calc(50% + ' + x * shown.distance + 'px)', top: 'calc(50% + ' + y * shown.distance + 'px)',
    }}><Stimulus type={settings.stimulusType} symbol={trial.target} size={shown.size}/></span>}
    {stage === 'response' && <div className="response-choices" role="group" aria-label={copy.choose}>
      {trial.choices.map((symbol, index) => <button type="button" key={index} ref={index === 0 ? answerRef : undefined}
        className="response-choice" data-symbol={symbol} onClick={() => Answer(index === 0 ? 0 : 1)}
        aria-label={copy.symbols[symbol as keyof typeof copy.symbols] ?? symbol}>
        <Stimulus type={settings.stimulusType} symbol={symbol} size={80}/>
      </button>)}
    </div>}
    {stage === 'feedback' && <p className="feedback" role="status" data-feedback={correct ? 'correct' : 'incorrect'}>{correct ? copy.correct : copy.incorrect}</p>}
  </section>;
}
