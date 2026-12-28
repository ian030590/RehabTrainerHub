import { ExecuteTurnstileChallenge } from '../turnstileClient';
import { CreateRuntimeStorageNamespace } from '../storage/runtimeNamespace';
import { ClearAccountSubjectIds, GetOrCreateSubjectId, GetOrCreateSubjectIdForUser, IsSubjectId, SetAccountSubjectId } from '../storage/subjectId';
import {
  DeletePendingRemoteTrainingRecord,
  PutPendingRemoteTrainingRecord,
  ReadPendingRemoteTrainingRecords,
} from '../storage/remoteRecordOutbox';

export type AuthProvider = 'google';
export type AuthLocale = 'zh-TW' | 'en';
export type AuthUserRole = 'patient' | 'therapist' | 'admin';
export type HabitStatus = 'none' | 'current' | 'former';
export type HabitInterval = 'week' | 'month';
export type SmokingUnit = 'packs' | 'cigarettes';
export type AlcoholUnit = 'bottles' | 'cans' | 'cups';

export const authChangedEvent = 'rehab-auth-changed';
export const authMessageType = 'rehabtrainerhub-auth-session';

export const authTokenKey = 'rehabtrainerhub.auth.token';
const runtimeStorageNamespaces = [
  CreateRuntimeStorageNamespace('motor'),
  CreateRuntimeStorageNamespace('vision'),
  CreateRuntimeStorageNamespace('brain'),
  CreateRuntimeStorageNamespace('mouth'),
];
const currentLocalTrainingStorageKeyPrefixes = runtimeStorageNamespaces
  .map((namespace) => namespace.storagePrefix);
const legacyLocalTrainingStorageKeyPrefixes = [
  'motor_trainer_',
  'motor-trainer-',
  'vision_trainer_',
  'vision-trainer-',
  'brain_trainer_',
  'brain-trainer-',
  'mouth_trainer_',
  'mouth-trainer-',
];
const localTrainingStorageKeyPrefixes = [
  ...currentLocalTrainingStorageKeyPrefixes,
  ...legacyLocalTrainingStorageKeyPrefixes,
];
const currentLocalTrainingDatabases = runtimeStorageNamespaces
  .map((namespace) => namespace.trainingRecordsDatabaseName);
const legacyLocalTrainingDatabases = [
  'motor-trainer-training-records',
  'motor_trainer_training_records',
  'vision_trainer_training_records',
  'vision-trainer-training-records',
];
const localTrainingDatabases = [
  ...currentLocalTrainingDatabases,
  ...legacyLocalTrainingDatabases,
];
let remoteRecordVerification = {
  enabled: false,
  locale: 'zh-TW' as AuthLocale,
  siteKey: '',
};

export interface HabitFrequency<Unit extends string> {
  interval: HabitInterval;
  amount: string;
  unit: Unit;
}

export interface RehabProfile {
  /** Empty when not provided. */
  ageRange: string;
  /** Empty when not provided. */
  gender: string;
}

export interface AuthUser {
  id: string;
  subjectId?: string;
  displayName: string;
  email?: string;
  avatarUrl?: string;
  role: AuthUserRole;
  profileCompleted: boolean;
  privacyAcceptedAt?: string;
  profile?: RehabProfile;
}

export interface AuthSessionMessage {
  type: typeof authMessageType;
  token: string;
  user: AuthUser;
}

export interface SharedAuthSession {
  token: string;
  user: AuthUser;
}

export interface PasswordAccountRegisterPayload {
  displayName: string;
  email: string;
  password: string;
  privacyAccepted: boolean;
  turnstileToken?: string;
}

export interface PasswordAccountLoginPayload {
  email: string;
  password: string;
  turnstileToken?: string;
}

export interface RemoteTrainingRecord {
  metadata?: Record<string, string | number>;
  score?: import('../gameScore').GameScore;
  config?: Record<string, unknown>;
  id: string;
  savedAt: string;
  userName: string;
  moduleId: string;
  difficulty?: string;
  gameId?: string;
  trainingDate?: string;
}

export type RemoteTrainingRuntimeId = 'hub' | 'motor' | 'vision' | 'brain' | 'mouth';

export interface RemoteTrainingRecordPayload {
  appId: string;
  runtimeId: RemoteTrainingRuntimeId;
  record: RemoteTrainingRecord;
  officialGameVersion?: string;
  runSessionToken?: string;
  planFollowed?: boolean;
  subjectId?: string;
}

