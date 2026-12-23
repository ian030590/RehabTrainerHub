import type { HubGame } from '../gameCatalog';
import type { HubLabel } from '../i18n/types';
import summary from './summary.json';

export type ActivityBasis = 'training' | 'task' | 'play';
export type ActivitySummary = { basis: ActivityBasis; template: HubLabel };
export type ActivityReference = {
  pmid: string | null;
  doi: string | null;
  authors: string;
  title: string;
  journal: string;
  year: number;
  kind: 'task-origin' | 'training-trial' | 'systematic-review' | 'validation' | 'observational' | 'game-analysis';
};
export type ActivityDetails = {
  references: Record<string, ActivityReference>;
  games: Record<string, {
    mechanism: HubLabel;
    steps: HubLabel[];
    findings: Array<HubLabel & { ref: string }>;
    limits: HubLabel;
  }>;
};

const summaries = summary as Record<string, ActivitySummary>;

export function GetActivitySummary(game: HubGame): ActivitySummary | null {
  if (game.launch.contract === 'package-v1' || !Object.hasOwn(summaries, game.id)) return null;
  return summaries[game.id];
}

export async function LoadActivityDetails(): Promise<ActivityDetails> {
  return (await import('./details.json')).default as ActivityDetails;
}
