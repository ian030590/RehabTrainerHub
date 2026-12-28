import {
  ClearSessionCookie,
  ErrorResponse,
  JsonResponse,
  OptionsResponse,
  RateLimitResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
  RequireSession,
} from '../../_lib/auth.js';
import { rawCoordinateKinds } from '../../_lib/rawData.js';
import { ReadJsonBody } from '../../_lib/request.js';

const rawKinds = new Set(['rounds', ...rawCoordinateKinds]);
const storedCopies = ['', 'receipts/', 'checksums/'];
const maximumDeleteKeys = 1000;

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestDelete({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  const session = await RequireSession(request, env);
  if (!session?.sub) return ErrorResponse(request, env, 'Unauthorized.', 401);

  const rateLimitError = await RateLimitResponse(request, env, 'account-delete', {
    identity: session.sub, identityOnly: true, limit: 10, windowSeconds: 60 * 60,
  });
  if (rateLimitError) return rateLimitError;

  const body = await ReadJsonBody(request, 1024);
  if (!body.ok || body.value?.confirm !== 'delete' || Object.keys(body.value).length !== 1) {
    return ErrorResponse(request, env, 'Invalid account deletion confirmation.', 400);
  }

  const db = RequireDatabase(env);
  // These rows either block the deletion or belong to published work that other people rely on.
  const account = await db.prepare(`
    SELECT role, subject_id,
      EXISTS (SELECT 1 FROM developer_games WHERE owner_user_id = app_users.id)
      OR EXISTS (SELECT 1 FROM education_articles WHERE author_user_id = app_users.id)
      OR EXISTS (SELECT 1 FROM admin_audit_events WHERE actor_user_id = app_users.id) AS retained
    FROM app_users
    WHERE id = ?
  `).bind(session.sub).first();
  if (!account) return ErrorResponse(request, env, 'Unauthorized.', 401);
  if (account.role !== 'patient' || account.retained) {
    return ErrorResponse(request, env, 'This account cannot be deleted here.', 409);
  }

  try {
    await DeletePrivateFiles(env, db, session.sub, account.subject_id);
    await db.batch([
      // game_runs would only lose user_id, leaving the results behind.
      db.prepare('DELETE FROM game_runs WHERE user_id = ?').bind(session.sub),
      db.prepare('DELETE FROM builder_auth_codes WHERE user_id = ?').bind(session.sub),
      db.prepare('DELETE FROM app_users WHERE id = ?').bind(session.sub),
    ]);
  } catch (error) {
    console.error('Unable to delete an account.', error);
    return ErrorResponse(request, env, 'Unable to delete the account. Please try again.', 503);
  }

  return JsonResponse(request, env, { ok: true }, {
    headers: { 'Set-Cookie': ClearSessionCookie(request) },
  });
}

// Files go first: the database rows are the only index to them, so a failure can be retried.
async function DeletePrivateFiles(env, db, userId, subjectId) {
  const stored = await db.prepare(`
    SELECT DISTINCT CASE WHEN file.type = 'object' THEN json_extract(file.value, '$.key') END AS key
    FROM training_records,
      json_each(CASE WHEN json_valid(payload_json) THEN payload_json ELSE '{}' END, '$.rawFiles') AS file
    WHERE user_id = ?
  `).bind(userId).all();
  const rawKeys = (stored.results || [])
    .map(row => row.key)
    .filter(key => IsOwnRawKey(key, subjectId))
    .flatMap(key => storedCopies.map(copy => `${copy}${key}`));
  for (let index = 0; index < rawKeys.length; index += maximumDeleteKeys) {
    await env.RAW_DATA.delete(rawKeys.slice(index, index + maximumDeleteKeys));
  }

  for (const copy of storedCopies) {
    const prefix = `${copy}users/${encodeURIComponent(userId)}/`;
    let cursor;
    do {
      const page = await env.OCULOMOTOR_DATA.list({ prefix, cursor });
      if (page.objects.length) await env.OCULOMOTOR_DATA.delete(page.objects.map(object => object.key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
  }
}

// pending/<kind>/<gameId>/<subjectId>/<date>/<recordId>.csv
function IsOwnRawKey(key, subjectId) {
  if (typeof key !== 'string' || !subjectId) return false;
  const parts = key.split('/');
  return parts.length === 6 && parts[0] === 'pending' && rawKinds.has(parts[1])
    && parts[3] === subjectId && parts[5].endsWith('.csv');
}
