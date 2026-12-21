import { useT } from './i18n/useT';
import type { BuildGameScore } from './score';

export function SessionSummary({ summary }: { summary: ReturnType<typeof BuildGameScore>['score']['summary'] }) {
  const { copy } = useT();
  return <dl className="score-key-grid">
    <div><dt>{copy.roundsDone}</dt><dd>{summary.completedRounds}</dd></div>
    <div><dt>{copy.meanTime}</dt><dd>{summary.meanCompletionSeconds.toFixed(2)} {copy.seconds}</dd></div>
    <div><dt>{copy.wrongTotal}</dt><dd>{summary.wrongClicks}</dd></div>
  </dl>;
}
