import { type FormEvent, type KeyboardEvent, type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  authChangedEvent,
  authTokenKey,
  type AuthLocale,
  type AuthUser,
  type RehabProfile,
  BuildAuthStartUrl,
  ClearAuthToken,
  DeleteAuthAccount,
  FetchCurrentAuthUser,
  FetchSharedAuthSession,
  GetAuthApiOrigin,
  GetAuthToken,
  GetAuthUserIdFromToken,
  IsAuthSessionMessage,
  LoginPasswordAccount,
  LogoutAuthSession,
  OpenAuthPopup,
  RegisterPasswordAccount,
  SaveAuthProfile,
  SetAuthToken,
} from '../auth/authClient';
import { CreateIdentityGuard, type SessionCheckOutcome } from '../auth/identityGuard';
import { TurnstileWidget } from './TurnstileWidget';

interface AuthPanelProps {
  apiBase?: string;
  appName?: string;
  className?: string;
  locale?: AuthLocale;
  privacyHref?: string;
  onAuthChange?: (user: AuthUser | null) => void;
  /** Called when a session check ends. Only 'answered' says whether someone is signed in. */
  onSessionChecked?: (outcome: SessionCheckOutcome) => void;
  /** Each new number opens the sign-in window from outside the panel. */
  signInRequest?: number;
  turnstileSiteKey?: string;
}

type AccountDialogMode = 'register' | 'login';

