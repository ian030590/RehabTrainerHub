# Game platform deployment

The game platform has two security zones. They must remain separate in every
environment:

- `https://trainerhub.cc` owns accounts, the official game catalog, and result
  persistence. It accepts no game submissions.
- The game runner uses a different site. Production uses the Worker
  `https://trainerhubgames.rainbowh9490.workers.dev`, a separate site from
  `trainerhub.cc`. The old Pages runner was deleted on 2026-10-19.

Never point the runner at `games.trainerhub.cc`, add it to
`AUTH_ALLOWED_ORIGINS`, or give it an auth secret or D1 binding. `CreateHubWorkerSecrets` in `scripts/workers-apps.mjs` supplies runtime
secrets only to the Hub; runner deployment strips the auth environment.

## Cloudflare resources

Official games use one R2 bucket:

```text
rehab-game-releases    # immutable approved files, Hub + runner bindings
```

Apply D1 migrations before deploying the Hub:

```powershell
npx wrangler d1 migrations apply rehab_db --remote --config apps/rehabtrainerhub/wrangler.workers.jsonc
```

`CreateHubWorkerSecrets` sets `GAME_RUNNER_ORIGIN` on the Hub Worker from the
runner homepage. It must be the exact HTTPS origin of the runner. Do not include
a path, query, credentials, wildcard, or trailing subdomain under `trainerhub.cc`.

The runner project needs only this binding:

```toml
[[r2_buckets]]
binding = "GAME_RELEASE_BUCKET"
bucket_name = "rehab-game-releases"
```

Cloudflare R2 bindings do not express read-only access in `wrangler.toml`.
Keep the runner code and deployment identity minimal, monitor writes to the
release bucket.

## Release flow

1. Build the game workspace and run its checks.
2. The owner approves the exact version and `contentSha256`.
3. `scripts/publish-official-game.mjs` uploads every file, reads each one back,
   and only then switches the official `current` pointer.
4. The Hub reads that pointer from R2 for `/api/games` and for each new session.
5. The runner serves only an `approved` release manifest whose files match its
   allowlist. A missing, staging, malformed, or changed object fails closed.

Published prefixes follow this contract:

```text
releases/{gameId}/{semver}/release.json
releases/{gameId}/{semver}/files/index.html
releases/{gameId}/{semver}/files/{assetPath}
```

Do not overwrite approved file objects. Publish a new semantic version.
The small `release.json` status pointer is the exception: emergency revocation
sets `status: "revoked"`. The runner and the Hub reject that version on new
online requests; immutable file objects remain for rollback investigation.

## Browser isolation

The Hub embeds the trusted runner with exactly `sandbox="allow-scripts"`. The
runner embeds each game package with the same sandbox and a response CSP that
blocks fetch-style connections, external resources, workers, nested frames,
objects, and forms. It also requests CSP WebRTC blocking where the browser
implements that directive. Cross-browser WebRTC enforcement is not an absolute
network boundary. The package never receives an account identifier,
cookie, bearer token, or API URL.

Because an opaque sandbox serializes its message origin as `"null"`, the Hub
also requires the exact iframe `contentWindow`, a fresh 32-byte session nonce,
the v1 schema, and increasing sequence numbers. The runner transfers a private,
one-time `MessagePort` to the package. After an ordinary completed first load,
a later navigation loses that port and the runner removes the frame instead of
issuing a new session. Only bounded aggregate results reach the Hub API.

Before play, the Hub issues a 24-hour HMAC token bound to the game version,
record ID, account, and Subject ID. The token stays in the Hub parent and never
reaches the runner URL, an iframe message, or the game. `/api/records` saves the
result once per record ID and rejects revoked releases or changed hashes.

This is an authorization and replay boundary, not score attestation. The package
computes its own aggregate result and the player controls the browser, so stored
results are client-reported. Do not use them as independently verified clinical,
billing, eligibility, or anti-cheat evidence.

Camera and microphone input goes through the runner's versioned input proxies.
Only trusted official games with an approved capability receive the derived
values. Do not add `allow-same-origin` to a game package.

## PWA and indexing

Each approved game version receives its own manifest identity, scope, service
worker, and cache prefix under the runner. The install action must open the
runner URL as a top-level page; `trainerhub.cc` cannot invoke another origin's
install prompt.

The service worker serves precached assets to the controlled launcher and hand
worker, including the platform runtime and hand-input files. Only the versioned
base path, `manifest.webmanifest`, and game entry URLs (launcher or package)
with `?lang=en` or `?lang=zh` try the network first with `cache: 'no-store'`.
They can fall back to the cache unless the runner returns 404 or 410. Other
allowlisted GETs use the cache first.

The sandboxed package iframe has an opaque origin. Its subresource requests
bypass the service worker, so standalone R2 game PWAs require a network
connection (product decision, 2026-12-20).

The launcher checks release status every minute and when the browser comes back
online. A 404 or 410 from this check closes the game frame, clears this release's
caches, and unregisters its service worker.

This is an online best-effort recall, not a remote kill switch. No web server can
withdraw code from a device that remains offline. A raw `/package/...` document
that was opened directly and is already executing also has no trusted launcher
around it to receive the health result, and its immutable HTTP cache may remain
usable. Incident response must state both limitations and may require users to
reconnect, close the raw document, or remove the installed game.

Every runner response sends `X-Robots-Tag: noindex` and the runner publishes a
disallowing `robots.txt`. Only Hub pages belong
in the `trainerhub.cc` sitemap. Never add raw execution URLs to a sitemap or
canonical tag.

## Verification

Run these before deployment:

```powershell
node --test apps/rehabtrainerhub/functions/api/official-games-only.test.mjs
node --test scripts/check-game-platform.test.mjs
npm --prefix apps/usergamerunner test
npm --prefix apps/usergamerunner run build
npm run test:hub-functions
npm run test:cloudflare-deploy
npm run test:seo
```

After deployment, verify that a runner game route and its manifest/service
worker return 200 with `noindex`, that an unapproved version returns 404, and
that the runner origin is absent from all auth CORS/OAuth allowlists.
