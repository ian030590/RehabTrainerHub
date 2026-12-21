import { useT } from './i18n/useT';
import type { BuildGameScore } from './score';

export function SessionSummary({ summary }: { summary: ReturnType<typeof BuildGameScore>['score']['summary'] }) {
  const { copy } = useT();
  return <dl className="score-key-grid">
    <div className="score-key-metric"><dt>{copy.correct}</dt><dd>{summary.correctCount}</dd></div>
    <div className="metric"><dt>{copy.incorrect}</dt><dd>{summary.incorrectCount}</dd></div>
    <div className="metric"><dt>{copy.accuracy}</dt><dd>{summary.accuracy}%</dd></div>
  </dl>;
}
