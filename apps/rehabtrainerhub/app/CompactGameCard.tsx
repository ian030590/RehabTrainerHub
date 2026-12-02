import type { ReactNode } from 'react';
import type { TrainingVisualTheme } from '@rehab-trainer/hub-modules/catalog';
import { BuildTrainingThemeStyle } from './trainingThemeStyle';

export function CompactGameCard({ title, imageSrc, theme, children }: {
  title: string;
  imageSrc?: string;
  theme: TrainingVisualTheme;
  children: ReactNode;
}) {
  return (
    <article className="compact-game-card" style={BuildTrainingThemeStyle(theme)}>
      <span className="compact-game-preview" aria-hidden="true">
        {imageSrc && <img key={imageSrc} alt="" src={imageSrc} width={96} height={48} loading="lazy"
          onError={event => { event.currentTarget.hidden = true; }} />}
      </span>
      <h3>{title}</h3>
      <div className="module-card-footer">{children}</div>
    </article>
  );
}
