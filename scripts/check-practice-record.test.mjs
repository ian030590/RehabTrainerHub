import assert from 'node:assert/strict';
import test from 'node:test';
import { en } from '../apps/rehabtrainerhub/app/i18n/en.ts';
import { zhTW } from '../apps/rehabtrainerhub/app/i18n/zh-TW.ts';

const { BuildPracticeRecordText } = await import('../apps/rehabtrainerhub/app/progress/practiceRecord.ts');
const Play = (gameId, count, lastPlayedAt) => ({ gameId, count, lastPlayedAt });
const names = new Map([['ooxx', '圈圈叉叉'], ['sudoku', '數獨']]);
const record = {
  scope: 'browser', startedOn: '2026-12-03', serverDate: '2026-12-24', timeZone: 'Asia/Taipei',
  practiceDays: 3, streak: 2, sessions: 4,
  // The earlier activity comes first here, so the order must come from the dates.
  playCounts: [Play('sudoku', 1, '2026-12-03T02:00:00Z'), Play('ooxx', 3, '2026-12-24T02:00:00Z')],
};
const Build = (changes = {}, language = 'zh-TW', activityNames = names) => BuildPracticeRecordText(
  { ...record, ...changes }, activityNames, (language === 'en' ? en : zhTW).hubUi.practiceRecord, language, 'https://trainerhub.cc/');

test('UX-896 the shared text is the record the page shows, in both languages', () => {
  assert.equal(Build(), `居家練習紀錄
範圍：這個瀏覽器裡的紀錄，所有未登入的使用者都算在內
日期：2026年12月3日 到 2026年12月24日
有練習的天數：3
連續天數：2
練習次數：4

圈圈叉叉：3 次，最近一次 2026年12月24日
數獨：1 次，最近一次 2026年12月3日

整理日期：2026年12月24日
https://trainerhub.cc/`);
  assert.equal(Build({}, 'en', new Map([['ooxx', 'Tic Tac Toe'], ['sudoku', 'Sudoku']])), `Home practice record
Covers: records in this browser, from everyone who used it without signing in
Dates: December 3, 2026 to December 24, 2026
Days with practice: 3
Days in a row: 2
Sessions: 4

Tic Tac Toe: 3 sessions, last on December 24, 2026
Sudoku: 1 session, last on December 3, 2026

Prepared on: December 24, 2026
https://trainerhub.cc/`);
});

test('the shared text says what it covers, and marks a full list', () => {
  assert.match(Build({ scope: 'account' }), /\n範圍：這個帳號的紀錄\n/);
  assert.match(Build({ scope: 'account' }, 'en'), /\nCovers: records in this account\n/);
  const full = Build({ scope: 'full-browser', sessions: '200+', practiceDays: '40+', streak: '40+' });
  assert.match(full, /這個瀏覽器最近 200 次的紀錄/);
  assert.match(full, /有練習的天數：40\+\n連續天數：40\+\n練習次數：200\+/);
  assert.match(Build({ scope: 'full-browser' }, 'en'), /the latest 200 sessions in this browser/);
});

test('one day is written once, and days follow the calendar of the record', () => {
  // 16:30 UTC on the 23rd is 00:30 on the 24th in Taipei.
  const text = Build({ startedOn: '2026-12-24', playCounts: [Play('ooxx', 1, '2026-12-23 16:30:00')] });
  assert.match(text, /\n日期：2026年12月24日\n/);
  assert.match(text, /圈圈叉叉：1 次，最近一次 2026年12月24日/);
});

test('activities without a name share one line and never show an ID', () => {
  const playCounts = [Play('withdrawn-game', 1, '2026-12-24T03:00:00Z'), ...record.playCounts, Play('gone', 1, '2026-12-20T03:00:00Z')];
  const text = Build({ playCounts });
  assert.match(text, /數獨：1 次[^\n]*\n名稱無法顯示的活動：2 次\n\n整理日期/);
  assert.doesNotMatch(text, /withdrawn|gone|ooxx|sudoku/);
  assert.match(Build({ playCounts: [playCounts[0]] }, 'en'), /Activities without an available name: 1 session\n/);
  assert.match(Build({}, 'en', new Map([['ooxx', 'A $& {date}'], ['sudoku', 'B']])), /A \$& \{date\}: 3 sessions/, 'A name is copied as it is.');
});
