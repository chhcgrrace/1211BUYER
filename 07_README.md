# 白鵝(buyer)動漫周邊交易平台

本目錄是依課程 Mode A（React Native + PHP 8 + MariaDB）新建的實作目錄；未修改或覆寫任何原始檔案。

## 結構

- `05_mobile_app/`：Expo React Native App
- `06_backend_web/`：Apache/PHP REST API 與網頁前後台，含商品圖片上傳、商品上架／下架、個人庫存及客服功能
- `03_database_dump.sql`：唯一 SQL 檔，包含目前完整資料表、索引與測試資料，含客服案件、商品下架及商品圖片功能
- `02_api_doc.md`：RESTful API 文件

操作步驟、測試帳號與目前功能進度請參考 [`08_操作說明.md`](./08_操作說明.md)。

一般使用者同時具備買家與賣家功能。刊登商品的 `seller_id` 與 `stock_quantity` 是庫存的唯一資料來源；訂單成立時會扣減該數量，商品頁與個人庫存頁讀取相同數值。系統管理員帳號另計。

## 帳號安全

資料庫匯入後請自行建立或重設測試帳號密碼。請勿在公開環境使用預設帳號，並勿將 `db.ini` 或任何真實密碼、權杖金鑰提交至版本庫。

## 本機啟用

1. 安裝 XAMPP、啟動 Apache 與 MariaDB。
2. 將 `06_backend_web/` 複製或對應到 XAMPP `htdocs/第3組_白鵝交易平台/06_backend_web/`。
3. 建立新資料庫時，匯入唯一的 SQL 檔 `03_database_dump.sql`，其中已包含目前功能所需資料表與欄位。
4. 更新既有資料庫時，不要重新匯入整份 `03_database_dump.sql`；先備份資料，再套用需要的結構變更。若資料庫仍有 `Users.avatar_url`、`Users.bio`、`Users.rating_score` 欄位，請執行 `ALTER TABLE Users DROP COLUMN avatar_url, DROP COLUMN bio, DROP COLUMN rating_score;`。若仍缺 AWS 客服功能的資料表，只執行檔案中的 `CREATE TABLE Support_Requests` 區段。
5. 確認 Apache 對 `06_backend_web/uploads/` 有寫入權限，讓商品圖片可儲存。
6. 修改 `06_backend_web/db.ini` 的資料庫帳密；繳交時使用 `db.ini.example`，不要包含雲端真實密碼。
7. 開啟 `http://localhost/第3組_白鵝交易平台/06_backend_web/login.html`。
8. 管理員會導向 `admin.html`，一般會員導向 `index.html`。

## Expo 啟用

```powershell
cd 05_mobile_app
npm install
npx expo start
```

目前 APK 已固定使用 AWS 部署位址：

```text
http://100.63.255.53/api.php
```

只需在 App 登入頁輸入 Email 與密碼，不需輸入伺服器網址。05_mobile_app 原始碼不需要部署到 AWS；伺服器只需提供 06_backend_web 與資料庫。
