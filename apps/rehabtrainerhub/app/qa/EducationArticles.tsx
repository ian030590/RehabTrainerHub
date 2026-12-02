'use client';

import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';

export function EducationArticles() {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).educationArticles;

  return (
    <p className="professional-website-link">
      <a href="https://ian.trainerhub.cc/blog" rel="noopener" target="_blank">
        {copy.blogLink}
        <span className="sr-only"> {copy.opensInNewTab}</span>
      </a>
    </p>
  );
}
