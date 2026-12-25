import { faceList } from './data/faces';
import { useT } from './i18n/useT';

/** A drawn, invented person. The description says what the face looks like and never the name. */
export function Face({ id, decorative = false }: { id: number; decorative?: boolean }) {
  const { lang } = useT();
  const face = faceList[id];
  // The markup is this game's own drawing from data/faces.ts. It is inline so the dark theme can recolour the disc.
  return <svg className="face" viewBox="0 0 120 120" role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined}
    aria-label={decorative ? undefined : lang === 'en' ? face.en : face.zh} dangerouslySetInnerHTML={{ __html: face.svg }} />;
}
