# 居家訓練網 Rehab Trainer Hub

<p align="center">
  <img src="apps/rehabtrainerhub/public/rehabtrainerhub.svg" alt="Rehab Trainer Hub logo" width="160" />
</p>

<p align="center">
  <a href="https://github.com/ian030590/RehabTrainerHub/actions/workflows/ci.yml"><img src="https://github.com/ian030590/RehabTrainerHub/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/ian030590/RehabTrainerHub/actions/workflows/deploy-cloudflare-pages.yml"><img src="https://github.com/ian030590/RehabTrainerHub/actions/workflows/deploy-cloudflare-pages.yml/badge.svg?branch=main" alt="Deploy Cloudflare Workers" /></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-blue" alt="License: AGPL-3.0-only" /></a>
  <img src="https://img.shields.io/badge/node-26-339933?logo=node.js&logoColor=white" alt="Node 26" />
  <img src="https://img.shields.io/badge/Next.js-App%20Router-000000?logo=next.js" alt="Next.js App Router" />
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />
  <a href="https://trainerhub.cc"><img src="https://img.shields.io/website?url=https%3A%2F%2Ftrainerhub.cc&label=trainerhub.cc" alt="trainerhub.cc" /></a>
</p>

## 中文

居家訓練網是居家練習工具與衛教資訊的整合入口，同時提供 Steam 式遊戲平台，供經審核的開發者上傳 HTML/ZIP 居家練習遊戲：

- 動作練習：上肢、下肢與動作協調活動
- 視覺練習：移動卡片、眼動、蓋伯斑塊、閱讀、哈特圖與駕駛注意力模擬活動
- 認知練習：注意、記憶與思考活動
- 口腔練習：口說、理解與口腔動作活動
- 遊戲平台：開發者可上傳原生 HTML/ZIP 或相容 jsPsych 8 的居家練習遊戲，經人工審核後在隔離域名安全執行，並支援單一遊戲 PWA 安裝

## English

Rehab Trainer Hub brings together home-practice tools, educational information, and a Steam-like game platform where approved developers can upload jsPsych 8 HTML/ZIP practice games:

- Movement Practice: upper-limb, lower-limb, and movement-coordination activities
- Visual Practice: moving-card, eye-movement, Gabor-patch, reading, Hart-chart, and driving-attention activities
- Cognitive Practice: attention, memory, and thinking activities
- Oral Practice: speech, comprehension, and oral-movement activities
- Game Platform: developers upload native HTML/ZIP or legacy jsPsych 8 games; after human review, games run in an isolated domain with per-game PWA install support

## 資料夾結構 / Folder Structure

```text
.
|-- apps/
|   |-- rehabtrainerhub/   # 入口網站、遊戲平台與官方遊戲 / Hub, Game Platform, and official games
|   |   |-- app/           # Next.js App Router
|   |   |-- functions/     # Hub Worker 後端 API / Hub Worker API
|   |   `-- games/
|   |       `-- <game-id>/ # 每款遊戲獨立的 Vite workspace 與 public/game.json / Per-game Vite workspace and public/game.json
|   `-- usergamerunner/    # 隔離遊戲執行環境 / Isolated game runner (trainerhubgames.rainbowh9490.workers.dev)
|-- packages/
|   |-- ui/                # 共用介面、auth、storage、設定與導覽 / Shared UI, auth, storage, settings, navigation
|   `-- game-settings/     # 第三方 settings.json schema 與驗證器 / Third-party settings.json schema and validator
|-- workers/
|   |-- game-review-issues/ # 投稿審核 Issue Worker / Submission review Issue Worker
|   `-- raw-data-sync/     # 原始資料同步至 pCloud 的 Cron Worker / Raw data to pCloud Cron Worker
|-- design/                # 遊戲設計文件 GDD / Game design documents
|-- docs/                  # 文件與發布收據 / Documentation and release receipts
|-- scripts/               # 建置、測試與發布腳本 / Build, test, and publish scripts
|-- package-lock.json
|-- package.json
`-- turbo.json
```

