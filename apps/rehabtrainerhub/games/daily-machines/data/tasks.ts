import type { Task } from '../settings';

export const stations = ['taipei', 'banqiao', 'taoyuan', 'hsinchu', 'taichung', 'chiayi', 'tainan', 'kaohsiung'] as const;
export const fareKinds = ['full', 'senior', 'child'] as const;
export const menuItems = ['ask', 'refill', 'change', 'repeat'] as const;
export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export const medicines = ['a', 'b', 'c', 'd'] as const;
export const dayTimes = ['morning', 'noon', 'evening', 'night'] as const;

export type Step = { id: string; kind: 'choose' | 'keys' | 'slots'; answer: string; options: string[] };
export type TicketSheet = { station: string; kind: typeof fareKinds[number]; count: number; fare: number; paid: number };
export type RefillSheet = { order: string; day: string; menu: string[]; days: string[]; heard: { order: string; day: string } };
export type Bag = { medicine: string; slots: number[]; beforeMeal: boolean };
export type PillSheet = { bags: Bag[] };
export type Card =
  | { task: 'ticket'; sheet: TicketSheet; steps: Step[] }
  | { task: 'refill'; sheet: RefillSheet; steps: Step[] }
  | { task: 'pills'; sheet: PillSheet; steps: Step[] };

type Random = () => number;
const Index = (length: number, random: Random) => Math.floor(random() * length);
const Pick = <T,>(items: readonly T[], random: Random) => items[Index(items.length, random)];
export function Shuffled<T>(items: readonly T[], random: Random) {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const other = Index(last + 1, random);
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}
// The answer and enough others, in a random order.
const Among = <T,>(answer: T, others: readonly T[], size: number, random: Random) =>
  Shuffled([answer, ...Shuffled(others.filter(item => item !== answer), random).slice(0, size - 1)], random);
const Choose = (id: string, answer: string, options: string[]): Step => ({ id, kind: 'choose', answer, options });
const Keys = (id: string, answer: string): Step => ({ id, kind: 'keys', answer, options: [] });

// Fares are made up for practice and are all multiples of five, so the change can be counted with notes and coins.
function Ticket(choices: number, random: Random): Card {
  const station = Pick(stations, random);
  const kind = Pick(fareKinds, random);
  const count = 1 + Index(3, random);
  const full = 60 + 10 * Index(10, random);
  const fare = kind === 'full' ? full : full / 2;
  const paid = 500;
  const change = paid - fare * count;
  const near = [-100, -50, -20, -10, 10, 20, 50, 100].map(offset => change + offset).filter(value => value > 0 && value < paid);
  return { task: 'ticket', sheet: { station, kind, count, fare, paid }, steps: [
    Choose('station', station, Among<string>(station, stations, choices, random)),
    Choose('kind', kind, [...fareKinds]),
    Choose('count', String(count), Array.from({ length: choices }, (_, index) => String(index + 1))),
    Choose('change', String(change), Among(change, near, choices, random).map(String)),
  ] };
}

function Refill(choices: number, random: Random): Card {
  const order = Array.from({ length: 4 }, () => Index(10, random)).join('');
  const days = Shuffled(weekdays, random).slice(0, choices);
  const day = Pick(days, random);
  const menu = Shuffled(menuItems.slice(0, choices === 3 ? 3 : 4), random);
  const heard = { order, day: day as string };
  // Half of the read backs have one mistake, so listening to it matters.
  if (random() < 0.5) {
    if (random() < 0.5) heard.day = Pick(days.filter(item => item !== day), random);
    else {
      const at = Index(4, random);
      heard.order = order.slice(0, at) + (Number(order[at]) + 1 + Index(9, random)) % 10 + order.slice(at + 1);
    }
  }
  return { task: 'refill', sheet: { order, day, menu, days, heard }, steps: [
    Keys('menu', String(menu.indexOf('refill') + 1)),
    Keys('order', order),
    Keys('day', String(days.indexOf(day) + 1)),
    Keys('check', heard.order === order && heard.day === day ? '1' : '2'),
  ] };
}

function Pills(choices: number, random: Random): Card {
  const chosen = Shuffled(medicines, random).slice(0, choices === 3 ? 2 : 3);
  const before = Index(chosen.length, random);
  const bags = chosen.map((medicine, index) => ({ medicine, beforeMeal: index === before,
    // Bedtime has no meal, so the medicine taken before a meal never goes there.
    slots: Shuffled(index === before ? [0, 1, 2] : [0, 1, 2, 3], random).slice(0, 1 + Index(choices === 3 ? 2 : 3, random)).sort() }));
  return { task: 'pills', sheet: { bags }, steps: [
    ...bags.map(bag => ({ id: bag.medicine, kind: 'slots' as const, answer: bag.slots.join(), options: [] })),
    Choose('before', chosen[before], [...chosen]),
  ] };
}

export function CreateCard(task: Task, choices: number, random: Random = Math.random): Card {
  return (task === 'ticket' ? Ticket : task === 'refill' ? Refill : Pills)(choices, random);
}
