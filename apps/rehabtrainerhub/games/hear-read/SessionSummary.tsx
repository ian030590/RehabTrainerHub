import { Picture } from './Picture';
import { WordFor } from './data/words';
import { useT } from './i18n/useT';
import type { BuildGameScore } from './score';
import type { Row } from './session';

export function SessionSummary({ summary, rows }: { summary: ReturnType<typeof BuildGameScore>['score']['summary']; rows: readonly Row[] }) {
  const { lang, copy } = useT();
  const ids = [...new Set(rows.map(row => row.word))];
  const version = summary.pictureTrials === 0 ? copy.versionListen
    : summary.pictureTrials === summary.answered ? copy.versionPicture : copy.versionMixed(summary.pictureTrials);
  // A word carried into a later set has more than one question of a kind; the latest answer is listed.
  const answer = (id: number, same: boolean) => {
    const found = rows.filter(row => row.word === id && (row.kind === 0) === same).at(-1);
    return found ? found.correct === 1 : null;
  };
  const kinds = [[summary.meaningWrong, summary.meaningShown], [summary.soundWrong, summary.soundShown], [summary.shapeWrong, summary.shapeShown]];
  return <>
    <dl className="metrics score-key-grid">
      <div className="score-key-metric"><dt>{copy.correct}</dt><dd>{copy.of(summary.correct, summary.answered)}</dd></div>
      <div className="score-key-metric"><dt>{copy.finalDisplay}</dt><dd>{summary.finalDisplayMs === null ? copy.untimed : copy.seconds(summary.finalDisplayMs)}</dd></div>
      <div className="score-key-metric"><dt>{copy.version}</dt><dd className="version-value">{version}</dd></div>
    </dl>
    {summary.pictureTrials > 0 && <p className="version-note">{copy.pictureNote}</p>}
    <p className="only-these">{copy.onlyThese}</p>
    <section className="kind-errors"><h3>{copy.kindsTitle}</h3>
      <dl>{copy.kinds.map((label, index) => <div className="kind-row" key={label}><dt>{label}</dt><dd>{copy.wrongOf(kinds[index][0], kinds[index][1])}</dd></div>)}</dl>
    </section>
    <section className="seen-words"><h3>{copy.wordsTitle}</h3>
      <ul>{ids.map(id => {
        const item = WordFor(id);
        return <li key={id}><Picture name={item.picture} /><p><strong lang="zh-TW">{item.char}</strong>{lang === 'en' && <span>{item.en}</span>}</p>
          {([[true, copy.sameShort, copy.sameResult], [false, copy.differentShort, copy.differentResult]] as const).map(([same, short, label]) => {
            const correct = answer(id, same);
            return <p className="word-answer" key={label}><span aria-hidden="true">{short} {correct === null ? '·' : correct ? '✓' : '✗'}</span><span className="sr-only">{label}{lang === 'en' ? ': ' : '：'}{copy.mark(correct)}</span></p>;
          })}</li>;
      })}</ul>
    </section>
  </>;
}
