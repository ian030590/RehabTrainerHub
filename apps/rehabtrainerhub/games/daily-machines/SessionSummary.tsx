import { useT } from './i18n/useT';
import { TaskTitle } from './data/words';
import { MachinePicture } from './MachinePicture';
import type { BuildGameScore } from './score';
import { Mastered, type Session } from './session';

export function SessionSummary({ score, session }: { score: ReturnType<typeof BuildGameScore>['score']; session: Session }) {
  const { lang, copy } = useT();
  const { summary } = score;
  const learned = Mastered(session);
  return <>
    <dl className="metrics score-key-grid">
      <div className="score-key-metric"><dt>{copy.firstTry}</dt><dd>{copy.stepsOf(summary.firstTry, summary.steps)}</dd></div>
      <div className="score-key-metric"><dt>{copy.errors}</dt><dd>{copy.times(summary.errors)}</dd></div>
      <div className="score-key-metric"><dt>{copy.time}</dt><dd>{copy.duration(summary.seconds)}</dd></div>
    </dl>
    <p className="result-help">{copy.resultHelp} {copy.timeNote}</p>
    <ul className="task-results">{session.cards.map(card => <li key={card.task}><MachinePicture task={card.task} />
      <p><strong>{TaskTitle(card.task, lang)}</strong><span>{learned[card.task] ? copy.learned : copy.again}</span></p></li>)}</ul>
  </>;
}
