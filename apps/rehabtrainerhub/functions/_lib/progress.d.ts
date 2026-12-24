import type { RehabProgress } from '@rehab-trainer/ui/auth/authClient';

export interface ProgressRow {
  training_date: string;
  game_id: string | null;
  module_id: string | null;
  created_at: string | null;
}

export function GetServerDate(now?: Date, timeZone?: string): string;
export function BuildProgressSummary(rows: readonly ProgressRow[], serverDate: string, timeZone?: string): RehabProgress & { totalRehabilitationDays: number };
