import {
  ErrorResponse,
  JsonResponse,
  OptionsResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
} from '../_lib/auth.js';
import { officialGameReleases } from '../_lib/officialGames.js';
import { AddCatalogTiming, ReadOfficialCatalogEntry, ReadOfficialCatalogIndex } from '../_lib/gameCatalog.js';
import { EncodePackagePath } from '../../../usergamerunner/functions/_lib/release.js';

import trustedRunner from '../../../../packages/ui/src/trustedRunner.json' with { type: 'json' };

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestGet({ request, env, waitUntil }) {
  const started = Date.now();
  const timings = [];
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  try {
    const runnerOrigin = GetGameRunnerOrigin(env);
    if (!runnerOrigin) {
      return ErrorResponse(request, env, 'The isolated game runner origin is invalid.', 503);
    }
    const cache = globalThis.caches?.default;
    let key;
    if (cache) {
      const matchStarted = Date.now();
      try {
        const source = JSON.stringify([1, runnerOrigin, Object.keys(officialGameReleases).sort()]);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
        const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        key = new Request(`https://${new URL(request.url).host}/__catalog/${hash}`);
        const stored = await cache.match(key);
        if (stored?.status === 200) {
          const { builtAt, games } = await stored.json();
          const age = Date.now() - builtAt;
          if (Number.isSafeInteger(builtAt) && Array.isArray(games) && age >= 0 && age <= 60000) {
            AddCatalogTiming(timings, 'match', Date.now() - matchStarted, 'hit');
            return CatalogResponse(request, env, games, Math.floor((60000 - age) / 1000), timings);
          }
        }
        AddCatalogTiming(timings, 'match', Date.now() - matchStarted);
      } catch {
        // Cache access is optional. Read the catalog from its sources on failure.
      }
    }
    const d1Started = Date.now();
    const publishedGames = RequireDatabase(env)
      .prepare(`
        SELECT
          developer_games.id,
          developer_games.slug,
          developer_games.title,
          developer_games.summary,
          developer_games.trainer,
          developer_games.category,
          developer_games.updated_at,
          developer_games.developer_display_name,
          game_releases.id AS release_id,
          game_releases.version,
          game_releases.content_sha256,
          game_releases.capabilities_json,
          game_releases.reviewed_at
        FROM developer_games
        INNER JOIN game_releases
          ON game_releases.id = developer_games.active_release_id
         AND game_releases.game_id = developer_games.id
         AND game_releases.status = 'approved'
        WHERE developer_games.status = 'published'
        ORDER BY developer_games.updated_at DESC, developer_games.slug
        LIMIT 500
      `)
      .all();
    const query = Promise.resolve(publishedGames).then(result => {
      AddCatalogTiming(timings, 'd1', Date.now() - d1Started);
      return result;
    });
    const officialGames = ReadOfficialGames(env.GAME_RELEASE_BUCKET, runnerOrigin, timings);
    const [result, { results: currentGames, ids, cacheable }] = await Promise.all([query, officialGames]);
    try {
      const { duration, served_by_region: region } = result.meta ?? {};
      if (Number.isFinite(duration) && duration >= 0) {
        AddCatalogTiming(timings, 'd1sql', duration, typeof region === 'string' && /^[A-Z]{2,8}$/.test(region) ? region : undefined);
      }
    } catch {
      // D1 metadata is optional.
    }
    const games = (result.results || []).filter(row => !ids.has(row.slug)).map((row) => {
      const releasePath = `/games/${encodeURIComponent(row.slug)}/${encodeURIComponent(row.version)}/`;
      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        summary: row.summary,
        trainer: row.trainer,
        category: row.category,
        developerName: row.developer_display_name,
        updatedAt: row.updated_at,
        release: {
          id: row.release_id,
          version: row.version,
          contentSha256: row.content_sha256,
          capabilities: SafeJson(row.capabilities_json, []),
          approvedAt: row.reviewed_at,
          launchUrl: `${runnerOrigin}${releasePath}`,
          installUrl: `${runnerOrigin}${releasePath}`,
          settingsUrl: `${runnerOrigin}${releasePath}package/settings.json`,
        },
      };
    });
    for (const current of currentGames) {
      if (current.status === 'fulfilled' && current.value) games.push(current.value);
      if (current.status === 'rejected') console.error('Unable to load an approved game catalog.', current.reason);
    }
    if (key && cacheable && currentGames.every(current => current.status === 'fulfilled')) {
      const stored = Response.json({ builtAt: Date.now(), games }, { headers: { 'Cache-Control': 'max-age=60' } });
      const write = Promise.resolve().then(() => cache.put(key, stored)).catch(() => {});
      if (waitUntil) waitUntil(write);
      else await write;
    }
    return CatalogResponse(request, env, games, cacheable ? 60 : null, timings, started);
  } catch (error) {
    console.error('Unable to load the published game catalog.', error);
    return ErrorResponse(request, env, 'Unable to load games.', 500);
  }
}

