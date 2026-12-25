import { faceList, nameTags } from './data/faces';
import type { Settings } from './settings';

// The gaps, the limit per person and the minute of rest are this site's design values. No study supports these numbers.
export const gaps = [1, 3, 6] as const;
// Eight people get one question less each, so the longest round stays near sixty questions.
export const AskLimit = (people: number) => people >= 8 ? 5 : 6;
export const restMs = 60_000;

export type Person = { face: number; name: number };
type Memory = { step: number; due: number; asks: number; asked: number; done: boolean };
/** phase 1 is the question right after meeting someone, 2 a spaced question, 3 the last recall. */
export type Row = Record<'trial' | 'person' | 'phase' | 'gap' | 'between' | 'choice' | 'recalled', number>;
export type Stage = 'study' | 'ask' | 'feedback' | 'filler' | 'rest' | 'finalIntro' | 'final' | 'done';
export type Action = { type: 'next' | 'reveal' | 'judge' | 'pick' | 'filler' | 'skipRest' | 'restOver' | 'toFinal' | 'back'; value?: number };
export type Session = {
  mode: Settings['mode']; rest: Settings['rest']; stage: Stage; people: Person[]; met: number; memory: Memory[];
  turn: number; current: number; phase: number; revealed: boolean; choices: number[];
  number: number; fillers: number; restSkipped: boolean; restOver: boolean;
  order: number[]; finalIndex: number; last: number; stopped: Session | null; rows: Row[];
};

type Random = () => number;

