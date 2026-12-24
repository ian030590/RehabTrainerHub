import type { RehabPlayCount } from '@rehab-trainer/ui/auth/authClient';
import { GetServerDate } from '../../functions/_lib/progress.js';
import { ParseActivityTime } from '../lobbyActivityHistory.js';
import type { HubLocale } from '../i18n';

export interface PracticeRecord {
  scope: 'browser' | 'full-browser' | 'account';
  startedOn: string | null;
  serverDate: string;
  timeZone: string;
  /** Counts as the page shows them. A plus sign means the list in this browser is full. */
  practiceDays: number | string;
  streak: number | string;
  sessions: number | string;
  playCounts: readonly RehabPlayCount[];
}

interface CountCopy { one: string; other: string }

export interface PracticeRecordCopy {
  title: string;
  covers: Record<PracticeRecord['scope'], string>;
  dates: string;
  dateRange: string;
  practiceDays: string;
  streak: string;
  sessions: string;
  activity: CountCopy;
  unnamed: CountCopy;
  prepared: string;
}

const Fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
const FillCount = (copy: CountCopy, count: number, values = {}) => Fill(count === 1 ? copy.one : copy.other, { count, ...values });

/** Builds the text a person sends. It carries no score, account detail or activity ID. */
export function BuildPracticeRecordText(
  record: PracticeRecord, names: ReadonlyMap<string, string>, copy: PracticeRecordCopy, locale: HubLocale, url: string,
): string {
  const formatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  // Days are formatted in UTC, so the reader's own time zone cannot move them.
  const FormatDay = (day: string) => formatter.format(new Date(`${day}T00:00:00Z`));
  const named = [];
  let unnamed = 0;
  for (const { gameId, count, lastPlayedAt } of record.playCounts) {
    const name = names.get(gameId);
    const time = ParseActivityTime(lastPlayedAt);
    if (name && Number.isFinite(time)) named.push({ name, count, time });
    else unnamed += count;
  }
  named.sort((a, b) => b.time - a.time);
  const times = record.playCounts.map(activity => ParseActivityTime(activity.lastPlayedAt)).filter(Number.isFinite);
  const ToDay = (time: number) => GetServerDate(new Date(time), record.timeZone);
  const lastDay = times.length ? ToDay(Math.max(...times)) : record.startedOn;
  const from = record.startedOn && FormatDay(record.startedOn);
  const to = lastDay && FormatDay(lastDay);
  return [
    copy.title,
    copy.covers[record.scope],
    ...(from && to ? [Fill(copy.dates, { dates: from === to ? to : Fill(copy.dateRange, { from, to }) })] : []),
    Fill(copy.practiceDays, { count: record.practiceDays }),
    Fill(copy.streak, { count: record.streak }),
    Fill(copy.sessions, { count: record.sessions }),
    '',
    ...named.map(({ name, count, time }) => FillCount(copy.activity, count, { name, date: FormatDay(ToDay(time)) })),
    ...(unnamed ? [FillCount(copy.unnamed, unnamed)] : []),
    '',
    Fill(copy.prepared, { date: FormatDay(record.serverDate) }),
    url,
  ].join('\n');
}
