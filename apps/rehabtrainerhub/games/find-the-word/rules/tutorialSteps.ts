import { demoObject } from '../data/objects';
import type { Session, Stage } from '../session';

// The example picture is never part of a session, and its steps are not recorded.
function Example(stage: Stage, hint = 0): Session {
  return { trials: [{ id: demoObject.id, matchFirst: { kind: true, look: true, use: true, place: true } }],
    index: 0, stage, feature: 0, hint, choice: null, rows: [],
    draft: { trial: 1, card: demoObject.id, skipped: 0, before: null, described: 0, hintLevel: 0,
      kind: null, look: null, use: null, place: null, after: null, seconds: 0 } };
}
export const tutorialSessions: Session[] = [Example('first'), Example('feature'), Example('feature', 2), Example('check')];

export function GetTutorialSteps(lang: string) {
  if (lang === 'en') return [
    { target: '.word-card', title: 'Look and think of the name', text: 'Say it aloud or think it. Nothing is timed and your voice is not recorded. The name stays covered under the picture. If you do not have a word yet, choose Not yet and carry on.', place: 'bottom' },
    { target: '.hint-button', title: 'Answer in your own words first', text: 'Each question asks about one side of the object, such as what kind of thing it is. If you are stuck, press Give me a hint for a nudge in the right direction.', place: 'top' },
    { target: '.options', title: 'Still stuck? See two choices', text: 'Ask for another hint and two choices appear. Pick the one that fits the picture and a short explanation follows. You can also move on without choosing.', place: 'top' },
    { target: '.check-actions', title: 'Uncover the name and check yourself', text: 'After the questions, try the name again and then uncover it. You decide whether you had it: Yes, Not sure or No. Press Stop at the top at any time to take a break.', place: 'top' },
  ];
  return [
    { target: '.word-card', title: '看圖，先想名稱', text: '說出來，或在心裡想都可以。不計時，也不會錄音。名稱先蓋在圖片下面。還沒想到就按「還沒想到」，一樣可以往下做。', place: 'bottom' },
    { target: '.hint-button', title: '先用自己的話回答', text: '每次只問一個特徵，例如「它是哪一類東西」。想不出來時按「給我提示」，會先給你一個方向。', place: 'top' },
    { target: '.options', title: '還是想不到，再看兩個選項', text: '再按一次提示，會出現兩個選項。選出符合圖片的那一個，就會看到簡短說明。不選也可以直接往下做。', place: 'top' },
    { target: '.check-actions', title: '翻開名稱，自己核對', text: '想完特徵，再想一次名稱，然後翻開來看。有沒有想到由你自己決定：有、不確定或沒有。中途想休息，隨時按上方的「停止」。', place: 'top' },
  ];
}
