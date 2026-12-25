import { Face } from './Face';
import { NameOf } from './names';
import { useT } from './i18n/useT';
import { gaps, type Row, type Session } from './session';
import { options } from './settings';
import type { BuildGameScore } from './score';

const Outcome = (rows: Row[]) => rows.length ? rows.some(row => row.recalled === 1) : null;

export function SessionSummary({ summary, session, onPeople }: {
  summary: ReturnType<typeof BuildGameScore>['score']['summary']; session: Session; onPeople: (count: number) => void;
}) {
  const { lang, copy } = useT();
  const size = options.people.indexOf(summary.people as (typeof options.people)[number]);
  const others = [options.people[size - 1], options.people[size + 1]].filter(count => count !== undefined);
  const unasked = session.people.slice(0, session.met).some((_, index) => {
    const rows = session.rows.filter(row => row.person === index + 1);
    return gaps.some(gap => !rows.some(row => row.phase === 2 && row.gap === gap)) || !rows.some(row => row.phase === 3);
  });
  return <>
    <dl className="metrics score-key-grid">
      <div className="score-key-metric"><dt>{copy.finalLabel}</dt><dd>{copy.countOf(summary.finalRecalled, summary.finalAsked)}</dd></div>
      <div className="score-key-metric"><dt>{copy.methodLabel}</dt><dd className="word-value">{session.mode === 'self' ? copy.selfReport : copy.recognition}</dd></div>
      <div className="score-key-metric"><dt>{copy.restLabel}</dt><dd className="word-value">{summary.restSkipped ? copy.restSkipped : copy.restDone}</dd></div>
    </dl>
    {session.mode === 'choice' && <p className="note">{copy.guessNote}</p>}
    {summary.stoppedEarly === 1 && <p className="note">{copy.stoppedNote}</p>}
    <p className="only-these">{copy.onlyThese}</p>
    <section className="met-people"><h3>{copy.peopleTitle}</h3>
      <ul>{session.people.slice(0, session.met).map((person, index) => {
        const rows = session.rows.filter(row => row.person === index + 1);
        const spaced = rows.filter(row => row.phase === 2);
        const marks = [...gaps.map(gap => [copy.gapLabel(gap), Outcome(spaced.filter(row => row.gap === gap))] as const),
          [copy.finalShort, Outcome(rows.filter(row => row.phase === 3))] as const];
        return <li key={person.face}>
          <Face id={person.face} decorative />
          <div><p className="person-name">{NameOf(lang, person.name)}</p><p className="asks">{copy.asks(spaced.length)}</p></div>
          <dl className="marks">{marks.map(([label, value]) => <div key={label}><dt>{label}</dt>
            <dd><span aria-hidden="true">{value === null ? '–' : value ? '✓' : '✗'}</span><span className="sr-only">{value === null ? copy.markNone : value ? copy.markYes : copy.markNo}</span></dd></div>)}</dl>
        </li>;
      })}</ul>
      {unasked && <p className="dash-note">{copy.dashNote}</p>}
    </section>
    <div className="next-size">{others.map(count => <button type="button" className="btn btn-ghost" key={count} onClick={() => onPeople(count)}>{copy.nextPeople(count)}</button>)}</div>
  </>;
}
