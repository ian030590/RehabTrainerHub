'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { trainingCatalog } from '@rehab-trainer/hub-modules/catalog';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';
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
  const [lookup, setLookup] = useState<{ key: string; game?: PublishedGame }>();
  useEffect(() => {
    if (registered || !key) return;
    const controller = new AbortController();
    void FetchPublishedGames(controller.signal).then(games => {
      const game = games.find(game => game.release.presentation === 'game'
        && (game.slug === key || `${game.trainer}:${game.slug}` === key || module?.runtimeId === game.slug));
      if (!controller.signal.aborted) setLookup({ key, game });
    }).catch(() => { if (!controller.signal.aborted) setLookup({ key }); });
    return () => controller.abort();
  }, [key, module, registered]);

  const handleClose = useCallback(() => {
    router.push('/');
  }, [router]);

  if (key && !registered && lookup?.key !== key) return null;
  if (lookup?.key === key && lookup?.game?.copy) {
    return <R2GameOverlay module={{ runtimeId: lookup.game.slug, copy: lookup.game.copy }} onClose={handleClose} />;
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
