// Game-owned moving-card runtime.
/**
 * jsPsych Custom Plugin: pixi-moving-card
 *
 * Uses PixiJS v8 to render the Moving Card training game.
 * Each jsPsych trial = one round (find the matching letters).
 *
 * IMPORTANT: trial() must NOT be async!
 * In jsPsych v8, async trial() auto-finishes when the Promise resolves.
 * We need jsPsych to wait for our explicit finishTrial() call.
 *
 * Responsive design:
 * - resizeTo: container element (canvas auto-tracks size)
 * - All coordinates relative to app.screen.width / app.screen.height
 * - No hardcoded pixel positions
 */
import { JsPsych, ParameterType } from 'jspsych';
import type { JsPsychPlugin, TrialType } from 'jspsych';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { pixiColors, typography } from './runtime/theme';
import { ShuffleArray, GenerateRandomLetters } from './gameUtils';
import { ChooseMovingCardRotation, CreateMovingCardOptionLayout, GetMovingCardSearchBounds, type SafeAreaInsets } from './cardLayout';
import { PixelFromMillimeter } from './settings';
import { soundManager } from './runtime/soundManager';
import { IsMovingCardPaused } from './runtime/pauseState';
import {
  AttachPixiTrialCanvas,
  CleanupPixiTrial,
  CreatePixiTrialContainer,
  RunPixiTrial,
  pixiRuntimeScopes,
} from './runtime/pixiPool';

// ── Plugin Info ──
const info = {
  name: 'pixi-moving-card',
  version: '1.0.0',
  parameters: {
    language: { type: ParameterType.STRING, default: 'zh' },
    calibration_length_mm: { type: ParameterType.FLOAT, default: 149 },
    target_letters: {
      type: ParameterType.STRING,
      default: '',
    },
    option_count: {
      type: ParameterType.INT,
      default: 18,
    },
    difficulty: {
      type: ParameterType.STRING,
      default: 'beginner',
    },
    move_interval_ms: {
      type: ParameterType.INT,
      default: 800,
    },
    target_size_mm: {
      type: ParameterType.FLOAT,
      default: 15,
    },
    option_size_mm: {
      type: ParameterType.FLOAT,
      default: 10,
    },
    round_number: {
      type: ParameterType.INT,
      default: 1,
    },
    total_rounds: {
      type: ParameterType.INT,
      default: 5,
    },
  },
  data: {
    rt: { type: ParameterType.INT },
    correct: { type: ParameterType.BOOL },
    target: { type: ParameterType.STRING },
    response: { type: ParameterType.STRING },
  },
} as const;

type Info = typeof info;

interface GameOption {
  letters: string;
  isCorrect: boolean;
  container: Container;
  label: Text;
  redraw: () => void;
  currentX: number;
  currentY: number;
}

// ── Responsive Layout Constants ──
const gridCols = 5;
const moveDurationMs = 300;
const movingCardPixiScope = pixiRuntimeScopes.movingCard;
const movingCardContainerStyle = 'width:100%;height:100%;position:absolute;top:0;left:0;overflow:hidden;background:var(--game-background);';

function CreateSafeAreaProbe(container: HTMLElement): HTMLDivElement {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
  container.appendChild(probe);
  return probe;
}

