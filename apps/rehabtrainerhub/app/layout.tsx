import type { Metadata, Viewport } from 'next';
import { CloudflareWebAnalytics } from '@rehab-trainer/ui/components/CloudflareWebAnalytics';
import { ExternalBrowserParameter } from './ExternalBrowserParameter';
import { HubShell } from './HubNavigation';
import { hubLocalName, hubSeoTitle } from './hubBrand';
import { siteDescription } from './seo';
import { siteUrls } from './siteUrls';
import { themeScript } from './hubTheme';
import './globals.css';
import './hubMotion.css';
import '@rehab-trainer/ui/components/BottomSheet.css';
import '@rehab-trainer/ui/components/AuthPanel.css';
import '@rehab-trainer/ui/components/InstallAppPage.css';
import '@rehab-trainer/ui/tour/toutour.css';

const inputModalityScript = `
  addEventListener('pointerdown', () => { document.documentElement.dataset.input = 'pointer'; }, true);
  addEventListener('keydown', event => {
    if (['Tab', 'Enter', ' ', 'Escape', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key) || event.key.startsWith('Arrow')) {
      document.documentElement.dataset.input = 'keyboard';
    }
  }, true);
`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrls.hub),
  title: {
    default: hubSeoTitle,
    template: `%s | ${hubLocalName}`,
  },
  description: siteDescription,
  applicationName: hubLocalName,
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: hubLocalName,
  },
  icons: {
    icon: '/icons/hub-96.png',
    apple: '/icons/apple-touch-icon.png',
  },
  verification: {
    google: '_ZdVR2kZ9xg_TnPtv5tLda3-fJWHLArBNDMpgE5NkZA',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-TW" data-locale="zh-TW" suppressHydrationWarning>
      <head>
        <meta id="hub-theme-color" name="theme-color" content="#fbf6ee" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: inputModalityScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@100..900&display=swap"
          media="(min-width: 1024px)"
          rel="stylesheet"
        />
        <link rel="preload" href="/fonts/material-symbols-hub.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <HubShell>{children}</HubShell>
        <ExternalBrowserParameter />
        <CloudflareWebAnalytics token={process.env.NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN} />
      </body>
    </html>
  );
}
