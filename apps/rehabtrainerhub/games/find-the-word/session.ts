import type { Settings } from './settings';
import { objects } from './data/objects';

export const optionFeatures = ['kind', 'look', 'use', 'place'] as const;
export type OptionFeature = (typeof optionFeatures)[number];
export type Feature = OptionFeature | 'mine';
export type Stage = 'first' | 'feature' | 'second' | 'check' | 'sentence' | 'rest' | 'done';
export type Trial = { id: number; matchFirst: Record<OptionFeature, boolean> };
export type Row = Record<OptionFeature | 'before' | 'after', number | null>
  & Record<'trial' | 'card' | 'skipped' | 'described' | 'hintLevel' | 'seconds', number>;
export type Action = { type: 'first' | 'describe' | 'hint' | 'choose' | 'next' | 'reveal' | 'check' | 'skip'; value?: number };
export type Session = {
  trials: Trial[]; index: number; stage: Stage; feature: number;
  hint: number; choice: number | null; draft: Row; rows: Row[];
};

export const restEvery = 3;

export function FeaturesFor(count: number): Feature[] {
  if (count === 2) return ['kind', 'use'];
  if (count === 3) return ['kind', 'look', 'use'];
  return ['kind', 'look', 'use', 'place', 'mine'];
}

// The personal question has no options because only the person knows the answer.
export function OptionsOpen(feature: Feature, hint: number, settings: Settings): feature is OptionFeature {
  return feature !== 'mine' && (settings.hintMode === 'options' || hint === 2);
}

export function HighestHint(feature: Feature, settings: Settings) {
  return feature === 'mine' || settings.hintMode === 'options' ? 1 : 2;
}

function NewDraft(trial: number, card: number): Row {
  return { trial, card, skipped: 0, before: null, described: 0, hintLevel: 0,
    kind: null, look: null, use: null, place: null, after: null, seconds: 0 };
}

export function CreateSession(settings: Settings, random = Math.random): Session {
  const ids = objects.map(item => item.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const trials = ids.slice(0, settings.pictureCount).map(id => ({ id, matchFirst: {
    kind: random() < .5, look: random() < .5, use: random() < .5, place: random() < .5,
  } }));
  return { trials, index: 0, stage: 'first', feature: 0, hint: 0, choice: null, draft: NewDraft(1, trials[0].id), rows: [] };
}

function NextPicture(state: Session): Session {
  const index = state.index + 1;
  return { ...state, index, stage: 'first', feature: 0, hint: 0, choice: null, draft: NewDraft(index + 1, state.trials[index].id) };
}

function LeavePicture(state: Session): Session {
  const done = state.index + 1;
  if (done === state.trials.length) return { ...state, stage: 'done' };
  if (done % restEvery === 0) return { ...state, stage: 'rest' };
  return NextPicture(state);
}

/** Moves a session on by one action. An action that does not belong to the current stage returns the same state. */
export function Advance(state: Session, { type, value }: Action, settings: Settings, seconds: number): Session {
  const { stage, draft } = state;
  const naming = stage === 'first' || stage === 'feature' || stage === 'second';
  if (type === 'skip' && naming) {
    return LeavePicture({ ...state, rows: [...state.rows, { ...draft, skipped: 1, seconds }] });
  }
  if (type === 'describe' && naming) return { ...state, draft: { ...draft, described: 1 } };
  if (stage === 'first' && type === 'first') {
    return { ...state, stage: 'feature', draft: { ...draft, before: value ?? null } };
  }
  if (stage === 'feature') {
    const features = FeaturesFor(settings.featureCount);
    const feature = features[state.feature];
    if (type === 'hint' && state.hint < HighestHint(feature, settings)) {
      const hint = state.hint + 1;
      return { ...state, hint, draft: { ...draft, hintLevel: Math.max(draft.hintLevel, hint) } };
    }
    if (type === 'choose' && state.choice === null && OptionsOpen(feature, state.hint, settings)) {
      return { ...state, choice: value ?? null, draft: { ...draft, [feature]: value ?? null } };
    }
    if (type === 'next') {
      const last = state.feature + 1 === features.length;
      return { ...state, stage: last ? 'second' : 'feature', feature: last ? 0 : state.feature + 1, hint: 0, choice: null };
    }
  }
  if (stage === 'second' && type === 'reveal') return { ...state, stage: 'check' };
  if (stage === 'check' && type === 'check') {
    const answered = { ...state, rows: [...state.rows, { ...draft, after: value ?? null, seconds }] };
    return settings.sentence ? { ...answered, stage: 'sentence' } : LeavePicture(answered);
  }
  if (stage === 'sentence' && type === 'next') return LeavePicture(state);
  if (stage === 'rest' && type === 'next') return NextPicture(state);
  return state;
}
