import {
  ErrorResponse,
  JsonResponse,
  OptionsResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
  RequireSession,
} from '../_lib/auth.js';
import {
  BuildProgressSummary,
  defaultRehabTimeZone,
  GetServerDate,
} from '../_lib/progress.js';

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestGet({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  const session = await RequireSession(request, env);
  if (!session?.sub) return ErrorResponse(request, env, 'Unauthorized.', 401);

  const timeZone = env.REHAB_TIME_ZONE || defaultRehabTimeZone;
  const serverDate = GetServerDate(new Date(), timeZone);
  const db = RequireDatabase(env);
  const result = await db
    .prepare(`
      SELECT
        verified_training_date AS training_date,
        module_id,
        game_id,
        created_at
      FROM training_records
      WHERE user_id = ?
      ORDER BY created_at DESC
    `)
    .bind(session.sub)
    .all();

  const rows = result.results || [];
  for (const row of rows) {
    if (row.training_date === null) {
      const timestamp = row.created_at?.replace(' ', 'T');
      const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp) ? timestamp : `${timestamp}Z`);
      if (Number.isFinite(date.getTime())) row.training_date = GetServerDate(date, timeZone);
    }
  }
  return JsonResponse(
    request,
    env,
    BuildProgressSummary(rows, serverDate, timeZone),
  );
}
