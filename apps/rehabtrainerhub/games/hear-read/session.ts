import { WordFor } from './data/words';
import { CarriedWords, fixedMs, floorMs, groupsBeforeSlower, passRatio, startMs, stepMs, topLevel, type Settings } from './settings';

export const wordsPerGroup = 10;
const groupCount = 4;
// Distractor tiers, easiest first: related meaning, similar sound, similar shape.
const tierFields = ['meaning', 'sound', 'shape'] as const;

/** kind 0 shows the spoken word itself; 1 to 3 are the three distractor tiers. */
export type Trial = { word: number; kind: number };
export type Row = Record<'trial' | 'group' | 'word' | 'kind' | 'picture' | 'answer' | 'correct', number> & { shownMs: number | null };
export type Stage = 'look' | 'judge' | 'feedback' | 'groupEnd' | 'done';
export type Action = { type: 'show' | 'next' | 'answer' | 'picture'; value?: number };
export type Session = {
  mode: Settings['mode']; stage: Stage; group: number; words: number[]; trials: Trial[]; index: number; lookOpen: boolean;
  tiers: number[]; level: number; misses: number; missed: number[]; rows: Row[];
};

export function GroupWords(group: number) {
  const first = (group % groupCount) * wordsPerGroup + 1;
  return Array.from({ length: wordsPerGroup }, (_, index) => first + index);
}

// A set's own ten words plus a few missed earlier. The rest wait, so many misses never make a long set.
const extraWords = 5;
function NextWords(group: number, missed: number[]) {
  const own = GroupWords(group);
  const waiting = missed.filter(word => !own.includes(word));
  return { words: [...own, ...waiting.slice(0, extraWords)], missed: waiting.slice(extraWords) };
}

export function CreateSession(settings: Settings, _random = Math.random): Session {
  return {
    mode: settings.mode, stage: 'look', group: 0, ...NextWords(settings.nextGroup, CarriedWords(settings.carried)),
    trials: [], index: 0, lookOpen: false, tiers: [...settings.tiers].map(Number),
    level: settings.level, misses: settings.misses, rows: [],
  };
}

/** One same and one different question for every word, shuffled so that no word comes twice in a row. */
export function BuildTrials(words: number[], tiers: number[], random = Math.random): Trial[] {
  const trials = words.flatMap(word => [{ word, kind: 0 }, { word, kind: tiers[word - 1] + 1 }]);
  for (;;) {
    for (let i = trials.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [trials[i], trials[j]] = [trials[j], trials[i]];
    }
    if (trials.every((trial, i) => i === 0 || trial.word !== trials[i - 1].word)) return trials;
  }
}

export function Shown({ word, kind }: Trial) {
  const item = WordFor(word);
  return kind === 0 ? item.char : item[tierFields[kind - 1]];
}

export function DisplayMs(display: Settings['display'], level: number) {
  if (display === 'untimed') return null;
  return display === 'fixed' ? fixedMs : Math.max(floorMs, startMs - stepMs * level);
}

export function NextLevel(level: number, misses: number, correct: number, total: number) {
  if (correct >= total * passRatio) return { level: Math.min(topLevel, level + 1), misses: 0 };
  if (misses + 1 < groupsBeforeSlower) return { level, misses: misses + 1 };
  return { level: Math.max(0, level - 1), misses: 0 };
}

/** Moves a session on by one action. An action that does not belong to the current stage returns the same state. */
export function Advance(state: Session, { type, value }: Action, settings: Settings, random = Math.random): Session {
  const { stage } = state;
  if (type === 'picture') return { ...state, mode: 'picture' };
  if (stage === 'look') {
    if (type === 'show' && !state.lookOpen) return { ...state, lookOpen: true };
    if (type !== 'next' || !state.lookOpen) return state;
    if (state.index + 1 < state.words.length) return { ...state, index: state.index + 1 };
    return { ...state, stage: 'judge', index: 0, trials: BuildTrials(state.words, state.tiers, random) };
  }
  if (stage === 'judge' && type === 'answer') {
    const trial = state.trials[state.index];
    const correct = (value === 1) === (trial.kind === 0);
    const tiers = [...state.tiers];
    if (trial.kind > 0) tiers[trial.word - 1] = Math.max(0, Math.min(tierFields.length - 1, tiers[trial.word - 1] + (correct ? 1 : -1)));
    const row: Row = { trial: state.rows.length + 1, group: state.group + 1, word: trial.word, kind: trial.kind,
      picture: Number(state.mode === 'picture'), shownMs: DisplayMs(settings.display, state.level), answer: value === 1 ? 1 : 0, correct: Number(correct) };
    const missed = correct || state.missed.includes(trial.word) ? state.missed : [...state.missed, trial.word];
    return { ...state, stage: 'feedback', tiers, missed, rows: [...state.rows, row] };
  }
  if (stage === 'feedback' && type === 'next') {
    if (state.index + 1 < state.trials.length) return { ...state, stage: 'judge', index: state.index + 1 };
    const rows = state.rows.filter(row => row.group === state.group + 1);
    const adapted = settings.display === 'auto' ? NextLevel(state.level, state.misses, rows.filter(row => row.correct).length, rows.length) : {};
    return { ...state, ...adapted, stage: 'groupEnd' };
  }
  if (stage === 'groupEnd' && type === 'next') {
    const group = state.group + 1;
    if (group >= settings.groups) return { ...state, stage: 'done' };
    return { ...state, stage: 'look', group, ...NextWords(settings.nextGroup + group, state.missed), trials: [], index: 0, lookOpen: false };
  }
  return state;
}

/** What the device remembers for next time. Only finished groups move the rotation on. */
export function Progress(state: Session, settings: Settings) {
  const finished = state.group + Number(state.stage === 'groupEnd' || state.stage === 'done');
  const unfinished = state.stage === 'groupEnd' || state.stage === 'done' ? [] : CarriedWords(settings.carried);
  const carried = [...new Set([...state.missed, ...unfinished])].slice(0, wordsPerGroup);
  return {
    nextGroup: (settings.nextGroup + finished) % groupCount, level: state.level, misses: state.misses,
    tiers: state.tiers.join(''), carried: carried.length ? carried.join(',') : 'none',
  };
}
