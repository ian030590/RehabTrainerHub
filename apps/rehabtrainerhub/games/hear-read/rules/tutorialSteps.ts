import type { Row, Session, Stage } from '../session';

// The example word is never part of a session, and its steps are not recorded.
function Example(stage: Stage): Session {
  const row: Row = { trial: 1, group: 1, word: 0, kind: 0, picture: 0, shownMs: 2000, answer: 1, correct: 1 };
  return { mode: 'listen', stage, group: 0, words: [0], trials: [{ word: 0, kind: 0 }], index: 0, lookOpen: true,
    tiers: Array(40).fill(0), level: 0, misses: 0, missed: [], rows: [row] };
}
export const tutorialSessions: Session[] = [Example('look'), Example('judge'), Example('judge'), Example('feedback')];

export function GetTutorialSteps(lang: string, mode: 'listen' | 'picture' = 'listen') {
  const steps = ListeningSteps(lang);
  if (mode === 'picture') steps[1] = lang === 'en'
    ? { target: '.word-card', title: 'Picture and character', text: 'In the questions you see a picture and a character. The character may cover itself after a moment; Show again brings it back.', place: 'bottom' }
    : { target: '.word-card', title: '看圖，看字', text: '判斷時會出現一張圖和一個字。字可能過一下就蓋起來，按「再看一次」就會回來。', place: 'bottom' };
  return steps;
}

function ListeningSteps(lang: string) {
  if (lang === 'en') return [
    { target: '.word-card', title: 'Study the word', text: 'A picture, a Chinese character and the spoken word come together. The character may cover itself after a moment; press Show again whenever you like.', place: 'bottom' },
    { target: '.replay-actions', title: 'Hear it as often as you want', text: 'In the questions you hear a word and see a character. Press Hear again or the R key. Replays are not counted.', place: 'top' },
    { target: '.answer-actions', title: 'Same or different?', text: 'Choose Same if the character is the word you heard, otherwise Different. F and J work too. Take as long as you need. In the picture version you say whether the character names the picture.', place: 'top' },
    { target: '.verdict', title: 'Check, then carry on', text: 'You see right or wrong with the correct picture and character. Words you miss come round again. Press Stop at the top to take a break.', place: 'top' },
  ];
  return [
    { target: '.word-card', title: '先認詞', text: '圖、字和念出來的詞一起出現。字可能過一下就蓋起來，想看隨時按「再看一次」。', place: 'bottom' },
    { target: '.replay-actions', title: '聽幾次都可以', text: '判斷時會念一個詞、出一個字。按「再聽一次」或鍵盤 R 可以重播，不扣分。', place: 'top' },
    { target: '.answer-actions', title: '一樣還是不一樣', text: '字就是聽到的詞，按「一樣」，否則按「不一樣」。鍵盤 F、J 也可以，不限時間。看圖版改成判斷字是不是圖上的東西。', place: 'top' },
    { target: '.verdict', title: '看對錯，再往下', text: '會顯示對錯，以及正確的圖和字。答錯的詞會再排一次。要休息就按上方的「停止」。', place: 'top' },
  ];
}
