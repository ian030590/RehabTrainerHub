import featureIndex from '../../recommendation/generated/featureIndex.json';
import gameFeatures from '../../recommendation/gameFeatures.json';

const profiles = new Map(Object.entries(gameFeatures.games));
const indexed = new Map(Object.entries(featureIndex.games));

export function GetActivityFeatures(id: string) {
  const profile = profiles.get(id);
  const similarity = indexed.get(id);
  if (!profile || !similarity) return null;
  return {
    neighborIds: similarity.neighbors.slice(0, 3).map(({ gameId }) => gameId),
  };
}
