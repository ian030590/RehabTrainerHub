import {
  authCookieName,
  ErrorResponse,
  GetBearerToken,
  GetCookieValue,
  JsonResponse,
  OptionsResponse,
  RateLimitResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
} from '../_lib/auth.js';
import { GetAuthenticatedUser } from '../_lib/authorization.js';
import {
  gameRunRequestMaximumBytes,
  gameRunResultMaximumBytes,
  HashGameRunSessionToken,
  IsExactObject,
  IsGameRunIdentifier,
  IsGameRunSessionToken,
} from '../_lib/gameRuns.js';
import { ReadJsonBody } from '../_lib/request.js';
import { EnsureAccountSubjectId } from '../_lib/subjects.js';
import { ParsePublishedThirdPartyScore, ProjectThirdPartyScore } from '../_lib/thirdPartyScore.js';

const sensitiveKeyPattern = /(auth|birthday|cookie|credential|dob|email|jwt|name|participant|password|phone|secret|session|token|user)/i;

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestPost({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  try {
    const hasCredentials = Boolean(
      GetBearerToken(request) || GetCookieValue(request, authCookieName),
    );
    const user = await GetAuthenticatedUser(request, env);
    if (hasCredentials && !user) return ErrorResponse(request, env, 'Unauthorized.', 401);
    if (!user && env.ANONYMOUS_RECORDS_ENABLED !== '1') {
      return ErrorResponse(request, env, 'Anonymous record storage is unavailable.', 503);
    }
    const rateLimitError = await RateLimitResponse(request, env, 'game-result-ip', {
      limit: 120,
      windowSeconds: 60 * 60,
    });
    if (rateLimitError) return rateLimitError;
    const body = await ReadJsonBody(request, gameRunRequestMaximumBytes);
    if (!body.ok || !IsGameRunInput(body.value)) {
      return ErrorResponse(request, env, 'Invalid game result payload.', 400);
    }

    const db = RequireDatabase(env);
    const subjectId = user ? await EnsureAccountSubjectId(db, user.id) : null;
    const tokenSha256 = await HashGameRunSessionToken(body.value.runSessionToken);
    const tokenRateLimitError = await RateLimitResponse(request, env, 'game-result-token', {
      identity: tokenSha256,
      identityOnly: true,
      limit: 5,
      windowSeconds: 60 * 60,
    });
    if (tokenRateLimitError) return tokenRateLimitError;
    const existing = await FindExistingGameRun(
      db,
      tokenSha256,
      user?.id || null,
      body.value.releaseId,
      body.value.clientRunId,
      subjectId,
    );
    if (existing) {
      return JsonResponse(request, env, {
        run: { id: existing.id, duplicate: true, resultSource: 'client_reported' },
      });
    }

    const id = crypto.randomUUID();
    const result = body.value.result;
    let storedResult = result;
    if (result.details && result.detailRows) {
      const release = await db.prepare(`SELECT game_releases.version,game_releases.jspsych_version,developer_games.slug
        FROM game_releases INNER JOIN developer_games ON developer_games.id=game_releases.game_id
        WHERE game_releases.id=? LIMIT 1`).bind(body.value.releaseId).first();
      if (!release || release.jspsych_version !== 'none' || !env.GAME_RELEASE_BUCKET?.get) return ErrorResponse(request, env, 'Native score definition unavailable.', 400);
      const object = await env.GAME_RELEASE_BUCKET.get(`releases/${release.slug}/${release.version}/files/score.json`);
      if (!object) return ErrorResponse(request, env, 'Native score definition unavailable.', 400);
      let definition;
      try { definition = ParsePublishedThirdPartyScore(JSON.parse(await object.text()), release.slug); }
      catch { return ErrorResponse(request, env, 'Native score definition invalid.', 400); }
      try {
        const projection = ProjectThirdPartyScore(definition, result.details, result.detailRows);
        // shortcut: third-party trial rows are not archived; add CSV export when run sessions support raw files.
        storedResult = { ...result, detailRows: [], scoreRoundCount: projection.rounds.length,
          scoreProjection: { ...projection, rounds: [] } };
      }
      catch { return ErrorResponse(request, env, 'Game score exceeds supported limits.', 400); }
    }
    let inserted;
    try {
      inserted = await db
        .prepare(`
        INSERT INTO game_runs (
          id, game_id, release_id, subject_id, user_id, client_run_id,
          completed, score, duration_ms, result_json, created_at,
          run_session_id, result_source
        )
        SELECT
          ?, game_run_sessions.game_id, game_run_sessions.release_id,
          game_run_sessions.subject_id, game_run_sessions.user_id, game_run_sessions.client_run_id,
          ?, ?, ?, ?, ?, game_run_sessions.id, 'sandbox_client_reported'
        FROM game_run_sessions
        INNER JOIN game_releases
          ON game_releases.id = game_run_sessions.release_id
         AND game_releases.game_id = game_run_sessions.game_id
        INNER JOIN developer_games
          ON developer_games.id = game_run_sessions.game_id
        WHERE game_run_sessions.token_sha256 = ?
          AND (game_run_sessions.user_id IS NULL OR game_run_sessions.user_id = ?)
          AND game_run_sessions.release_id = ?
          AND game_run_sessions.client_run_id = ?
          AND game_run_sessions.expires_at > ?
          AND (game_run_sessions.user_id IS NOT NULL OR ? = '1')
          AND game_releases.status = 'approved'
          AND (game_releases.jspsych_version != 'none' OR ? = '1')
          AND developer_games.status = 'published'
          AND (game_run_sessions.user_id IS NULL OR game_run_sessions.subject_id = ?)
          AND NOT EXISTS (
            SELECT 1 FROM game_runs consumed_run
            WHERE consumed_run.run_session_id = game_run_sessions.id
          )
        `)
        .bind(
          id,
          result.status === 'completed' ? 1 : 0,
          result.score ?? null,
          result.durationMs ?? null,
          JSON.stringify(storedResult),
          new Date().toISOString(),
          tokenSha256,
          user?.id || null,
          body.value.releaseId,
          body.value.clientRunId,
          Math.floor(Date.now() / 1000),
          env.ANONYMOUS_RECORDS_ENABLED || '0',
          result.details ? '1' : '0',
          subjectId,
        )
        .run();
    } catch (error) {
      if (!/UNIQUE|constraint|game_runs/i.test(String(error))) throw error;
      const racedExisting = await FindExistingGameRun(
        db,
        tokenSha256,
        user?.id || null,
        body.value.releaseId,
        body.value.clientRunId,
        subjectId,
      );
      if (!racedExisting) throw error;
      return JsonResponse(request, env, {
        run: { id: racedExisting.id, duplicate: true, resultSource: 'client_reported' },
      });
    }
    if (Number(inserted?.meta?.changes || 0) !== 1) {
      const racedExisting = await FindExistingGameRun(
        db,
        tokenSha256,
        user?.id || null,
        body.value.releaseId,
        body.value.clientRunId,
        subjectId,
      );
      if (racedExisting) {
        return JsonResponse(request, env, {
          run: { id: racedExisting.id, duplicate: true, resultSource: 'client_reported' },
        });
      }
      return ErrorResponse(request, env, 'Game run session is invalid, expired, consumed, or inactive.', 409);
    }
    return JsonResponse(request, env, {
      run: { id, duplicate: false, resultSource: 'client_reported' },
    }, { status: 201 });
  } catch (error) {
    console.error('Unable to save a developer game result.', error);
    return ErrorResponse(request, env, 'Unable to save the game result.', 500);
  }
}

function IsGameRunInput(value) {
  if (!IsExactObject(value, ['releaseId', 'clientRunId', 'runSessionToken', 'result'])) return false;
  if (!IsGameRunIdentifier(value.releaseId)
    || !IsGameRunIdentifier(value.clientRunId)
    || !IsGameRunSessionToken(value.runSessionToken)) return false;
  const result = value.result;
  if (!IsExactObject(result, ['status'], ['score', 'durationMs', 'trialCount', 'metrics', 'details', 'detailRows'])) return false;
  if (!['completed', 'aborted'].includes(result.status)) return false;
  if ('score' in result && !IsFiniteNumber(result.score)) return false;
  if ('durationMs' in result && (
    !Number.isSafeInteger(result.durationMs)
    || result.durationMs < 0
    || result.durationMs > 24 * 60 * 60 * 1000
  )) return false;
  if ('trialCount' in result && (
    !Number.isSafeInteger(result.trialCount)
    || result.trialCount < 0
    || result.trialCount > 100_000
  )) return false;
  if ('metrics' in result && !IsMetrics(result.metrics)) return false;
  if ('details' in result && (!IsMetrics(result.details) || Object.keys(result.details).length > 12)) return false;
  if ('detailRows' in result && (!Array.isArray(result.detailRows) || result.detailRows.length > 500
    || result.detailRows.some(row => !IsMetrics(row) || Object.keys(row).length > 12))) return false;
  if (('details' in result) !== ('detailRows' in result)) return false;
  return new TextEncoder().encode(JSON.stringify(result)).byteLength <= ('details' in result ? gameRunResultMaximumBytes : 16_000);
}

function IsMetrics(value) {
  if (!IsPlainObject(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= 512 && entries.every(([key, metric]) => (
    /^[a-z][A-Za-z0-9_.-]{0,63}$/.test(key)
    && !sensitiveKeyPattern.test(key)
    && (metric === null || typeof metric === 'boolean' || (IsFiniteNumber(metric) && Math.abs(metric) <= 1e12))
  ));
}

function IsFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function IsPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

async function FindExistingGameRun(db, tokenSha256, userId, releaseId, clientRunId, subjectId) {
  return db
    .prepare(`
      SELECT game_runs.id
      FROM game_runs
      INNER JOIN game_run_sessions
        ON game_run_sessions.id = game_runs.run_session_id
      WHERE game_run_sessions.token_sha256 = ?
        AND (game_run_sessions.user_id IS NULL OR game_run_sessions.user_id = ?)
        AND game_run_sessions.release_id = ?
        AND game_run_sessions.client_run_id = ?
        AND (game_run_sessions.user_id IS NULL OR game_run_sessions.subject_id = ?)
        AND game_runs.subject_id IS game_run_sessions.subject_id
      LIMIT 1
    `)
    .bind(tokenSha256, userId, releaseId, clientRunId, subjectId)
    .first();
}