## 開發與建置指引 / Development & Build Guide

### 安裝相依套件 / Dependency Installation

本專案採用 npm monorepo 架構。Hub、官方遊戲與隔離執行器的依賴在根目錄集中解析：

```bash
npm install
```

八項 gate 由 GitHub Actions 的 `.github/workflows/ci.yml` 以十個 matrix job 並行執行，遊戲架構分為 types／tests／games；部署 workflow 透過 `workflow_call` 重用，build 與驗證並行，全部通過且需部署時才下載 artifact 部署 Workers。本機可用 `npm run test:ci` 執行完整檢查。`npm run test:uiux-browser` 需要 Brave 與相應 build，請在本機手動執行；安裝套件不設定 Git hook。

GitHub Actions runs all eight gates in ten matrix jobs on Node 26 in `.github/workflows/ci.yml`, with types, tests and games shards for game architecture. Builds run alongside verification; deployment waits for verification, scope and build, then downloads the artifact to deploy Workers. Run `npm run test:ci` for the complete local checks. Run `npm run test:uiux-browser` manually with local Brave and the required builds. Dependency installation does not configure Git hooks.

> [!NOTE]
> **雲端硬碟 / 無 Symlink 支援環境注意事項（例如 Windows pCloud、網路磁碟等）**：
> 在虛擬檔案系統中，npm 預設嘗試建立符號連結（symlinks）會引發 `EISDIR` 或 `EPERM` 錯誤。專案根目錄已提供 `.npmrc`（設定 `workspaces=false`），執行 `npm install` 時會自動採用無 symlink 的相依模式；亦可手動透過以下指令安裝：
> ```bash
> npm install --no-workspaces
> ```

### 常用指令 / Common Commands

| 指令 / Command | 說明 (ZH) | Description (EN) |
| --- | --- | --- |
| `npm run dev` | 透過 Turbo 啟動所有應用的本機開發伺服器 | Start all local dev servers via Turbo |
| `npm run dev:hub` | 僅啟動 Hub 主平台開發伺服器 | Start Hub dev server only |
| `npm run build` | 執行所有測試驗證與全站 Production 建置 | Run full test gates and build all apps |
| `npm run build:hub` | 建置 Hub 主平台與每款官方遊戲的獨立 `/games/{gameId}/` 輸出 | Build the Hub and independent `/games/{gameId}/` official game outputs |
| `npm run build:gamerunner` | 建置隔離遊戲執行器靜態殼層 | Build isolated game runner static shell |
| `npm run build:cloudflare` | 執行本機完整驗證並建置 Cloudflare Workers 靜態輸出 | Run full local verification and build Cloudflare Workers static output |
| `npm run preview:hub` | 預覽 Hub 建置輸出 | Preview built Hub output |

### 測試與驗證指令 / Verification & Test Commands

| 測試指令 / Command | 驗證項目 |
| --- | --- |
| `npm run test:ci` | 本機執行與 GitHub Actions 相同的完整八組測試：命名、PWA、遊戲架構、Hub Functions、runner、入口流程、推薦流程及部署檢查 |
| `npm run test:entrypoints` | 驗證入口流程、白畫面防護、訓練流程、jsPsych 生命週期與 i18n 字典完整性 |
| `npm run test:hub-functions` | 驗證 Hub Cloudflare Functions 後端 API 與安全防護測試 |
| `npm run test:gamerunner` | 驗證隔離遊戲執行器路由、沙盒隔離與安全性標頭 |
| `npm run test:game-platform` | 驗證第三方遊戲套件安全掃描器與平台通訊契約 |
| `npm run test:game-architecture` | 驗證逐遊戲 workspace、`game.json`、設定 UI、iframe 與 MessageChannel 架構契約 |
| `npm run test:game-architecture:built` | 驗證 Hub 建置產物只有獨立 `/games/{gameId}/`，且沒有 `/runtimes/*` |
| `npm run test:game-architecture:browser` | 使用本機 Brave 驗證大廳與遊戲設定流程 |
| `npm run test:recommendation` | 驗證 `apps/rehabtrainerhub/recommendation/gameFeatures.json` 分類與推薦排序 |
| `npm run test:cloudflare-deploy` | 驗證 Workers 部署設定與 artifact 檢查 |
| `npm run test:uiux-browser` | 需要本機 Brave 與相應 build 的手動 UI／遊戲流程驗收，不在 GitHub CI 執行 |
| `npm run test:pwa` | 驗證 Hub 及各練習模組的 PWA Manifest 與 Assets |
| `npm run test:naming` | 檢查程式碼命名規範與保留字元衝突 |
| `npm run test:seo` | 檢查可索引頁面之 SEO Meta、Canonical、JSON-LD 與繁中預渲染結構 |

