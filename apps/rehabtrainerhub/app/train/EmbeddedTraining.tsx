'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ActivityIdFromName, BuildHubTrainingHref, PublicActivityName, trainingCatalog } from '@rehab-trainer/hub-modules/catalog';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';
import { WithLineNotice } from '../LineBrowserGate';
import { TrainingLoading } from './TrainingLoading';
import { TrainingOverlay } from './TrainingOverlay';

import releases from '@rehab-trainer/ui/officialGameReleases.json';
import { GetPackageRequirement } from '../gameCatalog';
import { FetchPublishedGames, type PublishedGame } from '../publishedGames';
import { R2GameOverlay } from './R2GameOverlay';

export function EmbeddedTraining() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { language, locale } = useHubLanguage();
  const copy = GetHubUiCopy(language).embeddedTraining;
  const activity = searchParams.get('activity');
  // Old links carry ?module= with a catalog ID such as brain:ufov, or the code alone.
  const legacy = searchParams.get('module');
  const key = activity ? ActivityIdFromName(activity) : legacy?.slice(legacy.lastIndexOf(':') + 1) || null;
  const module = trainingCatalog.find((candidate) => candidate.runtimeId === key);
  const registered = module && Object.hasOwn(releases, module.runtimeId);
  const [lookup, setLookup] = useState<{ key: string; game?: PublishedGame; failed?: true }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (registered || !key) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); setLookup({ key, failed: true }); }, 12000);
    void FetchPublishedGames(controller.signal).then(games => {
      const game = games.find(game => game.release.presentation === 'game' && game.slug === key);
      if (!controller.signal.aborted) setLookup({ key, game });
    }).catch(() => { if (!controller.signal.aborted) setLookup({ key, failed: true }); })
      .finally(() => clearTimeout(timeout));
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [attempt, key, module, registered]);

  const published = lookup?.key === key ? lookup?.game : undefined;
  const foundId = registered ? module.runtimeId : published?.copy ? published.slug : null;
  useEffect(() => {
    if (!foundId || (legacy === null && activity === PublicActivityName(foundId))) return;
    router.replace(BuildHubTrainingHref({ catalogId: foundId }), { scroll: false });
  }, [foundId, activity, legacy, router]);
  const publishedModule = useMemo(
    () => published?.copy && { runtimeId: published.slug, copy: published.copy }, [published],
  );

  const handleClose = useCallback(() => {
    router.push('/');
  }, [router]);

  if (key && !registered && lookup?.key !== key) return <TrainingLoading />;
  if (publishedModule) {
    return WithLineNotice(<R2GameOverlay module={publishedModule} onClose={handleClose} />,
      { id: publishedModule.runtimeId, title: publishedModule.copy?.[locale]?.title ?? '',
        requirement: GetPackageRequirement(published?.release.capabilities ?? []) }, handleClose);
  }
  if (!registered && lookup?.key === key && lookup?.failed) {
    return (
      <main className="embedded-training-error" id="main-content">
        <h1>{copy.loadErrorTitle}</h1>
        <p role="alert">{copy.loadErrorBody}</p>
        <button className="admin-button admin-button-secondary" type="button"
          onClick={() => { setLookup(undefined); setAttempt(value => value + 1); }}>{copy.retry}</button>
        <p><Link href="/">{copy.returnToLobby}</Link></p>
      </main>
    );
  }
  if (!registered) {
    return (
      <main className="embedded-training-error" id="main-content">
        <h1>{copy.notFoundTitle}</h1>
        <p>{copy.notFoundBody}</p>
        <Link href="/">{copy.returnToLobby}</Link>
      </main>
    );
  }

  return WithLineNotice(<TrainingOverlay module={module} onClose={handleClose} />,
    { id: module.runtimeId, title: module.copy?.[locale]?.title ?? '', requirement: module.mediaPermission }, handleClose);
}
