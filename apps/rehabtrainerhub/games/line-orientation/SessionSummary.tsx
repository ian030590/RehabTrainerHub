import { useT } from './i18n/useT';
import { ResultBand, type BuildGameScore } from './score';
import type { Settings } from './settings';

export function SessionSummary({ result, settings }: { result: ReturnType<typeof BuildGameScore>; settings: Settings }) {
  const { copy: t } = useT();
  const { summary, rounds } = result.score;
  const items = [[t.correctCount, `${summary.correctCount} / ${summary.answered}`], [t.total, summary.planned],
    [t.angle, settings.angleDiff + '°'], [t.mode, t[settings.mode]]];
  return <>
    <div className="session-overview">
      <div className="accuracy-ring score-key-metric">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle className="ring-track" cx="100" cy="100" r="88" />
          <circle className="ring-value" cx="100" cy="100" r="88" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - summary.accuracy} />
        </svg>
        <p><strong>{summary.accuracy}%</strong>{t.accuracy}</p>
      </div>
      <div className="session-counts">
        <p>{t.advice[ResultBand(summary.accuracy)]}</p>
        <dl className="score-key-grid">{items.map(([label, value]) => <div className="score-context-item" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </div>
    </div>
    <section className="outcome-list"><h3>{t.perTrial}</h3>
      <p className="outcome-legend"><span>✓ {t.correct}</span><span>× {t.incorrect}</span></p>
      <ol>{rounds.map(row => <li key={row.trial} className={row.correct ? 'match' : 'miss'}
        title={`${t.progress} ${row.trial} · ${row.correct ? t.correct : t.incorrect}`}>
        <span aria-hidden="true">{row.correct ? '✓' : '×'}</span><span className="sr-only">{row.trial} {row.correct ? t.correct : t.incorrect}</span>
      </li>)}</ol>
    </section>
  </>;
}
