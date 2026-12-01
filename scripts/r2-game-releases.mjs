import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import registry from '../packages/ui/src/officialGameReleases.json' with { type: 'json' };
import runner from '../packages/ui/src/trustedRunner.json' with { type: 'json' };
import { IsValidGameId } from '../apps/usergamerunner/functions/_lib/release.js';

export function HasR2GameMetadata(pkg) {
  return Array.isArray(pkg?.rehabTrainer?.capabilities);
}

export function ReadR2GameReleases(root = resolve(import.meta.dirname, '..')) {
  const releases = { ...registry };
  const directory = resolve(root, 'apps/rehabtrainerhub/games');
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || !IsValidGameId(entry.name) || Object.hasOwn(releases, entry.name)) continue;
    const path = resolve(directory, entry.name, 'package.json');
    if (existsSync(path) && HasR2GameMetadata(JSON.parse(readFileSync(path, 'utf8')))) {
      releases[entry.name] = { origin: runner.origin };
    }
  }
  return releases;
}
