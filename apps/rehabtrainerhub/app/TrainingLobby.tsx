'use client';

import { ClearGuestHistory } from './ClearGuestHistory';
import { GameModuleCard } from './GameModuleCard';
import { ActivitySourceDialog } from './ActivitySourceDialog';
import { flushSync } from 'react-dom';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StartHubTour } from './tour/hubTour';
import { GameOverlay } from './train/GameOverlay';
import { AssignedPracticePlan } from './AssignedPracticePlan';
import { BuildHubGameCatalog, type HubGame } from './gameCatalog';
import {
  BuildTrainingModuleHref,
  GetTrainerCategoryTheme,
  categorySubcategories,
  trainerCategoryTags,
  trainingCatalog,
  trainingPurposes,
  trainingThemes,
  type TrainerCategoryId,
  type TrainingCatalogModule,
  type TrainingPurposeId,
} from '@rehab-trainer/hub-modules/catalog';
import { useBottomSheet } from '@rehab-trainer/ui/hooks/useBottomSheet';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import {
  FetchPublishedGames,
  type PublishedGame,
} from './publishedGames';
import { BuildTrainingThemeStyle } from './trainingThemeStyle';
import { BuildLobbyFilterChips, BuildLobbyPageNumbers, FilterLobbyGames, PaginateLobbyGames, type LobbyFilterChip } from './lobbyResults.js';
import { AnimateVisibleGameCards, CancelHubGameTransition, TransitionGameSurface } from './hubMotion';
import similarityScores from '../recommendation/generated/lobbySimilarity.json';
import { OrderLobbyGames } from './lobbyRecommendations.js';
import { useLobbyActivityHistory } from './useLobbyActivityHistory';
import { useNewDay } from './useNewDay';
import { useHubAuth } from './HubNavigation';
import { SignInPromptDialog } from './SignInPromptDialog';
import { signInPrompt } from './signInPrompt.js';

const prefetchedTrainingUrls = new Set<string>();

function PreloadTrainingModule(module: TrainingCatalogModule) {
  const href = BuildTrainingModuleHref(module);
  if (prefetchedTrainingUrls.has(href)) return;
  prefetchedTrainingUrls.add(href);

  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.as = 'document';
  link.href = href;
  document.head.append(link);
}