export function ConfigureRemoteTrainingRecordVerification(options: {
  enabled: boolean;
  locale?: AuthLocale;
  siteKey?: string;
}): void {
  remoteRecordVerification = {
    enabled: options.enabled,
    locale: options.locale ?? 'zh-TW',
    siteKey: String(options.siteKey || '').trim(),
  };
}

export async function CreateRemoteTrainingRecordVerificationToken(): Promise<string | undefined> {
  if (!remoteRecordVerification.enabled) return undefined;
  if (!remoteRecordVerification.siteKey) {
    throw new Error('Training record verification is enabled without a Turnstile site key.');
  }
  return ExecuteTurnstileChallenge({
    action: 'records',
    language: remoteRecordVerification.locale,
    siteKey: remoteRecordVerification.siteKey,
  });
}

export interface RehabDailyTask {
  id: string;
  title: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface RehabAchievement {
  id: string;
  title: string;
  requiredDays: number;
  achieved: boolean;
}

export interface RehabRecentModule {
  moduleId: string;
  gameId: string | null;
  playedAt: string | null;
}

export interface RehabPlayCount {
  gameId: string;
  count: number;
  lastPlayedAt: string;
}

export interface RehabProgress {
  serverDate: string;
  timeZone: string;
  startedOn: string | null;
  daysSinceStart: number;
  rehabilitationDays: number;
  totalRehabilitationDays: number;
  weekRehabilitationDays: number;
  recentModules: RehabRecentModule[];
  playCounts?: RehabPlayCount[];
  dailyTasks: RehabDailyTask[];
  achievements: RehabAchievement[];
}

export function GetAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(authTokenKey);
  } catch {
    return null;
  }
}

export function SetAuthToken(token: string, dispatchEvent = true, user?: AuthUser): void {
  CacheAccountSubjectId(user);
  try {
    window.localStorage.setItem(authTokenKey, token);
  } catch {
    // Cookie-backed shared sessions still allow sign-in when storage is unavailable.
  }
  if (dispatchEvent) window.dispatchEvent(new Event(authChangedEvent));
  if (GetAuthUserIdFromToken(token) && GetAuthToken() === token) void FlushPendingRemoteTrainingRecords();
}

export function ClearAuthToken(): void {
  try {
    window.localStorage.removeItem(authTokenKey);
  } catch {
    // Keep logout/session invalidation usable in storage-restricted browsers.
  }
  window.dispatchEvent(new Event(authChangedEvent));
}

export function HasAuthToken(): boolean {
  return Boolean(GetAuthToken());
}

export function GetAuthUserNameFromToken(): string | null {
  const token = GetAuthToken();
  if (!token) return null;

  const [encodedPayload] = token.split('.');
  if (!encodedPayload) return null;

  try {
    const payload = JSON.parse(Base64UrlDecodeUtf8(encodedPayload)) as { name?: unknown; email?: unknown };
    return typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : typeof payload.email === 'string' && payload.email.trim()
        ? payload.email.trim()
        : null;
  } catch {
    return null;
  }
}

function Base64UrlDecodeUtf8(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }

  const percentEncoded = Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join('');
  return decodeURIComponent(percentEncoded);
}

export function NormalizeAuthApiBase(apiBase: string | undefined): string {
  const trimmed = apiBase?.trim() ?? '';
  return trimmed.replace(/\/+$/, '');
}

export function BuildApiUrl(apiBase: string | undefined, path: string): string {
  const normalizedBase = NormalizeAuthApiBase(apiBase);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export function GetAuthApiOrigin(apiBase: string | undefined): string | null {
  if (typeof window === 'undefined') return null;
  const normalizedBase = NormalizeAuthApiBase(apiBase);
  try {
    return new URL(normalizedBase || window.location.origin, window.location.origin).origin;
  } catch {
    return null;
  }
}

export function BuildAuthStartUrl(
  provider: AuthProvider,
  options: {
    apiBase?: string;
    locale?: AuthLocale;
    privacyAccepted: boolean;
    returnTo?: string;
    turnstileToken?: string;
  },
): string {
  const returnTo = options.returnTo ?? window.location.href;
  const url = new URL(BuildApiUrl(options.apiBase, '/api/auth/start'), window.location.origin);
  url.searchParams.set('provider', provider);
  url.searchParams.set('returnTo', returnTo);
  url.searchParams.set('privacyAccepted', options.privacyAccepted ? '1' : '0');
  url.searchParams.set('locale', options.locale ?? 'zh-TW');
  if (options.turnstileToken) {
    url.searchParams.set('turnstileToken', options.turnstileToken);
  }
  return url.toString();
}

export function OpenAuthPopup(url: string): Window | null {
  const width = 560;
  const height = 720;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

  return window.open(
    url,
    'rehabtrainerhub-auth',
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
  );
}

export function IsAuthSessionMessage(value: unknown): value is AuthSessionMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  return message.type === authMessageType && typeof message.token === 'string';
}