const text = {
  zhTW: {
    statusGuest: '不用登入也可以訓練；登入後可跨裝置查看帳號紀錄與進度。',
    statusSignedIn: '已登入',
    loading: '檢查登入狀態中',
    authEntry: '註冊/登入',
    loginGoogle: '使用 Google 登入',
    logout: '登出',
    accountData: '帳號資料',
    privacyTitle: '隱私權政策與資料蒐集說明',
    privacyIntro:
      '註冊/登入後可以跨裝置保存與查看訓練紀錄。送出前請確認你了解以下資料蒐集方式。',
    privacyItems: [
      '蒐集者是居家訓練網。資料只用來提供帳號與紀錄功能，以及改善網站（包含查看成績是否隨練習改變），不用於研究。',
      '帳號資料（名稱、email、登入服務代號）用來登入與辨識同一位使用者。',
      '訓練紀錄包含活動、設定、時間、成績、有沒有玩完、裝置類型、操作方式、介面語言和遊玩時長，以及你對難度和想不想再玩的回答。',
      '年齡層和性別可以不填。本站不收病史、抽菸、喝酒或國籍。',
      '管理員和負責你帳號的授權人員看得到你的名稱、email 與訓練紀錄。',
      '每回合明細，以及相機活動的座標，會以隨機代號存成檔案。影像不會保存。',
      '資料存放在 Cloudflare 與 pCloud（歐盟），保存到你刪除帳號為止；已封存的明細檔案除外。',
      '你可以隨時查看或修改填過的資料，也可以刪除帳號。',
      '未登入時，紀錄會以這個瀏覽器的隨機代號保存；登入後的紀錄則連到帳號。',
    ],
    privacyPolicyLink: '開啟完整隱私權政策',
    agree: '我已閱讀並同意',
    authTitleRegister: '註冊 Rehab Trainer Hub',
    authTitleLogin: '登入 Rehab Trainer Hub',
    dividerOr: '或',
    cancel: '取消',
    accountIntroRegister: '建立帳號後可以跨裝置保存訓練紀錄。',
    accountIntroLogin: '登入後可以跨裝置保存與查看訓練紀錄。',
    accountDisplayName: '姓名',
    accountEmail: 'Email',
    accountPassword: '密碼',
    accountPasswordHelp: '密碼至少 8 個字元。',
    accountCreateSubmit: '註冊',
    accountLoginSubmit: '登入',
    switchToLogin: '已有帳號？',
    switchToLoginAction: '登入',
    switchToRegister: '還沒有帳號？',
    switchToRegisterAction: '註冊',
    accountInvalid: '請填寫姓名、有效 email 與至少 8 個字元的密碼。',
    accountFailed: '帳號登入或建立失敗，請確認資料後再試一次。',
    accountCreated: '帳號建立完成，請使用同一組 email 與密碼登入。',
    verificationRequired: '請先完成人機驗證。',
    privacyRequired: '請先閱讀並同意隱私權政策與資料蒐集說明。',
    profileTitle: '帳號資料',
    profileIntro: '兩項都可以不填，只用來了解哪些人在使用、改善網站。未滿 18 歲請不要填。',
    ageRange: '年齡層',
    gender: '性別',
    notProvided: '不填',
    saveProfile: '儲存',
    saving: '儲存中',
    loginFailed: '登入流程無法開始，請稍後再試。',
    profileFailed: '資料儲存失敗，請稍後再試。',
    deleteTitle: '刪除帳號',
    deleteIntro: '會刪除帳號、年齡層、性別和所有連到帳號的訓練紀錄。',
    deleteAccount: '刪除帳號',
    deleteWarning: '刪除後無法復原。已封存的明細檔案會保留，但只有隨機代號。',
    deleteConfirm: '永久刪除',
    deleting: '刪除中',
    deleteKeep: '保留帳號',
    deleteBlocked: '這個帳號有管理或投稿資料，無法在這裡刪除。請聯絡管理員。',
    deleteFailed: '刪除沒有完成，部分檔案可能已刪除。請再試一次。',
    accountDeleted: '帳號已刪除。',
  },
  en: {
    statusGuest: 'You can train without signing in; sign in to view account records and progress across devices.',
    statusSignedIn: 'Signed in',
    loading: 'Checking sign-in status',
    authEntry: 'Sign up / sign in',
    loginGoogle: 'Sign in with Google',
    logout: 'Sign out',
    accountData: 'Account data',
    privacyTitle: 'Privacy Policy and Data Collection Notice',
    privacyIntro:
      'Sign-up/sign-in lets you save and view training records across devices. Confirm you understand this data collection before submitting.',
    privacyItems: [
      'Rehab Trainer Hub collects this data. It is used only to provide accounts and records and to improve the site, including checking whether results change with practice, not for research.',
      'Account data (name, email and sign-in service identifier) is used to sign you in and recognize the same user.',
      'Training records include the activity, settings, time, results, whether you finished, device type, input method, interface language and play time, plus your answers about difficulty and playing again.',
      'Age group and gender are optional. The site does not collect medical history, smoking, alcohol or nationality.',
      'Administrators and authorized staff assigned to your account can see your name, email and training records.',
      'Round-by-round details and coordinates from camera activities are saved as files under a random identifier. Images are not stored.',
      'Data is stored with Cloudflare and pCloud (EU) until you delete your account, except archived detail files.',
      'You can view or change your answers at any time, and you can delete your account.',
      'Without sign-in, records are saved under a random identifier in this browser. Signed-in records are linked to the account.',
    ],
    privacyPolicyLink: 'Open full privacy policy',
    agree: 'I have read and agree',
    authTitleRegister: 'Sign up for Rehab Trainer Hub',
    authTitleLogin: 'Sign in to Rehab Trainer Hub',
    dividerOr: 'or',
    cancel: 'Cancel',
    accountIntroRegister: 'Create an account to save training records across devices.',
    accountIntroLogin: 'Sign in to save and view training records across devices.',
    accountDisplayName: 'Name',
    accountEmail: 'Email',
    accountPassword: 'Password',
    accountPasswordHelp: 'Use at least 8 characters.',
    accountCreateSubmit: 'Sign up',
    accountLoginSubmit: 'Sign in',
    switchToLogin: 'Already have an account?',
    switchToLoginAction: 'Sign in',
    switchToRegister: "Don't have an account?",
    switchToRegisterAction: 'Sign up',
    accountInvalid: 'Enter a name, valid email, and a password with at least 8 characters.',
    accountFailed: 'Account sign-in or creation failed. Check the details and try again.',
    accountCreated: 'Account created. Sign in with the same email and password.',
    verificationRequired: 'Complete the human verification first.',
    privacyRequired: 'Read and agree to the privacy policy and data collection notice first.',
    profileTitle: 'Account data',
    profileIntro: 'Both answers are optional. They only help us understand who uses the site and improve it. If you are under 18, please leave them blank.',
    ageRange: 'Age group',
    gender: 'Gender',
    notProvided: 'Not provided',
    saveProfile: 'Save',
    saving: 'Saving',
    loginFailed: 'Sign-in could not start. Please try again later.',
    profileFailed: 'Profile could not be saved. Please try again later.',
    deleteTitle: 'Delete account',
    deleteIntro: 'This deletes the account, age group, gender and every training record linked to it.',
    deleteAccount: 'Delete account',
    deleteWarning: 'This cannot be undone. Archived detail files are kept under a random identifier.',
    deleteConfirm: 'Delete permanently',
    deleting: 'Deleting',
    deleteKeep: 'Keep account',
    deleteBlocked: 'This account manages the site or has submitted content, so it cannot be deleted here. Contact an administrator.',
    deleteFailed: 'Deletion did not finish. Some files may already be gone. Please try again.',
    accountDeleted: 'Account deleted.',
  },
} as const;

