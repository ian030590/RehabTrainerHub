import assert from 'node:assert/strict';

export function Random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export async function Property(bounds, check) {
  const seed = Number(process.env.PROPERTY_SEED ?? 8675309);
  const runs = Number(process.env.PROPERTY_RUNS ?? 32);
  assert.ok(Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Invalid PROPERTY_SEED');
  assert.ok(Number.isSafeInteger(runs) && runs > 0, 'Invalid PROPERTY_RUNS');
  const random = Random(seed);
  for (let index = 0; index < runs; index++) {
    const input = bounds.map(max => Math.floor(random() * (max + 1)));
    try {
      await check(input);
    } catch (error) {
      let changed;
      do {
        changed = false;
        for (const key of input.keys()) {
          const original = input[key];
          for (const smaller of new Set([0, Math.floor(original / 2), original - 1])) {
            if (smaller < 0 || smaller >= original) continue;
            const candidate = input.with(key, smaller);
            try { await check(candidate); } catch (cause) {
              input[key] = smaller;
              error = cause;
              changed = true;
              break;
            }
          }
        }
      } while (changed);
      throw new Error('PROPERTY_SEED=' + seed + ' case=' + index + ' input=' + JSON.stringify(input), { cause: error });
    }
  }
}
