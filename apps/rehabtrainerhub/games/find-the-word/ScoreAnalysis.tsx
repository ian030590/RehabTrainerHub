import { useState } from 'react';
import { CalculateScoreStatistics } from './scoreStatistics';

interface ScoreColumn { key: string; zh: string; en: string; unit?: string }

const columns: ScoreColumn[] = [
  { key: 'seconds', zh: '使用時間', en: 'Time spent', unit: 's' },
  { key: 'matched', zh: '符合的選項數', en: 'Choices that fit' },
];

const featureKeys = ['kind', 'look', 'use', 'place'];
const hintNames = { zh: ['沒看提示', '看了方向', '看了兩個選項'], en: ['No hint', 'A nudge', 'Two choices'] };

function CountMatched(row: Record<string, number | null>) {
  const answered = featureKeys.map(key => row[key]).filter(value => value != null);
  return answered.length ? answered.filter(value => value === 1).length : null;
}

export function ScoreAnalysis({ rounds: rows, language, nameOf }: {
  rounds: Record<string, number | null>[]; language: 'zh' | 'en'; nameOf?: (card: number) => string;
}) {
  const [metricKey, setMetricKey] = useState('seconds');
  const [page, setPage] = useState(0);
  const [point, setPoint] = useState(0);
  const rounds: Record<string, number | null>[] = rows.map(row => ({ ...row, matched: CountMatched(row) }));
  const metric = columns.find(item => item.key === metricKey)!;
  const statistics = CalculateScoreStatistics(rounds.map(row => row[metric.key] ?? null));
  const en = language === 'en';
  const numberFormat = new Intl.NumberFormat(en ? 'en' : 'zh-TW', { maximumFractionDigits: 2 });
  const missing = en ? 'N/A' : '無';
  const format = (value: number | null) => value === null ? missing : numberFormat.format(value);
  const measure = (value: number | null) => value === null ? missing : `${format(value)} ${metric.unit ?? ''}`.trim();
  const pageCount = Math.max(1, Math.ceil(rounds.length / 50));
  const pageRows = rounds.slice(page * 50, (page + 1) * 50);
  const points = pageRows.flatMap((row, index) => row[metric.key] == null ? [] : [index]);
  const selectedPoint = points[Math.min(point, points.length - 1)];
  const minimum = Math.min(0, statistics.minimum ?? 0);
  const maximum = Math.max(minimum + 1, statistics.maximum ?? 1);
  const y = (value: number) => 184 - (value - minimum) / (maximum - minimum) * 154;
  const x = (index: number) => 56 + index / Math.max(1, pageRows.length - 1) * 480;
  let continueLine = false;
  const line = pageRows.map((row, index) => {
    const value = row[metric.key] ?? null;
    if (value === null) { continueLine = false; return ''; }
    const command = `${continueLine ? 'L' : 'M'}${x(index)},${y(value)}`;
    continueLine = true;
    return command;
  }).join(' ');
  const label = (value: number | null | undefined, names: string[]) => value == null ? missing : names[value] ?? missing;
  const matches = (row: Record<string, number | null>) => {
    const answered = featureKeys.map(key => row[key]).filter(value => value != null);
    return answered.length ? `${row.matched} / ${answered.length}` : missing;
  };
  const detailsTitle = en ? 'Round details' : '逐回合細節';
  return <section className="score-analysis" aria-labelledby="score-analysis-title">
    <header className="score-section-header">
      <div className="score-section-title"><h3 id="score-analysis-title">{en ? 'Selected metric analysis' : '選定指標分析'}</h3>
        <p>{metric[language]}{metric.unit ? ` · ${metric.unit}` : ''}</p></div>
      <label>{en ? 'Metric' : '分析指標'}
        <select value={metricKey} onChange={event => { setMetricKey(event.target.value); setPage(0); }}>
          {columns.map(item => <option key={item.key} value={item.key}>{item[language]}{item.unit ? ` ${item.unit}` : ''}</option>)}
        </select>
      </label>
    </header>
    <dl className="score-statistics">
      <div className="score-statistic"><dt>{en ? 'Observations' : '有效筆數'}</dt><dd>{statistics.observations}</dd></div>
      <div className="score-statistic"><dt>{en ? 'Mean' : '平均數'}</dt><dd>{measure(statistics.mean)}</dd></div>
      <div className="score-statistic"><dt>{en ? 'Median' : '中位數'}</dt><dd>{measure(statistics.median)}</dd></div>
      <div className="score-statistic"><dt>{en ? 'Sample standard deviation' : '樣本標準差'}</dt><dd>{measure(statistics.sampleSd)}</dd></div>
      <div className="score-statistic"><dt>{en ? 'Range' : '範圍'}</dt><dd>{statistics.minimum === null ? missing : `${format(statistics.minimum)}–${format(statistics.maximum)} ${metric.unit ?? ''}`.trim()}</dd></div>
    </dl>
    <dl className="score-quality">
      <div className="score-quality-item"><dt>{en ? 'Recorded rounds' : '紀錄回合'}</dt><dd>{rounds.length}</dd></div>
      <div className="score-quality-item"><dt>{en ? 'Missing values' : '缺漏值'}</dt><dd>{rounds.length - statistics.observations}</dd></div>
      <div className="score-quality-item"><dt>{en ? 'Completeness' : '完整率'}</dt><dd>{rounds.length ? `${format(statistics.observations / rounds.length * 100)}%` : missing}</dd></div>
    </dl>
    <p>{en ? 'Pictures by the furthest hint you opened' : '各層提示的圖片張數'}</p>
    <dl className="score-statistics">{hintNames[language].map((name, level) =>
      <div className="score-statistic" key={name}><dt>{name}</dt><dd>{rounds.filter(row => row.hintLevel === level).length}{en ? '' : ' 張'}</dd></div>)}</dl>
    <div className="score-chart">
      <p>{en ? 'Round-by-round trend' : '逐回合趨勢'} · {en ? 'Page' : '頁次'} {page + 1} / {pageCount}</p>
      {points.length ? <svg viewBox="0 0 580 220" role="img" tabIndex={0} aria-label={`${en ? 'Trend' : '趨勢'} · ${metric[language]}`}
        onPointerDown={event => {
          const { left, width, height } = event.currentTarget.getBoundingClientRect();
          const scale = Math.min(width / 580, height / 220);
          if (!scale) return;
          const chartX = (event.clientX - left - (width - 580 * scale) / 2) / scale;
          let nearest = 0;
          for (let position = 1; position < points.length; position++) {
            if (Math.abs(x(points[position]) - chartX) < Math.abs(x(points[nearest]) - chartX)) nearest = position;
          }
          setPoint(nearest);
        }}
        onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setPoint(current => Math.max(0, Math.min(points.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)))); } }}>
        <path className="chart-axis" d="M56 30V184H536" />
        <text x="0" y="25">{measure(maximum)}</text>
        <text x="48" y="184" textAnchor="end">{format(minimum)}</text>
        <text x="56" y="210">{page * 50 + 1}</text>
        <text x="536" y="210" textAnchor="end">{page * 50 + pageRows.length}</text>
        {statistics.mean !== null && <line className="chart-mean" x1="56" x2="536" y1={y(statistics.mean)} y2={y(statistics.mean)}>
          <title>{`${en ? 'Mean reference' : '平均值參考線'}: ${format(statistics.mean)}`}</title>
        </line>}
        <path className="chart-trend" d={line} />
        {pageRows.map((row, index) => row[metric.key] === null || row[metric.key] === undefined ? null
          : <circle key={index} className={index === selectedPoint ? 'is-selected' : undefined} cx={x(index)} cy={y(row[metric.key]!)} r={index === selectedPoint ? 6 : 3.5}>
            <title>{`${en ? 'Round' : '回合'} ${page * 50 + index + 1} · ${metric[language]}: ${format(row[metric.key] ?? null)} ${metric.unit ?? ''}`}</title>
          </circle>)}
      </svg> : <p>{en ? 'No numeric values are available for this metric.' : '此指標沒有可用數值。'}</p>}
      <p className="score-chart-readout" aria-live="polite">{selectedPoint !== undefined ? `${en ? 'Round' : '回合'} ${page * 50 + selectedPoint + 1} · ${metric[language]}: ${measure(pageRows[selectedPoint][metric.key] ?? null)}` : ''}</p>
      <p className="score-chart-legend">{en
        ? `Dashed line: session mean ${measure(statistics.mean)}. Tap the chart or use the left and right arrow keys to read points.`
        : `虛線：當次平均值 ${measure(statistics.mean)}。點選圖表或使用左右方向鍵讀取資料點。`}</p>
    </div>
    <header className="score-section-header">
      <div className="score-section-title"><h3 id="score-details-title">{detailsTitle}</h3><p>{en ? 'Each row is one picture. Pauses and rests are not included in the time.' : '每列是一張圖。使用時間不含暫停與休息。'}</p></div>
      <span className="score-row-range">{pageRows.length ? page * 50 + 1 : 0}–{page * 50 + pageRows.length} / {rounds.length}</span>
    </header>
    <div className="results-scroll" role="region" aria-label={detailsTitle} tabIndex={0}>
      <table className="results-table" aria-label={detailsTitle}>
        <thead><tr><th scope="col">{en ? 'Round' : '回合'}</th>
          {(en ? ['Word', 'At first sight', 'Hints opened', 'Choices that fit', 'Own check', 'Time'] : ['名稱', '剛看到圖時', '看過的提示', '選到符合的', '自己核對', '使用時間']).map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{pageRows.length ? pageRows.map((row, index) => <tr key={page * 50 + index}>
          <td>{page * 50 + index + 1}</td><td>{row.card == null ? missing : nameOf?.(row.card) ?? row.card}</td>
          <td>{label(row.before, en ? ['Not yet', 'Had a word'] : ['還沒想到', '想到了'])}</td>
          <td>{label(row.hintLevel, en ? ['None', 'A nudge', 'Two choices'] : ['沒看', '方向', '兩個選項'])}{row.described === 1 && (en ? ', description' : '、文字描述')}</td>
          <td>{matches(row)}</td>
          <td>{row.skipped === 1 ? (en ? 'Skipped' : '略過') : label(row.after, en ? ['No', 'Not sure', 'Yes'] : ['沒有', '不確定', '有'])}</td>
          <td>{row.seconds == null ? missing : `${Math.round(row.seconds)}${en ? ' s' : ' 秒'}`}</td>
        </tr>) : <tr><td colSpan={7}>{en ? 'No round records were provided.' : '此遊戲未提供逐回合紀錄。'}</td></tr>}</tbody>
      </table>
    </div>
    {pageCount > 1 && <nav className="score-pagination" aria-label={en ? 'Result pages' : '成績分頁'}>
      <button type="button" className="btn btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>{en ? 'Previous' : '上一頁'}</button>
      <span>{en ? 'Page' : '頁次'} {page + 1} / {pageCount}</span>
      <button type="button" className="btn btn-ghost" disabled={page + 1 === pageCount} onClick={() => setPage(page + 1)}>{en ? 'Next' : '下一頁'}</button>
    </nav>}
  </section>;
}
