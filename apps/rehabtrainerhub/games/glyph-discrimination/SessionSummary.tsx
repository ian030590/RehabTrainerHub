import { useT } from './i18n/useT';
import type { BuildGameScore } from './score';

export function SessionSummary({ summary }: { summary: ReturnType<typeof BuildGameScore>['score']['summary'] }) {
  const { copy } = useT();
  return <dl className="metrics score-key-grid">
    <div className="score-key-metric"><dt>{copy.accuracy}</dt><dd>{summary.accuracy}%</dd></div>
    <div><dt>{copy.correctCount}</dt><dd>{summary.correctCount} / {summary.questionCount}</dd></div>
    <div><dt>{copy.mean}</dt><dd>{summary.meanSeconds.toFixed(2)} {copy.seconds}</dd></div>
  </dl>;
}