## 使用方式

1. 進入居家訓練網主畫面。
2. 選擇內建練習模組（動作練習、視覺練習、認知練習、口腔練習）或「遊戲庫」中經核准的開發者遊戲。
3. 依需求調整網頁設定，例如語言、字體大小、色彩模式與音效。
4. 選擇訓練分類與訓練模組或遊戲。
5. 在訓練前設定畫面確認參數後開始，或於遊戲平台直接以沙盒執行。
6. 完成訓練後，可在成績結算畫面下載 CSV、重新開始或返回主畫面；開發者遊戲亦可透過 PWA 單獨安裝於裝置。

## How To Use

1. Open the Rehab Trainer Hub home screen.
2. Choose a built-in practice module (Movement, Visual, Cognitive, or Oral Practice) or an approved developer game from the Game Library.
3. Adjust page settings as needed, such as language, font size, color mode, and sound.
4. Select a training category and module or game.
5. Confirm pre-training settings and start, or run in sandbox mode via the game platform.
6. After training, view results, download CSV, restart, or return to the home screen; individual developer games can also be installed as standalone PWAs.

## 遊戲平台與安全機制 / Game Platform & Security Architecture

居家訓練網提供 Steam 式的自主居家練習遊戲平台，開放開發者投稿 HTML 或包含資源的 ZIP 檔案，並實施五重安全防護：

1. **物理隔離（Separate Domain）**：遊戲檔案完全部署在獨立網域（`trainerhubgames.rainbowh9490.workers.dev`），與主平台（`trainerhub.cc`）徹底分開，受同源政策（SOP）強制隔離，無法存取主平台的 Cookie 或登入憑證。
2. **沙盒機制（Strict Iframe Sandbox）**：主平台以 `<iframe sandbox="allow-scripts">` 嵌入遊戲，禁止 `allow-same-origin` 與 `allow-top-navigation`。
3. **阻斷外連（Restrictive CSP）**：執行環境施加 `connect-src 'none'`、`worker-src 'none'`、`form-action 'none'`，禁止遊戲向外連線竊取資料。
4. **安全通訊橋樑（postMessage & MessageChannel）**：遊戲透過隔離執行站提供的版本化通訊橋樑與外層通訊，使用 session nonce 與 sequence 防止重放攻擊，僅回傳非敏感的彙總指標。投稿仍須經掃描與人工審核。
5. **自動掃描與人工審核**：上傳時依 `blockedSourcePatterns` 自動阻擋危險 API 與 HTML／CSS 用法（fetch、XHR、WebSocket、cookie、location、外部網址等）及混淆程式碼；管理員於隔離環境試玩並查核原始碼，經 3 項查核勾選後始可核准上架。

## 注意事項 / Notice

本專案提供一般資訊與自主練習工具，非醫療機構或職能治療所；不提供個別評估、診斷、醫囑或治療。所有結果只反映當次操作，不是醫療評估、診斷或療效指標。

This project provides general information and self-practice tools. It is not a medical facility or occupational therapy clinic and does not provide individualized assessment, diagnosis, medical orders, or treatment. Results reflect only the current activity.

## 部署文件 / Deployment

