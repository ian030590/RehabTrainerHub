/** The single list of activities whose public address uses a descriptive name instead of the internal code. */
export const publicActivityNames = Object.freeze({
  ufov: 'peripheral-vision',
  connect4: 'four-in-a-row',
  'simon-says': 'sequence-memory',
  'whack-a-mole': 'target-click',
  'lights-out': 'light-switch-puzzle',
});

const activityIds = new Map(Object.entries(publicActivityNames).map(([id, name]) => [name, id]));

export const PublicActivityName = id => (Object.hasOwn(publicActivityNames, id) ? publicActivityNames[id] : id);

export const ActivityIdFromName = name => activityIds.get(name) ?? name;

export const IsPublicActivityName = name => activityIds.has(name);

export function BuildHubTrainingHref({ catalogId }) {
  // A catalog ID is trainer:code. Addresses carry only the activity.
  return `/train/?activity=${encodeURIComponent(PublicActivityName(catalogId.slice(catalogId.lastIndexOf(':') + 1)))}`;
}
