'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { trainingCatalog } from '@rehab-trainer/hub-modules/catalog';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';
import { TrainingLoading } from './TrainingLoading';
import { TrainingOverlay } from './TrainingOverlay';

import releases from '@rehab-trainer/ui/officialGameReleases.json';
import { FetchPublishedGames, type PublishedGame } from '../publishedGames';
import { R2GameOverlay } from './R2GameOverlay';

export function EmbeddedTraining() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).embeddedTraining;
  const module = trainingCatalog.find(
    (candidate) => candidate.catalogId === searchParams.get('module'),
  );

  const key = searchParams.get('module');
  const registered = module && Object.hasOwn(releases, module.runtimeId);
  const [lookup, setLookup] = useState<{ key: string; game?: PublishedGame; failed?: true }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (registered || !key) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); setLookup({ key, failed: true }); }, 12000);
    void FetchPublishedGames(controller.signal).then(games => {
      const game = games.find(game => game.release.presentation === 'game'
        && (game.slug === key || `${game.trainer}:${game.slug}` === key || module?.runtimeId === game.slug));
      if (!controller.signal.aborted) setLookup({ key, game });
    }).catch(() => { if (!controller.signal.aborted) setLookup({ key, failed: true }); })
      .finally(() => clearTimeout(timeout));
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [attempt, key, module, registered]);

  const handleClose = useCallback(() => {
    router.push('/');
  }, [router]);

  if (key && !registered && lookup?.key !== key) return <TrainingLoading />;
  if (lookup?.key === key && lookup?.game?.copy) {
    return <R2GameOverlay module={{ runtimeId: lookup.game.slug, copy: lookup.game.copy }} onClose={handleClose} />;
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

  return <TrainingOverlay module={module} onClose={handleClose} />;
}
