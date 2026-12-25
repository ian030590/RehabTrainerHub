export const weekdays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
export type Weekday = typeof weekdays[number];

export interface PracticeCalendarOptions {
  days: readonly Weekday[];
  /** Local time as HH:MM, the value of a time input. */
  time: string;
  minutes: number;
  title: string;
  note: string;
  /** What the person does just before practising, in their own words. */
  cue?: string;
  cueLabel?: string;
  url: string;
  uid: string;
  now: Date;
}

const Pad = (value: number) => String(value).padStart(2, '0');
const EscapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');

/** Folds at 75 bytes, as RFC 5545 asks, without splitting a character. */
function FoldLine(line: string) {
  const encoder = new TextEncoder();
  let folded = '';
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 75) {
      folded += '\r\n ';
      size = 1;
    }
    folded += character;
    size += bytes;
  }
  return folded;
}

function FindFirstStart(days: ReadonlySet<Weekday>, hours: number, minutes: number, now: Date) {
  // Eight days, because today's time may have passed and the same weekday comes round again.
  for (let offset = 0; offset < 8; offset++) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hours, minutes);
    if (start > now && days.has(weekdays[start.getDay()])) return start;
  }
  throw new RangeError('Choose at least one day.');
}

/** Builds an .ics file with one weekly event. The time has no zone, so it follows the device's own clock. */
export function BuildPracticeCalendar({ days, time, minutes, title, note, cue, cueLabel = '', url, uid, now }: PracticeCalendarOptions): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) throw new RangeError('The time must be HH:MM.');
  const chosen = new Set(days);
  const start = FindFirstStart(chosen, Number(match[1]), Number(match[2]), now);
  const date = `${start.getFullYear()}${Pad(start.getMonth() + 1)}${Pad(start.getDate())}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rehab Trainer Hub//Practice time//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${date}T${match[1]}${match[2]}00`,
    `DURATION:PT${minutes}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${weekdays.filter(day => chosen.has(day)).join(',')}`,
    `SUMMARY:${EscapeText(title)}`,
    `DESCRIPTION:${EscapeText(cue?.trim() ? `${cueLabel}${cue.trim()}\n${note}` : note)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0S',
    `DESCRIPTION:${EscapeText(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(line => `${FoldLine(line)}\r\n`).join('');
}