- [Auth and D1 setup](docs/auth-d1-setup.md)
- [管理後台與 Cloudflare 擴充設定](docs/admin-cloudflare-setup.md)
- [遊戲平台部署指引 / Game Platform Deployment](docs/game-platform-deployment.md)
- [開發者遊戲套件規格與指引 / Developer Game Packages](docs/developer-game-packages.md)
- [官方遊戲 R2 遷移計畫 / R2 Game Migration Plan](docs/r2-game-migration-plan.md)
- [發布收據 / Release Receipts](docs/releases/)
- [Workers 遷移報告 / Workers Migration Report](docs/workers-migration-report.md)
- [投稿審核部署指引 / Game Review Rollout](docs/hub-game-review-rollout.md)

### Cloudflare 資源清單 / Cloudflare Resources

| 資源類別 | 名稱 / Binding | 用途 |
| --- | --- | --- |
| Worker | `trainerhub` (`trainerhub.cc`) | Hub 主平台與 API |
| Worker | `trainerhubgames` (`trainerhubgames.rainbowh9490.workers.dev`) | 隔離遊戲執行環境與靜態 Runtime |
| D1 Database | `rehab_db` (`REHAB_DB`) | 使用者、紀錄、審核與遊戲發布資料庫 |
| R2 Bucket | `rehab-storage` (`ASSET_BUCKET`) | 一般後台靜態資產 |
| R2 Bucket | `rehab-game-quarantine` (`GAME_QUARANTINE_BUCKET`) | 開發者上傳待審遊戲隔離暫存區 |
| R2 Bucket | `rehab-game-releases` (`GAME_RELEASE_BUCKET`) | 已核准遊戲不可變發布版本 |
| R2 Bucket | `rehab-raw-data` (`RAW_DATA`) | 私人逐回合原始資料，匿名鍵且不可覆寫 |
| R2 Bucket | `oculomotor-data` (`OCULOMOTOR_DATA`) | 私人眼動感測資料 |
| KV Namespace | `ARTICLE_CACHE` | 已停用（舊衛教文章快取，保留資料；衛教文章改連結作者個人網站） |

## 授權 / License

本 repository 的原始碼以 GNU Affero General Public License v3.0 授權，SPDX identifier 為 `AGPL-3.0-only`。完整條款請見 [LICENSE.md](LICENSE.md)。

The original source code in this repository is licensed under the GNU Affero General Public License v3.0, SPDX identifier `AGPL-3.0-only`. See [LICENSE.md](LICENSE.md) for the full license text.

## 第三方參考 / Third-Party References

下列項目是頁面中列名的參考專案或使用的第三方程式庫；它們各自保留原授權。本 repository 的 AGPL-3.0 授權不會重新授權第三方專案本身。

The following projects are referenced by the app pages or used as third-party libraries. They keep their own licenses. This repository's AGPL-3.0 license does not relicense those third-party projects.

| Project | Current license check | Notes |
| --- | --- | --- |
| brownhci/WebGazer | `GPL-3.0-or-later` in package metadata; GitHub license API did not classify the custom license file | Compatible with AGPL-3.0 for this web app use; preserve upstream notices. |
| styts/eye-training | No GitHub-detected license and no package license found | Reference only. Do not copy or adapt code/assets unless permission is clarified. |
| Jesper-N/foveaflow | `MIT` | Permissive; compatible with AGPL-3.0. |
| Fordi/eyegame | `CC-BY-SA-4.0` | Reference only. If code/assets are copied or adapted, preserve CC BY-SA obligations for that material. |
| visiontherapy/visiontherapy.github.io | `AGPL-3.0` | Compatible with AGPL-3.0. |
| muthuspark/javascript-games | `MIT` | Permissive; compatible with AGPL-3.0. |
| antfu/vue-minesweeper | `MIT` | Permissive; compatible with AGPL-3.0. |
| jspsych/jsPsych 8.2.x | `MIT` | Pinned at 8.2.3 in platform runtime; see `apps/usergamerunner/THIRD_PARTY_NOTICES.txt`. |

Last checked: 2026-08-17.