async function ReadOfficialGames(bucket, runnerOrigin, timings) {
  const started = Date.now();
  const index = bucket?.list ? await ReadOfficialCatalogIndex(bucket, timings) : null;
  const ids = new Set(Object.keys(officialGameReleases));
  const extras = [];
  for (const id of index?.etags?.keys() ?? []) {
    if (!ids.has(id)) {
      ids.add(id);
      extras.push(id);
    }
  }
  async function ReadEntry(gameId) {
    if (index?.games && index.etags && !index.etags.has(gameId)) return null;
    const cached = index?.etags && index.games?.get(gameId);
    const release = cached && cached.currentEtag === index.etags.get(gameId) ? cached.entry
      : await ReadOfficialCatalogEntry(bucket, gameId);
    if (!release) return null;
    const { metadata } = release;
    const { preview } = metadata;
    const releasePath = `/games/${encodeURIComponent(gameId)}/${encodeURIComponent(release.version)}/`;
    return { id: gameId, slug: gameId, title: metadata.copy['zh-TW'].title,
      summary: metadata.copy['zh-TW'].description, trainer: metadata.trainer, category: metadata.category,
      developerName: metadata.author, updatedAt: release.approvedAt ?? undefined, copy: metadata.copy,
      ...(metadata.offline === true ? { offline: true } : {}),
      ...(preview ? { previewUrl: `${runnerOrigin}${releasePath}package/${EncodePackagePath(preview)}` } : {}),
      release: { id: `${gameId}@${release.version}`, version: release.version, contentSha256: release.contentSha256,
        capabilities: release.capabilities, approvedAt: release.approvedAt ?? undefined, presentation: release.presentation,
        launchUrl: `${runnerOrigin}${releasePath}`, installUrl: `${runnerOrigin}/games/${encodeURIComponent(gameId)}/` },
    };
  }
  const results = await Promise.allSettled(Object.keys(officialGameReleases).map(ReadEntry));
  const selected = extras.sort().slice(0, 500);
  for (let i = 0; i < selected.length; i += 8) {
    results.push(...await Promise.allSettled(selected.slice(i, i + 8).map(ReadEntry)));
  }
  AddCatalogTiming(timings, 'games', Date.now() - started);
  return { results, ids, cacheable: !bucket?.list || Boolean(index?.etags) };
}

function CatalogResponse(request, env, games, maxAge, timings, started) {
  const response = JsonResponse(request, env, { games }, {
    headers: { 'Cache-Control': maxAge === null ? 'no-store' : `public, max-age=${maxAge}, stale-while-revalidate=300` },
  });
  if (started !== undefined) AddCatalogTiming(timings, 'total', Date.now() - started);
  response.headers.set('Server-Timing', timings.join(', '));
  return response;
}

function GetGameRunnerOrigin(env) {
  try {
    const url = new URL(String(env.GAME_RUNNER_ORIGIN || trustedRunner.origin).trim());
    const isLocal = url.protocol === 'http:'
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const isTrainerHubSite = url.hostname === 'trainerhub.cc' || url.hostname.endsWith('.trainerhub.cc');
    if (
      (url.protocol !== 'https:' && !isLocal)
      || isTrainerHubSite
      || url.username
      || url.password
      || url.pathname !== '/'
      || url.search
      || url.hash
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function SafeJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
