'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AuthPanel } from '@rehab-trainer/ui/components/AuthPanel';
import { AccountAvatar } from '@rehab-trainer/ui/components/AccountAvatar';
import { RehabFooter } from '@rehab-trainer/ui/components/RehabFooter';
import {
  authChangedEvent,
  authTokenKey,
  GetAuthToken,
  GetAuthUserIdFromToken,
  ConfigureRemoteTrainingRecordVerification,
  StartRemoteTrainingRecordRetries,
  type AuthUser,
} from '@rehab-trainer/ui/auth/authClient';
import {
  NextIdentityEpoch, NextSessionState, type SessionCheckOutcome, type SessionState,
} from '@rehab-trainer/ui/auth/identityGuard';
import { PwaRegistration } from '@rehab-trainer/ui/pwa';
import { GetOrCreateSubjectId } from '@rehab-trainer/ui/storage/subjectId';
import { ThemeButton } from './ThemeButton';
import { hubLocalName, hubName } from './hubBrand';
import { GetHubUiCopy } from './i18n';
import { HubLanguageProvider, useHubLanguage } from './i18n/HubLanguage';
import { siteUrls } from './siteUrls';
import { useHubTourAutoStart } from './tour/hubTour';

const navigationHrefs = ['/', '/progress/', '/qa/', '/download/'] as const;
const navigationIcons = ['home', 'monitoring', 'menu_book', 'download'] as const;

// The bundled Material Symbols subset only contains outlined glyphs.
const filledNavigationPaths = {
  '/': 'M2 11 12 2l10 9h-3v10h-5v-7h-4v7H5V11Z',
  '/progress/': 'M3 14h4v7H3zM10 9h4v12h-4zM17 3h4v18h-4z',
  '/qa/': 'M2 4q5-2 9 1v15q-4-3-9-1zM22 4q-5-2-9 1v15q4-3 9-1z',
  '/download/': 'M9 2h6v9h4l-7 7-7-7h4zM3 19h18v3H3z',
};

function IsStaffUser(user: AuthUser | null): boolean {
  const role = (user as (AuthUser & { role?: unknown }) | null)?.role;
  return role === 'therapist' || role === 'admin';
}

interface HubAuthContextValue {
  user: AuthUser | null;
  /** Without a user, only 'known' means a guest. A failed check can hide a member. */
  sessionState: SessionState;
  /** Opens the account menu, and the sign-in window for a guest. */
  openAccount: () => void;
}

const hubAuthContext = createContext<HubAuthContextValue>({ user: null, sessionState: 'checking', openAccount: () => {} });

export function useHubAuth() {
  return useContext(hubAuthContext);
}

export function HubShell({ children }: { children: ReactNode }) {
  return (
    <HubLanguageProvider>
      <HubShellContent>{children}</HubShellContent>
    </HubLanguageProvider>
  );
}

function HubShellContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>('checking');
  const handleSessionChecked = useCallback((outcome: SessionCheckOutcome) => {
    setSessionState(current => NextSessionState(current, outcome));
  }, []);
  const [signInRequest, setSignInRequest] = useState(0);
  const openAccount = useCallback(() => {
    setIsAccountOpen(true);
    setSignInRequest(count => count + 1);
    accountButtonRef.current?.focus();
  }, []);
  const [identityEpoch, setIdentityEpoch] = useState(0);
  const identityIdRef = useRef<string | null>(null);
  const handleAuthChange = useCallback((nextUser: AuthUser | null) => {
    const nextUserId = nextUser?.id ?? null;
    const previousUserId = identityIdRef.current;
    identityIdRef.current = nextUserId;
    setIdentityEpoch(epoch => NextIdentityEpoch(epoch, previousUserId, nextUserId));
    setUser(nextUser);
    if (nextUser) setSessionState('known');
  }, []);
  const { language, locale, setLanguage } = useHubLanguage();
  const isStaff = IsStaffUser(user);
  const isTrainingRoute = pathname === '/train' || pathname.startsWith('/train/');
  const copy = GetHubUiCopy(language).navigation;
  const nextLanguage = language === 'en' ? 'zh' : 'en';

  useHubTourAutoStart(language);

  useEffect(() => {
    const handleStoredIdentity = () => {
      if (identityIdRef.current !== null
        && identityIdRef.current !== GetAuthUserIdFromToken(GetAuthToken())) handleAuthChange(null);
      // The account panel checks the session again after this event.
      if (identityIdRef.current === null) {
        setSessionState(current => current === 'failed' || GetAuthToken() ? 'checking' : current);
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === authTokenKey || event.key === null) handleStoredIdentity();
    };
    window.addEventListener(authChangedEvent, handleStoredIdentity);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(authChangedEvent, handleStoredIdentity);
      window.removeEventListener('storage', handleStorage);
    };
  }, [handleAuthChange]);

  useEffect(() => {
    GetOrCreateSubjectId();
    return StartRemoteTrainingRecordRetries();
  }, []);

  useEffect(() => {
    ConfigureRemoteTrainingRecordVerification({
      enabled: process.env.NEXT_PUBLIC_TURNSTILE_RECORDS_REQUIRED === '1',
      locale,
      siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    });
    return () => ConfigureRemoteTrainingRecordVerification({ enabled: false });
  }, [locale]);

  useEffect(() => {
    setIsAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isAccountOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.auth-dialog')) return;
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setIsAccountOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('.auth-dialog'))) return;
      if (event.key !== 'Escape') return;
      if (accountMenuRef.current?.contains(document.activeElement)) accountButtonRef.current?.focus();
      setIsAccountOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAccountOpen]);

  return (
    <hubAuthContext.Provider value={{ user, sessionState, openAccount }}>
      <div className={`hub-shell${isTrainingRoute ? ' hub-shell-training' : ''}`} data-bottom-sheet-page>
        <PwaRegistration />
        {!isTrainingRoute && (
          <a className="hub-skip-link" href="#main-content">
            {language === 'en' ? 'Skip to main content' : '跳至主要內容'}
          </a>
        )}
        {!isTrainingRoute && (
          <header className="hub-header">
            <Link className="hub-brand" href="/" aria-label={`${hubLocalName} ${hubName}`}>
              <Image src="/icons/hub-96.png" alt="" width={42} height={42} priority />
              <span>
                <strong>{hubLocalName}</strong>{' '}
                <small lang="en">{hubName}</small>
              </span>
            </Link>

            <nav className="hub-nav" aria-label={copy.navigationLabel}>
              {navigationHrefs.map((href, index) => {
                const isActive = href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(href);
                return (
                  <Link
                    aria-label={copy.navigationItems[index]}
                    aria-current={isActive ? 'page' : undefined}
                    className={isActive ? 'is-active' : ''}
                    href={href}
                    key={href}
                  >
                    <span className="material-symbols-outlined hub-nav-icon" aria-hidden="true">
                      {navigationIcons[index]}
                    </span>
                    {isActive && <svg aria-hidden="true" className="hub-nav-filled-icon" viewBox="0 0 24 24" fill="currentColor">
                      <path d={filledNavigationPaths[href]} />
                    </svg>}
                    <span className="hub-nav-label">{copy.navigationItems[index]}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="hub-header-actions">
              <ThemeButton labels={copy.themeLabels} />
              <button
                aria-label={copy.switchLanguage}
                className="hub-language-toggle"
                onClick={() => setLanguage(nextLanguage)}
                title={copy.switchLanguage}
                type="button"
              >
                <img
                  alt=""
                  aria-hidden="true"
                  src={language === 'en' ? '/assets/flags/us.svg' : '/assets/flags/tw.svg'}
                />
                <span className="sr-only">{copy.flagLabel}</span>
              </button>

              <div className="account-menu" ref={accountMenuRef}>
                <button
                  aria-controls="hub-account-panel"
                  aria-expanded={isAccountOpen}
                  aria-label={`${user ? user.displayName : copy.signIn} (${copy.accountMenu})`}
                  className={`account-menu-button ${user ? 'is-signed-in' : ''}`}
                  onClick={() => setIsAccountOpen((open) => !open)}
                  ref={accountButtonRef}
                  title={user ? user.displayName : copy.accountMenu}
                  type="button"
                >
                  <AccountAvatar
                    alt=""
                    avatarUrl={user?.avatarUrl}
                    className="account-avatar"
                    fallback={<span className="material-symbols-outlined" aria-hidden="true">account_circle</span>}
                  />
                  <span className="account-button-label">{user ? user.displayName : copy.signIn}</span>
                </button>

                <div
                  className="account-popover"
                  hidden={!isAccountOpen}
                  id="hub-account-panel"
                >
                  {user && <p className="account-name">{user.displayName}</p>}
                  {user && (
                    <Link
                      aria-current={pathname.startsWith('/developer/') ? 'page' : undefined}
                      className="account-admin-link"
                      href="/developer/"
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">extension</span>
                      {copy.developer}
                    </Link>
                  )}
                  {isStaff && (
                    <Link
                      aria-current={pathname.startsWith('/admin/') ? 'page' : undefined}
                      className="account-admin-link"
                      href="/admin/"
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">clinical_notes</span>
                      {copy.admin}
                    </Link>
                  )}
                  <AuthPanel
                    apiBase={siteUrls.hub}
                    appName={hubName}
                    className="hub-auth-panel"
                    locale={locale}
                    onAuthChange={handleAuthChange}
                    onSessionChecked={handleSessionChecked}
                    privacyHref={`${siteUrls.hub}/privacy/`}
                    signInRequest={signInRequest}
                    turnstileSiteKey={
                      process.env.NEXT_PUBLIC_TURNSTILE_AUTH_REQUIRED === '1'
                        ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
                        : undefined
                    }
                  />
                </div>
              </div>
            </div>
          </header>
        )}

        <div className={`hub-content${isTrainingRoute ? ' hub-content-training' : ''}`}>
          <div
            className={`hub-route-transition${isTrainingRoute ? ' hub-route-transition-training' : ''}`}
            key={pathname}
          >
            <Fragment key={identityEpoch}>{children}</Fragment>
          </div>
        </div>
        {!isTrainingRoute && (
          <RehabFooter
            aboutHref="/about/"
            appName="Rehab Trainer Hub"
            className="hub-footer"
            developerHref="/developer/"
            downloadHref="/download/"
            innerClassName="hub-footer-inner"
            privacyHref="/privacy/"
            showRights={false}
            labels={{
              about: language === 'en' ? 'About' : '關於本站',
              hub: copy.footer.hub,
              developer: copy.footer.developer,
              download: copy.footer.download,
              privacy: copy.footer.privacy,
              repo: 'GitHub',
              disclaimer: copy.footer.disclaimer,
              navigation: copy.footer.navigation,
            }}
          />
        )}
      </div>
    </hubAuthContext.Provider>
  );
}