export async function FetchCurrentAuthUser(
  apiBase?: string,
  signal?: AbortSignal,
): Promise<AuthUser | null> {
  const token = GetAuthToken();
  if (!token) return null;

  const response = await fetch(BuildApiUrl(apiBase, '/api/auth/me'), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  if (GetAuthToken() !== token || signal?.aborted) return null;
  if (response.status === 401) {
    ClearAuthToken();
    return null;
  }

  if (!response.ok) {
    throw new Error(`Unable to load auth session. Status ${response.status}`);
  }

  const payload = await response.json() as { user?: AuthUser };
  if (GetAuthToken() !== token || signal?.aborted) return null;
  CacheAccountSubjectId(payload.user);
  return payload.user ?? null;
}

export async function FetchSharedAuthSession(
  apiBase?: string,
  signal?: AbortSignal,
): Promise<SharedAuthSession | null> {
  const response = await fetch(BuildApiUrl(apiBase, '/api/auth/session'), {
    credentials: 'include',
    signal,
  });

  if (response.status === 401) return null;

  if (!response.ok) {
    throw new Error(`Unable to load shared auth session. Status ${response.status}`);
  }

  const payload = await response.json() as Partial<SharedAuthSession>;
  CacheAccountSubjectId(payload.user);
  return payload.token && payload.user ? { token: payload.token, user: payload.user } : null;
}

export async function LogoutAuthSession(apiBase?: string): Promise<void> {
  try {
    const token = GetAuthToken();
    await fetch(BuildApiUrl(apiBase, '/api/auth/logout'), {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      method: 'POST',
      credentials: 'include',
    });
  } finally {
    await ClearLocalTrainerData();
    ClearAuthToken();
  }
}

export async function ClearLocalTrainerData(): Promise<void> {
  ClearAccountSubjectIds();
  if (typeof window === 'undefined') return;

  try {
    const keys = Array.from(
      { length: window.localStorage.length },
      (_, index) => window.localStorage.key(index),
    );
    for (const key of keys) {
      if (!key) continue;
      if (localTrainingStorageKeyPrefixes.some((prefix) => key.startsWith(prefix))) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Best-effort shared-device cleanup; logout must still clear the auth token.
  }
  await Promise.allSettled(localTrainingDatabases.map(DeleteIndexedDatabase));
}

function DeleteIndexedDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) {
      resolve();
      return;
    }
    const request = window.indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

async function ParseAuthSessionResponse(response: Response, fallbackMessage: string): Promise<SharedAuthSession> {
  if (!response.ok) {
    throw new Error(`${fallbackMessage}. Status ${response.status}`);
  }

  const payload = await response.json() as Partial<SharedAuthSession>;
  if (!payload.token || !payload.user) {
    throw new Error(`${fallbackMessage}. Missing session payload.`);
  }

  CacheAccountSubjectId(payload.user);
  return { token: payload.token, user: payload.user };
}

export async function RegisterPasswordAccount(
  apiBase: string | undefined,
  payload: PasswordAccountRegisterPayload,
): Promise<void> {
  const response = await fetch(BuildApiUrl(apiBase, '/api/auth/password/register'), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Unable to create account. Status ${response.status}`);
  }
  const result = await response.json() as { user?: AuthUser };
  CacheAccountSubjectId(result.user);
}

export async function LoginPasswordAccount(
  apiBase: string | undefined,
  payload: PasswordAccountLoginPayload,
): Promise<SharedAuthSession> {
  const response = await fetch(BuildApiUrl(apiBase, '/api/auth/password/login'), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  return ParseAuthSessionResponse(response, 'Unable to sign in');
}

export async function SaveAuthProfile(
  apiBase: string | undefined,
  profile: RehabProfile,
  expectedUserId?: string,
): Promise<AuthUser> {
  const token = GetAuthToken();
  if (!token || (expectedUserId !== undefined && GetAuthUserIdFromToken(token) !== expectedUserId)) {
    throw new Error('Unable to save profile.');
  }

  const response = await fetch(BuildApiUrl(apiBase, '/api/auth/profile'), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(profile),
  });

  if (!response.ok) {
    throw new Error(`Unable to save profile. Status ${response.status}`);
  }

  const payload = await response.json() as { user: AuthUser };
  if (GetAuthToken() !== token) throw new Error('Unable to save profile.');
  CacheAccountSubjectId(payload.user);
  return payload.user;
}

/** Deletes the signed-in account and the records linked to it. A failure carries the HTTP status. */
export async function DeleteAuthAccount(apiBase: string | undefined, expectedUserId: string): Promise<void> {
  const token = GetAuthToken();
  if (!token || GetAuthUserIdFromToken(token) !== expectedUserId) throw new Error('Unable to delete account.');
  const response = await fetch(BuildApiUrl(apiBase, '/api/auth/account'), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: 'delete' }),
  });
  if (!response.ok) throw Object.assign(new Error('Unable to delete account.'), { status: response.status });
}

export async function SaveRemoteTrainingRecord(
  apiBase: string | undefined,
  payload: RemoteTrainingRecordPayload,
): Promise<boolean> {
  const token = GetAuthToken();
  let userId = GetAuthUserIdFromToken(token);
  let subjectId = payload.subjectId ?? GetOrCreateSubjectIdForUser(userId);
  try {
    const response = await PostRemoteTrainingRecord(apiBase, payload, subjectId, token,
      await CreateRemoteTrainingRecordVerificationToken());
    if (response.status === 401 && token) {
      ClearAuthToken();
      userId = null;
      subjectId = GetOrCreateSubjectId();
      const guestResponse = await PostRemoteTrainingRecord(apiBase, payload, subjectId, null,
        await CreateRemoteTrainingRecordVerificationToken());
      if (!guestResponse.ok) throw CreateRemoteRecordSaveError(guestResponse.status);
    } else if (!response.ok) {
      throw CreateRemoteRecordSaveError(response.status);
    }
    void FlushPendingRemoteTrainingRecords();
    return true;
  } catch (error) {
    if (ShouldQueueRemoteRecordError(error)) {
      try {
        await PutPendingRemoteTrainingRecord({ apiBase, payload, subjectId, userId });
      } catch {
        // Preserve the original network/server error if browser storage fails.
      }
    }
    throw error;
  }
}

export function StartRemoteTrainingRecordRetries(): () => void {
  const flush = () => { void FlushPendingRemoteTrainingRecords(); };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === authTokenKey && GetAuthUserIdFromToken(GetAuthToken())) flush();
  };
  window.addEventListener('online', flush);
  window.addEventListener('storage', handleStorage);
  flush();
  return () => {
    window.removeEventListener('online', flush);
    window.removeEventListener('storage', handleStorage);
  };
}

let pendingRemoteRecordFlush: Promise<void> | null = null;
let flushAgain = false;

export function FlushPendingRemoteTrainingRecords(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (pendingRemoteRecordFlush) {
    flushAgain = true;
    return pendingRemoteRecordFlush;
  }
  pendingRemoteRecordFlush = (async () => {
    try {
      do {
        flushAgain = false;
        await FlushPendingRemoteTrainingRecordsNow();
      } while (flushAgain);
    } finally {
      pendingRemoteRecordFlush = null;
    }
  })();
  return pendingRemoteRecordFlush;
}

async function FlushPendingRemoteTrainingRecordsNow(): Promise<void> {
  const pendingRecords = await ReadPendingRemoteTrainingRecords();
  for (const pending of pendingRecords) {
    const owner = pending.userId;
    if (owner != null && GetAuthUserIdFromToken(GetAuthToken()) !== owner) continue;
    const subjectId = owner != null ? pending.subjectId : GetOrCreateSubjectId();
    try {
      const turnstileToken = await CreateRemoteTrainingRecordVerificationToken();
      const token = owner != null ? GetAuthToken() : null;
      if (owner != null && GetAuthUserIdFromToken(token) !== owner) continue;
      const response = await PostRemoteTrainingRecord(pending.apiBase, pending.payload, subjectId, token, turnstileToken);
      if (response.status === 401 && token) {
        if (GetAuthToken() === token) ClearAuthToken();
        continue;
      }
      if (response.ok) await DeletePendingRemoteTrainingRecord(pending.key);
      else if (![429, 503].includes(response.status) && response.status < 500) {
        await DeletePendingRemoteTrainingRecord(pending.key);
      }
    } catch {
      return;
    }
  }
}

function PostRemoteTrainingRecord(
  apiBase: string | undefined,
  payload: RemoteTrainingRecordPayload,
  subjectId: string,
  token: string | null,
  turnstileToken: string | undefined,
): Promise<Response> {
  return fetch(BuildApiUrl(apiBase, '/api/records'), {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...payload,
      subjectId,
      turnstileToken,
    }),
  });
}

export function GetAuthUserIdFromToken(token: string | null): string | null {
  if (!token) return null;
  const [encodedPayload] = token.split('.');
  if (!encodedPayload) return null;
  try {
    const payload = JSON.parse(Base64UrlDecodeUtf8(encodedPayload)) as { sub?: unknown };
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

function CacheAccountSubjectId(user?: AuthUser): void {
  // A malformed value must never block sign-in; the server re-issues the ID on the next request.
  if (user?.id && IsSubjectId(user.subjectId)) SetAccountSubjectId(user.id, user.subjectId);
}

function CreateRemoteRecordSaveError(status: number): Error & { status: number } {
  return Object.assign(
    new Error(`Unable to save remote training record. Status ${status}`),
    { status },
  );
}

function ShouldQueueRemoteRecordError(error: unknown): boolean {
  const status = (error as { status?: unknown })?.status;
  return typeof status !== 'number' || status === 429 || status >= 500;
}

export async function GetRemoteTrainingRecords(
  apiBase: string | undefined,
  appId: string,
  options: {
    runtimeId: RemoteTrainingRuntimeId;
    includeGazeSamples?: boolean;
  },
): Promise<RemoteTrainingRecord[] | null> {
  const token = GetAuthToken();
  if (!token) return null;

  const records: RemoteTrainingRecord[] = [];
  let cursor = '';
  const includeGazeSamples = options.includeGazeSamples === true;
  const pageSize = includeGazeSamples ? 5 : 100;
  // Raw eye-tracking pages are intentionally small because one record can be
  // hundreds of KiB. Permit a much larger number of pages for explicit CSV
  // export while still failing loudly if an implausibly large response would
  // otherwise consume unbounded browser memory.
  const maximumPages = includeGazeSamples ? 2000 : 100;
  let pageCount = 0;
  let exceededPaginationLimit = false;

  while (pageCount < maximumPages) {
    pageCount += 1;
    const url = new URL(BuildApiUrl(apiBase, '/api/records'), window.location.origin);
    url.searchParams.set('appId', appId);
    url.searchParams.set('runtimeId', options.runtimeId);
    url.searchParams.set('limit', String(pageSize));
    if (includeGazeSamples) url.searchParams.set('includeGazeSamples', '1');
    if (cursor) url.searchParams.set('cursor', cursor);

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 401) {
      ClearAuthToken();
      return null;
    }
    if (!response.ok) {
      throw new Error(`Unable to load remote training records. Status ${response.status}`);
    }

    const payload = await response.json() as {
      nextCursor?: string;
      records?: RemoteTrainingRecord[];
    };
    records.push(...(payload.records ?? []));
    if (!payload.nextCursor || payload.nextCursor === cursor) break;
    if (pageCount === maximumPages) {
      exceededPaginationLimit = true;
      break;
    }
    cursor = payload.nextCursor;
  }

  if (exceededPaginationLimit) {
    throw new Error('Remote training history exceeds the safe client pagination limit.');
  }

  return records;
}

export async function GetRemoteTrainingRecordCount(
  apiBase: string | undefined,
  appId: string,
  runtimeId: RemoteTrainingRuntimeId,
): Promise<number | null> {
  const token = GetAuthToken();
  if (!token) return null;

  const url = new URL(BuildApiUrl(apiBase, '/api/records'), window.location.origin);
  url.searchParams.set('appId', appId);
  url.searchParams.set('runtimeId', runtimeId);
  url.searchParams.set('count', '1');
  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) {
    ClearAuthToken();
    return null;
  }
  if (!response.ok) {
    throw new Error(`Unable to count remote training records. Status ${response.status}`);
  }

  const payload = await response.json() as { count?: unknown };
  return typeof payload.count === 'number' && Number.isSafeInteger(payload.count)
    ? payload.count
    : 0;
}

export async function FetchRehabProgress(apiBase?: string): Promise<RehabProgress | null> {
  const token = GetAuthToken();
  if (!token) return null;

  const response = await fetch(BuildApiUrl(apiBase, '/api/progress'), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (GetAuthToken() !== token) return null;
  if (response.status === 401) {
    ClearAuthToken();
    return null;
  }

  if (!response.ok) {
    throw new Error(`Unable to load rehabilitation progress. Status ${response.status}`);
  }

  return response.json() as Promise<RehabProgress>;
}
