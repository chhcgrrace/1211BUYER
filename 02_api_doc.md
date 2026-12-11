# 白鵝(buyer) RESTful API

基底網址：

```text
http://100.63.255.53/api.php
```

所有需要登入的端點都要附：

```http
Authorization: Bearer <token>
X-Auth-Token: <token>
```

一般請求 Header 範例：

```http
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.example-token
X-Auth-Token: eyJhbGciOiJIUzI1NiJ9.example-token
Accept: application/json
```

圖片上傳必須改用 `multipart/form-data`，不要自行設定 `Content-Length`：

```http
Content-Type: multipart/form-data; boundary=<自動產生的 boundary>
Authorization: Bearer <token>
X-Auth-Token: <token>
```

登入請求不需要權杖：

```http
POST /users?action=login
Content-Type: application/json
```

```json
{
  "email": "buyer@whitegoose.com",
  "password": "buyer123"
}
```

## 帳號

|方法|路徑|說明|
|---|---|---|
|POST|`/users?action=login`|登入；成功回傳 `token`、`user` 與 `home`|
|POST|`/users?action=logout`|登出並撤銷目前權杖|
|POST|`/users`|會員註冊|
|GET|`/users`|取得目前登入者資料|

註冊欄位：

```json
{
  "username": "使用者名稱",
  "email": "buyer@example.com",
  "password": "password123",
  "password_confirmation": "password123"
}
```

測試帳號：

|角色|Email|密碼|
|---|---|---|
|系統管理員／客服管理員|`admin@whitegoose.com`|`admin123`|
|一般會員／買賣家|`buyer@whitegoose.com`|`buyer123`|

## 商品與作品

|方法|路徑|說明|
|---|---|---|
|GET|`/series`|取得動漫作品／IP 列表|
|GET|`/characters?series_id=1`|取得指定作品的角色；`series_id=0` 表示全部|
|GET|`/products?limit=20&offset=0`|App 無限滾動商品列表|
|GET|`/products?limit=20&page=1&series_id=1`|網頁版分頁商品列表|
|GET|`/products/{id}`|商品詳情及評價列表|
|POST|`/products`|刊登商品|
|PUT|`/products/{id}`|編輯或下架自己的商品|
|PUT|`/products/{id}/restore`|恢復自行下架且仍有庫存的商品|

網頁分頁回應：

```json
{
  "data": [],
  "total": 35,
  "totalPages": 2,
  "page": 1,
  "limit": 20
}
```

`limit` 上限為 20；App 可使用 `offset`；網頁版可使用 `page`；`series_id` 用於 IP 篩選。

新增／編輯商品欄位：

```json
{
  "title": "商品名稱",
  "description": "商品描述",
  "price": 380,
  "stock_quantity": 3,
  "series_id": 2,
  "character_id": 6
}
```

也可在 `multipart/form-data` 中附帶：

```text
image=<JPEG、PNG 或 WebP，最大 5 MB>
```

商品名稱最多 100 字，描述最多 1000 字，價格最多兩位小數，庫存須為正整數。

商品詳情回傳會包含：

```text
reviews
review_count
review_average
```

商品編輯與下架權限只屬於商品的賣家。管理員強制下架的商品一般賣家不能自行恢復。

## 購物車與訂單

|方法|路徑|說明|
|---|---|---|
|GET|`/cart`|取得購物車|
|POST|`/cart`|加入購物車|
|PUT|`/cart`|更新購物車數量|
|DELETE|`/cart?cart_id=1`|移除購物車商品|
|GET|`/orders`|取得目前買家的購買清單|
|GET|`/orders?order_id=1`|取得指定訂單及商品明細|
|POST|`/orders`|建立訂單並扣庫存|
|POST|`/payments`|建立或更新付款紀錄|

加入購物車 Request Body：

```json
{
  "product_id": 6,
  "quantity": 1
}
```

更新購物車 Request Body：

```json
{
  "cart_id": 1,
  "quantity": 2
}
```

建立訂單請附付款方式：

```json
{
  "payment_method": "信用卡"
}
```

付款方式只接受：

- `信用卡`
- `LINE Pay`
- `貨到付款`

送出訂單後：

- `payment_status` 為 `已付款`
- `shipping_status` 為 `未出貨`
- 商品庫存立即扣減

訂單明細會回傳商品評價狀態：

```text
review_id
review_rating
review_comment
```

若訂單商品尚未評價，上述欄位為 `null`；已評價則回傳星級與文字內容。

## 賣家中心

|方法|路徑|說明|
|---|---|---|
|GET|`/inventory`|取得目前賣家的商品庫存及商品評價|
|GET|`/seller-orders`|取得賣家商品對應的買家訂單|
|PUT|`/seller-orders`|將訂單更新為已出貨|

賣家出貨請求：

```json
{
  "order_id": 1,
  "status": "shipped"
}
```

只有訂單商品的賣家能執行出貨；成功後 `shipping_status` 為 `已出貨`。

## 評價

|方法|路徑|說明|
|---|---|---|
|GET|`/reviews?product_id=1`|取得指定商品的公開評價|
|POST|`/reviews`|買家送出商品評價|

送出評價：

```json
{
  "order_id": 1,
  "product_id": 6,
  "rating": 5,
  "comment": "商品品質很好"
}
```

