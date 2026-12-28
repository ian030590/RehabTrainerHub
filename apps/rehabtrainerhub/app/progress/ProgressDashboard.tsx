'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CreateIdentityGuard } from '@rehab-trainer/ui/auth/identityGuard';
import {
  authChangedEvent,
  FetchRehabProgress,
  GetAuthToken,
  type RehabAchievement,
  type RehabProgress,
} from '@rehab-trainer/ui/auth/authClient';
import {
  BuildHubTrainingHref,
  trainingCatalog,
} from '@rehab-trainer/hub-modules/catalog';
import { useHubAuth } from '../HubNavigation';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';
import { siteUrls } from '../siteUrls';
import { GameModuleCard } from '../GameModuleCard';
import { ActivitySourceDialog } from '../ActivitySourceDialog';
import { BuildHubGameCatalog, type HubGame } from '../gameCatalog';
import { FetchPublishedGames, type PublishedGame } from '../publishedGames';
import { TrophyIcon } from '../TrophyIcon';
import { ClearGuestHistory } from '../ClearGuestHistory';
import { useGuestHistory } from '../useGuestHistory';
import { useNewDay } from '../useNewDay';
import { BuildGuestProgress } from './guestProgress';
import { PracticeCalendarDialog } from './PracticeCalendarDialog';
import type { PracticeRecord } from './practiceRecord';
import { ShareRecordDialog } from './ShareRecordDialog';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';
type GazeFile = { recordId: string; uploadedAt: string; size: number };
type GazeFailure = { kind: 'list' | 'more' } | { kind: 'download'; recordId: string };

