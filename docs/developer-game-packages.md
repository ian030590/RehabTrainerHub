# Developer game package contract

Developer games are ordinary HTML/CSS/JavaScript packages. There are two
submission contracts. Select **Native HTML + score.json** for a new game. The
existing **jsPsych 8 + platform bridge** contract remains available for older
submissions. Neither contract requires a downloadable SDK.

Native ZIP packages put `index.html`, `settings.json`, and `score.json` at the
root. The game calculates its own result fields; `score.json` declares their
labels, mapping, and presentation. The isolated runner gives the game a private
MessagePort and validated settings after launch. It accepts one bounded final
`trainerhub.game:result` message with `details` and `detailRows`. These contain
only numeric, Boolean, or null values with safe field names. The Hub validates
and projects them through the reviewed `score.json` before D1 storage. No
identifying patient information belongs in the package, settings, or results.

## Per-version review tickets

Submit through `/developer/` or `/api/game-submissions`. The old
`/api/developer/games` route remains compatible. The Hub stores readable source
and the package in private R2 and queues a GitHub Issue for each submitted
version. The Issue contains the public author name, description, change notes,
capabilities, review digest, and a protected Hub review link. It contains no
package attachments, private download URLs, account identity, or scanner excerpts.

Only the configured platform owner can publish the exact reviewed version.
Editing or closing an Issue never publishes a game. Every update uses a new
semantic version and a new review ticket; the previous approved version stays
available while the update awaits review. Approved browser assets become
downloadable when the existing isolated runner serves the published release.
See [Hub review rollout](hub-game-review-rollout.md) for deployment requirements
and the boundary between this Hub stage and the later full R2 migration.

Native games may use plain JavaScript or another self-contained implementation.
They do not need jsPsych or the legacy bridge script. The platform still scans,
isolates, reviews, and approves every submission before it can record results.

## Native package workflow

1. Specify task demands, stimulus and response sequence, supported input,
   timing, exit behavior, aggregate metrics, and known limitations.
2. Build the activity in plain HTML, CSS, and JavaScript. Put `index.html`,
   `settings.json`, `score.json`, readable source, and local assets in a ZIP.
3. Review every file, complete keyboard and pointer playthroughs, and verify
   aggregate results on completion and abort.
4. Submit a semantic version through `/developer/`. Automated scanning and
   isolated human review remain mandatory before publication.

Repository contributors can still use the local development instructions below
to work on built-in games. No developer SDK package is distributed or required.

## Local development foundation

The tools have separate jobs: NVM switches Node.js versions, Node.js supplies
the JavaScript runtime and npm, Git records local history, GitHub hosts the
remote repository, and GitHub CLI (`gh`) authenticates and operates GitHub from
the terminal. This repository requires Node.js 22 or later and pins
`npm@11.19.0` in its root `package.json`.

### Windows 10 or 11

Install Git and GitHub CLI from PowerShell:

```powershell
winget install --id Git.Git -e --source winget
winget install --id GitHub.cli --source winget
```

