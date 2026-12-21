import { useT } from './i18n/useT';
import { Line, LineBoard } from './LineBoard';
import { defaultSettings, Difficulty, EstimatedMinutes, type Settings } from './settings';
import { PreviewTrial } from './trials';

export function SettingControls({ settings, onChange }: { settings: Settings; onChange: (next: Settings) => void }) {
  const { lang, copy: t } = useT();
  const en = lang === 'en';
  const choices = (n: number) => en ? n + ' choices' : n + ' 選 1';
  const update = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const minutes = EstimatedMinutes(settings.totalQuestions);
  return <div className="settings-grid">
    <div className="setting-fields">
      <section className="training-setting"><h3>{t.mode}</h3><p>{t.modeHint}</p>
        <div className="mode-options" role="radiogroup" aria-label={t.mode}>{(['dark', 'light'] as const).map(mode =>
          <label className="mode-option" key={mode}>
            <input type="radio" name="mode" value={mode} checked={mode === settings.mode} onChange={() => update({ mode })} />
            <span className={'mode-sample stimulus-' + mode}><Line angle={36} /></span>{t[mode]}
          </label>)}</div>
      </section>
      <section className="training-setting"><h3>{t.choices}</h3><p>{t.choicesHint}</p>
        <div className="segments" role="radiogroup" aria-label={t.choices}>{([2, 3] as const).map(n =>
          <label key={n}><input type="radio" name="choiceCount" id={'choices-' + n} value={n}
            checked={n === settings.choiceCount} onChange={() => update({ choiceCount: n })} />{choices(n)}</label>)}</div>
      </section>
      <section className="training-setting"><h3><label htmlFor="angle-diff">{t.angle}</label> <output htmlFor="angle-diff">{settings.angleDiff}°</output></h3>
        <p>{t.angleHint}</p>
        <input id="angle-diff" type="range" min="5" max="90" step="5" value={settings.angleDiff}
          aria-valuetext={settings.angleDiff + '°'} onChange={event => update({ angleDiff: event.target.valueAsNumber })} />
        <p className="range-labels"><span>{t.hard}</span><b>{t.bands[Difficulty(settings.angleDiff)]}</b><span>{t.easy}</span></p>
      </section>
      <section className="training-setting"><h3>{t.count}</h3>
        <p>{en ? `Allow about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` : `預估約 ${minutes} 分鐘。`}</p>
        <div className="segments" role="radiogroup" aria-label={t.count}>{[10, 20, 30].map(n =>
          <label key={n}><input type="radio" name="totalQuestions" id={'count-' + n} value={n}
            checked={n === settings.totalQuestions} onChange={() => update({ totalQuestions: n })} />{n}{en ? '' : ' 題'}</label>)}</div>
      </section>
      <button className="reset" type="button" onClick={() => onChange(defaultSettings)}>{t.reset}</button>
    </div>
    <aside className="setting-preview"><section className="training-setting"><h3>{t.preview}</h3>
        <p className="preview-parameters">{choices(settings.choiceCount)} · {t[settings.mode]}</p>
      <LineBoard mode={settings.mode} trial={PreviewTrial(settings)} preview /></section>
      <section className="training-setting"><h3>{t.instructions}</h3><ol>{t.tips.map(tip => <li key={tip}>{tip}</li>)}</ol></section>
    </aside>
  </div>;
}