export function ProgressDashboard() {
  const { user, sessionState, openAccount } = useHubAuth();
  const guestHistory = useGuestHistory();
  const stateRef = useRef<HTMLDivElement>(null);
  const privateActionsRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    privateActionsRef.current = controller;
    return () => controller.abort();
  }, [user?.id]);
  const { language, locale, t } = useHubLanguage();
  const [progress, setProgress] = useState<RehabProgress | null>(null);
  const [progressOwnerId, setProgressOwnerId] = useState<string | null>(null);
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [refresh, setRefresh] = useState(0);
  const [publishedGames, setPublishedGames] = useState<PublishedGame[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const recentNoticeRef = useRef<HTMLDivElement>(null);
  const recentGridRef = useRef<HTMLDivElement>(null);
  const focusRecentGrid = useRef(false);
  const [gazeFiles, setGazeFiles] = useState<GazeFile[]>([]);
  const [gazeCursor, setGazeCursor] = useState<string | null>(null);
  const [gazeOwnerId, setGazeOwnerId] = useState<string | null>(null);
  const [gazeFailure, setGazeFailure] = useState<GazeFailure | null>(null);
  const [gazeArchived, setGazeArchived] = useState(false);
  const [gazeLoading, setGazeLoading] = useState(false);
  const [gazeBusy, setGazeBusy] = useState<string | null>(null);
  const [gazeRefresh, setGazeRefresh] = useState(0);
  const [sourceGame, setSourceGame] = useState<HubGame | null>(null);
  const closeSource = useCallback(() => setSourceGame(null), []);
  const [practiceDialog, setPracticeDialog] = useState<{ kind: 'share' | 'calendar'; ownerId: string | null } | null>(null);
  // A closed window reports it again a moment later, when the other one may already be open.
  const closeShare = useCallback(() => setPracticeDialog(current => current?.kind === 'share' ? null : current), []);
  const closeCalendar = useCallback(() => setPracticeDialog(current => current?.kind === 'calendar' ? null : current), []);
  const { practiceTools: tools, progress: copy } = GetHubUiCopy(language);

  useEffect(() => {
    let cancelled = false;

    if (!user) {
      setProgress(null);
      setProgressOwnerId(null);
      setStatus('idle');
      return;
    }

    const isCurrentIdentity = CreateIdentityGuard(GetAuthToken);
    setStatus('loading');
    void FetchRehabProgress(siteUrls.hub)
      .then((nextProgress) => {
        if (cancelled || !isCurrentIdentity()) return;
        setProgress(nextProgress);
        setProgressOwnerId(user.id);
        setStatus(nextProgress ? 'ready' : 'error');
      })
      .catch((error) => {
        if (cancelled || !isCurrentIdentity()) return;
        console.warn('Unable to load rehabilitation progress.', error);
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  useEffect(() => {
    if (gazeOwnerId !== user?.id) {
      setGazeFiles([]);
      setGazeCursor(null);
      setGazeOwnerId(null);
    }
    setGazeArchived(false); setGazeBusy(null); setGazeLoading(Boolean(user));
    setGazeFailure(null);
    if (!user) {
      return;
    }
    const controller = new AbortController();
    const isCurrentIdentity = CreateIdentityGuard(GetAuthToken, controller.signal);
    void fetch('/api/oculomotor-data', {
      headers: { Authorization: `Bearer ${GetAuthToken() ?? ''}` },
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error(`Gaze CSV list failed (${response.status}).`);
      return response.json() as Promise<{ records: GazeFile[]; cursor: string | null }>;
    }).then(({ records, cursor }) => {
      if (!isCurrentIdentity()) return;
      setGazeFiles(records);
      setGazeCursor(cursor);
      setGazeOwnerId(user.id);
      setGazeFailure(null);
    }).catch(() => { if (isCurrentIdentity()) setGazeFailure({ kind: 'list' }); })
      .finally(() => { if (isCurrentIdentity()) setGazeLoading(false); });
    return () => controller.abort();
  }, [user, gazeRefresh]);

  const downloadGazeCsv = async (recordId: string) => {
    const controller = privateActionsRef.current;
    if (!controller || controller.signal.aborted) return;
    const isCurrentIdentity = CreateIdentityGuard(GetAuthToken, controller.signal);
    if (!isCurrentIdentity()) return;
    setGazeBusy(recordId);
    try {
      const response = await fetch(`/api/oculomotor-data?recordId=${encodeURIComponent(recordId)}`, {
        headers: { Authorization: `Bearer ${GetAuthToken() ?? ''}` },
        signal: controller.signal,
      });
      if (!isCurrentIdentity()) return;
      if (response.status === 404) {
        setGazeFiles(current => current.filter(file => file.recordId !== recordId));
        setGazeArchived(true); setGazeFailure(null); setGazeBusy(null);
        return;
      }
      if (!response.ok) throw new Error(`Gaze CSV download failed (${response.status}).`);
      const blob = await response.blob();
      if (!isCurrentIdentity()) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `oculomotor-${recordId}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setGazeFailure(null);
    } catch {
      if (isCurrentIdentity()) setGazeFailure({ kind: 'download', recordId });
    }
    if (isCurrentIdentity()) setGazeBusy(null);
  };

  const loadMoreGazeFiles = async () => {
    if (!gazeCursor || gazeLoading) return;
    const controller = privateActionsRef.current;
    if (!controller || controller.signal.aborted) return;
    const isCurrentIdentity = CreateIdentityGuard(GetAuthToken, controller.signal);
    if (!isCurrentIdentity()) return;
    setGazeLoading(true);
    try {
      const response = await fetch(`/api/oculomotor-data?cursor=${encodeURIComponent(gazeCursor)}`, {
        headers: { Authorization: `Bearer ${GetAuthToken() ?? ''}` },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Gaze CSV list failed (${response.status}).`);
      const payload = await response.json() as { records: GazeFile[]; cursor: string | null };
      if (!isCurrentIdentity()) return;
      setGazeFiles((current) => [...current, ...payload.records]);
      setGazeCursor(payload.cursor);
      setGazeFailure(null);
    } catch {
      if (isCurrentIdentity()) setGazeFailure({ kind: 'more' });
    }
    if (isCurrentIdentity()) setGazeLoading(false);
  };

  const visibleProgress = progressOwnerId === user?.id ? progress : null;
  // A failed check, or a stored token without a user, is not the same as being a guest.
  const isSessionLost = !user && (sessionState === 'failed' || (sessionState === 'known' && Boolean(GetAuthToken())));
  const isGuest = !user && sessionState === 'known' && !isSessionLost && guestHistory.status !== 'loading';
  const guest = isGuest && guestHistory.status === 'ready' ? BuildGuestProgress(guestHistory.history) : null;
  const summary = guest?.summary ?? visibleProgress;
  const streak = guest?.streak ?? summary?.rehabilitationDays;
  const totalSessions = guest?.totalSessions ?? visibleProgress?.playCounts?.reduce((total, activity) => total + activity.count, 0);
  const practiceDays = guest?.practiceDays ?? visibleProgress?.totalRehabilitationDays;
  const weekDays = guest?.weekDays ?? visibleProgress?.weekRehabilitationDays;
  const hasFailed = isSessionLost || (Boolean(user) && status === 'error');
  const retry = () => {
    // The button goes away while loading, so focus moves to the line that reports the result.
    stateRef.current?.focus();
    if (isSessionLost) window.dispatchEvent(new Event(authChangedEvent));
    else setRefresh(value => value + 1);
  };
  const canAddCalendar = !hasFailed && Boolean(summary || isGuest);
  const record: PracticeRecord | null = !hasFailed && summary?.playCounts?.length && streak !== undefined && totalSessions !== undefined ? {
    scope: !guest ? 'account' : guest.isFull ? 'full-browser' : 'browser',
    startedOn: summary.startedOn, serverDate: summary.serverDate, timeZone: summary.timeZone,
    practiceDays: guest?.practiceDays ?? summary.totalRehabilitationDays, streak, sessions: totalSessions, playCounts: summary.playCounts,
  } : null;
  const ownerId = user?.id ?? null;
  const openPracticeDialog = practiceDialog?.ownerId === ownerId && (practiceDialog.kind === 'share' ? record : canAddCalendar)
    ? practiceDialog.kind : null;
  useEffect(() => {
    // A window that lost its record or its account stays closed when they come back.
    if (practiceDialog && !openPracticeDialog) setPracticeDialog(null);
  }, [practiceDialog, openPracticeDialog]);
  const focusState = useCallback(() => stateRef.current?.focus(), []);
  const achievements: RehabAchievement[] = visibleProgress?.achievements ?? [];
  const visibleGazeFiles = gazeOwnerId === user?.id ? gazeFiles : [];
  const visibleGazeCursor = gazeOwnerId === user?.id ? gazeCursor : null;
  useNewDay(summary?.serverDate, summary?.timeZone, () => setRefresh(value => value + 1));
  const recentIds = (visibleProgress?.recentModules ?? []).map(recentModule => recentModule.moduleId);
  const hasRecent = recentIds.length > 0;
  useEffect(() => {
    if (!hasRecent) return;
    const controller = new AbortController();
    setCatalogStatus('loading');
    void FetchPublishedGames(controller.signal).then(games => {
      if (controller.signal.aborted) return;
      setPublishedGames(games);
      setCatalogStatus('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setCatalogStatus('error');
    });
    return () => controller.abort();
  }, [hasRecent, catalogRefresh]);
  const recentModules = trainingCatalog.filter(module => recentIds.includes(module.runtimeId));
  // Account records only cover official activities, so a submission with the same name is a different activity.
  const recentReleases = publishedGames.filter(game => game.release.presentation === 'game' && recentIds.includes(game.slug));
  const recentGames = BuildHubGameCatalog(recentModules, recentReleases, locale)
    .sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id));
  const hasMissingRecent = recentGames.length < recentIds.length;
  useEffect(() => {
    if (!focusRecentGrid.current || catalogStatus !== 'ready') return;
    focusRecentGrid.current = false;
    // The notice keeps focus when it stays to explain a missing activity.
    if (!hasMissingRecent) recentGridRef.current?.focus({ preventScroll: true });
  }, [catalogStatus]);
  // The server returns a calendar day. Formatting it in UTC keeps the day from shifting.
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <>
    <main className="progress-page" id="main-content">
      <header className="page-heading">
        <h1>{copy.title}</h1>
      </header>

      <div className="progress-state" ref={stateRef} tabIndex={-1}>
        {hasFailed ? (
          <div className="progress-error" role="alert">
            <p>{copy.loadError}</p>
            <button className="admin-button admin-button-secondary" type="button" onClick={retry}>{copy.retry}</button>
          </div>
        ) : !summary && !isGuest && <p role="status">{copy.loading}</p>}
      </div>

      {isGuest && <h2 className="progress-guest-title" id="guest-progress-title">{copy.guestTitle}</h2>}

      {(summary || isGuest) && <section className="progress-metrics" aria-label={copy.statistics}>
        <article>
          <strong>{practiceDays ?? copy.unavailableValue}</strong>
          <small>{copy.practiceDays}</small>
        </article>
        <article>
          <strong>{weekDays ?? copy.unavailableValue}</strong>
          <small>{copy.weekDays}</small>
        </article>
        <article data-quiet={streak === 0 || undefined}>
          <strong>{streak ?? copy.unavailableValue}</strong>
          <small>{copy.dayStreak}</small>
        </article>
        <article>
          <strong>{totalSessions ?? copy.unavailableValue}</strong>
          <small>{isGuest ? copy.guestSessions : copy.totalSessions}</small>
        </article>
        {totalSessions === 0 && <p>{copy.noRecords}</p>}
        {isGuest && !guest && <p role="alert">{copy.guestUnreadable}</p>}
      </section>}
      {canAddCalendar && (
        <div className="progress-actions">
          <Link className="admin-button admin-button-primary" href="/">{copy.chooseActivity}</Link>
          {record && <button className="admin-button admin-button-secondary" onClick={() => setPracticeDialog({ kind: 'share', ownerId })} type="button">{tools.shareOpen}</button>}
          <button className="admin-button admin-button-secondary" onClick={() => setPracticeDialog({ kind: 'calendar', ownerId })} type="button">{tools.calendarOpen}</button>
        </div>
      )}

      {summary && <section className="daily-section" aria-labelledby="daily-title">
        <header className="section-title-row">
          <div>
            <h2 id="daily-title">{copy.dailyTasks}</h2>
          </div>
          <time dateTime={summary.serverDate}>
            {dateFormatter.format(new Date(`${summary.serverDate}T00:00:00Z`))}
          </time>
        </header>

        <div className="daily-task-list">
          {summary.dailyTasks.map((task) => (
            <article className={task.completed ? 'is-complete' : ''} key={task.id}>
              <span className="material-symbols-outlined" aria-hidden="true">
                {task.completed ? 'check_circle' : 'radio_button_unchecked'}
              </span>
              <div>
                <h3 id={`daily-task-${task.id}`}>{copy.dailyTaskTitles[task.id as keyof typeof copy.dailyTaskTitles] ?? task.title}</h3>
                <div
                  aria-labelledby={`daily-task-${task.id}`}
                  aria-valuemax={task.target}
                  aria-valuemin={0}
                  aria-valuenow={task.current}
                  aria-valuetext={t('progress.dailyTaskValue', { current: task.current, target: task.target })}
                  className="task-progress"
                  role="progressbar"
                >
                  <span style={{ width: `${(task.current / task.target) * 100}%` }} />
                </div>
              </div>
              <strong>{task.current}/{task.target}</strong>
            </article>
          ))}
        </div>
      </section>}

      {isGuest && (
        <section className="progress-notice" aria-labelledby="guest-progress-title">
          <p>{copy.guestBody}</p>
          <div className="progress-sign-in">
            <h2>{copy.guestSignInTitle}</h2>
            <p>{copy.guestSignIn}</p>
            <button className="admin-button admin-button-secondary" type="button" onClick={openAccount}>{copy.signInAction}</button>
          </div>
        </section>
      )}
      {isGuest && <ClearGuestHistory hasHistory={!guest || guestHistory.history.length > 0} />}

      {visibleProgress && <><section className="recent-module-section" aria-labelledby="recent-modules-title">
        <header className="section-title-row">
          <div>
            <h2 id="recent-modules-title">{copy.recentlyPlayed}</h2>
          </div>
        </header>

        {hasRecent ? (<>
          {recentGames.length > 0 && <div className="recent-module-grid" ref={recentGridRef} role="region" tabIndex={0} aria-labelledby="recent-modules-title">
            {recentGames.map(game => {
              const module = game.launch.contract === 'catalog-v1' ? game.launch.module : { catalogId: game.id };
              return (
                <GameModuleCard game={game} key={game.id} language={language} onShowSource={setSourceGame}>
                  <Link aria-label={copy.start + ': ' + game.title} href={BuildHubTrainingHref(module)}>
                    {copy.start}
                    <span className="material-symbols-outlined" aria-hidden="true">play_arrow</span>
                  </Link>
                </GameModuleCard>
              );
            })}
          </div>}
          {hasMissingRecent && (
            <div className="catalog-load-notice" data-state={catalogStatus} ref={recentNoticeRef} role="status" tabIndex={-1}>
              {catalogStatus === 'loading' ? <p>{copy.loadingRecent}</p> : <>
                <span className="material-symbols-outlined" aria-hidden="true">{catalogStatus === 'error' ? 'warning' : 'info'}</span>
                <p>{catalogStatus === 'error' ? copy.recentLoadError : copy.recentUnavailable}</p>
                {catalogStatus === 'error' && <button onClick={() => {
                  recentNoticeRef.current?.focus();
                  focusRecentGrid.current = true;
                  setCatalogStatus('loading');
                  setCatalogRefresh(value => value + 1);
                }} type="button">{copy.retry}</button>}
              </>}
            </div>
          )}
        </>) : (
          <p className="recent-module-empty">{copy.noRecent}</p>
        )}
      </section>

      <section className="achievement-section" aria-labelledby="achievement-title">
        <header className="section-title-row">
          <div>
            <h2 id="achievement-title">{copy.achievements}</h2>
          </div>
          <p>{t('progress.achievedCount', {
            current: achievements.filter((achievement) => achievement.achieved).length,
            total: achievements.length,
          })}</p>
        </header>

        <div className="achievement-grid">
          {achievements.map((achievement) => (
            <article className={achievement.achieved ? 'is-achieved' : ''} key={achievement.id}>
              <div className="trophy-mark">
                <TrophyIcon />
              </div>
              <h3>{t('progress.achievementTitle', { days: achievement.requiredDays })}</h3>
              <p>{achievement.achieved ? copy.achieved : t('progress.daysToGo', {
                days: Math.max(0, achievement.requiredDays - visibleProgress.rehabilitationDays),
              })}</p>
            </article>
          ))}
        </div>
      </section></>}

      {user && (
        <section className="daily-section" aria-labelledby="gaze-files-title">
          <header className="section-title-row">
            <h2 id="gaze-files-title">{language === 'en' ? 'Eye movement CSV records' : '眼動訓練逐筆座標 CSV'}</h2>
          </header>
          {gazeFailure && <div role="alert">
            <p>{language === 'en' ? 'Unable to load or download CSV. Please try again.' : '無法載入或下載 CSV，請稍後重試。'}</p>
            <button className="admin-button admin-button-secondary" type="button" disabled={gazeLoading || gazeBusy !== null} onClick={() => {
              if (gazeFailure.kind === 'download') void downloadGazeCsv(gazeFailure.recordId);
              else if (gazeFailure.kind === 'more') void loadMoreGazeFiles();
              else setGazeRefresh(value => value + 1);
            }}>{copy.retry}</button>
          </div>}
          {gazeLoading && <p role="status">{language === 'en' ? 'Loading CSV files…' : '正在載入 CSV 檔案…'}</p>}
          {gazeArchived && <p role="status">{language === 'en' ? 'This per-sample file is no longer in site storage. Synced files are kept in the site archive; the session summary is still here.' : '此逐筆檔案已不在本站儲存區；同步的檔案保存在網站封存空間，當次摘要仍保留。'}</p>}
          <ul>
            {visibleGazeFiles.map((file) => (
              <li key={file.recordId}>
                <time dateTime={file.uploadedAt}>{new Date(file.uploadedAt).toLocaleString(locale)}</time>{' '}
                <button type="button" disabled={gazeBusy !== null} onClick={() => void downloadGazeCsv(file.recordId)}>
                  {gazeBusy === file.recordId ? (language === 'en' ? 'Downloading…' : '下載中…') : (language === 'en' ? 'Download CSV' : '下載 CSV')}
                </button>
              </li>
            ))}
          </ul>
          {visibleGazeCursor && <button type="button" disabled={gazeLoading} onClick={() => void loadMoreGazeFiles()}>{language === 'en' ? 'Load more' : '載入更多'}</button>}
        </section>
      )}

    </main>
    <ActivitySourceDialog game={sourceGame} onClose={closeSource} />
    <ShareRecordDialog onClose={closeShare} onFocusLost={focusState} open={openPracticeDialog === 'share'} record={record} />
    <PracticeCalendarDialog onClose={closeCalendar} onFocusLost={focusState} open={openPracticeDialog === 'calendar'} />
    </>
  );
}
