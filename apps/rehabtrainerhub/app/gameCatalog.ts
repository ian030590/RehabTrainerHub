import {
  BuildTrainingGameInstallHref,
  GetPublishedGameCategoryLabel, GetPublishedGameSubcategoryLabel,
  GetTrainingModuleCategoryLabel, GetTrainingModuleCopy, GetTrainingModuleSubcategoryLabel,
  GetTrainingModuleTheme, GetTrainingThemeId,
  type TrainingCatalogModule, type TrainingPurposeId, type TrainingVisualTheme,
} from '@rehab-trainer/hub-modules/catalog';
import { MergeHubGames } from './hubGames.js';
import { hubLocalName, hubName } from './hubBrand';
import officialGameReleases from '@rehab-trainer/ui/officialGameReleases.json';
import previewReleases from './previewReleases.json';
import type { PublishedGame } from './publishedGames';
import type { HubLocale } from './i18n/types';

export interface HubGame {
  id: string;
  title: string;
  summary: string;
  author: string;
  version?: string;
  offline?: true;
  requirement: TrainingCatalogModule['mediaPermission'] | 'camera-and-microphone' | 'microphone';
  purpose: TrainingPurposeId | null;
  categoryLabel: string;
  subcategoryLabel: string;
  theme: TrainingVisualTheme;
  imageSrc?: string;
  installUrl: string;
  launch: { contract: 'catalog-v1'; module: TrainingCatalogModule } | { contract: 'official-r2'; module: Pick<TrainingCatalogModule, 'runtimeId' | 'copy'> } | { contract: 'package-v1'; game: PublishedGame };
}

export function BuildHubGameCatalog(modules: readonly TrainingCatalogModule[], releases: readonly PublishedGame[], locale: HubLocale): HubGame[] {
  const currents = new Map(releases.filter(game => game.release.presentation === 'game').map(game => [game.slug, game]));
  const seededIds = new Set(modules.map(module => module.runtimeId));
  const frozenModules = modules.filter(module => Object.hasOwn(officialGameReleases, module.runtimeId));
  const catalogGames: HubGame[] = frozenModules.map(module => {
    const approved = currents.get(module.runtimeId);
    const purpose = GetTrainingThemeId(approved?.category);
    const launchModule = approved && purpose && approved.copy ? {
      ...module, trainer: approved.trainer, category: approved.trainer, purpose, subcategory: purpose, copy: approved.copy,
    } : module;
    const copy = GetTrainingModuleCopy(launchModule, locale);
    // The release carries the same picture as this build, so a second download adds nothing.
    const samePreview = approved !== undefined
      && (previewReleases as Record<string, string>)[module.runtimeId] === approved.release.contentSha256;
    return {
      id: module.runtimeId, title: copy.title, summary: copy.description,
      author: approved?.developerName ?? (locale === 'en' ? hubName : hubLocalName),
      version: approved?.release.version, purpose: launchModule.purpose,
      offline: approved?.offline,
      requirement: launchModule.mediaPermission,
      categoryLabel: GetTrainingModuleCategoryLabel(launchModule, locale),
      subcategoryLabel: GetTrainingModuleSubcategoryLabel(launchModule, locale),
      theme: GetTrainingModuleTheme(launchModule),
      imageSrc: samePreview ? module.imagePath : approved?.previewUrl ?? module.imagePath,
      installUrl: approved?.release.installUrl ?? BuildTrainingGameInstallHref(module),
      launch: { contract: 'catalog-v1', module: launchModule },
    };
  });
  function PublishedEntry(game: PublishedGame): HubGame {
    const copy = game.release.presentation === 'game' ? game.copy : undefined;
    return {
      id: game.slug, title: copy?.[locale].title ?? game.title, summary: copy?.[locale].description ?? game.summary, author: game.developerName,
      version: game.release.version, purpose: GetTrainingThemeId(game.category),
      offline: game.offline,
      requirement: GetPackageRequirement(game.release.capabilities),
      categoryLabel: GetPublishedGameCategoryLabel(game.category, locale),
      subcategoryLabel: GetPublishedGameSubcategoryLabel(game.category, locale),
      theme: GetTrainingModuleTheme(game.category), installUrl: game.release.installUrl,
      imageSrc: copy ? game.previewUrl : undefined,
      launch: copy ? { contract: 'official-r2', module: { runtimeId: game.slug, copy } } : { contract: 'package-v1', game },
    };
  }
  const available = releases.filter(game => game.release.presentation === 'game'
    || (!seededIds.has(game.slug) && !currents.has(game.slug)));
  return MergeHubGames(catalogGames, available.map(PublishedEntry));
}

export function GetPackageRequirement(capabilities: readonly string[]): HubGame['requirement'] {
  const camera = ['hand-tracking', 'eye-tracking', 'pose-tracking', 'tongue-tracking', 'head-tracking']
    .some(capability => capabilities.includes(capability));
  const microphone = capabilities.includes('microphone-level');
  return camera ? (microphone ? 'camera-and-microphone' : 'camera') : (microphone ? 'microphone' : 'none');
}
