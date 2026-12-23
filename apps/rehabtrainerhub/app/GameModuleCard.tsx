import Image from 'next/image';
import type { ComponentPropsWithoutRef } from 'react';
import type { TrainingVisualTheme } from '@rehab-trainer/hub-modules/catalog';
import { CardImagePlaceholder } from '@rehab-trainer/ui/components/CardImagePlaceholder';
import type { HubGame } from './gameCatalog';
import { GetActivitySummary } from './activitySources';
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

export function GameModuleCard({ game, language, children, onShowSource, lastPlayedAt, isGuest, loadFirst, ...articleProps }: ComponentPropsWithoutRef<'article'> & {
  game: HubGame;
  language: 'en' | 'zh';
  loadFirst?: boolean;
  onShowSource?: (game: HubGame) => void;
  lastPlayedAt?: string;
  isGuest?: boolean;
}) {
  const { lobby: copy, activitySource: sourceCopy } = GetHubUiCopy(language);
  const locale = language === 'en' ? 'en' : 'zh-TW';
  const source = GetActivitySummary(game);
  const sourceLabel = source && sourceCopy.cardLabel
    .replace('{template}', source.template[locale].replace(/\s*[（(][^（）()]*[）)]$/, ''));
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
            fetchPriority={loadFirst ? 'high' : undefined}
            height={360} loading={loadFirst ? 'eager' : 'lazy'} src={game.imageSrc} width={640}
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
          {game.offline !== true && (
            <span className="module-network-requirement">
              <span aria-hidden="true" className="material-symbols-outlined module-network-requirement-icon">wifi</span>
              {platformCopy.requiresInternet}
            </span>
          )}
        </div>
        <h3>{game.title}</h3>
        <p>{game.summary || platformCopy.summaryFallback}</p>
        {lastPlayedAt && (
          <p className="module-card-last-played">
            {(isGuest ? copy.guestLastPlayed : copy.lastPlayed).replace('{date}', new Intl.DateTimeFormat(locale, {
              year: 'numeric', month: 'long', day: 'numeric',
            }).format(new Date(lastPlayedAt)))}
          </p>
        )}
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
        <div className="module-card-footer official-game-actions">
          {children}
          <a aria-label={platformCopy.install + ': ' + game.title} href={game.installUrl} rel="noopener noreferrer" target="_blank">
            <span className="lobby-link-label">{platformCopy.install}</span>
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
          </a>
        </div>
        {sourceLabel && onShowSource && (
          <button
            aria-haspopup="dialog"
            className="module-card-source"
            onClick={event => {
              event.currentTarget.focus({ preventScroll: true });
              onShowSource(game);
            }}
            type="button"
          >
            <span className="lobby-link-label">
              {sourceLabel}
              <span className="module-card-source-basis">{sourceCopy.cardBasis.replace('{basis}', sourceCopy.basisShort[source.basis])}</span>
            </span>
            <span className="sr-only">{sourceCopy.forActivity.replace('{title}', game.title)}</span>
          </button>
        )}
      </div>
    </article>
  );
}
