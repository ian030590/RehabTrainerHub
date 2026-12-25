/** Picks an unused item at random, else the one used longest ago, and moves it to the back. */
export function Pick(seen: string, count: number, random: () => number) {
  const used = [...new Set(seen.split(',').map(Number))].filter((index, at) => seen.split(',')[at] !== '-' && Number.isInteger(index) && index >= 0 && index < count);
  const fresh = Array.from({ length: count }, (_, index) => index).filter(index => !used.includes(index));
  const index = fresh.length ? fresh[Math.floor(random() * fresh.length)] : used[0];
  return { index, seen: [...used.filter(item => item !== index), index].join(',') };
}
