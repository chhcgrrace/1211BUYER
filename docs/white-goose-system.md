# 白鵝平台系統文件

## 三層架構

React Native App / HTML、CSS、JavaScript 前後台
→ Apache + PHP 8 PDO REST API
→ MariaDB

## 關聯資料表（15 張）

Users、Anime_Series、Characters、Products、Product_Images、
Product_Bundles、Cart、Orders、Order_Items、Payments、
Wish_Trades、Chat_Rooms、Messages、Reviews、Revoked_Tokens。

主要關係：

- Users 1:N Products（賣家刊登）
- Anime_Series 1:N Characters
- Anime_Series 1:N Products
- Characters 1:N Products
- Users 1:N Cart，Products 1:N Cart
- Users 1:N Orders，Orders 1:N Order_Items
- Orders 1:1 Payments
- Users 1:N Wish_Trades
- Users 1:N Chat_Rooms（買家），Users 1:N Chat_Rooms（賣家）
- Chat_Rooms 1:N Messages
- Orders 1:N Reviews

刪除規則使用 `ON DELETE CASCADE` 保留交易子項關聯完整性；作品或角色刪除時，商品外鍵使用 `ON DELETE SET NULL`。
