import Image from 'next/image';
import type { ComponentPropsWithoutRef } from 'react';
import type { TrainingVisualTheme } from '@rehab-trainer/hub-modules/catalog';
import { CardImagePlaceholder } from '@rehab-trainer/ui/components/CardImagePlaceholder';
import type { HubGame } from './gameCatalog';
import { GetHubUiCopy } from './i18n';
import { BuildTrainingThemeStyle } from './trainingThemeStyle';

function TrainingThemeIcon({
  decorative = false,
  label,
  theme,
}: {
  decorative?: boolean;
  label: string;
  theme: TrainingVisualTheme;
}) {
  if (theme.icon.type === 'svg') {
    return (
      <Image
        className="module-card-theme-image"
        src={theme.icon.value}
        alt={decorative ? '' : (theme.icon.alt ?? label)}
        width={52}
        height={36}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="material-symbols-outlined module-card-theme-icon"
    >
      {theme.icon.value}
    </span>
  );
}

function TrainingThemeBadge({
  language,
  theme,
}: {
  language: 'en' | 'zh';
  theme: TrainingVisualTheme;
}) {
  if (!theme.badge) return null;
  return (
    <span className="module-theme-badge">
      {language === 'en' ? theme.badge.text.en : theme.badge.text['zh-TW']}
    </span>
  );
}

export function GameModuleCard({ game, language, children, ...articleProps }: ComponentPropsWithoutRef<'article'> & {
  game: HubGame;
  language: 'en' | 'zh';
}) {
  const copy = GetHubUiCopy(language).lobby;
  const platformCopy = language === 'en'
    ? {
        author: 'Author',
        install: 'Install game',
        requiresInternet: 'Requires internet',
        summaryFallback: 'A home-practice activity.',
        version: 'Version',
      }
    : {
        author: '作者',
        install: '安裝遊戲',
        requiresInternet: '需要網路',
        summaryFallback: '居家練習活動。',
        version: '版本',
      };
  return (
    <article
      {...articleProps}
      className="module-card official-game-card"
      style={BuildTrainingThemeStyle(game.theme)}
    >
      <div className="module-card-visual">
        {game.imageSrc ? (
          <CardImagePlaceholder
            alt={game.title + (language === 'en' ? ' activity screen' : ' 活動畫面')}
            height={360} loading="lazy" src={game.imageSrc} width={640}
          />
        ) : (
          <div className="community-game-visual" aria-hidden="true">
            <TrainingThemeIcon decorative label={game.subcategoryLabel} theme={game.theme} />
          </div>
        )}
      </div>
      <div className="module-card-content">
        <div className="module-card-meta">
          <div className="module-card-labels">
            {game.categoryLabel && <span className="module-category-tag">{game.categoryLabel}</span>}
            <span className="module-subcategory-tag">{game.subcategoryLabel}</span>
          </div>
          <TrainingThemeBadge language={language} theme={game.theme} />
        </div>
        <h3>{game.title}</h3>
        <p>{game.summary || platformCopy.summaryFallback}</p>
        {game.launch.contract === 'package-v1' && <dl className="community-game-details">
          <div><dt>{platformCopy.author}</dt><dd>{game.author}</dd></div>
          {game.version && <div><dt>{platformCopy.version}</dt><dd>{game.version}</dd></div>}
        </dl>}
        {game.requirement !== 'none' && <p className="module-card-requirement">
          {game.requirement.includes('camera') && (
            <span aria-hidden="true" className="material-symbols-outlined module-card-requirement-icon">videocam</span>
          )}
          {game.requirement.includes('microphone') && (
            <span aria-hidden="true" className="material-symbols-outlined module-card-requirement-icon">mic</span>
          )}
          {copy.requirements[game.requirement]}
        </p>}
        {game.offline !== true && (
          <span className="module-network-requirement">
            <span aria-hidden="true" className="material-symbols-outlined module-network-requirement-icon">wifi</span>
            {platformCopy.requiresInternet}
          </span>
        )}
        <div className="module-card-footer official-game-actions">
          {children}
          <a aria-label={platformCopy.install + ': ' + game.title} href={game.installUrl} rel="noopener noreferrer" target="_blank">
            <span className="lobby-link-label">{platformCopy.install}</span>
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
          </a>
        </div>
      </div>
    </article>
  );
}
