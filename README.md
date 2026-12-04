# 靜謐書齋 Quiet Study · 班級版

以閱讀專注養成自己的書房，讓墨墨陪學生累積學習足跡。

- 原創 SVG 書房與墨墨：摸摸、餵點心、玩球，依專注狀態切換動作。
- 15 / 25 / 45 分鐘與自訂專注，支援暫停、繼續、取消及時間戳恢復。
- 完成獎勵、書籤幣、12 件道具、書房佈置、閱讀筆記與歷程。
- 老師匯入 Excel / CSV 建立學生帳號，每批最多 50 位；首次登入改密碼。
- GitHub Pages 前端、Supabase Auth / Database / Edge Function；正式資料跨裝置同步。
- 獨立 5 秒試玩，不寫入正式雲端紀錄。

## 部署狀態

程式已備妥，尚待連接並設定 Supabase。`config.js` 預設留空，因此尚不能登入；沒有預設老師或學生密碼。

請先閱讀 [部署與操作說明](./部署與操作說明.txt)。這是獨立專案，不修改既有個人網站。

## 部署順序

1. 在新的 Supabase 專案執行 `supabase/schema.sql`。
2. 依 `supabase/bootstrap-teacher.sql` 建立老師 Profile。
3. 部署 `supabase/functions/classroom/index.ts`，設定允許的網站來源。
4. 在 `config.js` 填入 Project URL 與可公開的 Publishable key。
5. GitHub Settings → Pages 選擇 GitHub Actions，完成發布。

**不要提交學生名冊、初始密碼、`service_role` 或 `sb_secret` 管理金鑰。** 密碼驗證由 Supabase Auth 處理，管理金鑰只在伺服器使用。

## 驗證限制

已完成程式層級測試與模擬雲端端點測試。真實 Supabase 權限、跨裝置登入、GitHub Pages 部署及手機渲染需在連接帳號後驗收；目前不可視為已上線的班級系統。
