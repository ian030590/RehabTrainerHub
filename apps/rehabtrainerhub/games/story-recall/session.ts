import type { Story, Word } from './data/stories';
import type { WordList } from './data/lists';
import { Pick } from './order';
import type { Settings } from './settings';

// The word counts and the minute of rest are this site's design values. No study supports these numbers.
export const restMs = 60_000;

export type Material = { stories: readonly Story[]; lists: readonly WordList[] };
/** phase 1 is the first recall, 2 the recall after the rest. hints is null where no hint is offered. */
export type Row = Record<'trial' | 'word' | 'phase' | 'choice' | 'recalled', number> & { hints: number | null };
export type Stage = 'study' | 'recall' | 'pick' | 'rest' | 'finalIntro' | 'check' | 'done';
export type Action = { type: 'next' | 'hint' | 'reveal' | 'judge' | 'toggle' | 'submit' | 'filler' | 'skipRest' | 'restOver'; value?: number };
export type Session = {
  way: Settings['way']; answer: Settings['answer']; rest: Settings['rest']; stage: Stage; phase: number;
  words: readonly Word[]; sentences: Story['sentences']; title: string; opening: string;
  grid: string[]; picked: number[]; wrong: number[]; index: number; hints: number; revealed: boolean;
  number: number; fillers: number; restSkipped: boolean; restOver: boolean; rows: Row[];
  used: Partial<Settings>;
};

type Random = () => number;

function Shuffle<T>(items: T[], random: Random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
const TwoDigits = (random: Random) => 10 + Math.floor(random() * 90);
const WordsOf = (material: Material) => [
  ...material.stories.flatMap(story => story.sentences.flatMap(sentence => sentence.words)),
  ...material.lists.flatMap(list => list.words),
];

/** The targets mixed with as many words from elsewhere, so a grid never repeats a word. */
function Grid(words: readonly Word[], material: Material, random: Random) {
  const targets = words.map(word => word.text);
  const others = [...new Set(WordsOf(material).map(word => word.text))].filter(text => targets.every(target => !target.includes(text) && !text.includes(target)));
  return Shuffle([...targets, ...Shuffle(others, random).slice(0, targets.length)], random);
}

export function CreateSession(settings: Settings, material: Material, random: Random = Math.random, language: 'zh' | 'en' = 'zh'): Session {
  const story = settings.way === 'story';
  const key = story ? (language === 'en' ? 'seenEn' : 'seenZh') : (language === 'en' ? 'listsEn' : 'listsZh');
  const picked = Pick(settings[key], (story ? material.stories : material.lists).length, random);
  const sentences = story ? material.stories[picked.index].sentences.slice(0, settings.words / 2) : [];
  const list = story ? null : material.lists[picked.index];
  const words = list ? list.words.slice(0, settings.words) : sentences.flatMap(sentence => sentence.words);
  return {
    way: settings.way, answer: settings.answer, rest: settings.rest, stage: 'study', phase: 1,
    words, sentences, title: story ? material.stories[picked.index].title : '', opening: list?.opening ?? '',
    grid: settings.answer === 'grid' ? Grid(words, material, random) : [], picked: [], wrong: [], index: 0, hints: 0, revealed: false,
    number: 0, fillers: 0, restSkipped: false, restOver: false, rows: [], used: { [key]: picked.seen },
  };
}

const Row = (state: Session, word: number, recalled: boolean, hints: number | null): Row => ({
  trial: state.rows.length + 1, word: word + 1, phase: state.phase, choice: Number(state.answer === 'grid'), recalled: Number(recalled), hints,
});

function AfterFirst(state: Session, random: Random): Session {
  const base = { ...state, index: 0, hints: 0, revealed: false, picked: [] };
  if (state.rest === 'on') return { ...base, stage: 'rest', number: TwoDigits(random) };
  return { ...base, stage: 'finalIntro', restSkipped: true };
}

/** Moves a session on by one action. An action that does not belong to the current stage returns the same state. */
export function Advance(state: Session, { type, value }: Action, random: Random = Math.random): Session {
  const { stage } = state;
  const grid = state.answer === 'grid';
  if (stage === 'study' && type === 'next') return { ...state, stage: grid ? 'pick' : 'recall' };
  if (stage === 'recall' && !state.revealed) {
    if (type === 'reveal') return { ...state, revealed: true };
    // A story has the sentence first, then the kind of thing; an own story has only the second.
    if (type === 'hint' && state.hints < 2) return { ...state, hints: state.way === 'story' ? state.hints + 1 : 2 };
  }
  if ((stage === 'recall' || stage === 'check') && state.revealed && type === 'judge') {
    const rows = [...state.rows, Row(state, state.index, value === 1, stage === 'recall' ? state.hints : null)];
    const index = state.index + 1;
    if (index < state.words.length) return { ...state, rows, index, hints: 0, revealed: stage === 'check' };
    return stage === 'check' ? { ...state, rows, stage: 'done' } : AfterFirst({ ...state, rows }, random);
  }
  if (stage === 'pick' && type === 'toggle' && value !== undefined && value >= 0 && value < state.grid.length) {
    return { ...state, picked: state.picked.includes(value) ? state.picked.filter(item => item !== value) : [...state.picked, value] };
  }
  if (stage === 'pick' && type === 'submit') {
    const chosen = state.picked.map(index => state.grid[index]);
    const rows = [...state.rows, ...state.words.map((word, index) => ({ ...Row(state, index, chosen.includes(word.text), null), trial: state.rows.length + index + 1 }))];
    const wrong = [...state.wrong, chosen.filter(text => !state.words.some(word => word.text === text)).length];
    const next = { ...state, rows, wrong };
    return state.phase === 2 ? { ...next, stage: 'done' } : AfterFirst(next, random);
  }
  if (stage === 'rest') {
    const end: Session = { ...state, stage: 'finalIntro' };
    if (type === 'skipRest') return { ...end, restSkipped: true };
    if (type === 'restOver') return { ...state, restOver: true };
    if (type === 'filler') return state.restOver ? { ...end, fillers: state.fillers + 1 } : { ...state, fillers: state.fillers + 1, number: TwoDigits(random) };
  }
  if (stage === 'finalIntro' && type === 'next') {
    if (!grid) return { ...state, stage: 'check', phase: 2, index: 0, revealed: true };
    return { ...state, stage: 'pick', phase: 2, picked: [], grid: Shuffle([...state.grid], random) };
  }
  return state;
}