Download and run `nvm-setup.exe` from the official
[NVM for Windows releases](https://github.com/coreybutler/nvm-windows/releases).
Its maintainers recommend removing any standalone Node.js installation first
to avoid `PATH` conflicts. Reopen PowerShell after installation; `nvm install`
and `nvm use` commonly require an Administrator shell.

```powershell
nvm install lts
nvm use lts
npm install --global npm@11.19.0
```

### macOS, Linux, or WSL

Install Git and GitHub CLI for the operating system first. The
[Git installation guide](https://git-scm.com/book/en/v2/Getting-Started-Installing-Git)
and [GitHub CLI installation guide](https://github.com/cli/cli#installation)
list current platform-specific options. For example:

```bash
# macOS with Homebrew
brew install git gh

# Ubuntu, Debian, or WSL; install gh from its official guide
sudo apt update
sudo apt install git curl
```

Native macOS, Linux, and WSL use
[nvm-sh](https://github.com/nvm-sh/nvm#installing-and-updating), not NVM for
Windows:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.7/install.sh | bash
\. "$HOME/.nvm/nvm.sh"
command -v nvm
nvm install --lts
nvm use --lts
npm install --global npm@11.19.0
```

### Connect GitHub and start the repository

Create a GitHub account, then configure the author metadata Git writes into
commits. Use a GitHub `noreply` address if a private email should not be public.
`gh auth login --web` performs browser authentication and stores its credential
through the available system credential store.

```bash
git config --global user.name "YOUR NAME"
git config --global user.email "YOUR_GITHUB_EMAIL"
gh auth login --web
gh auth status

gh repo clone ian030590/RehabTrainerHub
cd RehabTrainerHub
```

Contributors without upstream write access should fork the repository and work
on a branch in their own fork. Verify the complete local toolchain before
editing:

```bash
node --version  # v22 or later
npm --version   # 11.19.0
git --version
gh --version

npm ci --workspaces --include-workspace-root
npm run test:game-platform
npm run dev:hub
```

## Package layout

Uploads are limited to 12 MiB compressed, 24 MiB expanded, 8 MiB per file,
192 files, and 4 MiB of total executable/text source. These conservative
limits keep synchronous quarantine inspection within the Worker memory budget.

Upload a ZIP with this shape:

```text
index.html
settings.json
score.json
game.js
styles.css
assets/
  stimulus.png
  correct.wav
```

- ZIP `index.html` must be at the root.
- `settings.json` must be at the root and its `gameId` must match the submitted game slug.
- Native packages must also put `score.json` at the root; legacy jsPsych packages may omit it.
- Use a full semantic version such as `1.0.0` or `1.1.0-beta.1`.
- Paths may contain only ASCII letters, numbers, `.`, `_`, `-`, and `/`.
- Bundle the game's own images, audio, styles, plugins, and other dependencies.
- Submit readable, unminified, unobfuscated source.
- Do not add a manifest or service worker; the platform creates both.
- Do **not** include jsPsych or the platform game bridge in the HTML/ZIP.

## Platform-generated settings UI

The Hub reads `settings.json` before it creates the game iframe. The schema
supports the platform's fixed `slider`, `list`, `checkbox`, and six-digit hex
`color` controls; games must not duplicate this setup screen inside their own
HTML. Localized labels are required in Traditional Chinese and English.

`schemaVersion` is currently `1`. The contract allows at most 16 sections, 64
fields, and 64 KiB of JSON. Section identifiers and field keys must be unique.
Field keys must start with a lowercase ASCII letter and cannot use sensitive
names such as `auth`, `email`, `name`, `participant`, `session`, `token`, or
`user`. Lists contain 2–24 unique string or numeric options. Slider defaults
must fall within their finite `min`/`max` range and align to `step`.

```json
{
  "schemaVersion": 1,
  "gameId": "example-game",
  "sections": [
    {
      "id": "training",
      "title": { "zh-TW": "活動設定", "en": "Session settings" },
      "fields": [
        {
          "key": "rounds",
          "type": "slider",
          "label": { "zh-TW": "回合數", "en": "Rounds" },
          "default": 10,
          "min": 5,
          "max": 40,
          "step": 5,
          "unit": { "zh-TW": "回合", "en": "rounds" }
        },
        {
          "key": "soundEnabled",
          "type": "checkbox",
          "label": { "zh-TW": "聲音回饋", "en": "Sound feedback" },
          "default": true
        }
      ]
    }
  ]
}
```

The Hub validates selected values against this same schema, packages them as a
plain object, and sends them only after the isolated runner and private channel
are ready. The platform bridge exposes the validated object to the game;
do not place personal information, credentials, URLs, or free-text fields in
settings.

## `score.json`: native submissions and built-in games

Native third-party ZIP packages must include `score.json` at the root and select
**Native HTML + score.json** in the submission form. The `gameId` must match
the package slug and `settings.json`. The supported schema is
`rehab-trainer.game-score/v1`: `columns` map `detailRows`, `summary` maps
`details`, and `presentation` selects the visible summaries, chart, and round
metric. Each section declares 1–12 unique fields. Its sources contain only
safe, non-identifying numeric or Boolean keys. A standalone HTML download may
calculate and display results locally without sending them to the Hub.

Legacy jsPsych submissions keep their existing bridge and aggregate payload;
they do not need `score.json`.

Repository contributors working under
`apps/rehabtrainerhub/games/{gameId}/` must provide both `settings.json` and
`score.json`. The latter uses `rehab-trainer.game-score/v1` and declares how the
Hub projects game-owned numeric/boolean fields into the shared result table,
chart, primary summaries, and data-quality/context summaries. It does not own
scoring formulas, CSS, or executable renderers. See
[`game-score-contract.md`](game-score-contract.md) for its exact field,
presentation, row, numeric, and payload limits.

## Legacy jsPsych platform runtime

The isolated runner publishes the reviewed runtime at fixed, root-relative
URLs on its own origin:

```text
/runtime/jspsych-8.2.3.js
/runtime/jspsych-8.2.3.css
/runtime/trainerhub-game-bridge-1.0.0.js
```

Use these exact paths. They are not CDN URLs: the runner build copies jsPsych
from the workspace installation and the internal bridge from
`apps/usergamerunner/runtime`, verifies their versions and sizes, and serves
them without credentials. Each game's service worker precaches the runtime for
faster launches. Standalone games require a network connection. A future runtime
upgrade uses a new versioned URL so an approved game never silently changes dependency.

The jsPsych browser build exposes `jsPsychModule.initJsPsych`. The bridge is an ES
module. A sandboxed module request has an opaque `Origin: null`, so the runner
serves `/runtime/*` with explicit wildcard CORS, cross-origin resource policy,
JavaScript/CSS MIME types, `nosniff`, immutable caching, and `noindex` headers.

A minimal `index.html` is:

```html
<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" href="/runtime/jspsych-8.2.3.css" />
    <script src="/runtime/jspsych-8.2.3.js"></script>
  </head>
  <body>
    <script type="module">
      import { RunTrainerHubJsPsychGame } from '/runtime/trainerhub-game-bridge-1.0.0.js';

      async function startGame() {
        await RunTrainerHubJsPsychGame({
          initJsPsych: jsPsychModule.initJsPsych,
          timeline,
          summarize(jsPsych) {
            const trials = jsPsych.data.get();
            return {
              status: 'completed',
              score: trials.filter({ correct: true }).count(),
              trialCount: trials.count(),
            };
          },
        });
      }

      void startGame();
    </script>
  </body>
</html>
```

Define `timeline` before `startGame()` runs. Do not directly top-level `await`
the bridge call: the runner transfers the private bridge port on the iframe's
first `load` event, so module evaluation must be allowed to finish. See the
internal test fixture [`minimal-game.html`](../apps/usergamerunner/tests/fixtures/minimal-game.html)
sample for a complete custom plugin.

The bridge receives a one-time private `MessagePort` and coordinates `ready`,
`started`, progress, pause/resume, `completed`, `aborted`, and disposal. A
custom renderer belongs inside its plugin's trial and must be destroyed from
the plugin's finish/abort path.

## Result rules

Allowed top-level fields are `status`, `score`, `durationMs`, `trialCount`, and
`metrics`. Metric values may only be finite numbers, booleans, or `null`.
The aggregate payload is limited to 16,000 UTF-8 bytes.

Do not include names, email addresses, account/user/participant identifiers,
birth dates, free text, tokens, cookies, credentials, raw trial records, audio,
images, landmarks, or motion traces. The game does not know which account is
playing; `trainerhub.cc` associates an accepted aggregate result after the
sandbox relay has validated it.

## Unsupported APIs

The package cannot use `fetch`, XHR, WebSocket, EventSource, `sendBeacon`,
service/shared workers, `eval`, `Function`, forms, nested frames, top navigation,
cookies, or external URLs. Camera, microphone, geolocation, payment, USB, and
related permissions are disabled. A package that relies on them will not be
approved even if the browser appears to permit a call during local testing.

The upload scanner explicitly rejects bundled copies of jsPsych and the game
bridge. It is only triage, not a security boundary; approval still requires human
source review and a play test in an isolated browser profile or disposable VM.

## Theme in official R2 games

The Hub adds `theme: 'light' | 'dark'` to its private `trainerhub.game/v1` init message: the choice
shown in the Hub when the game opens. The standalone launcher sends no `theme`, so a supporting game
follows the device there. Games that ignore the field are unaffected.

## Escape in official R2 games

The Hub and the official standalone launcher offer `escapeCommand: true` in their private
`trainerhub.game/v1` init message. A supporting game echoes `{ escapeCommand: true }` in
its ready payload. Older games and games opened by older hosts send the original empty ready payload.

For a host-focused Escape, the host sends `{ schema, sessionNonce, type: 'escape', requestId }`
on the established port. Request IDs are positive safe integers increasing within that connection.
Immediately acknowledge each valid new request with `escape-ack` and payload `{ requestId }`
in the sequenced game envelope, including during result saving. Send the receipt before
checking the guard or changing screens. The host falls back if the latest request has no
matching receipt after two seconds. Hosts use direct exit for packages without support.

Run the same action for the command and package-focused Escape. Ignore held-key repeats
and presses less than 500 ms after the previous accepted press. Escape pauses active play.
On pause, the next accepted Escape shows “再按一次 Esc 結束遊戲” or “Press Esc again to end the game”
and focuses Continue. The following accepted Escape runs the existing exit cleanup.
Continue clears the confirmation and resumes play. Settings, tutorials, final confirmation,
rest, calibration, initialization and feedback exit on one accepted press.

On a pending result, keep “正在儲存…” or “Saving…” visible and exit when the save succeeds.
If it fails, keep the result open and focus Retry. A saved or standalone result exits immediately.
Hub direct close waits for any in-flight upload and record write. Hub exit closes the overlay.
Standalone exit returns to the game's settings entry.
The uploaded-game lifecycle bridge uses its separate protocol described above.

## Activity design, interpretation, and accessibility

Document the primary task demands separately from secondary visual, auditory,
attention, movement, and device-operation demands. Keep the adjustable trial
count, exposure time, interval, stimulus size, randomization, practice trials,
and stopping conditions explicit. For every aggregate metric, document its
formula, unit, denominator, missing-value behavior, and likely confounds.

Referencing a published task does not establish equivalent reliability,
validity, medical-device status, or clinical use. Public copy should describe a
practice activity, stimulus parameters, and a session record. It must not claim
diagnosis, prescription, treatment, functional recovery, or guaranteed effects.

Use semantic HTML and real buttons, visible keyboard focus, keyboard-equivalent
operation, pointer targets of at least 44 by 44 CSS pixels, and reduced-motion
support. Instructions appear before the interaction. A game must provide a
reliable exit path and release event listeners, timers, audio, and renderer
resources on completion or abort.

The redistributed jsPsych MIT notice is published at
`/runtime/THIRD_PARTY_NOTICES-0.1.0.txt` on the runner.
