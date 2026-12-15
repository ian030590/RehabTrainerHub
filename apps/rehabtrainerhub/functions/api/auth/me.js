import {
  ErrorResponse,
  GetBearerSession,
  GetUserById,
  JsonResponse,
  OptionsResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
  ToPublicUser,
} from '../../_lib/auth.js';
import { EnsureAccountSubjectId } from '../../_lib/subjects.js';

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestGet({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  const session = await GetBearerSession(request, env, GetUserById);
  const user = session?.user;
  if (!user) return ErrorResponse(request, env, 'Unauthorized.', 401);

  return JsonResponse(request, env, { user: ToPublicUser(user, await EnsureAccountSubjectId(RequireDatabase(env), user.id)) });
}
