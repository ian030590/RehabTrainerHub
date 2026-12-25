import { enNames, zhNames } from './data/faces';

export const NameOf = (lang: 'zh' | 'en', id: number) => (lang === 'en' ? enNames : zhNames)[id];
