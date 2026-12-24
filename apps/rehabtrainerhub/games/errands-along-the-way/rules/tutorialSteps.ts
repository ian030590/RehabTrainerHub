import { demoErrand, demoPlace } from '../data/day';
import type { Session, Stage } from '../session';

// The example place and errand are never part of a session, and nothing here is recorded.
function Example(stage: Stage, choice: number | null = null): Session {
  return { errands: [demoErrand.id], list: [3, demoErrand.id, 6, 9, 11], scenes: [demoPlace.id, 1, 4, 12], stage, index: 0,
    queue: [demoErrand.id], misses: {}, missed: false, relearned: 0, nudge: false,
    visits: [{ place: demoPlace.id, choice, picked: null, opened: 0, looked: 0 }] };
}
export const tutorialSessions: Session[] = [Example('learn'), Example('scene'), Example('scene', 0), Example('list', 0)];

export function GetTutorialSteps(lang: string) {
  if (lang === 'en') return [
    { target: '.errand-note', title: 'Learn the errands first', text: 'You see the errands one by one, each with its place. Take your time. A quick check follows, and it is not scored.', place: 'top' },
    { target: '.scene-choices', title: 'Go through a pretend day', text: 'This is a pretend day, so there is nothing to do in real life. At each place, choose what you would like. No answer is wrong.', place: 'top' },
    { target: '.errand-button', title: 'At the right place, do the errand', text: 'When you reach a place with an errand, press Do an errand before you move on. The screen will not remind you.', place: 'top' },
    { target: '.errand-list', title: 'Pick it from the list', text: 'Some errands in the list were never asked for. Your pick is only noted, and you see how it went at the end of the day. Press Stop at the top to take a break.', place: 'top' },
  ];
  return [
    { target: '.errand-note', title: '先記住要辦的事', text: '一次看一件，記住要在哪裡辦。慢慢看，不計時。看完會核對一下，不算成績。', place: 'top' },
    { target: '.scene-choices', title: '走過模擬的一天', text: '這一天是模擬的，不用真的去做。每到一個地方，選你想做的，沒有對錯。', place: 'top' },
    { target: '.errand-button', title: '到了那個地方，記得辦事情', text: '走到要辦事的地方時，先按「辦事情」，再往下走。畫面不會提醒你。', place: 'top' },
    { target: '.errand-list', title: '從清單選出那件事', text: '清單裡也有沒交代過的事。選了以後只會記下來，一天結束才看結果。想休息就按上方的「停止」。', place: 'top' },
  ];
}
