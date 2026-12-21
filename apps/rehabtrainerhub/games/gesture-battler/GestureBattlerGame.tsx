import { useT, type TranslationKey } from './i18n/useT';
import { PlayGameEndSound, PlaySuccessSound, PrepareAudioFeedback, PlayMidiMusic, StopMidiMusic, DisposeAudioFeedback } from './runtime/soundManager';
import { backgroundMusic, backgroundMusicOptions } from './music';
import { StartHandInput, StopHandInput, SendGameEvent, SendGameResult, RegisterGameEscape, GuardFullscreenPause, RetryGameSave, IsHubGame, OnSavedSettings, SaveGameSettings } from './runtime/hubBridge';
import { RestoreSettings } from './runtime/settingsMemory';
import type { NormalizedLandmark, HandInputFrame } from './runtime/handInput';
import { IsGestureConfig, defaultGestureConfig } from './config';
import { initJsPsych } from 'jspsych';
import { Application,Container,Graphics,type Ticker } from 'pixi.js';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Clamp,FormatTestDate } from './gameUtils';
import { GestureBattlerTutorial } from './rules/GestureBattlerTutorial';
import { JsPsychExternalLifecycle } from './runtime/jsPsychLifecycle';
import { BuildGameScore } from './score';
import { ScoreAnalysis } from './ScoreAnalysis';
import { CreateBattleFeedback } from './fx/battleFeedback';
type GestureId = 1 | 2 | 3 | 4 | 5;
type TargetMode = 'free' | 'directed';
type GamePhase = 'menu' | 'rules' | 'initializing' | 'calibration' | 'combat' | 'results';
type CalibrationKind = 'rom-closed' | 'rom-open' | 'gesture';
interface GestureBattlerGameProps {
    onExit: () => void;
}
interface GestureConfig {
    enemyMaxHp: number;
    holdDuration: number;
    strictnessThreshold: number;
    targetMode: TargetMode;
}
interface CalibrationStep {
    kind: CalibrationKind;
    gesture: 0 | GestureId;
    titleKey: TranslationKey;
    instructionKey: TranslationKey;
}
interface RomProfile {
    closed: number[] | null;
    open: number[] | null;
}
interface CastRecord {
    Cast_Number: number;
    Gesture: GestureId;
    Target_Gesture: GestureId | null;
    Similarity_Percent: number;
    Cast_Time_Seconds: number;
    Enemy_HP_After: number;
}
interface GestureStat {
    attempts: number;
    successes: number;
    interruptions: number;
    similarityTotal: number;
    similaritySamples: number;
}
interface SessionRecord {
    Test_Date: string;
    Enemy_Max_HP: number;
    Hold_Duration_Seconds: number;
    Strictness_Threshold: number;
    Target_Mode: TargetMode;
    Total_Duration_Seconds: number;
    Successful_Casts: number;
    Interrupted_Holds: number;
    Gesture_Stats: Array<{
        Gesture: GestureId;
        Attempts: number;
        Successful_Casts: number;
        Interrupted_Holds: number;
        Success_Rate_Percent: number;
        Average_Similarity_Percent: number;
    }>;
    Cast_Records: CastRecord[];
}
interface BattleScene {
    enemy: Container;
    player: Container;
    effects: Container;
    width: number;
    height: number;
    enemyBaseY: number;
    playerBaseY: number;
}
interface HoldState {
    gesture: GestureId | null;
    progressMs: number;
    lastTickAt: number;
    lastValidAt: number;
    attemptRecorded: boolean;
}
const calibrationHoldMs = 2200;
const calibrationChangeThreshold = 0.22;
const calibrationMinStableSamples = 5;
const trackingGraceMs = 180;
const defaultEnemyHp = 10;
const defaultHoldDuration = 2;
const defaultStrictness = 0.7;
const gestures: readonly GestureId[] = [1, 2, 3, 4, 5];
const moveColors = [0x38bdf8, 0xf8fafc, 0x4ade80, 0xfb923c, 0xfacc15] as const;
const moveNameKeys: Record<GestureId, TranslationKey> = {
    1: 'gesture.move.water',
    2: 'gesture.move.strike',
    3: 'gesture.move.leaf',
    4: 'gesture.move.spark',
    5: 'gesture.move.thunder',
};
const coarsePortraitMediaQuery = typeof window === 'undefined' || !window.matchMedia
    ? null
    : window.matchMedia('(orientation: portrait) and (pointer: coarse)');
