# 白鵝(buyer)動漫周邊交易平台

本目錄是依課程 Mode A（React Native + PHP 8 + MariaDB）新建的實作目錄；未修改或覆寫任何原始檔案。

## 結構

- `05_mobile_app/`：Expo React Native App
- `06_backend_web/`：Apache/PHP REST API 與網頁前後台，含商品圖片上傳、商品上架／下架、個人庫存及客服功能
- `03_database_dump.sql`：唯一 SQL 檔，包含目前完整資料表、索引與測試資料，含客服案件、商品下架及商品圖片功能
- `02_api_doc.md`：RESTful API 文件

一般使用者同時具備買家與賣家功能。刊登商品的 `seller_id` 與 `stock_quantity` 是庫存的唯一資料來源；訂單成立時會扣減該數量，商品頁與個人庫存頁讀取相同數值。系統管理員帳號另計。

## 測試帳號

匯入 `03_database_dump.sql` 後可使用以下測試帳號：

|用途|Email|密碼|
|---|---|---|
|系統管理員／客服管理員|`admin@whitegoose.com`|`admin123`|
|一般會員／買家與賣家|`buyer@whitegoose.com`|`buyer123`|

如密碼與資料庫內帳號不一致，請先依 SQL 重新匯入或重設對應帳號密碼。

## 帳號安全

請勿在公開環境使用預設帳號，並勿將 `db.ini` 或任何真實密碼、權杖金鑰提交至版本庫。

## 開發環境與版本

|項目|實際／建議版本|用途|
|---|---|---|
|PHP|PHP 8.4.28（可使用 PHP 8.4.27、PHP 8.5.12 或相容版本）|執行 `06_backend_web/api.php` 與其他 Apache/PHP 後端頁面|
|MariaDB|MariaDB 10.6+（建議 XAMPP 內附版本）|儲存會員、商品、訂單、評價及客服資料|
|Node.js|Node.js 20 LTS 或 Node.js 24.x（本機實測 Node.js 24.14.1）|Expo／React Native 開發與 APK Bundle|
|npm|npm 11.12.1（本機實測）|安裝 Expo 與 React Native 套件|
|Expo|~57.0.22|建置並匯出 Android App|
|React|19.2.3|App UI|
|React Native|0.86.3|Android 原生執行環境|
|Java JDK|JDK 21|Android Gradle Release APK|
|Android SDK|Compile / Target SDK 36、Min SDK 24|本專案 Release APK|
|Apache|Apache 2.4+|本機與 AWS 網頁後端|

建議使用 Node.js 20 LTS。若環境已使用 Node.js 24.x，建置前仍應執行 `npm install` 或 `npm ci` 確認相依套件一致。

## 本機啟用

1. 安裝 XAMPP、啟動 Apache 與 MariaDB。
2. 建立或選擇 XAMPP 網站根目錄，例如 `C:\xampp\htdocs\`。
3. 將 `06_backend_web/` 中的檔案直接放到 Apache 網站根目錄，確保可直接開啟：
   - `http://localhost/login.html`
   - `http://localhost/api.php`
   - `http://localhost/index.html`
4. 匯入唯一的 SQL 檔 [`03_database_dump.sql`](./03_database_dump.sql)，可透過 phpMyAdmin 或 MySQL/MariaDB CLI 執行。
5. 修改或建立 `06_backend_web/db.ini`（本機繳交時可參考 `db.ini.example`），設定正確的 MariaDB 帳密與資料庫名稱。
6. 確認 Apache 對商品圖片資料夾有寫入權限：
   - `06_backend_web/product_image/`
   - `06_backend_web/uploads/product_images/`
7. 管理員會導向 `admin.html`，一般會員會導向 `index.html`。

## 資料庫連線設定

後端資料庫連線設定位於：

```text
06_backend_web/db.ini
```

繳交與部署時請複製範例設定：

```text
06_backend_web/db.ini.example
```

需修改以下欄位：

```ini
[database]
host = "127.0.0.1"
user = "你的 MariaDB 帳號"
password = "你的 MariaDB 密碼"
dbname = "white_goose_db"
port = "3306"
token_secret = "請填入32字元以上隨機字串"
```

