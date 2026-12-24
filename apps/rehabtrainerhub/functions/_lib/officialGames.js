import releases from '../../../../packages/ui/src/officialGameReleases.json' with { type: 'json' };
import { IsPublicActivityName } from '../../games/publicActivity.js';
import { GetSessionSecret, VerifySignedValue } from './auth.js';
import { OfficialGameCatalogKey, ReadOfficialGameRelease } from '../../../usergamerunner/functions/_lib/officialCatalog.js';
import { IsValidGameId } from '../../../usergamerunner/functions/_lib/release.js';

export async function IsOfficialGameId(env, id) {
  if (Object.hasOwn(releases, id)) return true;
  if (!IsValidGameId(id)) return false;
  const bucket = env.GAME_RELEASE_BUCKET;
  const key = OfficialGameCatalogKey(id);
  return Boolean(bucket.head ? await bucket.head(key) : await bucket.get(key));
}

/** A submission may take neither an official code nor the public name of an official activity. */
export async function IsReservedGameSlug(env, slug) {
  return IsPublicActivityName(slug) || IsOfficialGameId(env, slug);
}

export { releases as officialGameReleases };

export async function VerifyOfficialGameSession(input, env, userId, subjectId) {
  return Boolean(await ReadVerifiedOfficialGameSession(input, env, userId, subjectId));
}

export async function ReadVerifiedOfficialGameSession(input, env, userId, subjectId) {
  let claims;
  try {
    if (typeof input.runSessionToken !== 'string' || input.runSessionToken.length > 2048
      || input.runSessionToken.split('.').length !== 2) return false;
    claims = await VerifySignedValue(input.runSessionToken, GetSessionSecret(env));
  } catch { return false; }
  const record = input.record;
  if (claims.purpose !== 'official-game-result'
    || claims.gameId !== record?.gameId || record.moduleId !== claims.gameId
    || claims.version !== input.officialGameVersion || claims.recordId !== record.id
    || claims.userId !== (userId || null) || claims.subjectId !== subjectId) return false;
  const release = await ReadOfficialGameRelease(env.GAME_RELEASE_BUCKET, claims.gameId, claims.version);
  return release && (claims.contentSha256 === undefined || claims.contentSha256 === release.contentSha256)
    ? { claims, release } : null;
}
