import type { Settings } from './settings';

export const sizePixels = { sm: 36, md: 48, lg: 64 };
type Point = { x: number; y: number };
export type Item = Point & { id: number; value: number };
export type Field = { width: number; height: number; size: number; items: Item[] };
export type Progress = { found: number[]; wrongClicks: number; elapsedMs: number | null };
type Distribution = Settings['targetDistribution'];
const cardinalSpread = Math.PI / 9;

function Shuffle<T>(items: T[], random: () => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function RayLimit(width: number, height: number, size: number, angle: number) {
  return Math.min((width - size) / 2 / Math.abs(Math.cos(angle)),
    (height - size) / 2 / Math.abs(Math.sin(angle)));
}

function Sample(width: number, height: number, size: number, distribution: Distribution, random: () => number): Point {
  if (distribution !== 'random') {
    const angle = distribution === 'peripheral' ? random() * 2 * Math.PI :
      Math.floor(random() * 4) * Math.PI / 2 + (2 * random() - 1) * cardinalSpread;
    const inner = size / 2 + 40;
    const distance = RayLimit(width, height, size, angle) - inner;
    if (distance > 0) {
      const fraction = distribution === 'peripheral' ? .6 + .4 * random() : random();
      const radius = inner + distance * fraction;
      return { x: width / 2 + radius * Math.cos(angle), y: height / 2 + radius * Math.sin(angle) };
    }
  }
  return { x: size / 2 + random() * (width - size), y: size / 2 + random() * (height - size) };
}

// Reserve eligible target cells before filling the remaining cells on crowded screens.
function PackedField(values: number[], settings: Settings, width: number, height: number, random: () => number): Field {
  const distribution = settings.targetDistribution;
  for (let size = Math.min(sizePixels[settings.digitSize], width, height); size >= 1; size--) {
    const cols = Math.floor(width / (size + 2)), rows = Math.floor(height / (size + 2));
    if (cols * rows < values.length) continue;
    const cells: Point[] = [];
    const inner = Math.min(40, Math.min(width, height) / 6) + size / 2;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = (col + .5) * width / cols, y = (row + .5) * height / rows;
        if (Math.hypot(x - width / 2, y - height / 2) >= inner) cells.push({ x, y });
      }
    }
    if (cells.length < values.length) continue;
    Shuffle(cells, random);
    const targets = cells.filter(({ x, y }) => {
      const dx = x - width / 2, dy = y - height / 2;
      if (distribution === 'cardinal') {
        return Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy))) <= cardinalSpread;
      }
      if (distribution === 'peripheral') {
        const limit = RayLimit(width, height, size, Math.atan2(dy, dx));
        return Math.hypot(dx, dy) >= inner + .6 * (limit - inner);
      }
      return true;
    }).slice(0, settings.targetCount);
    if (targets.length < settings.targetCount) continue;
    const others = cells.filter(cell => !targets.includes(cell));
    const items = values.map((value, id) => ({ id, value, ...(value === settings.targetDigit ? targets : others).pop()! }));
    return { width, height, size, items };
  }
  return { width, height, size: 0, items: [] };
}

export function MakeField(settings: Settings, width: number, height: number, random = Math.random): Field {
  const size = sizePixels[settings.digitSize];
  const items: Item[] = [];
  if (!Number.isFinite(width) || !Number.isFinite(height) || Math.min(width, height) < size) {
    return { width, height, size, items };
  }
  const values: number[] = Array(settings.targetCount).fill(settings.targetDigit);
  for (let i = 0; i < settings.distractorCount; i++) {
    const digit = Math.floor(random() * 9);
    values.push(digit >= settings.targetDigit ? digit + 1 : digit);
  }
  Shuffle(values, random);
  for (const [id, value] of values.entries()) {
    let point: Point | undefined;
    for (let attempt = 0; attempt < 300; attempt++) {
      const candidate = Sample(width, height, size, value === settings.targetDigit ? settings.targetDistribution : 'random', random);
      if (Math.hypot(candidate.x - width / 2, candidate.y - height / 2) < size / 2 + 40) continue;
      if (items.every(other => Math.max(Math.abs(other.x - candidate.x), Math.abs(other.y - candidate.y)) >= size + 10)) {
        point = candidate;
        break;
      }
    }
    if (!point) return PackedField(values, settings, width, height, random);
    items.push({ id, value, ...point });
  }
  return { width, height, size, items };
}

export function SelectDigit(items: readonly Item[], targetDigit: number, progress: Progress, id: number, elapsedMs: number): Progress {
  const item = items.find(candidate => candidate.id === id);
  if (!item || progress.elapsedMs !== null || progress.found.includes(id)) return progress;
  if (item.value !== targetDigit) return { ...progress, wrongClicks: progress.wrongClicks + 1 };
  const found = [...progress.found, id];
  const complete = found.length === items.filter(candidate => candidate.value === targetDigit).length;
  return { ...progress, found, elapsedMs: complete ? elapsedMs : null };
}

export function AdvanceRound(completed: number, planned: number) {
  return completed === planned ? 'results' : 'fixation';
}
