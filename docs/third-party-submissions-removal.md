# 移除第三方遊戲投稿

日期：2026-12-30。擁有者決定 Hub 只提供官方遊戲，對外只保留關於頁的聯絡表單。

## 第一階段：程式不再使用投稿功能

- 刪除開發者頁、投稿與審核 API、第三方遊戲視窗與成果 API、審核 Issue Worker 的原始碼。
- `/api/games` 只讀官方 R2 current，不再查 D1。
- `/developer` 與其子路徑以 301 轉到 `/about/#contact`。
- 帳號刪除、Subject ID 指派與匿名分析不再讀寫投稿資料表。
- Runner 的舊版 bridge、SDK 與 jsPsych 路徑不變，已安裝的官方 PWA 仍會預先快取這些檔案。

移除前以唯讀查詢確認：`game_runs`、`game_run_sessions`、`game_review_issues`、`game_review_issue_jobs`、`game_scan_findings` 都是 0 筆，`rehab-game-quarantine` 沒有物件。
`developer_games` 與 `game_releases` 各 40 筆，全部是官方遊戲在搬到 R2 之前的舊登記，沒有第三方內容。

## 第二階段：清理正式環境

這一階段會刪除正式資源，須由擁有者另外核准。第一階段部署並確認正常之前不要執行，否則仍在線上的舊版會因缺少資料表而出錯。

1. 確認 Hub Worker 的線上版本已是第一階段的提交，而且沒有進行中的部署。連續 push 會取消前一次部署。再確認正式站的 `/api/games`、新帳號登入、官方遊戲成績保存都正常。
2. 刪除 Worker `rehab-game-review-issues`，它的 Cron 每分鐘讀取 `game_review_*`。再撤銷它使用的 GitHub App 金鑰。
3. 重新確認 `game_runs` 與 `game_run_sessions` 是 0 筆，並記下 D1 Time Travel 還原點。
4. 以獨立的提交推送 `0020_drop_game_submissions.sql`，依外鍵順序刪除資料表。既有 migration 不修改。
5. 從 Hub Worker 與 GitHub 儲存庫移除不再使用的 `GAME_RELEASE_OWNER_USER_ID`，並刪掉 `scripts/gamehost-environment.mjs` 對它的過濾。
6. 最後才刪除 R2 bucket `rehab-game-quarantine`。刪除後，仍綁定它的舊 Worker 版本可能無法回退。

### 執行紀錄

- 2026-12-30：第一階段 `8000d65f` 已部署。`/api/games` 回 66 款官方遊戲，投稿 API 回 404，`/developer/` 以 301 轉到聯絡表單，官方工作階段回 201。
- 2026-12-30：已刪除 Worker `rehab-game-review-issues`。它沒有設定任何 secret，因此沒有 GitHub App 金鑰需要從 Worker 撤銷。
- 2026-12-30：GitHub 儲存庫沒有 `GAME_RELEASE_OWNER_USER_ID` 變數，只剩 Hub Worker 上的 secret。
- 2026-12-30：正式 D1 另有 9 張早期投稿流程留下的空資料表，不在現有 migration 內：`game_submissions`、`game_submission_files`、`game_scan_runs`、`game_scan_reports`、`game_validation_findings`、`game_validation_overrides`、`game_review_requests`、`game_platform_notifications`、`game_platform_reports`。它們與原定的 8 張表互相參照，`0020` 一併處理。
- 2027-01-01：在正式站以訪客玩完一場 `schulte-grid`，`/api/records` 回 201，D1 多一筆成績，`game_runs` 與 `game_run_sessions` 仍是 0 筆。擁有者略過登入後的正式站測試，並核准刪除全部 17 張表。刪除前的還原點：`00000874-00000002-00005153-427ea36053c6c783a76f7510447296d3`。
- 2027-01-01：`0020` 隨提交 `923cabe7` 部署，17 張表都已刪除。5 個帳號與 254 筆成績不變，外鍵檢查沒有問題。
- 2027-01-01：已刪除 Hub Worker 的 secret `GAME_RELEASE_OWNER_USER_ID` 與空的 R2 bucket `rehab-game-quarantine`。移除工作全部完成。

## 回退

- **資料表刪除前：** 回退 Hub Worker 版本即可恢復舊功能。
- **資料表刪除後：** Hub 回退到第一階段或更新的版本。第一階段 `8000d65f` 對應 Worker 版本 `16a21d69-0d4b-41e7-b35e-ff5c3279de62`，不使用這些資料表，不需要還原 D1。單款官方遊戲的問題用 R2 歷史版本回退，同樣不需要還原 D1。
- **不要為了回退程式而還原整個 D1。** Time Travel 會還原整個資料庫：還原點之後的新成績會消失，已刪除的帳號可能重新出現。只有發生資料損毀，且擁有者另外核准時才使用。
