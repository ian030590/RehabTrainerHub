export function RestoreSettings<T extends object>(saved: Record<string, unknown>, defaults: T, validate: (value: T) => boolean): T | null {
  const restored = { ...defaults } as Record<string, unknown>;
  for (const [key, initial] of Object.entries(defaults)) {
    if (!Object.hasOwn(saved, key)) continue;
    if (typeof initial !== typeof saved[key]) return { ...defaults };
    restored[key] = saved[key];
  }
  return validate(restored as T) ? restored as T : null;
}
