import type { TimingMode } from '../settings';
import { taskCopy } from '../taskCopy';

export function GetTimingTutorialSteps(lang: string, mode: TimingMode) {
  const en = lang === 'en';
  const copy = taskCopy[en ? 'en' : 'zh'];
  const tasks = mode === 'mixed' ? (['reproduce', 'compare', 'estimate'] as const) : [mode];
  const answers = tasks.map(task => `${copy[task].title}${en ? ': ' : '：'}${copy[task].text}`).join(en ? ' ' : '');
  return en ? [
    { target: '.time-lamp', title: 'Watch how long the dot stays on', text: 'Each trial starts with this dot lighting up. Do not count out loud or tap along; just get a feel for the length.', place: 'bottom' },
    { target: '.time-controls', title: mode === 'mixed' ? 'Three kinds of answer, in blocks' : copy[tasks[0]].title, text: answers, place: 'top' },
    { target: '.time-hud', title: 'Progress and stop', text: 'The bar shows how many trials are left. Stop or Esc pauses play. Choose Continue to resume. To end without saving, press Esc twice on the pause screen, at least half a second apart.', place: 'bottom' },
  ] : [
    { target: '.time-lamp', title: '注意圓點亮多久', text: '每題一開始，這個圓點會亮一段時間。不要出聲數數或打拍子，憑感覺記住長短。', place: 'bottom' },
    { target: '.time-controls', title: mode === 'mixed' ? '三種作答方式，分段進行' : copy[tasks[0]].title, text: answers, place: 'top' },
    { target: '.time-hud', title: '進度與停止', text: '上方顯示還剩幾題。遊玩時按「停止」或 Esc 可暫停。選「繼續」可恢復。要結束且不保存，請在暫停畫面按兩次 Esc，間隔至少半秒。', place: 'bottom' },
  ];
}