AWS 部署時，若資料庫與 Apache 位於同一台主機，通常維持 `host = "127.0.0.1"`；若 MariaDB 使用獨立主機，請填入實際主機位址或內網位址。部署前請確保 `token_secret` 不是範例文字。

## AWS 部署

目前 AWS 網站位址：

```text
http://100.63.255.53
```

頁面與 API 位址：

```text
http://100.63.255.53/login.html
http://100.63.255.53/api.php
http://100.63.255.53/index.html
```

部署時只需將 `06_backend_web/` 的內容放到 AWS Apache 網站根目錄（例如 `/var/www/html/`），並匯入 `03_database_dump.sql`。不需要將 `05_mobile_app/` 原始碼部署到伺服器。

商品圖片資料夾在 Linux AWS 上需給 Apache 寫入權限，例如：

```bash
sudo chown -R www-data:www-data /var/www/html/product_image
sudo chmod -R 775 /var/www/html/product_image
```

## 前端 API_URL 設定

App 的後端位址位於：

```text
05_mobile_app/App.js
```

請修改：

```javascript
const DEFAULT_API='http://100.63.255.53/api.php';
```

本機測試可改為本機或區網網址，例如：

```javascript
const DEFAULT_API='http://localhost/06_backend_web/api.php';
```

App 使用相同設定進行登入、商品、訂單、評價、聊天室及客服 API 請求，不需要在登入頁額外輸入伺服器網址。

## Expo 啟用

```powershell
cd 05_mobile_app
npm install
npx expo start
```

APK 位於：

```text
05_mobile_app/白鵝動漫交易平台-release.apk
```

APK 已固定使用 AWS 部署位址：

```text
http://100.63.255.53/api.php
```

只需在 App 登入頁輸入 Email 與密碼，不需輸入伺服器網址。05_mobile_app 原始碼不需要部署到 AWS；伺服器只需提供 06_backend_web 與資料庫。

## 雲端測試與展示網址

公開測試主機：

```text
http://100.63.255.53
```

主要測試入口：

|用途|網址|
|---|---|
|登入／註冊|`http://100.63.255.53/login.html`|
|一般會員前台|`http://100.63.255.53/index.html`|
|管理員後台|`http://100.63.255.53/admin.html`|
|REST API|`http://100.63.255.53/api.php`|

評審委員可直接使用下列帳密：

|角色|Email|密碼|
|---|---|---|
|管理員／客服管理員|`admin@whitegoose.com`|`admin123`|
|一般顧客／買家與賣家|`buyer@whitegoose.com`|`buyer123`|

## 團隊分工與比例

若成員名稱或實際比例與課程繳交資料不同，請依實際團隊資料覆蓋下表。

|工作項目|主要內容|比例|
|---|---|---:|
|網頁前端與 UI|商品瀏覽、賣家中心、分頁篩選、聊天及客服介面|25%|
|App 前端|Expo React Native、Android APK、相片上傳及 App 功能對齊|25%|
|後端 API 與資料庫|PHP REST API、MariaDB Schema、權杖、訂單、評價及權限|30%|
|AWS 部署與測試|Apache、MariaDB、檔案權限、雲端及 APK 功能驗證|10%|
|文件、簡報與協作整理|README、API 文件、SQL、GitHub Commit 佐證|10%|
|合計|||100%|

## GitHub 協作佐證

專案 GitHub 倉庫：

```text
https://github.com/chhcgrrace/1211BUYER.git
```

最近主要提交：

```text
30c65b8 Update packaged Android APK
d5584bb Fix image upload and seller app features
47858b6 Add checkout payments shipping and reviews
cb4fc0e Fix AWS API root and document clean APK build
3d99943 Add APK build instructions
```

專案已附提交歷史佐證圖。若需原始 GitHub 截圖，可在 `Insights → Contributors` 或 `Code → Commits` 取得；目前附圖內容如下：

![GitHub Commit 歷史佐證](./docs/github-commit-history.svg)
