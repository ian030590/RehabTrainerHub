import assert from 'node:assert/strict';
import test from 'node:test';

const { BuildPracticeCalendar } = await import('../apps/rehabtrainerhub/app/progress/practiceCalendar.ts');
const options = {
  days: ['WE', 'MO'], time: '19:05', minutes: 30, title: '居家練習時間', note: '打開大廳選一個活動。', url: 'https://trainerhub.cc/',
  uid: 'fixed-id@trainerhub.cc', now: new Date(2026, 11, 24, 10, 0),
};
const Lines = file => file.replaceAll('\r\n ', '').split('\r\n');
const Value = (file, name) => Lines(file).find(line => line.startsWith(name))?.slice(name.length);

test('UX-897 the calendar file repeats every week on the chosen days at the local time', () => {
  const file = BuildPracticeCalendar(options);
  // 24 December 2026 is a Thursday, so the first chosen day is Monday the 28th.
  assert.equal(Value(file, 'DTSTART:'), '20261228T190500');
  assert.equal(Value(file, 'DURATION:'), 'PT30M');
  assert.equal(Value(file, 'RRULE:'), 'FREQ=WEEKLY;BYDAY=MO,WE');
  assert.equal(Value(file, 'SUMMARY:'), '居家練習時間');
  assert.equal(Value(file, 'URL:'), 'https://trainerhub.cc/');
  assert.match(file, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:PT0S\r\nDESCRIPTION:居家練習時間\r\nEND:VALARM\r\nEND:VEVENT/);
  assert.equal(Value(file, 'UID:'), 'fixed-id@trainerhub.cc');
  assert.match(Value(file, 'DTSTAMP:'), /^\d{8}T\d{6}Z$/);
  // A time without a zone stays at 19:05 through travel and clock changes.
  assert.doesNotMatch(file, /TZID|VTIMEZONE/);
});

test('the first event is today only while the chosen time is still ahead', () => {
  const Start = (time, now, days = ['TH']) => Value(BuildPracticeCalendar({ ...options, days, time, now }), 'DTSTART:');
  assert.equal(Start('10:01', new Date(2026, 11, 24, 10, 0)), '20261224T100100');
  assert.equal(Start('10:00', new Date(2026, 11, 24, 10, 0)), '20261231T100000');
  assert.equal(Start('08:00', new Date(2026, 11, 31, 9, 0), ['FR']), '20270101T080000', 'The next day can be in a new year.');
});

test('the file follows the calendar format: line ends, folding and escaped text', () => {
  const file = BuildPracticeCalendar({ ...options, title: 'A, B; C\\D', note: `第一行\n${'練習'.repeat(60)}😀${'x'.repeat(80)}` });
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:') && file.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  assert.doesNotMatch(file.replaceAll('\r\n', ''), /[\r\n]/);
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.doesNotMatch(Buffer.from(file).toString(), /\uFFFD/);
  assert.equal(Value(file, 'SUMMARY:'), 'A\\, B\\; C\\\\D');
  assert.equal(Value(file, 'DESCRIPTION:'), `第一行\\n${'練習'.repeat(60)}😀${'x'.repeat(80)}`, 'Folding never splits a character.');
});

test('UX-943 an optional routine to practise after is written into the event description', () => {
  const plain = BuildPracticeCalendar(options);
  for (const cue of ['', '   ']) assert.equal(BuildPracticeCalendar({ ...options, cue, cueLabel: '接在這件事之後：' }), plain);
  const file = BuildPracticeCalendar({ ...options, cue: ' 早餐後, 吃藥; 之後\\\r回房\n休息 ', cueLabel: '接在這件事之後：' });
  assert.equal(Value(file, 'DESCRIPTION:'), '接在這件事之後：早餐後\\, 吃藥\\; 之後\\\\\\n回房\\n休息\\n打開大廳選一個活動。');
  assert.equal(Value(file, 'SUMMARY:'), '居家練習時間', 'The title never carries the routine.');
  const long = BuildPracticeCalendar({ ...options, cue: '早餐後'.repeat(20), cueLabel: '接在這件事之後：' });
  for (const line of long.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
});

test('no day or a broken time makes no file', () => {
  for (const change of [{ days: [] }, { time: '' }, { time: '24:00' }, { time: '7:5' }]) {
    assert.throws(() => BuildPracticeCalendar({ ...options, ...change }), RangeError);
  }
});
