export function CalculateScoreStatistics(values: (number | null)[]) {
  const numbers = values.filter((value): value is number => value !== null);
  const ordered = [...numbers].sort((left, right) => left - right);
  const observations = numbers.length;
  const mean = observations ? numbers.reduce((sum, value) => sum + value, 0) / observations : null;
  const median = observations ? (ordered[Math.floor((observations - 1) / 2)] + ordered[Math.floor(observations / 2)]) / 2 : null;
  const sampleSd = observations > 1 && mean !== null
    ? Math.sqrt(numbers.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (observations - 1)) : null;
  return { observations, mean, median, sampleSd, minimum: ordered[0] ?? null, maximum: ordered.at(-1) ?? null };
}

type Row = Record<string, number | null>;

/** Hints are only offered in the first recall, so the hint metric is worked out from those rows alone. */
export const MetricRows = <T extends Row>(rows: T[], metric: string) => metric === 'hints' ? rows.filter(row => row.phase === 1) : rows;
