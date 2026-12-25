import type { Task } from '../settings';
import type { Card, Step } from './tasks';

type Lang = 'zh' | 'en';
const titles = { zh: { ticket: '車站售票機', refill: '電話續領藥', pills: '整理藥盒' }, en: { ticket: 'Ticket machine', refill: 'Phone refill', pills: 'Pill organiser' } };
const stationNames = {
  zh: { taipei: '臺北', banqiao: '板橋', taoyuan: '桃園', hsinchu: '新竹', taichung: '臺中', chiayi: '嘉義', tainan: '臺南', kaohsiung: '高雄' },
  en: { taipei: 'Taipei', banqiao: 'Banqiao', taoyuan: 'Taoyuan', hsinchu: 'Hsinchu', taichung: 'Taichung', chiayi: 'Chiayi', tainan: 'Tainan', kaohsiung: 'Kaohsiung' },
};
const kinds = { zh: { full: '全票', senior: '敬老票', child: '孩童票' }, en: { full: 'Adult', senior: 'Senior', child: 'Child' } };
const menus = {
  zh: { ask: '查詢領藥時間', refill: '續領藥', change: '更改資料', repeat: '聽其他服務' },
  en: { ask: 'check pickup hours', refill: 'refill medicine', change: 'change your details', repeat: 'hear other services' },
};
const days = {
  zh: { mon: '星期一', tue: '星期二', wed: '星期三', thu: '星期四', fri: '星期五', sat: '星期六' },
  en: { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' },
};
export const medicineNames = { zh: { a: '練習藥甲', b: '練習藥乙', c: '練習藥丙', d: '練習藥丁' }, en: { a: 'Practice medicine A', b: 'Practice medicine B', c: 'Practice medicine C', d: 'Practice medicine D' } };
export const timeNames = { zh: ['早上', '中午', '晚上', '睡前'], en: ['Morning', 'Noon', 'Evening', 'Bedtime'] };

export const TaskTitle = (task: Task, lang: Lang) => titles[lang][task];
export const Money = (value: number, lang: Lang) => lang === 'zh' ? `${value} 元` : `NT$${value}`;
const Times = (slots: number[], lang: Lang) => slots.map(slot => timeNames[lang][slot]).join(lang === 'zh' ? '、' : ', ');
const Spaced = (digits: string) => [...digits].join(' ');

/** The task sheet, one label and value per line. */
export function SheetLines(card: Card, lang: Lang): [string, string][] {
  const zh = lang === 'zh';
  if (card.task === 'ticket') {
    const { station, kind, count, fare, paid } = card.sheet;
    return [[zh ? '要去' : 'Going to', stationNames[lang][station as keyof typeof stationNames.zh]],
      [zh ? '票種' : 'Ticket', kinds[lang][kind]], [zh ? '張數' : 'How many', zh ? `${count} 張` : String(count)],
      [zh ? '每張票價（練習用）' : 'Price each (practice)', Money(fare, lang)], [zh ? '付款' : 'You pay', zh ? `${paid} 元鈔票` : `a ${Money(paid, lang)} note`]];
  }
  if (card.task === 'refill') {
    return [[zh ? '要做的事' : 'To do', zh ? '續領藥' : 'Refill medicine'], [zh ? '單號（虛構）' : 'Order number (made up)', Spaced(card.sheet.order)],
      [zh ? '取藥日' : 'Pickup day', days[lang][card.sheet.day as keyof typeof days.zh]]];
  }
  // A meal goes with the daytime boxes only. Bedtime has none, so it is listed after it.
  return card.sheet.bags.map(bag => {
    const day = Times(bag.slots.filter(slot => slot !== 3), lang);
    const meal = bag.beforeMeal ? (zh ? '飯前' : ' before meals') : (zh ? '飯後' : ' after meals');
    return [medicineNames[lang][bag.medicine as keyof typeof medicineNames.zh],
      [day && day + meal, bag.slots.includes(3) && timeNames[lang][3]].filter(Boolean).join(zh ? '、' : '; ')];
  });
}

export type StepWords = { ask: string; repeat: string; hint: string; tell: string; show: string; option: (value: string) => string };

export function StepWords(card: Card, step: Step, lang: Lang): StepWords {
  const zh = lang === 'zh';
  const show = zh ? '要按的地方已經框起來了，照著按。' : 'What to press is now outlined. Press it.';
  let ask = '';
  let hint = '';
  let answer = step.answer;
  let option = (value: string) => value;
  if (card.task === 'ticket') {
    const { fare, count, paid } = card.sheet;
    if (step.id === 'station') {
      option = value => stationNames[lang][value as keyof typeof stationNames.zh];
      ask = zh ? '要去哪一站？' : 'Which station are you going to?';
      hint = zh ? '看任務單的「要去」。' : 'Look at "Going to" on your task sheet.';
    } else if (step.id === 'kind') {
      option = value => kinds[lang][value as keyof typeof kinds.zh];
      ask = zh ? '要買哪一種票？' : 'Which kind of ticket?';
      hint = zh ? '看任務單的「票種」。' : 'Look at "Ticket" on your task sheet.';
    } else if (step.id === 'count') {
      option = value => zh ? `${value} 張` : value;
      ask = zh ? '要買幾張？' : 'How many tickets?';
      hint = zh ? '看任務單的「張數」。' : 'Look at "How many" on your task sheet.';
    } else {
      option = value => Money(Number(value), lang);
      ask = zh ? `共 ${Money(fare * count, lang)}，你投入 ${Money(paid, lang)}。要找回多少？`
        : `The total is ${Money(fare * count, lang)} and you put in ${Money(paid, lang)}. How much change comes back?`;
      hint = zh ? `用投入的 ${paid} 減掉總價 ${fare * count}。` : `Take the total, ${fare * count}, away from ${paid}.`;
    }
    answer = option(step.answer);
  } else if (card.task === 'refill') {
    const { order, menu, days: offered, heard } = card.sheet;
    const dayName = (day: string) => days[lang][day as keyof typeof days.zh];
    if (step.id === 'menu') {
      ask = menu.map((item, index) => zh ? `${menus.zh[item as keyof typeof menus.zh]}請按 ${index + 1}。` : `To ${menus.en[item as keyof typeof menus.en]}, press ${index + 1}.`).join('\n');
      hint = zh ? '聽「續領藥」後面的號碼。' : 'Find the number for "refill medicine".';
    } else if (step.id === 'order') {
      ask = zh ? `請輸入 ${order.length} 位數的單號。` : `Enter your ${order.length} digit order number.`;
      hint = zh ? '看任務單的「單號」，一個一個按。' : 'Look at "Order number" on your task sheet and press one digit at a time.';
    } else if (step.id === 'day') {
      ask = (zh ? '請選取藥日。\n' : 'Choose a pickup day.\n') + offered.map((day, index) => zh ? `${dayName(day)}請按 ${index + 1}。` : `For ${dayName(day)}, press ${index + 1}.`).join('\n');
      hint = zh ? '看任務單的「取藥日」，再找它的號碼。' : 'Look at "Pickup day" on your task sheet, then find its number.';
    } else {
      ask = zh ? `跟您核對：單號 ${Spaced(heard.order)}，${dayName(heard.day)}取藥。正確請按 1，有錯請按 2。`
        : `Let us check: order ${Spaced(heard.order)}, pickup on ${dayName(heard.day)}. If that is right press 1. If not press 2.`;
      hint = zh ? '單號和取藥日，各跟任務單比一次。' : 'Compare the number and then the day with your task sheet.';
    }
  } else if (step.kind === 'slots') {
    const bag = card.sheet.bags.find(item => item.medicine === step.id)!;
    const name = medicineNames[lang][step.id as keyof typeof medicineNames.zh];
    ask = zh ? `「${name}」要放進哪幾格？選好後按「放好了」。` : `Which boxes does ${name} go in? Choose them, then press Done.`;
    hint = zh ? `看藥袋上「${name}」那一行的時間。` : `Read the times on the line for ${name}.`;
    answer = Times(bag.slots, lang);
  } else {
    option = value => medicineNames[lang][value as keyof typeof medicineNames.zh];
    ask = zh ? '哪一種藥要在飯前吃？' : 'Which medicine is taken before meals?';
    hint = zh ? '找藥袋上寫「飯前」的那一行。' : 'Find the line that says "before meals".';
    answer = option(step.answer);
  }
  const press = step.id === 'order' ? Spaced(answer) : answer;
  const tell = step.kind === 'slots' ? (zh ? `只選：${press}。` : `Choose only: ${press}.`) : (zh ? `請按「${press}」。` : `Press ${press}.`);
  return { ask, repeat: zh ? '再看一次指示，再試一次。' : 'Read the instruction once more and try again.', hint, tell, show, option };
}
