import {
  ErrorResponse,
  IsValidEmail,
  JsonResponse,
  OptionsResponse,
  RateLimitResponse,
  RejectDisallowedOrigin,
} from '../_lib/auth.js';
import { ReadJsonBody } from '../_lib/request.js';
import { IsTurnstileConfigured, VerifyTurnstileToken } from '../_lib/turnstile.js';

const resendEndpoint = 'https://api.resend.com/emails';
// email.trainerhub.cc is verified in Resend. It sends only; replies go to the visitor.
const sender = '居家訓練網 <contact@email.trainerhub.cc>';
const topics = new Map([['privacy', '資料與隱私'], ['problem', '網站問題'], ['other', '其他']]);
const maximumMessageLength = 2000;
const plainEmailPattern = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[^\s@<>(),;:"[\]]+$/;

export function onRequestOptions({ request, env }) {
  return OptionsResponse(request, env);
}

export async function onRequestPost({ request, env }) {
  const originError = RejectDisallowedOrigin(request, env);
  if (originError) return originError;

  const rateLimitError = await RateLimitResponse(request, env, 'contact', { limit: 5, windowSeconds: 60 * 60 });
  if (rateLimitError) return rateLimitError;

  const body = await ReadJsonBody(request, 16 * 1024);
  if (!body.ok || !body.value || typeof body.value !== 'object') return ErrorResponse(request, env, 'Invalid message.', 400);
  // People never see this field, so only bots fill it in.
  if (ToText(body.value.extra)) return JsonResponse(request, env, { ok: true });

  const topic = topics.get(body.value.topic);
  const email = ToText(body.value.email);
  const message = ToText(body.value.message);
  if (!topic || !IsValidEmail(email) || !plainEmailPattern.test(email) || !message || message.length > maximumMessageLength) {
    return ErrorResponse(request, env, 'Invalid message.', 400);
  }

  if (!env.RESEND_API_KEY || !env.CONTACT_TO_EMAIL || !IsTurnstileConfigured(env)) {
    console.error('RESEND_API_KEY, CONTACT_TO_EMAIL and TURNSTILE_SECRET_KEY must all be set.');
    return ErrorResponse(request, env, 'Contact is unavailable.', 503);
  }

  const verification = await VerifyTurnstileToken(request, env, body.value.turnstileToken, 'contact');
  if (!verification.success) return ErrorResponse(request, env, 'Human verification failed.', 403);

  // Counted last, so invalid requests cannot use up the shared mail quota.
  const quotaError = await RateLimitResponse(request, env, 'contact-daily', { identity: 'all', identityOnly: true, limit: 80, windowSeconds: 24 * 60 * 60 });
  if (quotaError) return quotaError;

  try {
    const response = await fetch(resendEndpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: sender,
        to: env.CONTACT_TO_EMAIL,
        reply_to: email,
        subject: `[居家訓練網] ${topic}`,
        text: `主題：${topic}\nEmail：${email}\n\n${message}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return JsonResponse(request, env, { ok: true });
    console.error(`Resend request failed with status ${response.status}.`);
  } catch (error) {
    console.error('Resend request failed.', error?.name);
  }
  return ErrorResponse(request, env, 'Unable to send the message.', 502);
}

function ToText(value) {
  return typeof value === 'string' ? value.trim() : '';
}
