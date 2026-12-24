import { ErrandFor, PlaceFor } from './data/day';
import { PlacePicture } from './PlacePicture';
import { useT } from './i18n/useT';
import type { BuildGameScore } from './score';
import type { Row, Session } from './session';

export function SessionSummary({ score, session }: { score: ReturnType<typeof BuildGameScore>['score']; session: Session }) {
  const { lang, copy } = useT();
  const { summary, rounds } = score;
  const happened = (row: Row) => {
    if (row.outcome === 3) return copy.outcomes.rightPlace;
    if (row.outcome === 2) return copy.outcomes[row.pickedAt! < row.scene ? 'early' : 'late'](PlaceFor(session.scenes[row.pickedAt! - 1])[lang].title);
    return row.outcome === 1 ? copy.outcomes.instead(ErrandFor(row.instead!)[lang].label) : copy.outcomes.missed;
  };
  return <>
    <dl className="metrics score-key-grid">
      <div className="score-key-metric"><dt>{copy.rightPlace}</dt><dd>{copy.of(summary.rightPlace, summary.errands)}</dd></div>
      <div className="score-key-metric"><dt>{copy.earlyOrLate}</dt><dd>{copy.of(summary.earlyOrLate, summary.errands)}</dd></div>
      <div className="score-key-metric"><dt>{copy.notPicked}</dt><dd>{copy.of(summary.swapped + summary.missed, summary.errands)}</dd></div>
      <div className="score-key-metric"><dt>{copy.otherOpened}</dt><dd>{copy.times(summary.otherOpened)}</dd></div>
    </dl>
    <p className="result-help">{copy.resultHelp}</p>
    <section className="errand-results"><h3>{copy.errandsTitle}</h3>
      <ul>{rounds.map(row => <li key={row.trial}><PlacePicture name={PlaceFor(row.place).key} />
        <p><strong>{ErrandFor(row.errand)[lang].learn}</strong><span>{happened(row)}</span></p></li>)}</ul>
      {summary.looked > 0 && <p>{copy.looked(summary.looked)}</p>}
    </section>
    <details className="day-review"><summary>{copy.dayTitle}</summary>
      <ol>{session.visits.map(visit => {
        const words = PlaceFor(visit.place)[lang];
        return <li key={visit.place}><strong>{words.title}</strong>
          {visit.choice !== null && <span>{copy.dayChoice(words.choices[visit.choice])}</span>}
          {visit.picked !== null && <span>{copy.dayErrand(ErrandFor(visit.picked)[lang].label)}</span>}</li>;
      })}</ol>
    </details>
  </>;
}