限制：

- `rating` 必須為 1～5。
- 商品評論最多 1000 字。
- 訂單必須屬於目前登入會員。
- 訂單狀態必須為 `已出貨`。
- 商品必須屬於該訂單。
- 同一訂單、會員與商品只能評價一次。
- 重複評價回傳 `409 此商品已評價`。

## 許願池

|方法|路徑|說明|
|---|---|---|
|GET|`/wishes`|取得許願池|
|POST|`/wishes`|發布許願或求購內容|
|PUT|`/wishes?wish_id=1&status=已達成`|更新自己的許願狀態|
|DELETE|`/wishes?wish_id=1`|刪除自己的許願|

發布欄位：

```json
{
  "description": "想交換或尋找的商品",
  "trade_type": "求換",
  "target_series_id": 1
}
```

`trade_type` 可使用 `求換` 或 `求購`。

## 一般會員聊天

|方法|路徑|說明|
|---|---|---|
|GET|`/conversations`|取得目前會員的聊天對象|
|POST|`/conversations`|以 `{"user_id":2}` 開啟或取得聊天室|
|GET|`/messages?room_id=1`|取得聊天室訊息|
|POST|`/messages`|傳送聊天室訊息|

傳送訊息：

```json
{
  "room_id": 1,
  "content": "您好"
}
```

訊息最多 1000 字。只有聊天室成員可以讀取或傳送；前端可依 `sender_id` 判斷自己或對方，以顯示左右氣泡。

## 客服

|方法|路徑|說明|
|---|---|---|
|GET/POST|`/support-conversations`|一般會員取得或建立自己的客服對話|
|GET|`/support-conversations`|客服管理員取得分派給自己的對話|
|GET|`/support-messages?conversation_id=1`|取得客服訊息|
|POST|`/support-messages`|傳送客服訊息|

客服訊息傳送欄位：

```json
{
  "conversation_id": 1,
  "content": "客服問題內容"
}
```

一般會員只能讀取與傳送自己的客服對話；客服管理員限定 `admin@whitegoose.com` 且角色為 `admin`。

## 管理員

|方法|路徑|說明|
|---|---|---|
|GET|`/staff-users`|取得會員列表|
|PUT|`/staff-users`|停用或啟用會員|
|GET|`/staff-products`|取得全部商品及下架狀態|
|PUT|`/staff-products/{id}/force-delisting`|強制下架商品|
|PUT|`/staff-products/{id}/restore`|恢復管理員強制下架的商品|

更新會員狀態：

```json
{
  "user_id": 3,
  "status": "suspended"
}
```

`status` 可使用 `active` 或 `suspended`。

## 常用回應碼

- `200`：成功
- `201`：建立成功
- `400`：資料錯誤
- `401`：未登入、權杖無效或登入已過期
- `403`：權限不足
- `404`：資源不存在
- `409`：重複資料或重複評價
- `410`：已停用的舊客服需求表單端點
- `500`：伺服器或資料庫錯誤
- `503`：客服帳號暫時不可用

## HTTP 狀態碼與 JSON 回傳範例

### 200 OK

一般成功回應：

```json
{
  "message": "商品資料已更新",
  "product_id": 6
}
```

查詢訂單成功：

```json
[
  {
    "order_id": 1,
    "buyer_id": 3,
    "total_amount": "380.00",
    "shipping_status": "未出貨",
    "payment_status": "已付款",
    "payment_method": "信用卡",
    "created_at": "2026-12-11 20:10:00",
    "items": []
  }
]
```

### 201 Created

新增商品：

```json
{
  "message": "商品刊登成功",
  "product_id": 36
}
```

建立訂單：

```json
{
  "message": "訂單建立成功",
  "order_id": 1,
  "total_amount": 380
}
```

新增評價：

```json
{
  "message": "評價已新增",
  "review_id": 1
}
```

### 400 Bad Request

資料驗證失敗：

```json
{
  "message": "商品名稱須為 1 至 100 個字元"
}
```

評分超出範圍：

```json
{
  "message": "評分須為1-5星"
}
```

商品庫存不足：

```json
{
  "message": "商品已下架或庫存不足：排球少年商品"
}
```

圖片儲存失敗：

```json
{
  "message": "無法儲存商品圖片",
  "path": "product_image/example.jpg"
}
```

### 401 Unauthorized

未登入或權杖遺漏：

```json
{
  "message": "未登入"
}
```

權杖無效：

```json
{
  "message": "無效權杖"
}
```

權杖已登出或過期：

```json
{
  "message": "登入已過期"
}
```

### 404 Not Found

商品不存在：

```json
{
  "message": "商品不存在"
}
```

聊天室不存在：

```json
{
  "message": "聊天室不存在或無權限查看"
}
```

訂單不存在：

```json
{
  "message": "訂單不存在"
}
```

## REST 設計說明

資源操作使用 HTTP 動詞，不使用 `deleteProduct.php`、`updateProduct.php` 等動作式路徑。

正確範例：

```http
DELETE /cart?cart_id=1
PUT /products/6
PUT /products/6/restore
PUT /seller-orders
```

錯誤範例：

```text
GET /deleteProduct.php?id=6
POST /updateProduct.php?id=6
```