export function TrainingLobby() {
  const [query, setQuery] = useState('');
  const [selectedPurposes, setSelectedPurposes] = useState<TrainingPurposeId[]>([]);
  const [deviceFreeOnly, setDeviceFreeOnly] = useState(false);
  const filterCount = selectedPurposes.length + Number(deviceFreeOnly);
  const [sourceGame, setSourceGame] = useState<HubGame | null>(null);
  const closeSource = useCallback(() => setSourceGame(null), []);
  const [page, setPage] = useState(1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultTitleRef = useRef<HTMLHeadingElement>(null);
  const activeFiltersRef = useRef<HTMLDivElement>(null);
  const pendingFilterFocus = useRef<number | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const dismissFilters = useCallback(() => setIsMobileFilterOpen(false), []);
  const { dialogRef, isMobile, isExpanded, toggleDetent } = useBottomSheet(isMobileFilterOpen, dismissFilters, { startExpanded: true });
  useEffect(() => {
    const panel = dialogRef.current;
    if (isMobile || !panel) return;
    const fitPanel = () => {
      const top = Math.ceil(panel.getBoundingClientRect().top);
      panel.style.setProperty('--filter-panel-top', top + 'px');
    };
    fitPanel();
    const observer = new ResizeObserver(fitPanel);
    observer.observe(document.body);
    window.addEventListener('scroll', fitPanel, { passive: true });
    window.addEventListener('resize', fitPanel);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', fitPanel);
      window.removeEventListener('resize', fitPanel);
      panel.style.removeProperty('--filter-panel-top');
    };
  }, [dialogRef, isMobile]);
  const [activeGame, setActiveGame] = useState<HubGame | null>(null);
  const [publishedGames, setPublishedGames] = useState<PublishedGame[]>([]);
  const [publishedGamesStatus, setPublishedGamesStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const catalogNoticeRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const previousGameIds = useRef<ReadonlySet<string>>(new Set());
  const launchButtonRef = useRef<HTMLButtonElement | null>(null);
  const handleCloseOverlay = useCallback(() => {
    TransitionGameSurface(document.querySelector('.hub-game-transition-surface'), () => {
      flushSync(() => setActiveGame(null));
      const trigger = launchButtonRef.current;
      if (trigger?.isConnected) {
        trigger.focus({ preventScroll: true });
        return trigger.closest('article') ?? trigger;
      }
      resultTitleRef.current?.focus({ preventScroll: true });
      return null;
    });
  }, []);
  const LaunchGame = (game: HubGame, trigger: HTMLButtonElement) => {
    const card = trigger.closest<HTMLElement>('article') ?? trigger;
    launchButtonRef.current = trigger;
    TransitionGameSurface(card, () => {
      flushSync(() => setActiveGame(game));
      return document.querySelector('.hub-game-transition-surface');
    });
  };
  const { language, locale, t } = useHubLanguage();
  const copy = GetHubUiCopy(language).lobby;
  const games = useMemo(() => BuildHubGameCatalog(trainingCatalog, publishedGames, locale), [publishedGames, locale]);
  const knownIds = useMemo(() => new Set(games.map(game => game.id)), [games]);
  const { isGuest, playCounts } = useLobbyActivityHistory(knownIds);
  const hasHistory = playCounts.length > 0;
  const { sessionState, openAccount } = useHubAuth();
  const [isSignInPromptOpen, setIsSignInPromptOpen] = useState(false);
  const closeSignInPrompt = useCallback(() => setIsSignInPromptOpen(false), []);
  const focusResults = useCallback(() => resultTitleRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // A failed session check can hide a member, who must not be asked to sign up.
    if (activeGame || !isGuest || sessionState !== 'known') return;
    // The game window finishes closing first.
    const timer = window.setTimeout(() => { if (signInPrompt.Take()) setIsSignInPromptOpen(true); }, 500);
    return () => window.clearTimeout(timer);
  }, [activeGame, isGuest, sessionState]);
  const [, setDayChanges] = useState(0);
  useNewDay(hasHistory ? new Intl.DateTimeFormat('sv-SE').format(new Date()) : undefined, undefined,
    () => setDayChanges(value => value + 1));
  const lastPlayedAt = useMemo(() => new Map(playCounts.map(item => [item.gameId, item.lastPlayedAt])), [playCounts]);
  const { games: orderedGames } = useMemo(
    () => OrderLobbyGames(games, playCounts, similarityScores),
    [games, playCounts],
  );
  const matches = useMemo(() => FilterLobbyGames(orderedGames, query, locale), [orderedGames, query, locale]);
  const deviceFreeGames = useMemo(() => matches.filter(game => (
    game.requirement === 'none' || game.requirement === 'camera-optional'
  )), [matches]);
  const deviceDisabled = deviceFreeGames.length === 0 && !deviceFreeOnly;
  const searchGames = deviceFreeOnly ? deviceFreeGames : matches;

  const purposeCounts = useMemo(() => new Map(
    trainingPurposes.map((purpose) => [
      purpose.id,
      searchGames.filter((game) => game.purpose === purpose.id).length,
    ]),
  ), [searchGames]);

  const listedSubcategories = useMemo(() => {
    const purposes = new Set(games.map(game => game.purpose));
    const listed = { ...categorySubcategories };
    for (const { id } of trainerCategoryTags) listed[id] = listed[id].filter(subId => purposes.has(subId));
    return listed;
  }, [games]);

  const categoryCounts = useMemo(() => new Map(
    trainerCategoryTags.map((category) => {
      const subs = categorySubcategories[category.id] ?? [];
      const count = subs.reduce((sum, subId) => sum + (purposeCounts.get(subId) ?? 0), 0);
      return [category.id, count];
    }),
  ), [purposeCounts]);

  const toggleCategory = (categoryId: TrainerCategoryId) => {
    const subs = (categorySubcategories[categoryId] ?? [])
      .filter(subId => (purposeCounts.get(subId) ?? 0) > 0 || selectedPurposes.includes(subId));
    const allSelected = subs.length > 0 && subs.every((subId) => selectedPurposes.includes(subId));
    if (allSelected) {
      setSelectedPurposes((current) => current.filter((id) => !subs.includes(id)));
    } else {
      setSelectedPurposes((current) => [...new Set([...current, ...subs])]);
    }
  };

  const visibleGames = useMemo(() => searchGames.filter((game) => (
    selectedPurposes.length === 0 || (game.purpose !== null && selectedPurposes.includes(game.purpose))
  )), [searchGames, selectedPurposes]);

  const activeFilters = useMemo(() => [
    ...BuildLobbyFilterChips(selectedPurposes, query, listedSubcategories),
    ...(deviceFreeOnly ? [{ key: 'device', kind: 'device' as const }] : []),
  ], [selectedPurposes, query, deviceFreeOnly, listedSubcategories]);
  const pagination = PaginateLobbyGames(visibleGames, page);
  const pageNumbers = BuildLobbyPageNumbers(pagination.page, pagination.totalPages);
  const visibleGameKey = pagination.items.map(game => game.id).join('|');

  useEffect(() => {
    const stop = AnimateVisibleGameCards(gridRef.current, previousGameIds.current);
    previousGameIds.current = new Set(pagination.items.map(game => game.id));
    return stop;
  }, [visibleGameKey]);

  useEffect(() => CancelHubGameTransition, []);

  useEffect(() => {
    setPage(1);
  }, [query, selectedPurposes]);

  useEffect(() => { setPage(1); }, [deviceFreeOnly]);

  useEffect(() => {
    setPage((current) => Math.min(current, pagination.totalPages));
  }, [pagination.totalPages]);

  useEffect(() => {
    const index = pendingFilterFocus.current;
    if (index === null) return;
    pendingFilterFocus.current = null;
    const buttons = activeFiltersRef.current?.querySelectorAll<HTMLButtonElement>('button');
    (buttons?.[index] ?? resultTitleRef.current)?.focus();
  }, [activeFilters]);

  useEffect(() => {
    const controller = new AbortController();
    setPublishedGamesStatus('loading');
    void FetchPublishedGames(controller.signal)
      .then((games) => {
        if (controller.signal.aborted) return;
        setPublishedGames(games);
        setPublishedGamesStatus('ready');
        if (catalogRefresh > 0) resultTitleRef.current?.focus({ preventScroll: true });
      })
      .catch(() => {
        if (!controller.signal.aborted) setPublishedGamesStatus('error');
      });
    return () => controller.abort();
  }, [catalogRefresh]);

  useEffect(() => {
    const origins = new Set(trainingCatalog.map((module) => (
      new URL(BuildTrainingModuleHref(module), window.location.origin).origin
    )));
    const links = [...origins].flatMap((origin) => {
      const preconnect = document.createElement('link');
      preconnect.rel = 'preconnect';
      preconnect.href = origin;
      preconnect.crossOrigin = 'anonymous';
      const dnsPrefetch = document.createElement('link');
      dnsPrefetch.rel = 'dns-prefetch';
      dnsPrefetch.href = origin;
      document.head.append(preconnect, dnsPrefetch);
      return [preconnect, dnsPrefetch];
    });

    return () => links.forEach((link) => link.remove());
  }, []);

  useEffect(() => {
    const origins = new Set(publishedGames.map((game) => new URL(game.release.launchUrl).origin));
    const links = [...origins].map((origin) => {
      const preconnect = document.createElement('link');
      preconnect.rel = 'preconnect';
      preconnect.href = origin;
      preconnect.crossOrigin = 'anonymous';
      document.head.append(preconnect);
      return preconnect;
    });
    return () => links.forEach((link) => link.remove());
  }, [publishedGames]);

  const togglePurpose = (purposeId: TrainingPurposeId) => {
    setSelectedPurposes((current) => (
      current.includes(purposeId)
        ? current.filter((id) => id !== purposeId)
        : [...current, purposeId]
    ));
  };

  const clearFilters = () => {
    if (activeFiltersRef.current?.contains(document.activeElement)) pendingFilterFocus.current = 0;
    setQuery('');
    setSelectedPurposes([]);
    setDeviceFreeOnly(false);
  };

  const removeFilter = (chip: LobbyFilterChip, index: number) => {
    pendingFilterFocus.current = index;
    if (chip.kind === 'search') setQuery('');
    else if (chip.kind === 'device') setDeviceFreeOnly(false);
    else setSelectedPurposes((current) => current.filter((id) => !chip.purposeIds.includes(id)));
  };

  const changePage = (nextPage: number) => {
    setPage(nextPage);
    resultTitleRef.current?.focus({ preventScroll: true });
    resultTitleRef.current?.scrollIntoView({ block: 'start' });
  };

  const totalVisibleCount = visibleGames.length;

  return (
    <>
    {activeGame && (
      <GameOverlay game={activeGame} onClose={handleCloseOverlay} />
    )}
    <main className="lobby-page" id="main-content">
      <section className="lobby-heading" aria-labelledby="lobby-title">
        <div className="lobby-welcome">
          <div className="lobby-title-row">
            <h1 id="lobby-title"><span className="sr-only">{copy.kicker} </span>{copy.title}</h1>
            <button
              type="button"
              id="hub-guide-button"
              className="lobby-guide-link"
              onClick={() => StartHubTour(language, { force: true })}
            >
              {copy.guideButton}
            </button>
          </div>
          <p className="lobby-description">{copy.description}</p>
        </div>

        <div className="lobby-search-row">
          <div className="module-search">
            <label htmlFor="module-search-input" className="sr-only">{copy.searchLabel}</label>
            <span className="material-symbols-outlined" aria-hidden="true">search</span>
            <input
              id="module-search-input"
              onChange={(event) => setQuery(event.target.value)}
              placeholder={copy.searchPlaceholder}
              ref={searchInputRef}
              type="search"
              value={query}
            />
            {query && (
              <button
                aria-label={copy.clearSearch}
                className="module-search-clear"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                type="button"
              >
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            )}
          </div>
          <p className="lobby-start-note">{copy.intro}</p>
        </div>
      </section>
      <AssignedPracticePlan />
      <div className="lobby-layout">
        <dialog
          aria-labelledby="filter-title"
          className="filter-panel"
          data-bottom-sheet
          id="filter-panel"
          open
          ref={dialogRef}
          role={isMobile ? 'dialog' : 'complementary'}
        >
          <button
            aria-expanded={isExpanded}
            aria-label={copy.resizeFilters}
            className="filter-sheet-handle"
            data-bottom-sheet-grabber
            onClick={toggleDetent}
            type="button"
          />

          <div className="filter-header" data-bottom-sheet-drag-region>
            <h2 id="filter-title">{copy.filters}</h2>
            <div className="filter-header-actions">
              {(filterCount > 0 || query) && (
                <button onClick={clearFilters} type="button">{copy.clear}</button>
              )}
              <button
                aria-label={copy.closeFilters}
                className="filter-sheet-close"
                onClick={() => setIsMobileFilterOpen(false)}
                type="button"
              >
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </div>
          </div>

          <div className="filter-category-groups" data-bottom-sheet-content>
            <fieldset className="filter-category-group" data-device-filter>
              <legend className="filter-category-legend">{copy.deviceLegend}</legend>
              <label className="filter-option">
                <input
                  checked={deviceFreeOnly}
                  disabled={deviceDisabled}
                  onChange={() => setDeviceFreeOnly(current => !current)}
                  type="checkbox"
                />
                <span>{copy.deviceFree}</span>
                <small>{deviceDisabled ? copy.noneYet : deviceFreeGames.length}</small>
              </label>
            </fieldset>
            {trainerCategoryTags.map((category) => {
              const subs = listedSubcategories[category.id] ?? [];
              const availableSubs = subs.filter(subId => (purposeCounts.get(subId) ?? 0) > 0 || selectedPurposes.includes(subId));
              const isCategoryChecked = availableSubs.length > 0 && availableSubs.every((subId) => selectedPurposes.includes(subId));
              const isCategoryIndeterminate = !isCategoryChecked && subs.some((subId) => selectedPurposes.includes(subId));
              const categoryTotalCount = categoryCounts.get(category.id) ?? 0;
              const isCategoryDisabled = categoryTotalCount === 0 && !subs.some(subId => selectedPurposes.includes(subId));
              const categoryTheme = GetTrainerCategoryTheme(category.id);
              const categoryLabel = language === 'en' ? category.label.en : category.label['zh-TW'];

              return (
                <fieldset
                  className="filter-category-group"
                  data-category={category.id}
                  key={category.id}
                  style={BuildTrainingThemeStyle(categoryTheme)}
                >
                  <legend className="filter-category-legend">
                    <label className="filter-category-header">
                      <input
                        checked={isCategoryChecked}
                        disabled={isCategoryDisabled}
                        onChange={() => toggleCategory(category.id)}
                        ref={(el) => {
                          if (el) el.indeterminate = isCategoryIndeterminate;
                        }}
                        type="checkbox"
                      />
                      <span className="filter-category-name">{categoryLabel}</span>
                      <small>{isCategoryDisabled ? copy.noneYet : categoryTotalCount}</small>
                    </label>
                  </legend>

                  {subs.length > 1 && <div className="filter-subcategory-list">
                    {subs.map((subId) => {
                      const theme = trainingThemes[subId];
                      const subLabel = language === 'en' ? theme.label.en : theme.label['zh-TW'];
                      const subCount = purposeCounts.get(subId) ?? 0;
                      const isSelected = selectedPurposes.includes(subId);
                      const isDisabled = subCount === 0 && !isSelected;
                      return (
                        <label
                          className="filter-option filter-subcategory-option"
                          key={subId}
                          style={BuildTrainingThemeStyle(theme)}
                        >
                          <input
                            checked={isSelected}
                            disabled={isDisabled}
                            onChange={() => togglePurpose(subId)}
                            type="checkbox"
                          />
                          <span>{subLabel}</span>
                          <small>{isDisabled ? copy.noneYet : subCount}</small>
                        </label>
                      );
                    })}
                  </div>}
                </fieldset>
              );
            })}
          </div>

          <div className="filter-sheet-footer" data-bottom-sheet-footer>
            <button
              className="filter-sheet-apply-btn"
              onClick={() => setIsMobileFilterOpen(false)}
              type="button"
            >
              {copy.viewResults.replace('{count}', String(totalVisibleCount))}
            </button>
          </div>
        </dialog>

        <section className="module-results" aria-labelledby="result-title">
          <div className="result-header">
            <h2 id="result-title" ref={resultTitleRef} tabIndex={-1}>{copy.allModules}</h2>
            <p aria-live="polite">
              {(visibleGames.length > 0 || publishedGamesStatus === 'ready') && t('lobby.moduleCount', { count: visibleGames.length })}
              {visibleGames.length > 0 && t('lobby.moduleRange', { start: pagination.start, end: pagination.end })}
            </p>
            <div className="mobile-filter-bar">
              <button
                aria-controls="filter-panel"
                aria-expanded={isMobileFilterOpen}
                className="filter-mobile-trigger"
                onClick={() => setIsMobileFilterOpen(true)}
                type="button"
              >
                <span className="material-symbols-outlined" aria-hidden="true">tune</span>
                <span>{copy.filters}</span>
                {filterCount > 0 && (
                  <span className="filter-active-badge">{filterCount}</span>
                )}
              </button>
            </div>
          </div>

          {isGuest ? <ClearGuestHistory hasHistory={hasHistory} note={copy.orderGuest} />
            : hasHistory && <p className="lobby-history-note">{copy.orderAccount}</p>}

          {activeFilters.length > 0 && (
            <div className="lobby-active-filters" ref={activeFiltersRef} role="group" aria-label={copy.activeFilters}>
              {activeFilters.map((chip, index) => {
                const theme = chip.kind === 'category' ? GetTrainerCategoryTheme(chip.id)
                  : chip.kind === 'purpose' ? trainingThemes[chip.id] : null;
                const label = chip.kind === 'search' ? t('lobby.searchFilter', { query: chip.query })
                  : chip.kind === 'device' ? copy.deviceFree
                  : chip.kind === 'category' ? trainerCategoryTags.find((category) => category.id === chip.id)!.label[locale]
                    : trainingThemes[chip.id].label[locale];
                return (
                  <button
                    aria-label={t('lobby.removeFilter', { filter: label })}
                    className="lobby-filter-chip"
                    key={chip.key}
                    onClick={() => removeFilter(chip, index)}
                    style={theme ? BuildTrainingThemeStyle(theme) : undefined}
                    type="button"
                  >
                    <span>{label}</span>
                    <span className="material-symbols-outlined" aria-hidden="true">close</span>
                  </button>
                );
              })}
              <button className="lobby-clear-filters" onClick={clearFilters} type="button">{copy.clearAllFilters}</button>
            </div>
          )}

          <div className="module-grid" ref={gridRef}>
            {pagination.items.map((game, index) => {
              const preload = () => {
                if (game.launch.contract === 'catalog-v1') PreloadTrainingModule(game.launch.module);
              };
              return (
                <GameModuleCard
                  aria-label={copy.start + ': ' + game.title}
                  game={game}
                  key={game.id}
                  language={language}
                  lastPlayedAt={lastPlayedAt.get(game.id)}
                  isGuest={isGuest}
                  loadFirst={index === 0}
                  onShowSource={setSourceGame}
                  onPointerEnter={preload}
                >
                  <button
                    aria-label={copy.start + ': ' + game.title}
                    onClick={event => LaunchGame(game, event.currentTarget)}
                    onFocus={preload}
                    onPointerDown={preload}
                    type="button"
                  >
                    {copy.start}
                    <span className="material-symbols-outlined" aria-hidden="true">play_arrow</span>
                  </button>
                </GameModuleCard>
              );
            })}
          </div>

          {publishedGamesStatus !== 'ready' && (
            <div className="catalog-load-notice" data-state={publishedGamesStatus} ref={catalogNoticeRef} role="status" tabIndex={-1}>
              {publishedGamesStatus === 'loading' ? <p>{copy.catalogLoading}</p> : <>
                <span className="material-symbols-outlined" aria-hidden="true">warning</span>
                <p>{copy.catalogUnavailable}</p>
                <button onClick={() => {
                  catalogNoticeRef.current?.focus();
                  setPublishedGamesStatus('loading');
                  setCatalogRefresh(value => value + 1);
                }} type="button">
                  <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
                  {copy.catalogRetry}
                </button>
              </>}
            </div>
          )}

          {pagination.totalPages > 1 && (
            <nav className="lobby-pagination" aria-label={copy.paginationLabel}>
              <button disabled={pagination.page === 1} onClick={() => changePage(pagination.page - 1)} type="button">
                {copy.previousPage}
              </button>
              <div className="lobby-page-numbers">
                {pageNumbers.map((number, index) => number === 'ellipsis' ? (
                  <span aria-hidden="true" key={`gap-${index}`}>...</span>
                ) : (
                  <button
                    aria-current={number === pagination.page ? 'page' : undefined}
                    aria-label={t('lobby.pageNumber', { page: number })}
                    key={number}
                    onClick={() => changePage(number)}
                    type="button"
                  >
                    {number}
                  </button>
                ))}
              </div>
              <button disabled={pagination.page === pagination.totalPages} onClick={() => changePage(pagination.page + 1)} type="button">
                {copy.nextPage}
              </button>
            </nav>
          )}

          {visibleGames.length === 0 && publishedGamesStatus === 'ready' && (
            <div className="empty-results">
              <span className="material-symbols-outlined" aria-hidden="true">search_off</span>
              <h3>{copy.noResultsTitle}</h3>
            </div>
          )}
        </section>
      </div>

      <section className="lobby-guide" id="lobby-guide" aria-labelledby="lobby-guide-title">
        <header>
          <h2 id="lobby-guide-title">{copy.guide.title}</h2>
          <p>{copy.guide.definition}</p>
        </header>
        <div className="lobby-guide-details">
          {(['choose', 'prepare', 'limits', 'records', 'privacy', 'review'] as const).map(topic => (
            <details key={topic}>
              <summary><h3>{copy.guide[`${topic}Title`]}</h3></summary>
              <p>{copy.guide[`${topic}Body`]}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
    <ActivitySourceDialog game={sourceGame} onClose={closeSource} />
    <SignInPromptDialog open={isSignInPromptOpen && isGuest} onClose={closeSignInPrompt} onFocusLost={focusResults}
      onSignIn={openAccount} />
    </>
  );
}
