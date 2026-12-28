import type { Metadata } from 'next';
import { CreatePageJsonLd, CreateSeoMetadata, SerializeJsonLd } from '../seo';
import { PrivacyContent } from './PrivacyContent';

const pageName = '隱私權政策';
const pageDescription = '了解居家訓練網對登入、未登入測驗紀錄、訪客代號、選填資料、保存位置、攝影機的使用方式，以及查看、修改與刪除資料的方法。';

export const metadata: Metadata = CreateSeoMetadata({
  title: pageName,
  description: pageDescription,
  path: '/privacy',
});

export default function PrivacyPage() {
  return (
    <>
      <script
        id="privacy-structured-data"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: SerializeJsonLd(CreatePageJsonLd({
            name: pageName,
            description: pageDescription,
            path: '/privacy',
          })),
        }}
      />
      <PrivacyContent />
    </>
  );
}
