import { useT } from './i18n/useT';
import { options } from './settings';
import type { Session } from './session';
import type { BuildGameScore } from './score';

export function SessionSummary({ summary, session, onWords }: {
  summary: ReturnType<typeof BuildGameScore>['score']['summary']; session: Session; onWords: (count: number) => void;
}) {
  const { copy } = useT();
  const self = session.answer === 'self';
  const size = options.words.indexOf(summary.words as (typeof options.words)[number]);
  const others = [options.words[size - 1], options.words[size + 1]].filter(count => count !== undefined);
  const Metric = (label: string, value: number | null) => value === null ? null
    : <div className="score-key-metric"><dt>{label}</dt><dd>{copy.countOf(value, summary.words)}</dd></div>;
  return <>
    <p className="method">{self ? copy.selfReport : copy.recognition} · {summary.restSkipped ? copy.restSkipped : copy.restDone}</p>
    <dl className="metrics score-key-grid">
      {Metric(self ? copy.firstFree : copy.firstPick, summary.firstFree)}
      {self && Metric(copy.firstSentence, summary.firstSentence)}
      {self && Metric(copy.firstCategory, summary.firstCategory)}
      {Metric(self ? copy.finalRecall : copy.finalPick, summary.finalRecalled)}
    </dl>
    {!self && <p className="note">{copy.wrongPicks(summary.firstWrong!, summary.finalWrong!)}</p>}
    <p className="only-these">{copy.onlyThese}</p>
    <section className="session-words"><h3>{copy.wordsTitle}</h3>
      <ul>{session.words.map((word, index) => <li key={word.text}>
        <p className="word">{word.text}</p>
        <dl className="marks">{[copy.firstShort, copy.finalShort].map((label, at) => {
          const row = session.rows.find(item => item.word === index + 1 && item.phase === at + 1);
          const yes = !self ? copy.markPicked : (row?.hints ?? 0) > 0 ? copy.markAfterHint : copy.markYes;
          return <div key={label}><dt>{label}</dt><dd>{row ? (row.recalled ? `✓ ${yes}` : `✗ ${self ? copy.markNo : copy.markNotPicked}`) : 'N/A'}</dd></div>;
        })}</dl>
      </li>)}</ul>
    </section>
    <div className="next-size">{others.map(count => <button type="button" className="btn btn-ghost" key={count} onClick={() => onWords(count)}>{copy.nextWords(count)}</button>)}</div>
  </>;
}
