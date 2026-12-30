export const publicActivityNames: Readonly<Record<string, string>>;
export function PublicActivityName(id: string): string;
export function ActivityIdFromName(name: string): string;
export function BuildHubTrainingHref(module: { catalogId: string }): string;