function ReadSafeAreaInsets(probe: HTMLElement): SafeAreaInsets {
  const style = window.getComputedStyle(probe);
  return {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
}

class PixiMovingCardPlugin implements JsPsychPlugin<Info> {
  static info = info;

  constructor(private jsPsych: JsPsych) {}

  /**
   * MUST NOT be async! jsPsych v8 auto-finishes async trials.
   * Instead, we use .then() for PixiJS init and call finishTrial() explicitly.
   */
  trial(displayElement: HTMLElement, trial: TrialType<Info>): void {
    const self = this;

    // ── State (captured by closure) ──
    const target = (trial.target_letters as string) || GenerateRandomLetters(2);
    const diff = trial.difficulty as string;
    const optionCount = trial.option_count as number;
    const gridRows = Math.max(4, Math.ceil((optionCount + 1) / gridCols));
    const english = trial.language === 'en';
    let feedbackTimerId: ReturnType<typeof setTimeout> | null = null;
    const animationFrames = new Set<number>();
    let moveTimerId: ReturnType<typeof setInterval> | null = null;
    let trialEnded = false;
    let attempts = 0;
    let wrongAttempts = 0;
    let paused = IsMovingCardPaused();
    let activeApp: Application | null = null;
    let cleanupScene: (() => void) | null = null;

    const pauseTrial = () => {
      if (paused || trialEnded) return;
      paused = true;
      cleanupScene?.();
      activeApp?.ticker.stop();
    };
    const resumeTrial = () => {
      if (!paused || trialEnded) return;
      paused = false;
      attempts = 0;
      wrongAttempts = 0;
      activeApp?.ticker.start();
      if (activeApp) runWithApp(activeApp);
    };
    const abortTrial = () => {
      if (trialEnded) return;
      trialEnded = true;
      cleanupScene?.();
      if (paused) activeApp?.ticker.start();
      window.removeEventListener('game:abort', abortTrial);
      window.removeEventListener('game:pause', pauseTrial);
      window.removeEventListener('game:resume', resumeTrial);
    };
    window.addEventListener('game:abort', abortTrial);
    window.addEventListener('game:pause', pauseTrial);
    window.addEventListener('game:resume', resumeTrial);

    const runWithApp = (app: Application) => {
      if (trialEnded || !displayElement.isConnected) { abortTrial(); return; }
      activeApp = app;
      if (paused) { app.ticker.stop(); return; }
      const wrapper = CreatePixiTrialContainer(displayElement, movingCardContainerStyle, 'moving-card-trial');
      wrapper.dataset.state = 'playing';
      const safeAreaProbe = CreateSafeAreaProbe(wrapper);
      AttachPixiTrialCanvas(movingCardPixiScope, wrapper);

      const startTime = performance.now();

      // ── Screen-relative helpers ──
      const getWidth = () => app.screen.width;
      const getHeight = () => app.screen.height;
      let safeInsets = ReadSafeAreaInsets(safeAreaProbe);
      const cx = () => safeInsets.left + (getWidth() - safeInsets.left - safeInsets.right) / 2;

      const searchBounds = () => GetMovingCardSearchBounds(getWidth(), getHeight(), safeInsets);
      const gameX = () => searchBounds().x;
      const gameY = () => searchBounds().y;
      const gameW = () => searchBounds().w;
      const gameH = () => searchBounds().h;

      // ── Build Scene ──
      const bgGfx = new Graphics();
      const headerGfx = new Graphics();
      const crossGfx = new Graphics();
      const borderGfx = new Graphics();
      const targetText = new Text();
      const scoreText = new Text();
      const roundText = new Text();
      const optionsLayer = new Container();

      app.stage.addChild(bgGfx, headerGfx, scoreText, roundText, borderGfx, crossGfx, targetText, optionsLayer);

      targetText.text = target;
      targetText.style = {
        fontFamily: typography.fontFamily,
        fontWeight: '700',
        fill: pixiColors.accent,
        letterSpacing: 4,
      };
      targetText.anchor.set(0.5);

      scoreText.style = {
        fontFamily: typography.fontFamily,
        fontSize: typography.fontSizeM,
        fontWeight: '600',
        fill: pixiColors.textPrimary,
      };
      scoreText.text = `找到目標: ${target}`;

      roundText.style = {
        fontFamily: typography.fontFamily,
        fontSize: typography.fontSizeM,
        fill: pixiColors.textSecondary,
      };
      roundText.text = `回合: ${trial.round_number} / ${trial.total_rounds}`;
      roundText.anchor.set(1, 0);

      // ── Draw Layout (responsive) ──
      function DrawLayout() {
        const width = getWidth();
        const height = getHeight();
        safeInsets = ReadSafeAreaInsets(safeAreaProbe);
        const compact = width - safeInsets.left - safeInsets.right < 480;
        const headerHeight = Math.max(height * 0.08, safeInsets.top + 38);
        const headerFontSize = typography.fontSizeM;

        bgGfx.clear().rect(0, 0, width, height).fill({ color: pixiColors.bg });

        headerGfx.clear()
          .rect(0, 0, width, headerHeight).fill({ color: pixiColors.bgPanel })
          .rect(0, headerHeight - 1, width, 1).fill({ color: pixiColors.border });

        scoreText.text = english ? `Target: ${target}` : compact ? `目標: ${target}` : `找到目標: ${target}`;
        roundText.text = compact
          ? `${trial.round_number} / ${trial.total_rounds}`
          : `${english ? 'Round' : '回合'}: ${trial.round_number} / ${trial.total_rounds}`;
        scoreText.style.fontSize = headerFontSize;
        roundText.style.fontSize = headerFontSize;
        scoreText.x = safeInsets.left + 14;
        scoreText.y = Math.max(safeInsets.top + 8, headerHeight / 2 - headerFontSize / 2);
        roundText.x = width - safeInsets.right - 14;
        roundText.y = scoreText.y;

        const targetPxSize = PixelFromMillimeter(trial.target_size_mm as number, trial.calibration_length_mm);
        const safeSize = Math.min(targetPxSize, height * 0.08, width * 0.1);
        targetText.style.fontSize = Math.max(16, safeSize);
        targetText.x = cx();
        targetText.y = headerHeight + (gameY() - headerHeight) * 0.42;

        const chY = headerHeight + (gameY() - headerHeight) * 0.78;
        crossGfx.clear()
          .moveTo(cx() - 8, chY).lineTo(cx() + 8, chY)
          .moveTo(cx(), chY - 8).lineTo(cx(), chY + 8)
          .stroke({ color: pixiColors.textMuted, width: 2 });

        borderGfx.clear()
          .roundRect(gameX(), gameY(), gameW(), gameH(), 8)
          .stroke({ color: pixiColors.border, width: 1, alpha: 0.5 });
      }

      DrawLayout();

      // ── Generate Options ──
      const isCircle = diff === 'intermediate' || diff === 'advanced';

      const distractors = new Set<string>();
      while (distractors.size < optionCount - 1) {
        const d = GenerateRandomLetters(2);
        if (d !== target) distractors.add(d);
      }

      const rawOptions: { letters: string; isCorrect: boolean }[] = [
        { letters: target, isCorrect: true },
      ];
      distractors.forEach((l) => rawOptions.push({ letters: l, isCorrect: false }));
      ShuffleArray(rawOptions);

      let oW = 1;
      let oH = 1;
      let minDist = 1;
      const assignedRotations: number[] = [];

      const CreateOptionPositions = () => {
        const layout = CreateMovingCardOptionLayout(optionCount, searchBounds(), isCircle);
        oW = layout.width;
        oH = layout.height;
        minDist = layout.minDistance;
        return layout.positions;
      };

      const positions = CreateOptionPositions();

      // ── Create Option Containers ──
      const options: GameOption[] = [];
      const optionFontPx = Math.max(12, PixelFromMillimeter(trial.option_size_mm as number, trial.calibration_length_mm));

      const correctBg = pixiColors.correctBackground;
      const correctBorder = pixiColors.success;
      const wrongBg = pixiColors.wrongBackground;
      const wrongBorder = pixiColors.error;

      for (let i = 0; i < rawOptions.length; i++) {
        const opt = rawOptions[i];
        if (i >= positions.length) break;
        const pos = positions[i];

        const optContainer = new Container();
        optContainer.eventMode = 'static';
        optContainer.cursor = 'pointer';
        optContainer.pivot.set(oW / 2, oH / 2);
        optContainer.x = pos.x;
        optContainer.y = pos.y;

        // Rotation for advanced difficulty
        const chosenRotation = diff === 'advanced'
          ? ChooseMovingCardRotation(pos, positions, assignedRotations, getWidth(), getHeight()) : 0;
        assignedRotations.push(chosenRotation);
        optContainer.rotation = chosenRotation;

        const optBg = new Graphics();
        let visualState: 'normal' | 'hover' | 'correct' | 'wrong' = 'normal';
        const drawState = (state: 'normal' | 'hover' | 'correct' | 'wrong') => {
          visualState = state;
          optBg.clear();
          let bgColor: number;
          let borderClr: number;
          let borderWidth: number;

          switch (state) {
            case 'hover':
              bgColor = pixiColors.bgCardHover;
              borderClr = pixiColors.accent;
              borderWidth = 2;
              break;
            case 'correct':
              bgColor = correctBg;
              borderClr = correctBorder;
              borderWidth = 2;
              break;
            case 'wrong':
              bgColor = wrongBg;
              borderClr = wrongBorder;
              borderWidth = 2;
              break;
            default:
              bgColor = pixiColors.bgCard;
              borderClr = pixiColors.border;
              borderWidth = 1;
          }

          if (isCircle) {
            optBg.roundRect(0, 0, oW, oH, oW / 2)
              .fill({ color: bgColor })
              .stroke({ color: borderClr, width: borderWidth });
          } else {
            optBg.roundRect(0, 0, oW, oH, 4)
              .fill({ color: bgColor })
              .stroke({ color: borderClr, width: borderWidth });
          }
        };

        drawState('normal');
        optContainer.addChild(optBg);

        const safeFontSize = Math.min(optionFontPx, Math.min(oW, oH) * 0.7);
        const optText = new Text({
          text: opt.letters,
          style: {
            fontFamily: typography.fontFamily,
            fontSize: safeFontSize,
            fontWeight: '600',
            fill: pixiColors.textPrimary,
          },
        });
        optText.anchor.set(0.5);
        optText.x = oW / 2;
        optText.y = oH / 2;
        optContainer.addChild(optText);

        const gameOpt: GameOption = {
          letters: opt.letters,
          isCorrect: opt.isCorrect,
          container: optContainer,
          label: optText,
          redraw: () => drawState(visualState),
          currentX: pos.x,
          currentY: pos.y,
        };

        optContainer.on('pointerover', () => {
          if (wrapper.dataset.state === 'playing') drawState('hover');
        });
        optContainer.on('pointerout', () => {
          if (wrapper.dataset.state === 'playing') drawState('normal');
        });
        optContainer.on('pointertap', () => {
          if (wrapper.dataset.state !== 'playing' || trialEnded || paused) return;
          wrapper.dataset.state = 'feedback';
          attempts += 1;
          const rt = Math.round(performance.now() - startTime);

          if (gameOpt.isCorrect) {
            drawState('correct');
            soundManager.playSuccess();
            feedbackTimerId = setTimeout(() => EndTrial(rt, true, gameOpt.letters), 350);
          } else {
            wrongAttempts += 1;
            drawState('wrong');
            soundManager.playFailure();
            feedbackTimerId = setTimeout(() => {
              drawState('normal');
              wrapper.dataset.state = 'playing';
            }, 350);
          }
        });

        options.push(gameOpt);
        optionsLayer.addChild(optContainer);
      }

      let layoutVersion = 0;
      function LayoutOptions() {
        layoutVersion += 1;
        const nextPositions = CreateOptionPositions();
        for (let index = 0; index < options.length; index += 1) {
          const option = options[index];
          const position = nextPositions[index];
          if (!position) continue;
          option.container.pivot.set(oW / 2, oH / 2);
          option.container.x = position.x;
          option.container.y = position.y;
          option.currentX = position.x;
          option.currentY = position.y;
          option.label.style.fontSize = Math.min(optionFontPx, Math.min(oW, oH) * 0.7);
          option.label.x = oW / 2;
          option.label.y = oH / 2;
          option.redraw();
        }
      }

      function ScheduleAnimation(callback: () => void) {
        const id = requestAnimationFrame(() => { animationFrames.delete(id); callback(); });
        animationFrames.add(id);
      }

      // ── Move Timer ──
      function MoveRandomOption() {
        if (!displayElement.isConnected) {
          EndTrial(0, false, 'Unmounted');
          return;
        }
        if (trialEnded || options.length === 0) return;

        const opt = options[Math.floor(Math.random() * options.length)];
        let bestPos: { x: number; y: number } | null = null;

        const curGx = gameX();
        const curGy = gameY();
        const curGw = gameW();
        const curGh = gameH();
        const curCellW = curGw / gridCols;
        const curCellH = curGh / gridRows;

        if (diff === 'beginner') {
          const allGridPos: { x: number; y: number }[] = [];
          for (let r = 0; r < gridRows; r++) {
            for (let c = 0; c < gridCols; c++) {
              allGridPos.push({
                x: curGx + c * curCellW + curCellW * 0.1 + oW / 2,
                y: curGy + r * curCellH + curCellH * 0.1 + oH / 2,
              });
            }
          }
          const emptyPos = allGridPos.filter((pos) =>
            !options.some(
              (o) => Math.abs(o.currentX - pos.x) < 5 && Math.abs(o.currentY - pos.y) < 5
            )
          );
          if (emptyPos.length > 0) {
            bestPos = emptyPos[Math.floor(Math.random() * emptyPos.length)];
          }
        } else {
          const minDistSq = minDist * minDist;
          const safeW = Math.max(1, curGw - oW);
          const safeH = Math.max(1, curGh - oH);
          for (let attempt = 0; attempt < 100; attempt++) {
            const px = curGx + oW / 2 + Math.random() * safeW;
            const py = curGy + oH / 2 + Math.random() * safeH;
            let overlap = false;
            for (const other of options) {
              if (other === opt) continue;
              const dx = px - other.currentX;
              const dy = py - other.currentY;
              if (dx * dx + dy * dy < minDistSq) {
                overlap = true;
                break;
              }
            }
            if (!overlap) {
              bestPos = { x: px, y: py };
              break;
            }
          }
        }

        if (bestPos) {
          const targetPos = bestPos;
          opt.currentX = targetPos.x;
          opt.currentY = targetPos.y;

          const sx = opt.container.x;
          const sy = opt.container.y;
          const animStart = performance.now();
          const moveLayoutVersion = layoutVersion;

          const animate = () => {
            if (trialEnded || moveLayoutVersion !== layoutVersion) return;
            const elapsed = performance.now() - animStart;
            const t = Math.min(1, elapsed / moveDurationMs);
            const ease = 1 - Math.pow(1 - t, 3);
            opt.container.x = sx + (targetPos.x - sx) * ease;
            opt.container.y = sy + (targetPos.y - sy) * ease;
            if (t < 1) ScheduleAnimation(animate);
          };
          ScheduleAnimation(animate);
        }
      }

      moveTimerId = setInterval(MoveRandomOption, trial.move_interval_ms as number);

      // ── Resize Handler ──
      const handleResize = () => {
        DrawLayout();
        LayoutOptions();
      };
      app.renderer.on('resize', handleResize);

      // ── End Trial ──
      cleanupScene = () => {
        if (moveTimerId) clearInterval(moveTimerId);
        if (feedbackTimerId) clearTimeout(feedbackTimerId);
        moveTimerId = null;
        feedbackTimerId = null;
        animationFrames.forEach(id => cancelAnimationFrame(id));
        animationFrames.clear();
        app.renderer.off('resize', handleResize);
        CleanupPixiTrial(movingCardPixiScope, displayElement);
        cleanupScene = null;
      };

      function EndTrial(rt: number, correct: boolean, response: string) {
        if (trialEnded) return;
        abortTrial();
        // Tell jsPsych this trial is done
        self.jsPsych.finishTrial({
          rt,
          correct,
          attempts,
          wrong_attempts: wrongAttempts,
          target,
          response,
        });
      }

    };

    RunPixiTrial(movingCardPixiScope, displayElement, runWithApp);

    // Returning undefined makes jsPsych wait for finishTrial().
  }
}

export default PixiMovingCardPlugin;