function Shuffle<T>(items: T[], random: Random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
const Draw = (count: number, random: Random) => Shuffle(Array.from({ length: faceList.length }, (_, id) => id), random).slice(0, count);
const Number2 = (random: Random) => 10 + Math.floor(random() * 90);

export function CreateSession(settings: Settings, random: Random = Math.random): Session {
  const faces = Draw(settings.people, random);
  // A face only gets a name that carries the same tag.
  const spare = Draw(faceList.length, random);
  const names = faces.map(face => spare.splice(spare.findIndex(name => nameTags[name] === faceList[face].tag), 1)[0]);
  return {
    mode: settings.mode, rest: settings.rest, stage: 'study', people: faces.map((face, index) => ({ face, name: names[index] })),
    met: 0, memory: [], turn: 0, current: 0, phase: 1, revealed: false, choices: [],
    number: 0, fillers: 0, restSkipped: false, restOver: false, order: [], finalIndex: 0, last: -1, stopped: null, rows: [],
  };
}

/** Four names: the right one, others already met, and unused names when fewer than four have been met. */
function Choices(state: Session, random: Random) {
  if (state.mode !== 'choice') return [];
  const answer = state.people[state.current].name;
  const met = Shuffle(state.people.slice(0, state.met).map(person => person.name).filter(name => name !== answer), random);
  const used = new Set(state.people.map(person => person.name));
  const tag = nameTags[answer];
  const spare = Shuffle(Array.from({ length: faceList.length }, (_, id) => id).filter(id => !used.has(id)), random)
    .sort((a, b) => Number(nameTags[b] === tag) - Number(nameTags[a] === tag));
  return Shuffle([answer, ...[...met, ...spare].slice(0, 3)], random);
}

function Ask(state: Session, current: number, phase: number, random: Random): Session {
  const next: Session = { ...state, stage: phase === 3 ? 'final' : 'ask', current, phase, revealed: false };
  return { ...next, choices: Choices(next, random) };
}

/** What comes after a finished turn: someone who is due, else someone new, else a number question. */
function NextTurn(state: Session, random: Random): Session {
  const turn = state.turn + 1;
  const base = { ...state, turn, revealed: false };
  const due = state.memory.map((memory, person) => ({ ...memory, person }))
    .filter(memory => !memory.done && memory.due <= turn)
    .sort((a, b) => a.due - b.due || a.person - b.person)[0];
  if (due) return Ask(base, due.person, 2, random);
  if (state.met < state.people.length) return { ...base, stage: 'study', current: state.met, phase: 1 };
  if (state.memory.some(memory => !memory.done)) return { ...base, stage: 'filler', number: Number2(random) };
  if (state.rest === 'on') return { ...base, stage: 'rest', number: Number2(random) };
  return { ...base, stage: 'finalIntro', restSkipped: true };
}

function Answer(state: Session, recalled: boolean, random: Random): Session {
  const { current, phase, turn } = state;
  const memory = state.memory[current];
  const row: Row = {
    trial: state.rows.length + 1, person: current + 1, phase, gap: phase === 2 ? gaps[memory.step] : 0,
    between: phase === 2 ? turn - memory.asked - 1 : 0, choice: Number(state.mode === 'choice'), recalled: Number(recalled),
  };
  const next: Session = { ...state, rows: [...state.rows, row], last: current };
  if (phase === 3) return next;
  const step = phase === 2 && recalled ? Math.min(gaps.length - 1, memory.step + 1) : 0;
  const asks = phase === 2 ? memory.asks + 1 : 0;
  const done = phase === 2 && ((recalled && memory.step === gaps.length - 1) || asks >= AskLimit(state.people.length));
  next.memory = state.memory.map((item, index) => index === current ? { step, asks, done, asked: turn, due: turn + gaps[step] + 1 } : item);
  return next;
}

function NextFinal(state: Session, random: Random): Session {
  const index = state.finalIndex + 1;
  if (index >= state.order.length) return { ...state, stage: 'done', revealed: false };
  return Ask({ ...state, finalIndex: index }, state.order[index], 3, random);
}

/** Moves a session on by one action. An action that does not belong to the current stage returns the same state. */
export function Advance(state: Session, { type, value }: Action, random: Random = Math.random): Session {
  const { stage } = state;
  if (type === 'toFinal') {
    if (state.met < 2 || ['rest', 'finalIntro', 'final', 'done'].includes(stage)) return state;
    return { ...state, stage: 'finalIntro', revealed: false, stopped: state, restSkipped: true };
  }
  if (stage === 'study' && type === 'next') {
    const met = state.met + 1;
    const memory = [...state.memory, { step: 0, asks: 0, done: false, asked: state.turn, due: state.turn + 2 }];
    return Ask({ ...state, met, memory }, state.current, 1, random);
  }
  if ((stage === 'ask' || stage === 'final') && state.mode === 'self') {
    if (type === 'reveal' && !state.revealed) return { ...state, revealed: true };
    if (type !== 'judge' || !state.revealed) return state;
    const next = Answer(state, value === 1, random);
    return stage === 'final' ? NextFinal(next, random) : NextTurn(next, random);
  }
  if ((stage === 'ask' || stage === 'final') && type === 'pick') {
    const next = Answer(state, value === state.people[state.current].name, random);
    return stage === 'final' ? NextFinal(next, random) : { ...next, stage: 'feedback' };
  }
  if (stage === 'feedback' && type === 'next') return NextTurn(state, random);
  if (stage === 'filler' && type === 'filler') return NextTurn({ ...state, fillers: state.fillers + 1 }, random);
  if (stage === 'rest') {
    const end: Session = { ...state, stage: 'finalIntro' };
    if (type === 'skipRest') return { ...end, restSkipped: true };
    if (type === 'restOver') return { ...state, restOver: true };
    if (type === 'filler') return state.restOver ? end : { ...state, number: Number2(random) };
    return state;
  }
  if (stage === 'finalIntro') {
    if (type === 'back') return state.stopped ?? state;
    if (type !== 'next') return state;
    const order = Shuffle(Array.from({ length: state.met }, (_, person) => person), random);
    // The same person is never asked twice in a row, also across the rest.
    if (order.length > 1 && order[0] === state.last) order.push(order.shift()!);
    return Ask({ ...state, order, finalIndex: 0 }, order[0], 3, random);
  }
  return state;
}
