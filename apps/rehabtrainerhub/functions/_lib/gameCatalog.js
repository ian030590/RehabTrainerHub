import drawingDefenseCatalog from '../../games/drawing-defense/public/game.json' with { type: 'json' };
import { maxGameCatalogBytes, ParseGameCatalogMetadata } from '../../games/gameCatalogMetadata.js';
import { OfficialGameCatalogKey, ReadOfficialGameRelease } from '../../../usergamerunner/functions/_lib/officialCatalog.js';
import { IsValidGameId, IsValidVersion, PackageKey, ValidateReleaseCapabilities } from '../../../usergamerunner/functions/_lib/release.js';

const compatibleCatalogs = { 'drawing-defense': drawingDefenseCatalog };

export async function ReadReleasedGameCatalog(bucket, release) {
  const file = release.files.find(entry => entry.path === 'game.json');
  if (!file) {
    const metadata = compatibleCatalogs[release.gameId];
    return metadata ? { metadata, preview: null } : null;
  }
  if (file.size > maxGameCatalogBytes) return null;
  const object = await bucket.get(PackageKey(release.gameId, release.version, file.path));
  if (!object || object.size !== file.size) return null;
  const bytes = await object.arrayBuffer();
  if (bytes.byteLength !== file.size) return null;
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    value => value.toString(16).padStart(2, '0')).join('');
  if (digest !== file.sha256) return null;
  try {
    const metadata = ParseGameCatalogMetadata(JSON.parse(new TextDecoder().decode(bytes)), release.gameId, release.fileByPath);
    return { metadata, preview: metadata.preview };
  } catch { return null; }
}

export const officialCatalogKey = 'official-catalog/v1.json';
export const maxOfficialCatalogBytes = 1024 * 1024;

export async function ReadOfficialCatalogEntry(bucket, gameId) {
  const release = await ReadOfficialGameRelease(bucket, gameId);
  if (!release) return null;
  const catalog = await ReadReleasedGameCatalog(bucket, release);
  if (!catalog) return null;
  const { version, contentSha256, capabilities, approvedAt, presentation } = release;
  const { trainer, category, author, copy, offline } = catalog.metadata;
  return { version, contentSha256, capabilities, approvedAt: approvedAt ?? null, presentation,
    metadata: { trainer, category, author, preview: catalog.preview, copy,
      ...(catalog.preview !== null && offline === true ? { offline: true } : {}) } };
}

function HasKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function ValidEntry(gameId, row) {
  if (!IsValidGameId(gameId) || !HasKeys(row, ['currentEtag', 'entry'])
    || typeof row.currentEtag !== 'string' || !/^[a-f0-9]{32}$/.test(row.currentEtag)) return false;
  const entry = row.entry;
  if (!HasKeys(entry, ['version', 'contentSha256', 'capabilities', 'approvedAt', 'presentation', 'metadata'])
    || !IsValidVersion(entry.version) || entry.presentation !== 'game'
    || typeof entry.contentSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.contentSha256)
    || !(entry.approvedAt === null || (typeof entry.approvedAt === 'string' && Number.isFinite(Date.parse(entry.approvedAt))))
    || !Array.isArray(entry.capabilities)) return false;
  const meta = entry.metadata;
  const keys = ['trainer', 'category', 'author', 'preview', 'copy'];
  if (meta?.offline === true && meta.preview !== null) keys.push('offline');
  if (!HasKeys(meta, keys) || !HasKeys(meta.copy, ['zh-TW', 'en'])
    || Object.values(meta.copy).some(copy => !HasKeys(copy, ['title', 'description']))) return false;
  const preview = meta.preview === null ? 'preview.webp' : meta.preview;
  try {
    ValidateReleaseCapabilities(entry.capabilities, gameId, entry.presentation);
    const normalized = ParseGameCatalogMetadata({ ...meta, preview, gameId, schemaVersion: 1 }, gameId, new Set([preview]));
    meta.copy = normalized.copy;
    return true;
  } catch { return false; }
}

export function ParseOfficialCatalog(source) {
  if (new TextEncoder().encode(source).length > maxOfficialCatalogBytes) throw Error('Official catalog too large.');
  const value = JSON.parse(source);
  if (!HasKeys(value, ['schemaVersion', 'games']) || value.schemaVersion !== 1
    || !value.games || typeof value.games !== 'object' || Array.isArray(value.games)) throw Error('Invalid official catalog.');
  return new Map(Object.entries(value.games).filter(([gameId, row]) => ValidEntry(gameId, row)));
}

export function AddCatalogTiming(timings, name, duration, description) {
  if (Number.isFinite(duration)) {
    timings?.push(`${name};dur=${Math.max(0, duration)}${description === undefined ? '' : `;desc="${description}"`}`);
  }
}

async function ListCurrentEtags(bucket, timings) {
  const started = Date.now();
  const etags = new Map();
  const cursors = new Set();
  let cursor;
  for (;;) {
    const page = await bucket.list({ prefix: 'official-games/', ...(cursor ? { cursor } : {}) });
    for (const object of page.objects) {
      if (typeof object?.key !== 'string') throw Error('Invalid catalog object.');
      const gameId = object.key.split('/')[1];
      if (IsValidGameId(gameId) && object.key === OfficialGameCatalogKey(gameId)) etags.set(gameId, object.etag);
    }
    if (page.truncated === false) {
      AddCatalogTiming(timings, 'r2list', Date.now() - started, cursors.size + 1);
      return etags;
    }
    cursor = page.cursor;
    if (page.truncated !== true || typeof cursor !== 'string' || !cursor || cursors.has(cursor)) throw Error('Invalid catalog cursor.');
    cursors.add(cursor);
  }
}

export async function ReadOfficialCatalogIndex(bucket, timings) {
  const [aggregate, listing] = await Promise.allSettled([
    (async () => {
      const started = Date.now();
      const object = await bucket.get(officialCatalogKey);
      AddCatalogTiming(timings, 'r2get', Date.now() - started);
      if (!(object && object.size <= maxOfficialCatalogBytes)) return null;
      const textStarted = Date.now();
      const source = await object.text();
      AddCatalogTiming(timings, 'r2text', Date.now() - textStarted);
      return ParseOfficialCatalog(source);
    })(),
    ListCurrentEtags(bucket, timings),
  ]);
  return { games: aggregate.status === 'fulfilled' ? aggregate.value : null,
    etags: listing.status === 'fulfilled' ? listing.value : null };
}