const calibrationSteps: readonly CalibrationStep[] = [
    {
        kind: 'rom-closed',
        gesture: 0,
        titleKey: 'gesture.calibration.closedTitle',
        instructionKey: 'gesture.calibration.closedInstruction',
    },
    {
        kind: 'rom-open',
        gesture: 5,
        titleKey: 'gesture.calibration.openTitle',
        instructionKey: 'gesture.calibration.openInstruction',
    },
    ...gestures.map((gesture) => ({
        kind: 'gesture' as const,
        gesture,
        titleKey: 'gesture.calibration.gestureTitle' as TranslationKey,
        instructionKey: 'gesture.calibration.gestureInstruction' as TranslationKey,
    })),
];
function CreateEmptyGestureStats(): Record<GestureId, GestureStat> {
    return {
        1: { attempts: 0, successes: 0, interruptions: 0, similarityTotal: 0, similaritySamples: 0 },
        2: { attempts: 0, successes: 0, interruptions: 0, similarityTotal: 0, similaritySamples: 0 },
        3: { attempts: 0, successes: 0, interruptions: 0, similarityTotal: 0, similaritySamples: 0 },
        4: { attempts: 0, successes: 0, interruptions: 0, similarityTotal: 0, similaritySamples: 0 },
        5: { attempts: 0, successes: 0, interruptions: 0, similarityTotal: 0, similaritySamples: 0 },
    };
}
export function GestureBattlerGame({ onExit }: GestureBattlerGameProps) {
    const { lang, t } = useT();
    const en = lang === 'en';
    const fullscreenRootRef = useRef<HTMLDivElement | null>(null);
    const enterTrainingFullscreen = useCallback(async () => {
        try { await fullscreenRootRef.current?.requestFullscreen?.(); } catch { /* Windowed input remains available. */ }
    }, []);
    const pixiHostRef = useRef<HTMLDivElement | null>(null);
    const feedbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const battleFeedbackRef = useRef<ReturnType<typeof CreateBattleFeedback> | null>(null);
    const handCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const appRef = useRef<Application | null>(null);
    const sceneRef = useRef<BattleScene | null>(null);
    const phaseRef = useRef<GamePhase>('menu');
    const pausedRef = useRef(false);
    const pausedAtRef = useRef(0);
    const cameraLostRef = useRef(false);
    const reconnectingRef = useRef(false);
    const [paused, setPaused] = useState(false);
    const [confirmingExit, setConfirmingExit] = useState(false);
    const retryRef = useRef<HTMLButtonElement>(null);
    const focusRetryOnMount = useRef(false);
    const [pauseReason, setPauseReason] = useState<'manual' | 'fullscreen' | 'camera'>('manual');
    const stopRef = useRef<HTMLButtonElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const resultHeadingRef = useRef<HTMLHeadingElement>(null);
    const restoreStopRef = useRef(false);
    const inputGenerationRef = useRef(0);
    const calibrationIndexRef = useRef(0);
    const calibrationCapturingRef = useRef(false);
    const calibrationHoldStartRef = useRef<number | null>(null);
    const calibrationSamplesRef = useRef<number[][]>([]);
    const lastHandSeenAtRef = useRef(0);
    const romRef = useRef<RomProfile>({ closed: null, open: null });
    const gestureProfilesRef = useRef<Partial<Record<GestureId, number[]>>>({});
    const holdRef = useRef<HoldState>({
        gesture: null,
        progressMs: 0,
        lastTickAt: 0,
        lastValidAt: 0,
        attemptRecorded: false,
    });
    const enemyHpRef = useRef(defaultEnemyHp);
    const targetGestureRef = useRef<GestureId>(1);
    const attackActiveRef = useRef(false);
    const attackGenerationRef = useRef(0);
    const mountedRef = useRef(true);
    const jsPsychHostRef = useRef<HTMLDivElement | null>(null);
    const jsPsychRef = useRef<ReturnType<typeof initJsPsych> | null>(null);
    const jsPsychLifecycleRef = useRef<JsPsychExternalLifecycle | null>(null);
    const configRef = useRef<GestureConfig>({
        enemyMaxHp: defaultEnemyHp,
        holdDuration: defaultHoldDuration,
        strictnessThreshold: defaultStrictness,
        targetMode: 'free',
    });
    const metricsRef = useRef({
        startedAt: 0,
        successfulCasts: 0,
        interruptedHolds: 0,
        stats: CreateEmptyGestureStats(),
        casts: [] as CastRecord[],
    });
    const [phase, setPhaseState] = useState<GamePhase>('menu');
    useEffect(() => {
      if (phase === 'combat' && !paused && backgroundMusic) void PlayMidiMusic(backgroundMusic, backgroundMusicOptions).catch(error => console.warn('Music unavailable.', error));
      return StopMidiMusic;
    }, [phase, paused]);
    useLayoutEffect(() => { if (paused) continueRef.current?.focus(); else if (restoreStopRef.current) { restoreStopRef.current = false; stopRef.current?.focus(); } }, [paused]);
    useLayoutEffect(() => { if (phase === 'results') resultHeadingRef.current?.focus(); }, [phase]);
    useEffect(() => DisposeAudioFeedback, []);
    const [enemyMaxHp, setEnemyMaxHp] = useState(defaultGestureConfig.enemyMaxHp);
    const [holdDuration, setHoldDuration] = useState(defaultGestureConfig.holdDurationSec);
    const [strictnessThreshold, setStrictnessThreshold] = useState(defaultGestureConfig.strictnessPercent / 100);
    const [targetMode, setTargetMode] = useState<TargetMode>(defaultGestureConfig.targetMode);
    const [saveState, setSaveState] = useState('standalone');
    useLayoutEffect(() => {
      if (phase === 'results' && saveState === 'error' && focusRetryOnMount.current) {
        focusRetryOnMount.current = false;
        retryRef.current?.focus();
      }
    }, [phase, saveState]);
    const formRef = useRef<HTMLFormElement | null>(null);
    const [calibrationIndex, setCalibrationIndex] = useState(0);
    const [isCalibrationCapturing, setIsCalibrationCapturing] = useState(false);
    const [calibrationProgress, setCalibrationProgress] = useState(0);
    const [calibrationNotice, setCalibrationNotice] = useState('');
    const [handVisible, setHandVisible] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');
    const [visionError, setVisionError] = useState('');
    const [showVisionError, setShowVisionError] = useState(false);
    const [result, setResult] = useState<SessionRecord | null>(null);
    const [combatEnemyHp, setCombatEnemyHp] = useState(defaultEnemyHp);
    const [combatTargetGesture, setCombatTargetGesture] = useState<GestureId>(1);
    const [combatGesture, setCombatGesture] = useState<GestureId | null>(null);
    const [combatHoldProgress, setCombatHoldProgress] = useState(0);
    const setPhase = useCallback((nextPhase: GamePhase) => {
        if (nextPhase !== 'combat') battleFeedbackRef.current?.clear();
        phaseRef.current = nextPhase;
        setPhaseState(nextPhase);
    }, []);
    useEffect(() => {
        if (phase !== 'combat' || !feedbackCanvasRef.current || !pixiHostRef.current) return;
        const feedback = CreateBattleFeedback(feedbackCanvasRef.current, pixiHostRef.current);
        battleFeedbackRef.current = feedback;
        return () => { feedback.dispose(); battleFeedbackRef.current = null; };
    }, [phase]);
    const showConfiguration = useCallback(() => { setPhase('menu'); }, [setPhase]);
    useEffect(() => OnSavedSettings(saved => {
        const restored = RestoreSettings(saved, defaultGestureConfig, IsGestureConfig);
        if (!restored || phaseRef.current !== 'menu') return;
        setEnemyMaxHp(restored.enemyMaxHp); setHoldDuration(restored.holdDurationSec);
        setStrictnessThreshold(restored.strictnessPercent / 100); setTargetMode(restored.targetMode);
    }), []);
    const confirmSettings = () => {
        const settings = { enemyMaxHp, holdDurationSec: holdDuration, strictnessPercent: Math.round(strictnessThreshold * 100), targetMode };
        if (!formRef.current?.reportValidity() || !IsGestureConfig(settings)) return;
        SaveGameSettings(settings);
        setPhase('rules');
    };
    useEffect(() => {
        configRef.current = { enemyMaxHp, holdDuration, strictnessThreshold, targetMode };
    }, [enemyMaxHp, holdDuration, strictnessThreshold, targetMode]);
    useEffect(() => {
        const saved = (event: Event) => setSaveState((event as CustomEvent).detail);
        const configure = () => showConfiguration();
        window.addEventListener('game:saved', saved);
        window.addEventListener('game:configure', configure);
        return () => { window.removeEventListener('game:saved', saved); window.removeEventListener('game:configure', configure); };
    }, [showConfiguration]);
    useEffect(() => {
        const host = jsPsychHostRef.current;
        if (!host)
            return;
        const jsPsych = initJsPsych({ display_element: host });
        const lifecycle = new JsPsychExternalLifecycle(jsPsych);
        jsPsychRef.current = jsPsych;
        jsPsychLifecycleRef.current = lifecycle;
        return () => {
            lifecycle.dispose();
            if (jsPsychRef.current === jsPsych)
                jsPsychRef.current = null;
            if (jsPsychLifecycleRef.current === lifecycle)
                jsPsychLifecycleRef.current = null;
        };
    }, []);
    const clearHandCanvas = useCallback(() => {
        const canvas = handCanvasRef.current;
        canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    }, []);
    const stopVision = useCallback(() => {
        battleFeedbackRef.current?.clear();
        inputGenerationRef.current++;
        StopHandInput();
        clearHandCanvas();
    }, [clearHandCanvas]);
    useEffect(() => () => {
        mountedRef.current = false;
        stopVision();
    }, [stopVision]);
    const resetHold = useCallback((countInterruption: boolean) => {
        const current = holdRef.current;
        if (countInterruption && current.gesture && current.progressMs >= 120) {
            battleFeedbackRef.current?.play('interrupted', sceneRef.current);
            metricsRef.current.interruptedHolds += 1;
            metricsRef.current.stats[current.gesture].interruptions += 1;
        }
        holdRef.current = {
            gesture: null,
            progressMs: 0,
            lastTickAt: 0,
            lastValidAt: 0,
            attemptRecorded: false,
        };
        setCombatGesture(null);
        setCombatHoldProgress(0);
    }, []);
    const pause = useCallback((reason: 'manual' | 'fullscreen' | 'camera' = 'manual') => {
        if (phaseRef.current !== 'combat') return;
        if (reason === 'camera') cameraLostRef.current = true;
        if (reason !== 'manual' || !pausedRef.current) setPauseReason(reason);
        if (pausedRef.current) return;
        if (reason === 'fullscreen') GuardFullscreenPause();
        setConfirmingExit(false);
        pausedRef.current = true;
        pausedAtRef.current = performance.now();
        appRef.current?.ticker.stop();
        battleFeedbackRef.current?.clear();
        DisposeAudioFeedback();
        setPaused(true);
    }, []);
    const resume = useCallback(async () => {
        if (!pausedRef.current || reconnectingRef.current) return;
        if (cameraLostRef.current) {
            reconnectingRef.current = true;
            try { await StartHandInput(); cameraLostRef.current = false; }
            catch { setPauseReason('camera'); return; }
            finally { reconnectingRef.current = false; }
            if (!mountedRef.current || phaseRef.current !== 'combat' || !pausedRef.current) return;
        }
        const gap = performance.now() - pausedAtRef.current;
        metricsRef.current.startedAt += gap;
        if (holdRef.current.lastTickAt) holdRef.current.lastTickAt += gap;
        if (holdRef.current.lastValidAt) holdRef.current.lastValidAt += gap;
        lastHandSeenAtRef.current = performance.now();
        setConfirmingExit(false);
        pausedRef.current = false;
        restoreStopRef.current = true;
        setPaused(false);
        appRef.current?.ticker.start();
    }, []);
    const pauseManually = useCallback(() => pause(), [pause]);
    const completeSession = useCallback((completedAt: number) => {
        if (!mountedRef.current || phaseRef.current === 'results' || phaseRef.current === 'menu')
            return;
        const config = configRef.current;
        const metrics = metricsRef.current;
        const gestureStats = gestures.map((gesture) => {
            const stat = metrics.stats[gesture];
            return {
                Gesture: gesture,
                Attempts: stat.attempts,
                Successful_Casts: stat.successes,
                Interrupted_Holds: stat.interruptions,
                Success_Rate_Percent: stat.attempts > 0 ? Number(((stat.successes / stat.attempts) * 100).toFixed(1)) : 0,
                Average_Similarity_Percent: stat.similaritySamples > 0
                    ? Number(((stat.similarityTotal / stat.similaritySamples) * 100).toFixed(1))
                    : 0,
            };
        });
        const session: SessionRecord = {
            Test_Date: FormatTestDate(new Date()),
            Enemy_Max_HP: config.enemyMaxHp,
            Hold_Duration_Seconds: config.holdDuration,
            Strictness_Threshold: config.strictnessThreshold,
            Target_Mode: config.targetMode,
            Total_Duration_Seconds: Number(((completedAt - metrics.startedAt) / 1000).toFixed(1)),
            Successful_Casts: metrics.successfulCasts,
            Interrupted_Holds: metrics.interruptedHolds,
            Gesture_Stats: gestureStats,
            Cast_Records: metrics.casts.map((cast) => ({ ...cast })),
        };
        PlayGameEndSound('Victory', jsPsychRef);
        jsPsychLifecycleRef.current?.finish(session as unknown as Record<string, unknown>);
        setResult(session);
        setPhase('results');
        stopVision();
        setSaveState(IsHubGame() ? 'saving' : 'standalone');
        const score = BuildGameScore(session);
        SendGameResult({ enemyMaxHp: config.enemyMaxHp, holdDurationSec: config.holdDuration,
            strictnessPercent: Math.round(config.strictnessThreshold * 100), targetMode: config.targetMode },
            score.summary, score.rounds);
    }, [setPhase, stopVision, t]);
    const triggerAttack = useCallback(async (gesture: GestureId, similarity: number) => {
        if (attackActiveRef.current || phaseRef.current !== 'combat')
            return;
        attackActiveRef.current = true;
        const generation = attackGenerationRef.current;
        const targetAtCast = configRef.current.targetMode === 'directed' ? targetGestureRef.current : null;
        PlaySuccessSound(jsPsychRef);
        await AnimateAttack(appRef.current, sceneRef.current, gesture, () => battleFeedbackRef.current?.play(gesture, sceneRef.current),
            () => generation === attackGenerationRef.current && phaseRef.current === 'combat');
        if (!mountedRef.current || phaseRef.current !== 'combat' || generation !== attackGenerationRef.current) {
            return;
        }
        const nextHp = Math.max(0, enemyHpRef.current - 1);
        enemyHpRef.current = nextHp;
        setCombatEnemyHp(nextHp);
        const stats = metricsRef.current.stats[gesture];
        stats.successes += 1;
        metricsRef.current.successfulCasts += 1;
        metricsRef.current.casts.push({
            Cast_Number: metricsRef.current.successfulCasts,
            Gesture: gesture,
            Target_Gesture: targetAtCast,
            Similarity_Percent: Number((similarity * 100).toFixed(1)),
            Cast_Time_Seconds: Number(((performance.now() - metricsRef.current.startedAt) / 1000).toFixed(2)),
            Enemy_HP_After: nextHp,
        });
        resetHold(false);
        if (nextHp <= 0) {
            battleFeedbackRef.current?.play('defeated', sceneRef.current);
            if (appRef.current) AfterActiveTime(appRef.current, 650, () => { if (generation === attackGenerationRef.current && phaseRef.current === 'combat') completeSession(performance.now()); });
            else completeSession(performance.now());
            return;
        }
        if (configRef.current.targetMode === 'directed') {
            const nextTarget = ChooseNextGesture(targetGestureRef.current);
            targetGestureRef.current = nextTarget;
            setCombatTargetGesture(nextTarget);
        }
        attackActiveRef.current = false;
    }, [completeSession, resetHold]);
    const handleCombatHand = useCallback((landmarks: NormalizedLandmark[], now: number) => {
        if (attackActiveRef.current)
            return;
        const rom = romRef.current;
        const currentFeatures = NormalizeFeatures(ExtractHandFeatures(landmarks), rom);
        const match = ClassifyGesture(currentFeatures, gestureProfilesRef.current);
        const threshold = configRef.current.strictnessThreshold;
        const isEligible = Boolean(match.gesture &&
            match.similarity >= threshold &&
            (configRef.current.targetMode === 'free' || match.gesture === targetGestureRef.current));
        setHandVisible(true);
        if (match.gesture) {
            const stat = metricsRef.current.stats[match.gesture];
            stat.similarityTotal += match.similarity;
            stat.similaritySamples += 1;
        }
        if (!isEligible || !match.gesture) {
            setCombatGesture(match.gesture);
            setCombatHoldProgress(0);
            const withinGrace = now - holdRef.current.lastValidAt <= trackingGraceMs;
            if (!withinGrace)
                resetHold(true);
            return;
        }
        const hold = holdRef.current;
        if (hold.gesture !== match.gesture) {
            resetHold(hold.gesture !== null);
            holdRef.current = {
                gesture: match.gesture,
                progressMs: 0,
                lastTickAt: now,
                lastValidAt: now,
                attemptRecorded: true,
            };
            metricsRef.current.stats[match.gesture].attempts += 1;
        }
        else {
            const delta = hold.lastTickAt > 0 ? Math.min(120, now - hold.lastTickAt) : 0;
            hold.progressMs += delta;
            hold.lastTickAt = now;
            hold.lastValidAt = now;
        }
        const durationMs = configRef.current.holdDuration * 1000;
        const progress = Clamp(holdRef.current.progressMs / durationMs, 0, 1);
        setCombatGesture(match.gesture);
        setCombatHoldProgress(progress);
        if (progress >= 1)
            void triggerAttack(match.gesture, match.similarity);
    }, [resetHold, triggerAttack]);
    const beginCombat = useCallback(() => {
        attackGenerationRef.current++;
        pausedRef.current = false;
        cameraLostRef.current = false;
        setPaused(false);
        appRef.current?.ticker.start();
        const config = configRef.current;
        const firstTarget = RandomGesture();
        targetGestureRef.current = firstTarget;
        enemyHpRef.current = config.enemyMaxHp;
        setCombatEnemyHp(config.enemyMaxHp);
        setCombatTargetGesture(firstTarget);
        setCombatGesture(null);
        setCombatHoldProgress(0);
        metricsRef.current = {
            startedAt: performance.now(),
            successfulCasts: 0,
            interruptedHolds: 0,
            stats: CreateEmptyGestureStats(),
            casts: [],
        };
        attackActiveRef.current = false;
        setHandVisible(false);
        resetHold(false);
        setPhase('combat');
    }, [resetHold, setPhase]);
    const advanceCalibration = useCallback((features: number[], step: CalibrationStep, notice = '') => {
        if (step.kind === 'rom-closed') {
            romRef.current.closed = features;
        }
        else if (step.kind === 'rom-open') {
            romRef.current.open = features;
        }
        else {
            gestureProfilesRef.current[step.gesture as GestureId] = NormalizeFeatures(features, romRef.current);
        }
        const nextIndex = calibrationIndexRef.current + 1;
        calibrationCapturingRef.current = false;
        calibrationHoldStartRef.current = null;
        calibrationSamplesRef.current = [];
        setIsCalibrationCapturing(false);
        setCalibrationProgress(0);
        if (nextIndex >= calibrationSteps.length) {
            beginCombat();
            return;
        }
        calibrationIndexRef.current = nextIndex;
        setCalibrationIndex(nextIndex);
        setCalibrationNotice(notice);
    }, [beginCombat]);
    const handleCalibrationHand = useCallback((landmarks: NormalizedLandmark[], now: number) => {
        const step = calibrationSteps[calibrationIndexRef.current];
        if (!step)
            return;
        setHandVisible(true);
        if (!calibrationCapturingRef.current)
            return;
        const rawFeatures = ExtractHandFeatures(landmarks);
        if (calibrationHoldStartRef.current === null) {
            calibrationHoldStartRef.current = now;
            calibrationSamplesRef.current = [];
        }
        if (calibrationSamplesRef.current.length >= calibrationMinStableSamples) {
            const previousFeatures = AverageVectors(calibrationSamplesRef.current);
            if (CalibrationFeatureDifference(previousFeatures, rawFeatures) >= calibrationChangeThreshold) {
                advanceCalibration(previousFeatures, step, t('gesture.calibration.changeStopped'));
                return;
            }
        }
        calibrationSamplesRef.current.push(rawFeatures);
        const elapsed = now - calibrationHoldStartRef.current;
        setCalibrationProgress(Clamp(elapsed / calibrationHoldMs, 0, 1));
        if (elapsed >= calibrationHoldMs) {
            advanceCalibration(AverageVectors(calibrationSamplesRef.current), step);
        }
    }, [advanceCalibration, t]);
    const handleNoHand = useCallback((now: number) => {
        setHandVisible(false);
        setCombatGesture(null);
        if (now - lastHandSeenAtRef.current <= trackingGraceMs)
            return;
        if (phaseRef.current === 'calibration') {
            if (!calibrationCapturingRef.current)
                return;
            if (calibrationSamplesRef.current.length === 0)
                return;
            const step = calibrationSteps[calibrationIndexRef.current];
            if (step && calibrationSamplesRef.current.length >= calibrationMinStableSamples) {
                advanceCalibration(AverageVectors(calibrationSamplesRef.current), step, t('gesture.calibration.changeStopped'));
                return;
            }
            calibrationCapturingRef.current = false;
            calibrationHoldStartRef.current = null;
            calibrationSamplesRef.current = [];
            setIsCalibrationCapturing(false);
            setCalibrationProgress(0);
            setCalibrationNotice(t('gesture.calibration.insufficient'));
        }
        else if (phaseRef.current === 'combat') {
            resetHold(true);
        }
    }, [advanceCalibration, resetHold, t]);
    const startCurrentCalibration = useCallback(async () => {
        if (phaseRef.current !== 'calibration' || calibrationCapturingRef.current) return;
        const generation = inputGenerationRef.current;
        if (!document.fullscreenElement) await enterTrainingFullscreen();
        if (!mountedRef.current || generation !== inputGenerationRef.current || phaseRef.current !== 'calibration') {
            if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
            return;
        }
        calibrationCapturingRef.current = true;
        calibrationHoldStartRef.current = null;
        calibrationSamplesRef.current = [];
        setIsCalibrationCapturing(true);
        setCalibrationProgress(0);
        setCalibrationNotice('');
    }, [enterTrainingFullscreen]);
    const processFrame = useCallback((input: HandInputFrame) => {
        if (pausedRef.current) return;
        const now = performance.now();
        const currentPhase = phaseRef.current;
        if (currentPhase !== 'calibration' && currentPhase !== 'combat')
            return;
        if (IsCoarsePointerPortrait()) {
            if (currentPhase === 'calibration'
                && (calibrationHoldStartRef.current !== null || calibrationSamplesRef.current.length > 0)) {
                calibrationHoldStartRef.current = null;
                calibrationSamplesRef.current = [];
                setCalibrationProgress(0);
            }
            else if (currentPhase === 'combat'
                && (holdRef.current.gesture !== null || holdRef.current.progressMs > 0)) {
                resetHold(false);
            }
            return;
        }
        try {
            const landmarks = input.landmarks.length === 21 ? input.landmarks : undefined;
            DrawHandLandmarks(handCanvasRef.current, landmarks);
            if (!landmarks) {
                handleNoHand(now);
                return;
            }
            lastHandSeenAtRef.current = now;
            if (currentPhase === 'calibration') handleCalibrationHand(landmarks, now);
            else handleCombatHand(landmarks, now);
        }
        catch (error) {
            console.warn('Hand landmark detection failed.', error);
            setVisionError(t('gesture.error.initialization'));
            setShowVisionError(true);
            stopVision();
            showConfiguration();
        }
    }, [handleCalibrationHand, handleCombatHand, handleNoHand, resetHold, showConfiguration, stopVision, t]);
    useEffect(() => {
        const receive = (event: Event) => {
            const message = (event as CustomEvent).detail;
            if (message.type === 'frame') processFrame(message.payload);
            if (message.type === 'error' && ['calibration', 'combat'].includes(phaseRef.current)) {
                if (phaseRef.current === 'combat') { stopVision(); pause('camera'); return; }
                stopVision();
                jsPsychLifecycleRef.current?.abort({ abort_reason: 'camera-input-failed' });
                setVisionError(t(message.payload.reason === 'disconnected' ? 'gesture.error.disconnected' : 'gesture.error.initialization'));
                setShowVisionError(true);
                showConfiguration();
            }
        };
        window.addEventListener('game:input', receive);
        return () => window.removeEventListener('game:input', receive);
    }, [pause, processFrame, showConfiguration, stopVision, t]);
    const startCalibration = useCallback(async () => {
        PrepareAudioFeedback(jsPsychRef);
        await jsPsychLifecycleRef.current?.start({ moduleId: 'motor:gesture-battler', onStart: async () => {
                if (appRef.current)
                    ResizePixiAppToElement(appRef.current, pixiHostRef.current);
                stopVision();
                setVisionError('');
                setShowVisionError(false);
                setStatusMessage(t('gesture.loading.camera'));
                setPhase('initializing');
                try {
                    const selectedInput = inputGenerationRef.current;
                    await StartHandInput();
                    if (!mountedRef.current || selectedInput !== inputGenerationRef.current) return;
                    romRef.current = { closed: null, open: null };
                    gestureProfilesRef.current = {};
                    calibrationIndexRef.current = 0;
                    calibrationCapturingRef.current = false;
                    calibrationHoldStartRef.current = null;
                    calibrationSamplesRef.current = [];
                    lastHandSeenAtRef.current = 0;
                    setCalibrationIndex(0);
                    setIsCalibrationCapturing(false);
                    setCalibrationProgress(0);
                    setCalibrationNotice('');
                    setResult(null);
                    setPhase('calibration');
                    SendGameEvent('active');
                }
                catch (error) {
                    if (!mountedRef.current || (error instanceof Error && error.message === 'cancelled')) return;
                    stopVision();
                    const reason = error instanceof Error ? error.message : 'initialization';
                    setVisionError(t(reason === 'permission' ? 'gesture.error.permission' : reason === 'unsupported' ? 'gesture.error.unsupported' : 'gesture.error.initialization'));
                    setShowVisionError(true);
                    jsPsychLifecycleRef.current?.abort({ abort_reason: 'initialization-error' });
                    showConfiguration();
                }
            } });
    }, [setPhase, showConfiguration, stopVision, t]);
    const returnToMenu = useCallback(() => {
        attackGenerationRef.current++;
        jsPsychLifecycleRef.current?.abort({ abort_reason: 'return-to-menu' });
        stopVision();
        resetHold(false);
        calibrationCapturingRef.current = false;
        setIsCalibrationCapturing(false);
        setResult(null);
        setVisionError('');
        showConfiguration();
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    }, [resetHold, showConfiguration, stopVision]);
    const exitGame = useCallback(() => {
        attackGenerationRef.current++;
        phaseRef.current = 'menu';
        pausedRef.current = false;
        setPaused(false);
        appRef.current?.ticker.start();
        jsPsychLifecycleRef.current?.abort({ abort_reason: 'exit-training' });
        stopVision();
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined).finally(onExit);
        else onExit();
    }, [onExit, stopVision]);
    useLayoutEffect(() => RegisterGameEscape(() => {
      if (phaseRef.current !== 'combat') return phaseRef.current;
      if (pausedRef.current) return confirmingExit ? 'confirm-exit' : 'paused';
      if (enemyHpRef.current === 0) return 'feedback';
      return 'playing';
    }, {
      pause,
      confirmExit: () => { setConfirmingExit(true); continueRef.current?.focus(); },
      focusRetry: () => {
        if (retryRef.current) retryRef.current.focus();
        else focusRetryOnMount.current = true;
      },
      exit: exitGame,
    }), [pause, exitGame, confirmingExit]);
    useEffect(() => {
        if (!['initializing', 'calibration', 'combat'].includes(phase)) return;
        const fullscreen = () => {
          if (document.fullscreenElement) return;
          if (phaseRef.current === 'combat') pause('fullscreen');
          else if (phaseRef.current === 'calibration') exitGame();
        };
        document.addEventListener('fullscreenchange', fullscreen);
        return () => document.removeEventListener('fullscreenchange', fullscreen);
    }, [phase, pause, exitGame]);
    useEffect(() => {
        let cancelled = false;
        let initialized = false;
        const app = new Application();
        appRef.current = app;
        const host = pixiHostRef.current;
        const initialize = async () => {
            if (!host)
                return;
            await app.init({
                background: '#d9e6c3',
                antialias: false,
                autoDensity: true,
                resolution: Math.min(window.devicePixelRatio || 1, 2),
                resizeTo: host,
            });
            if (cancelled)
                return;
            initialized = true;
            host.appendChild(app.canvas);
            app.canvas.className = 'gesture-battler-canvas';
            let animationTime = 0;
            app.ticker.add((ticker: Ticker) => {
                const scene = sceneRef.current;
                if (!scene || phaseRef.current !== 'combat')
                    return;
                animationTime += ticker.deltaMS;
                const time = animationTime / 520;
                scene.enemy.y = scene.enemyBaseY + Math.sin(time) * 3;
                scene.player.y = scene.playerBaseY + Math.sin(time * 0.8) * 2;
            });
            sceneRef.current = DrawBattleScene(app);
        };
        void initialize();
        const onResize = () => {
            const currentApp = appRef.current;
            if (!initialized || !currentApp || !host)
                return;
            ResizePixiAppToElement(currentApp, host);
            sceneRef.current = DrawBattleScene(currentApp);
        };
        const resizeObserver = host && typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(onResize)
            : null;
        window.addEventListener('resize', onResize);
        window.visualViewport?.addEventListener('resize', onResize);
        document.addEventListener('fullscreenchange', onResize);
        if (resizeObserver && host)
            resizeObserver.observe(host);
        return () => {
            cancelled = true;
            window.removeEventListener('resize', onResize);
            window.visualViewport?.removeEventListener('resize', onResize);
            document.removeEventListener('fullscreenchange', onResize);
            resizeObserver?.disconnect();
            app.destroy(true, { children: true, texture: true });
            appRef.current = null;
            sceneRef.current = null;
        };
    }, []);
    useEffect(() => {
        const app = appRef.current;
        if (!app || phase !== 'combat')
            return;
        sceneRef.current = DrawBattleScene(app);
    }, [phase]);
    const activeCalibrationStep = calibrationSteps[calibrationIndex];
    const targetModeLabel = targetMode === 'free' ? t('gesture.config.free') : t('gesture.config.directed');
    const previewingBattle = phase === 'menu' || phase === 'rules';
    const displayedEnemyHp = previewingBattle ? enemyMaxHp : combatEnemyHp;
    const combatEnemyHpPercent = Clamp((displayedEnemyHp / enemyMaxHp) * 100, 0, 100);
    const resultRows = useMemo(() => result?.Gesture_Stats ?? [], [result]);
    return (<div ref={fullscreenRootRef} className={`gesture-battler gesture-battler-phase-${phase}`}>
      <div ref={jsPsychHostRef} className="gesture-battler-jspsych-host" style={{ display: 'none' }} aria-hidden="true"/>
      <div className="gesture-running-stage" inert={paused}>
      <div ref={pixiHostRef} className="gesture-battler-stage"/>
      <canvas ref={feedbackCanvasRef} className="gesture-battle-feedback" aria-hidden="true"/>

      {phase !== 'combat' && <button className="gesture-mobile-back" type="button" onClick={exitGame} aria-label={t('gesture.mobile.backLobby')} title={t('gesture.mobile.backLobby')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14.5 5 7.5 12l7 7"/>
        </svg>
      </button>}

      <div className={`gesture-camera ${previewingBattle ? 'gesture-camera-tutorial' : ''} ${phase === 'initializing' || phase === 'results' ? 'gesture-camera-hidden' : ''}`}>
        <p className="gesture-camera-label">{t('gesture.camera.preview')}</p>
        <canvas ref={handCanvasRef} aria-hidden="true"/>
        {previewingBattle && <svg className="gesture-camera-placeholder" viewBox="0 0 80 80" aria-hidden="true"><path d="M25 66V39c0-7 8-7 8 0V18c0-6 8-6 8 0v19-24c0-6 8-6 8 0v24-17c0-6 8-6 8 0v28l5-9c4-6 11-1 8 5L58 68Z" /></svg>}
        <span className={previewingBattle ? 'gesture-calibration-tutorial' : undefined}>{previewingBattle ? (lang === 'en' ? 'Fist → Open hand → 1–5' : '握拳 → 張手 → 1–5') : handVisible ? t('gesture.camera.tracking') : t('gesture.camera.finding')}</span>
      </div>

      {['initializing', 'calibration', 'combat'].includes(phase) && (<div className="gesture-orientation-gate" role="status" aria-live="polite">
          <span className="gesture-orientation-phone" aria-hidden="true"/>
          <strong>{t('gesture.orientation.title')}</strong>
          <span>{t('gesture.orientation.description')}</span>
        </div>)}

      {(previewingBattle || phase === 'combat') && (<div className="gesture-combat-hud">
          <section className={`gesture-enemy-status ${previewingBattle ? 'gesture-enemy-tutorial' : ''}`} aria-label={t('gesture.combat.enemyHp')}>
            <div className="gesture-enemy-summary">
              <strong>{t('gesture.enemy.name')}</strong>
              <span>Lv. 12</span>
            </div>
            <div className="gesture-hp-row" role="progressbar" aria-label={t('gesture.combat.enemyHp')} aria-valuemin={0} aria-valuemax={enemyMaxHp} aria-valuenow={displayedEnemyHp}>
              <span>HP</span>
              <div className="gesture-hp-track" aria-hidden="true">
                <i style={{ width: `${combatEnemyHpPercent}%` }}/>
              </div>
              <strong>{displayedEnemyHp}/{enemyMaxHp}</strong>
            </div>
          </section>

          <section className={`gesture-move-menu ${previewingBattle ? 'gesture-moves-tutorial' : ''}`} aria-label={t('gesture.combat.moves')}>
            <header>
              <span>{t('gesture.combat.moves')}</span>
              {targetMode === 'directed' && (<strong>{t('gesture.combat.target', { gesture: previewingBattle ? 1 : combatTargetGesture })}</strong>)}
            </header>
            <div className="gesture-move-list">
              {gestures.map((gesture) => {
                const selected = !previewingBattle && gesture === combatGesture;
                const eligible = targetMode === 'free' || gesture === (previewingBattle ? 1 : combatTargetGesture);
                return (<div key={gesture} className={`gesture-move ${selected ? 'selected' : ''} ${eligible ? '' : 'disabled'}`.trim()}>
                    <span className="gesture-pointer" aria-hidden="true">{selected ? '▶' : ''}</span>
                    <b>{gesture}</b>
                    <span>{t(moveNameKeys[gesture])}</span>
                    {selected && eligible && (<i className="gesture-cast-ring" style={{ '--gesture-progress': `${combatHoldProgress * 360}deg` } as React.CSSProperties} aria-hidden="true"/>)}
                  </div>);
            })}
            </div>
          </section>
        </div>)}

      </div>
      {phase === 'combat' && <button ref={stopRef} className="btn btn-ghost gesture-stop" type="button" onClick={pauseManually} inert={paused}>{en ? 'Stop' : '停止'}</button>}
      {phase === 'combat' && paused && <div className="game-interrupt-overlay"><div className="game-interrupt-panel" role="dialog" aria-modal="true" aria-labelledby="gesture-pause-title"
        onKeyDown={event => { if (event.key === 'Tab') { const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button'); if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons[1].focus(); } else if (!event.shiftKey && document.activeElement === buttons[1]) { event.preventDefault(); buttons[0].focus(); } } }}>
        <h2 id="gesture-pause-title">{en ? 'Paused' : '已暫停'}</h2>
        <p>{pauseReason === 'camera' ? (en ? 'Camera input stopped. Ending the activity will not save this session.' : '攝影機輸入已中斷；結束活動後不會保存這次紀錄。') : pauseReason === 'fullscreen' ? (en ? 'Fullscreen ended. Ending the activity will not save this session.' : '全螢幕已結束；結束活動後不會保存這次紀錄。') : (en ? 'Ending the activity will not save this session.' : '結束活動後不會保存這次紀錄。')}</p>
        <div role="status">{confirmingExit && <p>{en ? 'Press Esc again to end the game' : '再按一次 Esc 結束遊戲'}</p>}</div>
        <button ref={continueRef} className="btn btn-primary" type="button" onClick={() => void resume()}>{en ? 'Continue' : '繼續'}</button>
        <button className="btn btn-ghost" type="button" onClick={exitGame}>{en ? 'End activity' : '結束活動'}</button>
      </div></div>}
      {phase === 'menu' && <section className="training-panel gesture-menu-panel">
        <form ref={formRef} className="training-config" onSubmit={event => { event.preventDefault(); confirmSettings(); }}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); confirmSettings(); } }}>
          <header className="training-config-header"><h2>{t('training.gesture.title')}</h2></header>
          <div className="training-config-body">
            <section className="training-setting"><h3>{lang === 'en' ? 'Session settings' : '活動設定'}</h3>
            <label>{t('gesture.config.enemyHp')}<input name="enemyMaxHp" type="number" required min="1" max="100" step="1" value={enemyMaxHp} onChange={event => setEnemyMaxHp(event.target.valueAsNumber)} /></label>
            <label>{t('gesture.config.holdDuration')}：<output>{holdDuration} s</output><input name="holdDurationSec" type="range" required min="0.5" max="10" step="0.5" value={holdDuration} onChange={event => setHoldDuration(event.target.valueAsNumber)} /></label>
            <label>{t('gesture.config.strictness')}：<output>{Math.round(strictnessThreshold * 100)}%</output><input name="strictnessPercent" type="range" required min="50" max="90" step="5" value={Math.round(strictnessThreshold * 100)} onChange={event => setStrictnessThreshold(event.target.valueAsNumber / 100)} /></label>
            <p>{lang === 'en' ? 'Similarity relative to your local calibration; this is not a joint angle.' : '相對於本機手勢校正的相似度門檻，不能換算成關節角度。'}</p>
            <label>{t('gesture.config.targetMode')}<select name="targetMode" value={targetMode} onChange={event => setTargetMode(event.target.value as TargetMode)}><option value="free">{t('gesture.config.free')}</option><option value="directed">{t('gesture.config.directed')}</option></select></label>
            </section>
          </div>
          <footer className="config-actions"><div className="training-config-navigation-buttons">
            <button type="button" className="btn btn-ghost" onClick={exitGame}>{IsHubGame() ? t('training.returnLobby') : t('training.back')}</button>
            <button className="btn btn-primary" type="button" onClick={confirmSettings}>{en ? 'Confirm settings' : '確認設定'}</button>
          </div></footer>
        </form>
      </section>}

      {(phase === 'menu' || phase === 'rules') && (
          <GestureBattlerTutorial active={phase === 'rules'} summaryItems={[
                { label: t('gesture.config.enemyHp'), value: enemyMaxHp },
                { label: t('gesture.config.holdDuration'), value: `${holdDuration}s` },
                { label: t('gesture.config.strictness'), value: `${Math.round(strictnessThreshold * 100)}%` },
                { label: t('gesture.config.targetMode'), value: targetModeLabel },
            ]} onStart={() => void startCalibration()} onBack={showConfiguration}/>
        )}

      {phase === 'initializing' && (<div className="gesture-calibration-overlay">
          <div aria-label={statusMessage || t('gesture.loading.title')} aria-live="polite" className="gesture-loading-card" role="status">
            <div className="gesture-loader" aria-hidden="true"/>
            <p>{statusMessage || t('gesture.loading.title')}</p>
          </div>
        </div>)}

      {phase === 'calibration' && activeCalibrationStep && (<div className="gesture-calibration-overlay">
          <div className="gesture-calibration-card">
            <div className="gesture-calibration-copy">
              <span className="gesture-step-count">
                {t('gesture.calibration.step', { current: calibrationIndex + 1, total: calibrationSteps.length })}
              </span>
              <h1>
                {t(activeCalibrationStep.titleKey, { gesture: activeCalibrationStep.gesture })}
              </h1>
              <p>
                {t(activeCalibrationStep.instructionKey, { gesture: activeCalibrationStep.gesture })}
              </p>
              <div className="gesture-calibration-progress">
                <span style={{ width: `${calibrationProgress * 100}%` }}/>
              </div>
              <strong>
                {isCalibrationCapturing && calibrationProgress > 0
                ? t('gesture.calibration.hold')
                : isCalibrationCapturing
                    ? t('gesture.calibration.waitingForHand')
                    : t('gesture.calibration.ready')}
              </strong>
              {calibrationNotice && (<span className="gesture-calibration-notice">{calibrationNotice}</span>)}
            </div>
            <GestureCue gesture={activeCalibrationStep.gesture}/>
            <div className="gesture-calibration-actions">
              <button className="btn btn-primary btn-lg" type="button" onClick={startCurrentCalibration} disabled={isCalibrationCapturing}>
                {isCalibrationCapturing
                ? t('gesture.calibration.capturing')
                : t('gesture.calibration.start')}
              </button>
              <button className="btn btn-ghost btn-lg" onClick={returnToMenu}>{t('training.cancel')}</button>
            </div>
          </div>
        </div>)}

      {phase === 'results' && result && (<div className="experiment-container experiment-container-scrollable gesture-results-container">
          <div className="experiment-results">
            <header className="score-header"><h1 ref={resultHeadingRef} tabIndex={-1}>{en ? 'Session results' : '當次成果'}</h1><p>{t('training.gesture.title')}</p></header>
            <section className="score-priority" aria-labelledby="score-priority-title">
              <p className="score-complete" id="score-priority-title">{en ? 'Activity complete' : '已完成本次活動'}</p>
              <dl className="score-key-grid">
                <div className="score-key-metric"><dt>{t('gesture.results.casts')}</dt><dd>{result.Successful_Casts}</dd></div>
                <div className="score-key-metric"><dt>{t('gesture.results.interruptions')}</dt><dd>{result.Interrupted_Holds}</dd></div>
                <div className="score-key-metric"><dt>{t('gesture.results.duration')}</dt><dd>{result.Total_Duration_Seconds}<small> s</small></dd></div>
              </dl>
            </section>
            <p className="score-save-status" role="status">{saveState === 'saved' ? (en ? 'Record saved' : '紀錄已保存') : saveState === 'saving' ? (en ? 'Saving…' : '正在儲存…') : saveState === 'error' ? (en ? 'Save failed. Try again.' : '保存失敗，請重試。') : (en ? 'Local play. Results are not saved to the Hub.' : '獨立練習，成果未保存至 Hub。')}</p>
            <div className="score-actions">
              {saveState === 'error' && <button ref={retryRef} type="button" className="btn btn-ghost score-retry-button" onClick={RetryGameSave}>{en ? 'Retry save' : '重試保存'}</button>}
              <button type="button" className="btn btn-primary score-return-button" onClick={exitGame}>{IsHubGame() ? t('training.returnLobby') : t('training.back')}</button>
            </div>
            <details className="score-details"><summary>{en ? 'View details' : '查看詳細資料'}</summary>
            <section className="score-context" aria-labelledby="score-context-title">
              <h2 id="score-context-title">{lang === 'en' ? 'Record context' : '紀錄概況'}</h2>
              <dl className="score-context-list">
                <div className="score-context-item"><dt>{t('gesture.results.user')}</dt><dd>{lang === 'en' ? 'This session' : '當次活動'}</dd></div>
                <div className="score-context-item"><dt>{lang === 'en' ? 'Target mode' : '手勢模式'}</dt><dd>{result.Target_Mode === 'directed' ? (lang === 'en' ? 'Directed' : '指定手勢') : (lang === 'en' ? 'Free' : '自由手勢')}</dd></div>
                <div className="score-context-item"><dt>{lang === 'en' ? 'Hold duration' : '維持時間'}</dt><dd>{result.Hold_Duration_Seconds} s</dd></div>
              </dl>
            </section>
            <ScoreAnalysis rounds={BuildGameScore(result).rounds} language={lang}/>
            <section className="score-gesture-summary" aria-labelledby="score-gesture-title">
            <h2 id="score-gesture-title">{lang === 'en' ? 'Gesture summary' : '各手勢彙總'}</h2>
            <div className="results-scroll" role="region" aria-label={lang === 'en' ? 'Gesture summary' : '各手勢彙總'} tabIndex={0}><table className="results-table">
              <thead>
                <tr>
                  <th>{t('gesture.results.gesture')}</th>
                  <th>{t('gesture.results.attempts')}</th>
                  <th>{t('gesture.results.successes')}</th>
                  <th>{t('gesture.results.interruptions')}</th>
                  <th>{t('gesture.results.successRate')}</th>
                  <th>{t('gesture.results.similarity')}</th>
                </tr>
              </thead>
              <tbody>
                {resultRows.map((stat) => (<tr key={stat.Gesture}>
                    <td>{stat.Gesture}</td>
                    <td>{stat.Attempts}</td>
                    <td>{stat.Successful_Casts}</td>
                    <td>{stat.Interrupted_Holds}</td>
                    <td>{stat.Success_Rate_Percent}%</td>
                    <td>{stat.Average_Similarity_Percent}%</td>
                  </tr>))}
              </tbody>
            </table></div>
            </section>
            </details>
          </div>
        </div>)}

      {showVisionError && visionError && <div className="gesture-error-overlay" role="alertdialog" aria-modal="true" aria-labelledby="gesture-error-modal-title"><section><h2 id="gesture-error-modal-title">{t('gesture.error.title')}</h2><p>{visionError}</p><button type="button" autoFocus onClick={() => setShowVisionError(false)}>{t('btn.confirm')}</button></section></div>}
    </div>);
}
function GestureCue({ gesture }: {
    gesture: 0 | GestureId;
}) {
    const extendedCount = gesture;
    return (<div className="gesture-cue" aria-hidden="true">
      <svg viewBox="0 0 180 220">
        <rect x="58" y="92" width="72" height="92" rx="30"/>
        {[0, 1, 2, 3].map((finger) => {
            const extended = finger < Math.min(extendedCount, 4);
            const x = 57 + finger * 24;
            const heights = [92, 104, 92, 72];
            const height = extended ? heights[finger] : 36;
            return (<rect key={finger} className={extended ? 'extended' : ''} x={x} y={95 - height} width="18" height={height} rx="9"/>);
        })}
        <path className={extendedCount === 5 ? 'extended' : ''} d="M62 118 C30 96, 18 116, 33 137 L64 164 Z"/>
      </svg>
      <strong>{gesture}</strong>
    </div>);
}
function ExtractHandFeatures(landmarks: NormalizedLandmark[]): number[] {
    const palmCenter = AveragePoints([landmarks[0], landmarks[5], landmarks[9], landmarks[13], landmarks[17]]);
    const palmWidth = Math.max(Distance3d(landmarks[5], landmarks[17]), 0.025);
    const tips = [4, 8, 12, 16, 20];
    const mcps = [2, 5, 9, 13, 17];
    const joints = [
        [1, 2, 3, 4],
        [5, 6, 7, 8],
        [9, 10, 11, 12],
        [13, 14, 15, 16],
        [17, 18, 19, 20],
    ];
    const features: number[] = [];
    tips.forEach((tip) => features.push(Distance3d(landmarks[tip], palmCenter) / palmWidth));
    tips.forEach((tip, index) => features.push(Distance3d(landmarks[tip], landmarks[mcps[index]]) / palmWidth));
    joints.forEach(([base, firstJoint, secondJoint, tip]) => {
        features.push(JointAngle(landmarks[base], landmarks[firstJoint], landmarks[secondJoint]) / 180);
        features.push(JointAngle(landmarks[firstJoint], landmarks[secondJoint], landmarks[tip]) / 180);
    });
    return features.map((value) => Number.isFinite(value) ? value : 0);
}
function NormalizeFeatures(features: number[], rom: RomProfile): number[] {
    if (!rom.closed || !rom.open)
        return [...features];
    return features.map((value, index) => {
        if (index >= 5)
            return value;
        const closed = rom.closed?.[index] ?? 0;
        const open = rom.open?.[index] ?? 1;
        const span = Math.max(Math.abs(open - closed), 0.08);
        return Clamp((value - closed) / span, -0.25, 1.25);
    });
}
function ClassifyGesture(features: number[], profiles: Partial<Record<GestureId, number[]>>): {
    gesture: GestureId | null;
    similarity: number;
} {
    let bestGesture: GestureId | null = null;
    let bestSimilarity = 0;
    gestures.forEach((gesture) => {
        const profile = profiles[gesture];
        if (!profile || profile.length !== features.length)
            return;
        let weightedDifference = 0;
        let totalWeight = 0;
        for (let index = 0; index < features.length; index += 1) {
            const weight = index < 5 ? 2.2 : index < 10 ? 1.35 : 1;
            weightedDifference += Math.min(Math.abs(features[index] - profile[index]), 1) * weight;
            totalWeight += weight;
        }
        const similarity = Clamp(1 - weightedDifference / totalWeight / 0.42, 0, 1);
        if (similarity > bestSimilarity) {
            bestSimilarity = similarity;
            bestGesture = gesture;
        }
    });
    return { gesture: bestGesture, similarity: bestSimilarity };
}
function AverageVectors(vectors: number[][]): number[] {
    if (vectors.length === 0)
        return [];
    const average = new Array(vectors[0].length).fill(0);
    vectors.forEach((vector) => vector.forEach((value, index) => {
        average[index] += value / vectors.length;
    }));
    return average;
}
function CalibrationFeatureDifference(previous: number[], current: number[]): number {
    if (previous.length === 0 || previous.length !== current.length)
        return 1;
    const total = previous.reduce((sum, value, index) => {
        const scale = index < 10 ? 1.5 : 1;
        return sum + Math.min(Math.abs(value - current[index]) / scale, 1);
    }, 0);
    return total / previous.length;
}
function AveragePoints(points: NormalizedLandmark[]): NormalizedLandmark {
    const total = points.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y, z: sum.z + point.z }), { x: 0, y: 0, z: 0 });
    return {
        x: total.x / points.length,
        y: total.y / points.length,
        z: total.z / points.length,
        visibility: 1,
    };
}
function Distance3d(left: Pick<NormalizedLandmark, 'x' | 'y' | 'z'>, right: Pick<NormalizedLandmark, 'x' | 'y' | 'z'>): number {
    return Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z);
}
function JointAngle(first: NormalizedLandmark, middle: NormalizedLandmark, last: NormalizedLandmark): number {
    const left = { x: first.x - middle.x, y: first.y - middle.y, z: first.z - middle.z };
    const right = { x: last.x - middle.x, y: last.y - middle.y, z: last.z - middle.z };
    const denominator = Math.max(Math.hypot(left.x, left.y, left.z) * Math.hypot(right.x, right.y, right.z), 1e-6);
    const cosine = Clamp((left.x * right.x + left.y * right.y + left.z * right.z) / denominator, -1, 1);
    return Math.acos(cosine) * (180 / Math.PI);
}
function DrawHandLandmarks(canvas: HTMLCanvasElement | null, landmarks: NormalizedLandmark[] | undefined) {
    if (!canvas)
        return;
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext('2d');
    if (!context)
        return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!landmarks)
        return;
    context.strokeStyle = '#67e8f9';
    context.fillStyle = '#fef08a';
    context.lineWidth = Math.max(2, canvas.width / 300);
    const connections = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]].map(([start,end]) => ({ start, end }));
    connections.forEach(({ start, end }) => {
        const from = landmarks[start];
        const to = landmarks[end];
        context.beginPath();
        context.moveTo(from.x * canvas.width, from.y * canvas.height);
        context.lineTo(to.x * canvas.width, to.y * canvas.height);
        context.stroke();
    });
    landmarks.forEach((point) => {
        context.beginPath();
        context.arc(point.x * canvas.width, point.y * canvas.height, Math.max(3, canvas.width / 180), 0, Math.PI * 2);
        context.fill();
    });
}
function RandomGesture(): GestureId {
    return gestures[Math.floor(Math.random() * gestures.length)];
}
function ChooseNextGesture(previous: GestureId): GestureId {
    const options = gestures.filter((gesture) => gesture !== previous);
    return options[Math.floor(Math.random() * options.length)];
}
function IsCoarsePointerPortrait(): boolean {
    return coarsePortraitMediaQuery?.matches ?? false;
}
function ResizePixiAppToElement(app: Application, element: HTMLElement | null): void {
    const rect = element?.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect?.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect?.height || window.innerHeight));
    app.renderer.resize(width, height);
}
function DrawBattleScene(app: Application): BattleScene {
    app.stage.removeChildren().forEach((child) => child.destroy({ children: true }));
    const width = app.renderer.width;
    const height = app.renderer.height;
    const stage = app.stage;
    const background = new Graphics();
    background.rect(0, 0, width, height).fill(0xdce9c8);
    for (let y = 0; y < height; y += 8) {
        background.rect(0, y, width, 1).fill({ color: 0x79936b, alpha: 0.08 });
    }
    background.rect(0, height * 0.52, width, height * 0.48).fill(0xc3d6a8);
    background.ellipse(width * 0.73, height * 0.37, width * 0.18, height * 0.055).fill({ color: 0x62745b, alpha: 0.3 });
    background.ellipse(width * 0.24, height * 0.72, width * 0.2, height * 0.065).fill({ color: 0x62745b, alpha: 0.28 });
    stage.addChild(background);
    const enemy = CreatePixelEnemy();
    enemy.x = width * 0.73;
    const enemyBaseY = Clamp(height * 0.32, 130, height * 0.4);
    enemy.y = enemyBaseY;
    enemy.scale.set(Clamp(width / 1050, 0.7, 1.2));
    stage.addChild(enemy);
    const player = CreatePixelHero();
    player.x = width * 0.23;
    const playerBaseY = Clamp(height * 0.54, 220, height * 0.6);
    player.y = playerBaseY;
    player.scale.set(Clamp(width / 1100, 0.68, 1.15));
    stage.addChild(player);
    const effects = new Container();
    stage.addChild(effects);
    return { enemy, player, effects, width, height, enemyBaseY, playerBaseY };
}
function CreatePixelEnemy(): Container {
    const enemy = new Container();
    const body = new Graphics();
    body.rect(-72, -16, 144, 70).fill(0x5c86a3);
    body.rect(-56, -42, 112, 30).fill(0x75a5bf);
    body.rect(-42, -58, 84, 18).fill(0x94c4d6);
    body.rect(-76, 20, 18, 48).fill(0x3e617c);
    body.rect(58, 20, 18, 48).fill(0x3e617c);
    body.rect(-42, 50, 30, 20).fill(0x314b62);
    body.rect(12, 50, 30, 20).fill(0x314b62);
    body.rect(-32, -12, 20, 22).fill(0xf8fafc);
    body.rect(12, -12, 20, 22).fill(0xf8fafc);
    body.rect(-24, -4, 10, 14).fill(0x172554);
    body.rect(14, -4, 10, 14).fill(0x172554);
    body.rect(-18, 24, 36, 8).fill(0x263947);
    body.rect(-52, -50, 104, 8).fill(0xc7d9e2);
    enemy.addChild(body);
    return enemy;
}
function CreatePixelHero(): Container {
    const hero = new Container();
    const body = new Graphics();
    body.rect(-46, -12, 92, 88).fill(0x1f4f78);
    body.rect(-34, -34, 68, 26).fill(0xf2c79f);
    body.rect(-44, -50, 88, 20).fill(0x162d45);
    body.rect(-52, -42, 18, 44).fill(0x162d45);
    body.rect(-44, 72, 30, 24).fill(0x243447);
    body.rect(14, 72, 30, 24).fill(0x243447);
    body.rect(38, 0, 46, 18).fill(0xf2c79f);
    body.rect(72, -38, 16, 52).fill(0xf2c79f);
    body.rect(68, -54, 8, 22).fill(0xf2c79f);
    body.rect(79, -60, 8, 28).fill(0xf2c79f);
    body.rect(90, -54, 8, 22).fill(0xf2c79f);
    hero.addChild(body);
    return hero;
}
function AfterActiveTime(app: Application, duration: number, complete: () => void): void {
    let elapsed = 0;
    const tick = (ticker: Ticker) => {
        elapsed += ticker.deltaMS;
        if (elapsed < duration) return;
        app.ticker.remove(tick);
        complete();
    };
    app.ticker.add(tick);
}
function AnimateAttack(app: Application | null, scene: BattleScene | null, gesture: GestureId, onImpact: () => void, isActive: () => boolean = () => true): Promise<void> {
    if (!app || !scene)
        return Promise.resolve();
    const color = moveColors[gesture - 1];
    const projectile = new Graphics();
    projectile.rect(-10, -10, 20, 20).fill(color);
    projectile.rect(-4, -18, 8, 8).fill(0xffffff);
    const startX = scene.player.x + 72 * scene.player.scale.x;
    const startY = scene.playerBaseY - 18 * scene.player.scale.y;
    const endX = scene.enemy.x;
    const endY = scene.enemyBaseY;
    projectile.x = startX;
    projectile.y = startY;
    scene.effects.addChild(projectile);
    return new Promise((resolve) => {
        let elapsed = 0;
        const duration = 620;
        const tick = (ticker: Ticker) => {
            if (!isActive()) { app.ticker.remove(tick); projectile.destroy(); resolve(); return; }
            elapsed += ticker.deltaMS;
            const progress = Clamp(elapsed / duration, 0, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            projectile.x = startX + (endX - startX) * eased;
            projectile.y = startY + (endY - startY) * eased - Math.sin(progress * Math.PI) * 80;
            projectile.rotation += ticker.deltaMS * 0.012;
            if (progress < 1)
                return;
            app.ticker.remove(tick);
            projectile.destroy();
            onImpact();
            const burst = new Graphics();
            for (let index = 0; index < 10; index += 1) {
                const angle = (Math.PI * 2 * index) / 10;
                burst.rect(Math.cos(angle) * 28 - 4, Math.sin(angle) * 28 - 4, 8, 8).fill(color);
            }
            burst.x = endX;
            burst.y = endY;
            scene.effects.addChild(burst);
            scene.enemy.alpha = 0.28;
            scene.enemy.x += 12;
            AfterActiveTime(app, 260, () => {
                if (!burst.destroyed)
                    burst.destroy();
                if (!scene.enemy.destroyed) {
                    scene.enemy.alpha = 1;
                    scene.enemy.x -= 12;
                }
                resolve();
            });
        };
        app.ticker.add(tick);
    });
}
