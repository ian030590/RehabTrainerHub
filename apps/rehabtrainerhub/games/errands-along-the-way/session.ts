import type { Settings } from './settings';
import { errands as allErrands, places } from './data/day';

export type Stage = 'learn' | 'match' | 'ready' | 'scene' | 'list' | 'look' | 'done';
export type Visit = { place: number; choice: number | null; picked: number | null; opened: number; looked: number };
export type Session = {
  errands: number[]; list: number[]; scenes: number[];
  stage: Stage; index: number;
  queue: number[]; misses: Record<number, number>; missed: boolean; relearned: number;
  visits: Visit[]; nudge: boolean;
};
export type Action = {
  type: 'next' | 'back' | 'match' | 'start' | 'choose' | 'open' | 'close' | 'pick' | 'clear' | 'look';
  value?: number;
};
export type Row = Record<'trial' | 'errand' | 'place' | 'scene' | 'outcome' | 'opened', number>
  & Record<'pickedAt' | 'instead', number | null>;

export const extraErrands = 4;
const missesBeforeMovingOn = 2;

function Shuffled<Value>(values: readonly Value[], random: () => number): Value[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Every way to place `count` errands so that none is first, last or directly after another. */
function Arrangements(count: number, from: number, last: number): number[][] {
  if (!count) return [[]];
  const result: number[][] = [];
  for (let scene = from; scene <= last; scene++) {
    for (const rest of Arrangements(count - 1, scene + 2, last)) result.push([scene, ...rest]);
  }
  return result;
}

export function CreateSession(settings: Settings, random = Math.random): Session {
  const errandPlaces = Shuffled([...new Set(allErrands.map(errand => errand.place))], random);
  const pairs = errandPlaces.map(place => Shuffled(allErrands.filter(errand => errand.place === place).map(errand => errand.id), random));
  const errands = pairs.slice(0, settings.errandCount).map(([today]) => today);
  // The other errand of each place is always listed, so the place alone never shows which one was asked for.
  const extras = pairs.map(([today, other], index) => index < settings.errandCount ? other : today).slice(0, extraErrands);

  const arrangements = Arrangements(settings.errandCount, 1, settings.sceneCount - 2);
  const slots = arrangements[Math.floor(random() * arrangements.length)];
  const todayPlaces = errandPlaces.slice(0, settings.errandCount);
  const fillers = Shuffled(places.slice(1, -1).map(place => place.id).filter(id => !todayPlaces.includes(id)), random);
  const scenes = Array.from({ length: settings.sceneCount }, (_, index) => {
    if (index === 0) return places[0].id;
    if (index === settings.sceneCount - 1) return places[places.length - 1].id;
    const slot = slots.indexOf(index);
    return slot >= 0 ? todayPlaces[slot] : fillers.pop()!;
  });

  return { errands: Shuffled(errands, random), list: Shuffled([...errands, ...extras], random), scenes,
    stage: 'learn', index: 0, queue: Shuffled(errands, random), misses: {}, missed: false, relearned: 0, visits: [], nudge: false };
}

function Arrive(state: Session, index: number): Session {
  return { ...state, stage: 'scene', index, nudge: false,
    visits: [...state.visits, { place: state.scenes[index], choice: null, picked: null, opened: 0, looked: 0 }] };
}

function ChangeVisit(state: Session, change: Partial<Visit>, stage: Stage = 'scene'): Session {
  return { ...state, stage, visits: state.visits.map((visit, index) => index === state.index ? { ...visit, ...change } : visit) };
}

function NextQuestion(state: Session, queue: number[]): Session {
  return { ...state, queue, missed: false, stage: queue.length ? 'match' : 'ready' };
}

/** Moves a session on by one action. An action that does not belong to the current stage returns the same state. */
export function Advance(state: Session, { type, value }: Action, settings: Settings): Session {
  const { stage, index, queue } = state;
  if (stage === 'learn') {
    if (type === 'back' && index > 0) return { ...state, index: index - 1 };
    if (type === 'next') return index + 1 < state.errands.length ? { ...state, index: index + 1 } : { ...state, stage: 'match', index: 0 };
  }
  if (stage === 'match') {
    const [asked, ...rest] = queue;
    if (type === 'next' && state.missed) {
      return NextQuestion(state, state.misses[asked] < missesBeforeMovingOn ? [...rest, asked] : rest);
    }
    if (type === 'match' && !state.missed) {
      if (value === asked) return NextQuestion(state, rest);
      return { ...state, missed: true, relearned: state.relearned + 1, misses: { ...state.misses, [asked]: (state.misses[asked] ?? 0) + 1 } };
    }
  }
  if (stage === 'ready' && type === 'start') return Arrive(state, 0);
  if (stage === 'scene') {
    const visit = state.visits[index];
    if (type === 'choose') return { ...ChangeVisit(state, { choice: value ?? null }), nudge: false };
    if (type === 'open') return { ...ChangeVisit(state, { opened: visit.opened + 1 }, 'list'), nudge: false };
    if (type === 'look' && settings.lookAgain) return { ...ChangeVisit(state, { looked: visit.looked + 1 }, 'look'), nudge: false };
    if (type === 'next') {
      if (visit.choice === null) return { ...state, nudge: true };
      return index + 1 < state.scenes.length ? Arrive(state, index + 1) : { ...state, stage: 'done' };
    }
  }
  if (stage === 'list') {
    if (type === 'pick' && value !== undefined && state.list.includes(value)) return ChangeVisit(state, { picked: value });
    if (type === 'clear') return ChangeVisit(state, { picked: null });
  }
  if ((stage === 'list' || stage === 'look') && type === 'close') return { ...state, stage: 'scene' };
  return state;
}

export function PlaceOf(errand: number) {
  return allErrands.find(item => item.id === errand)!.place;
}

/** One row per errand. Outcome: 3 on time, 2 early or late, 1 another errand was picked there, 0 nothing was picked. */
export function Rows({ errands, scenes, visits }: Pick<Session, 'errands' | 'scenes' | 'visits'>): Row[] {
  return errands.map((errand, position) => {
    const place = PlaceOf(errand);
    const cue = scenes.indexOf(place);
    const { picked, opened } = visits[cue];
    const elsewhere = visits.findIndex(visit => visit.picked === errand);
    const onTime = picked === errand;
    return { trial: position + 1, errand, place, scene: cue + 1,
      outcome: onTime ? 3 : elsewhere >= 0 ? 2 : picked !== null ? 1 : 0,
      pickedAt: onTime ? cue + 1 : elsewhere >= 0 ? elsewhere + 1 : null,
      instead: onTime ? null : picked, opened };
  });
}
