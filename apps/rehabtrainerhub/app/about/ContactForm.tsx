'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { TurnstileWidget } from '@rehab-trainer/ui/components/TurnstileWidget';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const maximumMessageLength = 2000;
type SendState = 'editing' | 'sending' | 'sent' | 'limited' | 'failed';

export function ContactForm() {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).contact;
  const [state, setState] = useState<SendState>('editing');
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [isVerificationSlow, setIsVerificationSlow] = useState(false);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const handleToken = useCallback((next: string | null) => setToken(next), []);

  useEffect(() => {
    if (state === 'sent' || state === 'limited' || state === 'failed') statusRef.current?.focus();
  }, [state]);

  // Blocked or failed verification would otherwise leave a disabled button without a reason.
  useEffect(() => {
    if (!siteKey || token) { setIsVerificationSlow(false); return; }
    const timer = window.setTimeout(() => setIsVerificationSlow(true), 10_000);
    return () => window.clearTimeout(timer);
  }, [token, resetKey]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const fields = new FormData(event.currentTarget);
    setState('sending');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: fields.get('topic'), email: fields.get('email'), message: fields.get('message'),
          extra: fields.get('extra'), turnstileToken: token }),
      });
      setState(response.ok ? 'sent' : response.status === 429 ? 'limited' : 'failed');
      if (response.ok) return;
    } catch {
      setState('failed');
    }
    setToken(null);
    setResetKey(current => current + 1);
  };

  if (state === 'sent') return <p role="status" tabIndex={-1} ref={statusRef}>{copy.sent}</p>;

  return (
    <form className="contact-form" onSubmit={send}>
      <label className="admin-field">
        <span>{copy.topic}</span>
        <select name="topic" defaultValue="privacy">
          <option value="privacy">{copy.topicPrivacy}</option>
          <option value="problem">{copy.topicProblem}</option>
          <option value="other">{copy.topicOther}</option>
        </select>
      </label>
      <label className="admin-field">
        <span>{copy.email}</span>
        <input name="email" type="email" autoComplete="email" maxLength={254} pattern=".+@.+\..+" title={copy.emailFormat} required />
      </label>
      <label className="admin-field">
        <span>{copy.message}</span>
        <textarea name="message" rows={5} maxLength={maximumMessageLength} required aria-describedby="contact-message-note" />
      </label>
      <p id="contact-message-note">{copy.note}</p>
      <input className="contact-form-trap" name="extra" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {siteKey && <TurnstileWidget action="contact" language={language === 'en' ? 'en' : 'zh-TW'} onTokenChange={handleToken} resetKey={resetKey} siteKey={siteKey} />}
      {(state === 'limited' || state === 'failed') && (
        <p className="contact-form-error" role="alert" tabIndex={-1} ref={statusRef}>{state === 'limited' ? copy.limited : copy.failed}</p>
      )}
      {isVerificationSlow && <p role="status">{copy.verifying}</p>}
      <button className="admin-button admin-button-primary" type="submit" disabled={state === 'sending' || Boolean(siteKey && !token)}>
        {state === 'sending' ? copy.sending : copy.send}
      </button>
    </form>
  );
}
