export function CreateIdentityGuard(
  readToken: () => string | null,
  signal?: AbortSignal,
): () => boolean {
  const token = readToken();
  return () => Boolean(token) && token === readToken() && !signal?.aborted;
}

export function NextIdentityEpoch(
  epoch: number,
  previousUserId: string | null,
  nextUserId: string | null,
): number {
  return previousUserId !== null && previousUserId !== nextUserId ? epoch + 1 : epoch;
}

export type SessionState = 'checking' | 'known' | 'failed';
export type SessionCheckOutcome = 'answered' | 'failed' | 'cancelled';

/** An error is not an answer: a member whose check failed must not be taken for a guest. */
export function NextSessionState(current: SessionState, outcome: SessionCheckOutcome): SessionState {
  if (outcome === 'answered' || (outcome === 'cancelled' && current === 'known')) return 'known';
  return 'failed';
}
