# 靜謐書齋 Quiet Study · 班級版

以閱讀專注養成自己的書房，讓墨墨陪學生累積學習足跡。

- 原創 SVG 書房與墨墨：摸摸、餵點心、玩球，依專注狀態切換動作。
- 15 / 25 / 45 分鐘與自訂專注，支援暫停、繼續、取消及時間戳恢復。
- 完成獎勵、書籤幣、12 件道具、書房佈置、閱讀筆記與歷程。
- 老師匯入 Excel / CSV 建立學生帳號，每批最多 50 位；首次登入改密碼。
- GitHub Pages 前端、Supabase Auth / Database / Edge Function；正式資料跨裝置同步。
- 獨立 5 秒試玩，不寫入正式雲端紀錄。

## 部署狀態

Supabase 資料庫與後端函式已部署，並通過 20 項真實雲端測試。網站前端發布狀態請查看 GitHub Actions。首次使用由擁有者透過一次性啟用碼建立老師帳號，沒有預設密碼。

請先閱讀 [部署與操作說明](./部署與操作說明.txt)。這是獨立專案，不修改既有個人網站。

## 部署順序

1. 在新的 Supabase 專案執行 `supabase/schema.sql`。
2. 使用擁有者的一次性啟用碼在網站建立老師帳號。
3. 部署 `supabase/functions/classroom/index.ts`，設定允許的網站來源。
4. 在 `config.js` 填入 Project URL 與可公開的 Publishable key。
5. GitHub Settings → Pages 選擇 GitHub Actions，完成發布。

**不要提交學生名冊、初始密碼、`service_role`、`sb_secret` 管理金鑰或老師啟用碼。** 密碼驗證由 Supabase Auth 處理，管理金鑰只在伺服器使用。

## 驗證限制

已完成程式層級測試及 20 項真實雲端端點測試，包含兩次獨立登入還原、RLS 隔離、初始改密碼、同步衝突及密碼重設失效。臨時測試帳號與進度已清除。手機畫面與正式老師啟用仍需最終驗收。