const ageRanges = ['18-29', '30-39', '40-49', '50-59', '60-69', '70-79', '80+'];
const genderOptions = [
  { value: 'woman', zhTW: '女性', en: 'Woman' },
  { value: 'man', zhTW: '男性', en: 'Man' },
  { value: 'nonbinary', zhTW: '非二元', en: 'Non-binary' },
  { value: 'preferNotToSay', zhTW: '不提供', en: 'Prefer not to say' },
] as const;
const authSessionCheckTimeoutMs = 5_000;

function CreateEmptyProfile(): RehabProfile {
  return { ageRange: '', gender: '' };
}

function CreateEmptyAccountForm() {
  return {
    displayName: '',
    email: '',
    password: '',
  };
}

function ToTextKey(locale: AuthLocale | undefined): keyof typeof text {
  return locale === 'en' ? 'en' : 'zhTW';
}

function NormalizeProfile(profile: RehabProfile | undefined): RehabProfile {
  return {
    ageRange: ageRanges.includes(profile?.ageRange ?? '') ? profile!.ageRange : '',
    gender: profile?.gender ?? '',
  };
}

function IsDialogBackdropClick(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const bounds = event.currentTarget.getBoundingClientRect();
  return event.clientX < bounds.left || event.clientX > bounds.right
    || event.clientY < bounds.top || event.clientY > bounds.bottom;
}

function HandleDialogKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key === 'Escape') event.stopPropagation();
  if (event.key !== 'Tab') return;
  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]')]
    .filter(element => element.checkVisibility());
  const first = controls[0];
  const last = controls.at(-1);
  if ((!event.shiftKey && document.activeElement === last) || (event.shiftKey && document.activeElement === first)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

export function AuthPanel({
  apiBase,
  appName = 'Rehab Trainer Hub',
  className,
  locale,
  privacyHref,
  onAuthChange,
  onSessionChecked,
  signInRequest = 0,
  turnstileSiteKey,
}: AuthPanelProps) {
  const labels = text[ToTextKey(locale)];
  const [user, setUser] = useState<AuthUser | null>(null);

  const [error, setError] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [accountDialogMode, setAccountDialogMode] = useState<AccountDialogMode | null>(null);
  const [accountForm, setAccountForm] = useState(CreateEmptyAccountForm);
  const [accountError, setAccountError] = useState('');
  const [isSubmittingAccount, setIsSubmittingAccount] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isAccountDeleted, setIsAccountDeleted] = useState(false);
  const [profile, setProfile] = useState<RehabProfile>(CreateEmptyProfile);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const profileOwnerIdRef = useRef<string | null>(null);
  const loadUserGenerationRef = useRef(0);
  const loadUserAbortRef = useRef<AbortController | null>(null);
  const accountDialogRef = useRef<HTMLDialogElement>(null);
  const profileDialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const profileErrorRef = useRef<HTMLParagraphElement>(null);
  const accountCheckRef = useRef(false);
  const handledSignInRequest = useRef(signInRequest);
  const authOrigin = useMemo(() => GetAuthApiOrigin(apiBase), [apiBase]);
  const resolvedPrivacyHref = useMemo(() => {
    if (privacyHref) return privacyHref;
    return authOrigin ? `${authOrigin}/privacy/` : '/privacy/';
  }, [authOrigin, privacyHref]);

  const applyLoadedUser = useCallback((nextUser: AuthUser | null) => {
    if (profileOwnerIdRef.current !== (nextUser?.id ?? null)) {
      setProfile(CreateEmptyProfile());
      setIsProfileOpen(false);
      setIsSavingProfile(false);
      setIsConfirmingDelete(false);
      setIsDeleting(false);
      setError('');
    }
    profileOwnerIdRef.current = nextUser?.id ?? null;
    setUser(nextUser);
    onAuthChange?.(nextUser);
    if (!nextUser) return;

    setIsAccountDeleted(false);
    setPrivacyAccepted(false);
    setAccountDialogMode(null);
    setAccountForm(CreateEmptyAccountForm());
    setAccountError('');
  }, [onAuthChange]);

  const cancelLoadUser = useCallback(() => {
    loadUserGenerationRef.current += 1;
    loadUserAbortRef.current?.abort();
    loadUserAbortRef.current = null;
  }, []);

  const loadUser = useCallback(async (): Promise<AuthUser | null> => {
    cancelLoadUser();
    const generation = loadUserGenerationRef.current;
    const controller = new AbortController();
    loadUserAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, authSessionCheckTimeoutMs);
    setError('');
    let token = GetAuthToken();
    let nextUser: AuthUser | null = null;
    let outcome: SessionCheckOutcome = 'failed';
    try {
      nextUser = await FetchCurrentAuthUser(apiBase, controller.signal);
      if (GetAuthToken() !== token) return null;
      if (!nextUser && !controller.signal.aborted) {
        const sharedSession = await FetchSharedAuthSession(apiBase, controller.signal);
        if (GetAuthToken() !== token) return null;
        if (sharedSession && !controller.signal.aborted) {
          SetAuthToken(sharedSession.token, false);
          token = GetAuthToken();
          nextUser = sharedSession.user;
        }
      }
      if (!controller.signal.aborted) outcome = 'answered';
    } catch (loadError) {
      if (!controller.signal.aborted) {
        console.warn('Unable to load auth user.', loadError);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (loadUserAbortRef.current === controller) loadUserAbortRef.current = null;
    }
    if (GetAuthToken() !== token || generation !== loadUserGenerationRef.current) return null;
    if (controller.signal.aborted && !timedOut) return null;
    applyLoadedUser(nextUser);
    accountCheckRef.current = false;
    setIsCheckingSession(false);
    onSessionChecked?.(outcome);
    return nextUser;
  }, [apiBase, applyLoadedUser, cancelLoadUser, onSessionChecked]);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  useEffect(() => {
    const handleAuthChange = () => {
      if (profileOwnerIdRef.current !== GetAuthUserIdFromToken(GetAuthToken())) applyLoadedUser(null);
      void loadUser();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === authTokenKey || event.key === null) handleAuthChange();
    };
    const handleMessage = (event: MessageEvent) => {
      if (authOrigin && event.origin !== authOrigin) return;
      if (!IsAuthSessionMessage(event.data)) return;
      SetAuthToken(event.data.token, true, event.data.user);
      cancelLoadUser();
      applyLoadedUser(event.data.user);
    };

    window.addEventListener(authChangedEvent, handleAuthChange);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener(authChangedEvent, handleAuthChange);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('message', handleMessage);
      cancelLoadUser();
    };
  }, [applyLoadedUser, authOrigin, cancelLoadUser, loadUser]);

  const isAccountDialogOpen = accountDialogMode !== null;
  useEffect(() => {
    const dialog = isAccountDialogOpen ? accountDialogRef.current : isProfileOpen ? profileDialogRef.current : null;
    if (!dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const hiddenPanel = panelRef.current?.closest<HTMLElement>('[hidden][id]');
    const fallbackFocus = hiddenPanel ? document.querySelector<HTMLElement>(`[aria-controls="${hiddenPanel.id}"]`) : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected && previousFocus !== document.body && previousFocus.checkVisibility()) previousFocus.focus({ preventScroll: true });
      else fallbackFocus?.focus({ preventScroll: true });
    };
  }, [isAccountDialogOpen, isProfileOpen]);

  useEffect(() => {
    if (isProfileOpen && error) profileErrorRef.current?.focus();
  }, [error, isProfileOpen]);

  const openAccountDialog = async (mode: AccountDialogMode = 'login') => {
    if (user || accountCheckRef.current || accountDialogMode) return;
    accountCheckRef.current = true;
    setError('');
    setAccountError('');
    setPrivacyAccepted(false);
    setAccountDialogMode(mode);
    setIsCheckingSession(true);
    await loadUser();
  };

  useEffect(() => {
    // The panel mounts again after a training page, when an old request must not count.
    if (signInRequest === handledSignInRequest.current) return;
    handledSignInRequest.current = signInRequest;
    void openAccountDialog();
  }, [signInRequest]);

  const startGoogleLogin = () => {
    if (!privacyAccepted) {
      setAccountError(labels.privacyRequired);
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setAccountError(labels.verificationRequired);
      return;
    }

    try {
      const authUrl = BuildAuthStartUrl('google', {
        apiBase,
        locale,
        privacyAccepted,
        returnTo: window.location.href,
        turnstileToken: turnstileToken ?? undefined,
      });
      const popup = OpenAuthPopup(authUrl);
      if (!popup) window.location.assign(authUrl);
      closeAccountDialog();
    } catch (loginError) {
      console.warn('Unable to start OAuth login.', loginError);
      setError(labels.loginFailed);
    }
  };

  const closeAccountDialog = () => {
    cancelLoadUser();
    onSessionChecked?.('cancelled');
    accountCheckRef.current = false;
    setIsCheckingSession(false);
    setAccountDialogMode(null);
    setPrivacyAccepted(false);
    setAccountForm(CreateEmptyAccountForm());
    setAccountError('');
    setTurnstileToken(null);
    setTurnstileResetKey((current) => current + 1);
  };

  const submitAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const displayName = accountForm.displayName.trim();
    const email = accountForm.email.trim();
    const password = accountForm.password;
    const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!accountDialogMode) return;
    if (!privacyAccepted) {
      setAccountError(labels.privacyRequired);
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setAccountError(labels.verificationRequired);
      return;
    }
    if (
      !emailIsValid
      || password.length < 8
      || (accountDialogMode === 'register' && (!displayName || !privacyAccepted))
    ) {
      setAccountError(labels.accountInvalid);
      return;
    }

    setIsSubmittingAccount(true);
    setAccountError('');
    try {
      if (accountDialogMode === 'register') {
        await RegisterPasswordAccount(apiBase, {
          displayName,
          email,
          password,
          privacyAccepted: true,
          turnstileToken: turnstileToken ?? undefined,
        });
        setTurnstileToken(null);
        setTurnstileResetKey((current) => current + 1);
        setAccountDialogMode('login');
        setAccountForm({ displayName: '', email, password: '' });
        setAccountError(labels.accountCreated);
        return;
      }
      const session = await LoginPasswordAccount(apiBase, {
        email,
        password,
        turnstileToken: turnstileToken ?? undefined,
      });
      SetAuthToken(session.token);
      cancelLoadUser();
      applyLoadedUser(session.user);
    } catch (submitError) {
      console.warn('Unable to use password account.', submitError);
      setAccountError(labels.accountFailed);
      setTurnstileToken(null);
      setTurnstileResetKey((current) => current + 1);
    } finally {
      setIsSubmittingAccount(false);
    }
  };

  const handleLogout = () => {
    applyLoadedUser(null);
    void LogoutAuthSession(apiBase).catch((logoutError) => {
      console.warn('Unable to clear shared auth session.', logoutError);
      ClearAuthToken();
    });
    ClearAuthToken();
    cancelLoadUser();
  };

  const updateProfile = <K extends keyof RehabProfile>(key: K, value: RehabProfile[K]) => {
    setProfile((current) => ({ ...current, [key]: value }));
  };

  const openProfile = () => {
    setError('');
    setProfile(NormalizeProfile(user?.profile));
    setIsConfirmingDelete(false);
    setIsProfileOpen(true);
  };

  const deleteAccount = async () => {
    if (!user || GetAuthUserIdFromToken(GetAuthToken()) !== user.id) {
      applyLoadedUser(null);
      void loadUser();
      return;
    }
    const isCurrentIdentity = CreateIdentityGuard(GetAuthToken);
    setIsDeleting(true);
    setError('');
    try {
      await DeleteAuthAccount(apiBase, user.id);
      if (isCurrentIdentity()) {
        handleLogout();
        setIsAccountDeleted(true);
      }
    } catch (deleteError) {
      if (!isCurrentIdentity()) return;
      setIsConfirmingDelete(false);
      setError((deleteError as { status?: number }).status === 409 ? labels.deleteBlocked : labels.deleteFailed);
    } finally {
      if (isCurrentIdentity()) setIsDeleting(false);
    }
  };

  const submitProfile = async () => {
    if (!user || GetAuthUserIdFromToken(GetAuthToken()) !== user.id) {
      applyLoadedUser(null);
      void loadUser();
      return;
    }
    const generation = loadUserGenerationRef.current;
    const isCurrentIdentity = CreateIdentityGuard(GetAuthToken);
    setIsSavingProfile(true);
    setError('');
    try {
      const nextUser = await SaveAuthProfile(apiBase, profile, user.id);
      if (!isCurrentIdentity() || generation !== loadUserGenerationRef.current) return;
      setUser(nextUser);
      onAuthChange?.(nextUser);
      setIsProfileOpen(false);
    } catch (saveError) {
      if (!isCurrentIdentity() || generation !== loadUserGenerationRef.current) return;
      console.warn('Unable to save auth profile.', saveError);
      setError(labels.profileFailed);
    } finally {
      if (isCurrentIdentity() && generation === loadUserGenerationRef.current) setIsSavingProfile(false);
    }
  };

  const accountEmailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountForm.email.trim());
  const canRegisterAccount = Boolean(accountForm.displayName.trim())
    && accountEmailIsValid
    && accountForm.password.length >= 8
    && privacyAccepted;
  const canLoginAccount = accountEmailIsValid && accountForm.password.length >= 8;
  const canSubmitAccount = privacyAccepted && (accountDialogMode === 'register' ? canRegisterAccount : canLoginAccount);
  const hasVerification = !turnstileSiteKey || Boolean(turnstileToken);
  const privacyNotice = (
    <>
      <details className="auth-privacy-disclosure">
        <summary>{labels.privacyTitle}</summary>
        <p>{labels.privacyIntro}</p>
        <ul>
          {labels.privacyItems.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p>
          <a className="auth-privacy-link" href={resolvedPrivacyHref} target="_blank" rel="noopener noreferrer">
            {labels.privacyPolicyLink}
          </a>
        </p>
      </details>
      <label className="auth-checkbox-row">
        <input
          checked={privacyAccepted}
          onChange={(event) => setPrivacyAccepted(event.target.checked)}
          type="checkbox"
        />
        <span>{labels.agree}</span>
      </label>
    </>
  );

  return (
    <section className={`auth-panel ${className ?? ''}`} aria-label={`${appName} account`} ref={panelRef}>
      <div className="auth-panel-actions">
        {user ? (
          <>
            <button className="auth-button auth-button-secondary" type="button" onClick={openProfile}>
              {labels.accountData}
            </button>
            <button className="auth-button auth-button-secondary" type="button" onClick={handleLogout}>
              {labels.logout}
            </button>
          </>
        ) : (
          <button className="auth-button auth-button-primary" type="button" onClick={() => void openAccountDialog()}>
            {labels.authEntry}
          </button>
        )}
      </div>

      {isAccountDeleted && <p className="auth-panel-note" role="status">{labels.accountDeleted}</p>}
      {error && !isProfileOpen && <p className="auth-panel-error" role="alert">{error}</p>}

      {accountDialogMode && createPortal(
          <dialog className="auth-dialog auth-account-dialog" ref={accountDialogRef} aria-labelledby="auth-account-title"
            onKeyDown={HandleDialogKeyDown}
            onClick={event => { if (IsDialogBackdropClick(event)) closeAccountDialog(); }}
            onCancel={event => { event.preventDefault(); event.stopPropagation(); closeAccountDialog(); }}>
            <div className="auth-dialog-header">
            <h2 id="auth-account-title">
              {accountDialogMode === 'register' ? labels.authTitleRegister : labels.authTitleLogin}
            </h2>
              <button className="auth-dialog-close auth-button auth-button-secondary" type="button" onClick={closeAccountDialog} autoFocus>{labels.cancel}</button>
            </div>
            <div className="auth-dialog-body">
            <p>{accountDialogMode === 'register' ? labels.accountIntroRegister : labels.accountIntroLogin}</p>
            {isCheckingSession ? <p role="status">{labels.loading}</p> : <form className="auth-account-form" onSubmit={submitAccount}>
              {accountDialogMode === 'login' && (
                <>
                  {privacyNotice}
                  <TurnstileWidget
                    action="auth"
                    language={locale}
                    onTokenChange={setTurnstileToken}
                    resetKey={turnstileResetKey}
                    siteKey={turnstileSiteKey}
                  />
                  <button className="auth-provider-button" disabled={!privacyAccepted || !hasVerification} type="button" onClick={startGoogleLogin}>
                    <img
                      alt=""
                      aria-hidden="true"
                      className="auth-provider-mark"
                      src="/assets/google-logo.jpg"
                    />
                    <span>{labels.loginGoogle}</span>
                  </button>
                  <div className="auth-divider" role="separator">
                    <span>{labels.dividerOr}</span>
                  </div>
                </>
              )}
              {accountDialogMode === 'register' && (
                <label>
                  <span>{labels.accountDisplayName}</span>
                  <input
                    autoComplete="name"
                    required
                    type="text"
                    value={accountForm.displayName}
                    onChange={(event) => setAccountForm((current) => ({ ...current, displayName: event.target.value }))}
                  />
                </label>
              )}
              <label>
                <span>{labels.accountEmail}</span>
                <input
                  autoComplete="email"
                  required
                  type="email"
                  value={accountForm.email}
                  onChange={(event) => setAccountForm((current) => ({ ...current, email: event.target.value }))}
                />
              </label>
              <label>
                <span>{labels.accountPassword}</span>
                <input
                  autoComplete={accountDialogMode === 'register' ? 'new-password' : 'current-password'}
                  minLength={8}
                  required
                  type="password"
                  value={accountForm.password}
                  onChange={(event) => setAccountForm((current) => ({ ...current, password: event.target.value }))}
                />
              </label>
              <p className="auth-panel-note">{labels.accountPasswordHelp}</p>
              {accountDialogMode === 'register' && (
                privacyNotice
              )}
              {accountDialogMode === 'register' && (
                <TurnstileWidget
                  action="auth"
                  language={locale}
                  onTokenChange={setTurnstileToken}
                  resetKey={turnstileResetKey}
                  siteKey={turnstileSiteKey}
                />
              )}
              {accountError && <p className="auth-panel-error" role="alert">{accountError}</p>}
              <div className="auth-dialog-actions">
                <button className="auth-button auth-button-primary" disabled={!canSubmitAccount || !hasVerification || isSubmittingAccount} type="submit">
                  {accountDialogMode === 'register' ? labels.accountCreateSubmit : labels.accountLoginSubmit}
                </button>
              </div>
              <p className="auth-switch-line">
                <span>{accountDialogMode === 'register' ? labels.switchToLogin : labels.switchToRegister}</span>{' '}
                <button
                  className="auth-link-button"
                  type="button"
                  onClick={() => {
                    setAccountDialogMode(accountDialogMode === 'register' ? 'login' : 'register');
                    setAccountError('');
                    setPrivacyAccepted(false);
                    setTurnstileToken(null);
                    setTurnstileResetKey((current) => current + 1);
                  }}
                >
                  {accountDialogMode === 'register' ? labels.switchToLoginAction : labels.switchToRegisterAction}
                </button>
              </p>
              <button className="auth-link-button auth-cancel-link" type="button" onClick={closeAccountDialog}>
                {labels.cancel}
              </button>
            </form>}
            </div>
          </dialog>, document.body
      )}

      {isProfileOpen && createPortal(
          <dialog className="auth-dialog auth-profile-dialog" ref={profileDialogRef} aria-labelledby="auth-profile-title"
            onKeyDown={HandleDialogKeyDown}
            onClick={event => { if (IsDialogBackdropClick(event)) setIsProfileOpen(false); }}
            onCancel={event => { event.preventDefault(); event.stopPropagation(); setIsProfileOpen(false); }}>
            <div className="auth-dialog-header">
            <h2 id="auth-profile-title">{labels.profileTitle}</h2>
              <button className="auth-dialog-close auth-button auth-button-secondary" type="button" onClick={() => setIsProfileOpen(false)} autoFocus>{labels.cancel}</button>
            </div>
            <div className="auth-dialog-body">
            <p>{labels.profileIntro}</p>
            {error && <p className="auth-panel-error" role="alert" tabIndex={-1} ref={profileErrorRef}>{error}</p>}
            <div className="auth-profile-grid">
              <label>
                <span>{labels.ageRange}</span>
                <select value={profile.ageRange} onChange={(event) => updateProfile('ageRange', event.target.value)}>
                  <option value="">{labels.notProvided}</option>
                  {ageRanges.map((range) => <option key={range} value={range}>{range}</option>)}
                </select>
              </label>
              <label>
                <span>{labels.gender}</span>
                <select value={profile.gender} onChange={(event) => updateProfile('gender', event.target.value)}>
                  <option value="">{labels.notProvided}</option>
                  {genderOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option[ToTextKey(locale)]}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="auth-dialog-actions">
              <button className="auth-button auth-button-primary" disabled={isSavingProfile || isDeleting} type="button" onClick={submitProfile}>
                {isSavingProfile ? labels.saving : labels.saveProfile}
              </button>
            </div>

            <h3 className="auth-section-heading">{labels.deleteTitle}</h3>
            <p>{labels.deleteIntro}</p>
            {isConfirmingDelete && <p className="auth-sensitive-warning" role="alert">{labels.deleteWarning}</p>}
            <div className="auth-dialog-actions">
              {isConfirmingDelete ? (
                <>
                  <button className="auth-button auth-button-secondary" disabled={isDeleting} type="button" onClick={() => setIsConfirmingDelete(false)}>
                    {labels.deleteKeep}
                  </button>
                  <button className="auth-button auth-button-danger" disabled={isDeleting} type="button" onClick={deleteAccount}>
                    {isDeleting ? labels.deleting : labels.deleteConfirm}
                  </button>
                </>
              ) : (
                <button className="auth-button auth-button-danger" type="button" onClick={() => { setError(''); setIsConfirmingDelete(true); }}>
                  {labels.deleteAccount}
                </button>
              )}
            </div>
            </div>
          </dialog>, document.body
      )}
    </section>
  );
}
