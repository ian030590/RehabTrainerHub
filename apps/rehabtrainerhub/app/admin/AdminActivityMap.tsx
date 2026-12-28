import { GetTrainerCategoryTheme, trainerCategoryTags, trainingCatalog } from '@rehab-trainer/hub-modules/catalog';
import activityMap from '../../recommendation/generated/activityMap.json';
import featureIndex from '../../recommendation/generated/featureIndex.json';
import { GetActivityFeatures } from './activityFeatures';
import { BuildTrainingThemeStyle } from '../trainingThemeStyle';
import { ActivityMap } from './ActivityMap';
import { ReadActivityMapPoints, type ActivityMapEntry } from './activityMapModel';

function BuildMapActivities(): ActivityMapEntry[] | null {
  const ids = trainingCatalog.map(({ runtimeId }) => runtimeId);
  if (activityMap.layoutVersion !== 2 || activityMap.featureInputSha256 !== featureIndex.inputSha256) return null;
  const points = ReadActivityMapPoints(activityMap.map, ids);
  if (!points) return null;

  const entries: ActivityMapEntry[] = [];
  for (const module of trainingCatalog) {
    const id = module.runtimeId;
    const point = points.get(id);
    const features = GetActivityFeatures(id);
    if (!point || !features || features.neighborIds.some(neighborId => neighborId === id || !points.has(neighborId))) return null;
    entries.push({ id, title: { 'zh-TW': module.copy['zh-TW'].title, en: module.copy.en.title }, ...features, category: module.trainer, point });
  }
  return entries;
}

export default function AdminActivityMap({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  const categories = trainerCategoryTags.map(({ id, label }) => ({ id, label, style: BuildTrainingThemeStyle(GetTrainerCategoryTheme(id)) }));
  return <ActivityMap activities={BuildMapActivities()} categories={categories} selectedId={selectedId} onSelect={onSelect} />;
}
