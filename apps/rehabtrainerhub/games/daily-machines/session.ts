import { CreateCard, type Card } from './data/tasks';
import { taskKeys, tasks, type Settings, type Task } from './settings';

export type Row = { task: number; step: number; errors: number; prompts: number; seconds: number };
export type Session = {
  cards: Card[]; card: number; step: number; stage: 'sheet' | 'step' | 'cardDone' | 'done';
  errors: number; entry: string; since: number; records: Row[];
};
export type Action = { type: 'next' | 'choose' | 'key' | 'erase' | 'toggle' | 'submit'; value?: string; now: number };

/** 1 repeats the instruction, 2 points to what to look for, 3 says what to press, 4 marks it on screen. */
export const HelpLevel = (errors: number) => Math.min(errors, 4);

export function CreateSession(settings: Settings, random: () => number = Math.random): Session {
  return { cards: tasks.filter(task => settings[taskKeys[task]]).map(task => CreateCard(task, settings.choices, random)),
    card: 0, step: 0, stage: 'sheet', errors: 0, entry: '', since: 0, records: [] };
}

function Judge(state: Session, given: string, now: number): Session {
  const card = state.cards[state.card];
  if (given !== card.steps[state.step].answer) return { ...state, errors: state.errors + 1, entry: '' };
  const records = [...state.records, { task: tasks.indexOf(card.task) + 1, step: state.step + 1, errors: state.errors,
    prompts: HelpLevel(state.errors), seconds: Math.max(0, Math.round((now - state.since) / 1000)) }];
  const last = state.step + 1 === card.steps.length;
  return { ...state, records, errors: 0, entry: '', since: now, step: last ? state.step : state.step + 1,
    stage: last ? 'cardDone' : 'step' };
}

/** Moves a session on by one action. An action that does not fit the current screen returns the same state. */
export function Advance(state: Session, { type, value, now }: Action): Session {
  if (state.stage === 'sheet') return type === 'next' ? { ...state, stage: 'step', since: now } : state;
  if (state.stage === 'cardDone') {
    if (type !== 'next') return state;
    return state.card + 1 < state.cards.length ? { ...state, stage: 'sheet', card: state.card + 1, step: 0 } : { ...state, stage: 'done' };
  }
  if (state.stage !== 'step') return state;
  const step = state.cards[state.card].steps[state.step];
  if (step.kind === 'choose') return type === 'choose' && value !== undefined && step.options.includes(value) ? Judge(state, value, now) : state;
  if (step.kind === 'keys') {
    if (type === 'erase') return { ...state, entry: state.entry.slice(0, -1) };
    if (type !== 'key' || !/^\d$/.test(value ?? '')) return state;
    const entry = state.entry + value;
    return entry.length < step.answer.length ? { ...state, entry } : Judge(state, entry, now);
  }
  const chosen = state.entry ? state.entry.split(',') : [];
  if (type === 'toggle' && ['0', '1', '2', '3'].includes(value ?? '')) {
    return { ...state, entry: (chosen.includes(value!) ? chosen.filter(slot => slot !== value) : [...chosen, value!]).sort().join() };
  }
  if (type !== 'submit' || !chosen.length) return state;
  // The slots stay as they are after a miss, so only the wrong ones need changing.
  const judged = Judge(state, state.entry, now);
  return state.entry === step.answer ? judged : { ...judged, entry: state.entry };
}

/** A task counts as learned when no step in it needed more than one miss. Only finished tasks are listed. */
export function Mastered(state: Session): Partial<Record<Task, boolean>> {
  return Object.fromEntries(state.cards.flatMap(card => {
    const rows = state.records.filter(row => row.task === tasks.indexOf(card.task) + 1);
    return rows.length === card.steps.length ? [[card.task, rows.every(row => row.errors <= 1)]] : [];
  }));
}
