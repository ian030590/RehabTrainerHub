import { ErrorResponse, GetSessionSecret, JsonResponse, OptionsResponse, RateLimitResponse, RejectDisallowedOrigin,
  RequireDatabase, VerifySignedValue } from '../_lib/auth.js';
import { IsExactObject } from '../_lib/gameRuns.js';
import { ReadJsonBody } from '../_lib/request.js';

const maximumActiveMs = 24 * 60 * 60 * 1000;
const difficulties = ['easy', 'right', 'hard'];
const playAgainAnswers = ['yes', 'no'];

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

/** Records that a session started or finished, how long an unfinished one lasted, and two optional answers. */
export async function onRequestPost({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;
  const rateLimitError = await RateLimitResponse(request, env, 'play-events', { limit: 3000, windowSeconds: 60 * 60 });
  if (rateLimitError) return rateLimitError;

  const body = await ReadJsonBody(request, 4096);
  const values = body.ok ? ReadEvent(body.value) : null;
  const claims = values && await ReadClaims(body.value.runSessionToken, env);
  if (!claims) return ErrorResponse(request, env, 'Invalid play event.', 400);

  const now = new Date().toISOString();
  try {
    // Events can arrive in any order, and one from a deleted account must not come back.
    await RequireDatabase(env).prepare(`
      INSERT INTO play_sessions (record_id, game_id, release_version, subject_id, user_id, started_at, finished_at, active_ms, difficulty, play_again)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
      WHERE ?5 IS NULL OR EXISTS (SELECT 1 FROM app_users WHERE id = ?5)
      ON CONFLICT(record_id) DO UPDATE SET
        finished_at = COALESCE(finished_at, excluded.finished_at),
        active_ms = COALESCE(excluded.active_ms, active_ms),
        difficulty = COALESCE(excluded.difficulty, difficulty),
        play_again = COALESCE(excluded.play_again, play_again)
    `).bind(claims.recordId, claims.gameId, claims.version, claims.subjectId, claims.userId ?? null, now, values.isFinished ? now : null,
      values.activeMs ?? null, values.difficulty ?? null, values.playAgain ?? null).run();
  } catch (error) {
    console.error('Unable to save a play event.', error);
    return ErrorResponse(request, env, 'Unable to save the play event.', 503);
  }
  return JsonResponse(request, env, { ok: true });
}

function ReadEvent(input) {
  if (IsExactObject(input, ['runSessionToken', 'event']) && ['started', 'finished'].includes(input.event)) return { isFinished: input.event === 'finished' };
  if (IsExactObject(input, ['runSessionToken', 'event', 'activeMs']) && input.event === 'left'
    && Number.isInteger(input.activeMs) && input.activeMs >= 0 && input.activeMs <= maximumActiveMs) return { activeMs: input.activeMs };
  if (IsExactObject(input, ['runSessionToken', 'event'], ['difficulty', 'playAgain']) && input.event === 'feedback'
    && (Object.hasOwn(input, 'difficulty') || Object.hasOwn(input, 'playAgain'))
    && (input.difficulty === undefined || difficulties.includes(input.difficulty))
    && (input.playAgain === undefined || playAgainAnswers.includes(input.playAgain))) {
    return { difficulty: input.difficulty, playAgain: input.playAgain };
  }
  return null;
}

// The server signed this token when the session opened, so it also says whose session it is.
async function ReadClaims(token, env) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  try {
    const claims = await VerifySignedValue(token, GetSessionSecret(env));
    return claims.purpose === 'official-game-result' ? claims : null;
  } catch { return null; }
}
