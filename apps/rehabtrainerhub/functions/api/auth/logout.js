import {
  ClearSessionCookie,
  GetCookieSession,
  JsonResponse,
  OptionsResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
  RequireSession,
} from '../../_lib/auth.js';

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestPost({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  const session = await RequireSession(request, env) || (await GetCookieSession(request, env))?.payload;
  if (session) {
    await RequireDatabase(env)
      .prepare('UPDATE app_users SET session_version = session_version + 1 WHERE id = ? AND session_version = ?')
      .bind(session.sub, session.ver ?? 0)
      .run();
  }

  return JsonResponse(request, env, { ok: true }, {
    headers: {
      'Set-Cookie': ClearSessionCookie(request),
    },
  });
}
