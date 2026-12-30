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
4. 以獨立的提交新增下一個編號的 migration，依外鍵順序刪除：`game_review_issue_jobs`、`game_review_issues`、`game_scan_findings`、`game_release_files`、`game_runs`、`game_run_sessions`、`game_releases`、`developer_games`。既有 migration 不修改。
5. 從 Hub Worker 與 GitHub 儲存庫移除不再使用的 `GAME_RELEASE_OWNER_USER_ID`，並刪掉 `scripts/gamehost-environment.mjs` 對它的過濾。
6. 最後才刪除 R2 bucket `rehab-game-quarantine`。刪除後，仍綁定它的舊 Worker 版本可能無法回退。

## 回退

第二階段之前，回退 Hub Worker 版本即可恢復舊功能。資料表刪除後，須先用 D1 Time Travel 還原，再回退 Worker。
