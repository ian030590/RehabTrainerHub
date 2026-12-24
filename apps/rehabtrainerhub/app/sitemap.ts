import type { MetadataRoute } from 'next';
import { siteUrls } from './siteUrls';

export const dynamic = 'force-static';
export const publicSitemapPaths = ['/', '/about/', '/qa/', '/privacy/', '/download/'];

// The day each page's main content last changed. Leave a page out when that day is unknown.
export const pageLastModified: Record<string, string> = {
  '/': '2026-12-24',
  '/about/': '2026-12-24',
  '/qa/': '2026-12-24',
};

export default function Sitemap(): MetadataRoute.Sitemap {
  return publicSitemapPaths.map((path) => ({
    url: new URL(path, siteUrls.hub).href,
    ...(pageLastModified[path] ? { lastModified: pageLastModified[path] } : {}),
  }));
}
