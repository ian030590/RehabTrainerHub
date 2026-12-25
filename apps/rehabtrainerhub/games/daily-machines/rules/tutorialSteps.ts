import { CreateCard } from '../data/tasks';
import type { Session } from '../session';

// Fixed draws, so the examples look the same every time. Nothing here is recorded.
function Fixed() {
  let seed = 7;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
function Example(task: 'ticket' | 'refill', stage: Session['stage'], step = 0, errors = 0): Session {
  return { cards: [CreateCard(task, 3, Fixed())], card: 0, step, stage, errors, entry: '', since: 0, records: [] };
}
export const tutorialSessions: Session[] = [Example('ticket', 'sheet'), Example('ticket', 'step'), Example('ticket', 'step', 0, 2), Example('refill', 'step', 1)];

export function GetTutorialSteps(lang: string) {
  if (lang === 'en') return [
    { target: '.task-sheet', title: 'Read the task sheet', text: 'It says what to do on the pretend machine. Everything on it is made up for practice.', place: 'bottom' },
    { target: '.option-list', title: 'One step at a time', text: 'Answer the question by pressing a choice. Nothing is timed.', place: 'top' },
    { target: '.feedback', title: 'A wrong press brings a hint', text: 'Each further miss tells you a bit more. In the end the right button is outlined.', place: 'top' },
    { target: '.keypad', title: 'Keys on the phone', text: 'Tap the keys, or use the number keys on a keyboard. Press Stop at the top to take a break.', place: 'top' },
  ];
  return [
    { target: '.task-sheet', title: '先看任務單', text: '上面寫著要在模擬機台上做什麼。內容都是練習用的虛構資料。', place: 'bottom' },
    { target: '.option-list', title: '一步一步來', text: '看問題，按一個選項。不計時。', place: 'top' },
    { target: '.feedback', title: '按錯會有提示', text: '再按錯，提示會說得更清楚，最後會把要按的地方框起來。', place: 'top' },
    { target: '.keypad', title: '電話按鍵', text: '用手指點，或按鍵盤上的數字鍵。想休息就按上方的「停止」。', place: 'top' },
  ];
}
