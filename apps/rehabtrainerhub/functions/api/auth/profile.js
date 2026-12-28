import {
  ErrorResponse,
  GetUserById,
  JsonResponse,
  OptionsResponse,
  RejectDisallowedOrigin,
  RequireDatabase,
  RequireSession,
  ToPublicUser,
} from '../../_lib/auth.js';
import { EnsureAccountSubjectId } from '../../_lib/subjects.js';
import { ReadJsonBody } from '../../_lib/request.js';

const maximumProfileBodyBytes = 16 * 1024;

const ageRanges = new Set(['', '18-29', '30-39', '40-49', '50-59', '60-69', '70-79', '80+']);
const genders = new Set(['', 'woman', 'man', 'nonbinary', 'preferNotToSay']);

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestPut({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  const session = await RequireSession(request, env);
  if (!session?.sub) return ErrorResponse(request, env, 'Unauthorized.', 401);

  const parsedBody = await ReadJsonBody(request, maximumProfileBodyBytes);
  if (!parsedBody.ok) {
    return ErrorResponse(
      request,
      env,
      parsedBody.reason === 'too-large' ? 'Profile payload is too large.' : 'Invalid profile payload.',
      parsedBody.reason === 'too-large' ? 413 : 400,
    );
  }
  const profile = NormalizeProfile(parsedBody.value);
  if (!profile) return ErrorResponse(request, env, 'Invalid profile payload.', 400);

  const now = new Date().toISOString();
  const db = RequireDatabase(env);
  // Removed answers are cleared too, in case the previous Worker wrote them during deployment.
  await db
    .prepare(`
      UPDATE app_users
      SET
        age_range = ?,
        gender = ?,
        nationality = NULL,
        chronic_diagnoses_json = NULL,
        smoking_status = NULL,
        smoking_frequency_json = NULL,
        alcohol_status = NULL,
        alcohol_frequency_json = NULL,
        profile_json = ?,
        profile_completed_at = COALESCE(profile_completed_at, ?),
        updated_at = ?
      WHERE id = ?
    `)
    .bind(
      profile.ageRange || null,
      profile.gender || null,
      profile.ageRange || profile.gender
        ? JSON.stringify({ ageRange: profile.ageRange || undefined, gender: profile.gender || undefined })
        : null,
      now,
      now,
      session.sub,
    )
    .run();

  const user = await GetUserById(env, session.sub);
  return JsonResponse(request, env, { user: ToPublicUser(user, await EnsureAccountSubjectId(RequireDatabase(env), user.id)) });
}

// Both answers are optional. Other fields, including those older clients send, are ignored.
function NormalizeProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { ageRange = '', gender = '' } = input;
  return ageRanges.has(ageRange) && genders.has(gender) ? { ageRange, gender } : null;
}
