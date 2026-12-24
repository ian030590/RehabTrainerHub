import { Picture } from './Picture';
import { ObjectFor } from './StageView';
import { useT } from './i18n/useT';
import type { BuildGameScore } from './score';
import type { Row } from './session';

export function SessionSummary({ summary, rows }: { summary: ReturnType<typeof BuildGameScore>['score']['summary']; rows: readonly Row[] }) {
  const { lang, copy } = useT();
  return <>
    <dl className="metrics score-key-grid">
      <div className="score-key-metric"><dt>{copy.finished}</dt><dd>{copy.of(summary.finished, summary.shown)}</dd></div>
      <div className="score-key-metric"><dt>{copy.helped}</dt><dd>{copy.of(summary.helped, summary.shown)}</dd></div>
      <div className="score-key-metric"><dt>{copy.matchedOptions}</dt><dd>{summary.optionsMatched === null ? copy.missing : copy.of(summary.optionsMatched, summary.optionsAnswered)}</dd></div>
    </dl>
    <section className="self-check"><h3>{copy.selfTitle}</h3><p>{copy.selfHelp}</p>
      <dl>
        <div className="self-check-row"><dt>{copy.selfBefore}</dt><dd>{copy.selfBeforeValue(summary.beforeYes, summary.shown)}</dd></div>
        <div className="self-check-row"><dt>{copy.selfAfter}</dt><dd>{copy.selfAfterValue(summary.afterYes, summary.afterUnsure, summary.afterNo)}</dd></div>
      </dl>
    </section>
    <section className="seen-words"><h3>{copy.cardsTitle}</h3>
      <ul>{rows.map(row => {
        const item = ObjectFor(row.card);
        return <li key={row.trial}><Picture name={item.key} /><p><strong>{item[lang].names[0]}</strong>
          <span>{row.skipped || row.after === null ? copy.cardSkipped : copy.cardState[row.after]}</span></p></li>;
      })}</ul>
    </section>
  </>;
}
