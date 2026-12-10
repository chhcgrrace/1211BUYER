# 白鵝(buyer) RESTful API

|方法|路徑|說明|
|---|---|---|
|POST|`/users?action=login`|登入並取得 Bearer Token|
|POST|`/users?action=logout`|登出並加入權杖黑名單|
|POST|`/users`|會員註冊|
|GET|`/users`|取得目前登入者|
|GET|`/series`|取得動漫作品|
|GET|`/characters?series_id=1`|取得角色|
|GET|`/products?limit=20&offset=0`|商品分頁|
|GET|`/products/{id}`|商品詳情|
|POST/PUT|`/products`|刊登商品、下架自己的商品（`PUT /products/{id}`）|
|GET/POST/PUT/DELETE|`/cart`|購物車查詢、新增、更新、刪除|
|GET/POST|`/orders`|查詢目前會員訂單（含商品名稱、數量、單價、小計及總額）與建立訂單|
|POST|`/payments`|建立付款紀錄|
|GET|`/inventory`|取得目前登入者刊登商品及即時庫存數量|
|GET|`/seller-orders`|取得目前登入者刊登商品所對應的買家訂單與明細|
|GET/POST/PUT/DELETE|`/wishes`|許願池查詢、發布、狀態更新、刪除自己的留言（`?wish_id=1`）|
|POST|`/support-requests`|會員提交客服需求（姓名、電話、Email 選填、主旨、問題描述）|
|POST|`/reviews`|新增評價|
|GET/POST|`/conversations`|列出登入者的聊天對象；以 `POST {"user_id":2}` 開啟或建立與該會員的聊天室|
|GET/POST|`/messages?room_id=1`|取得指定聊天室訊息（每2秒輪詢）與傳送訊息（`POST {"room_id":1,"content":"..."}`）|
|GET/PUT|`/staff-users`|管理員會員與停用管理|
|GET|`/staff-support-requests`|管理員查看所有客服案件|

`POST /support-requests` 需要會員登入，必填欄位為 `contact_name`、`contact_phone`、`subject`、`description`，`contact_email` 可留空。`GET /staff-support-requests` 僅限管理員；案件依提交時間由新到舊排列。

`POST /products` 需要登入，新增商品歸屬於目前登入的賣家。必填欄位為 `title`、`price`、`stock_quantity`；`series_id`、`character_id`、`description` 與 `image` 可選。含圖片時使用 `multipart/form-data`，圖片限 JPEG、PNG 或 WebP，最大 5 MB；不含圖片時也接受 JSON。名稱最多 100 字、描述最多 1000 字，價格最多兩位小數，庫存須為正整數。舊商品及未上傳圖片的新商品其 `image_path` 為 `NULL`，商品詳情會顯示「無預覽圖片」。賣家可用 `PUT /products/{id}` 下架自己的商品；下架商品會從 Web 庫存畫面隱藏，資料仍保留在 `GET /inventory` API 回應中供其他用戶端使用；商品也不會出現在商品列表或詳情中，並會從買家購物車移除。帶登入權杖讀取 `GET /products` 時，商品列表與詳情也會排除目前登入者自己的商品。

`POST /users` 可建立一般會員，需提供 `username`、`email`、`password` 和 `password_confirmation`；密碼至少 6 個字元，且兩個密碼欄位必須相同。成功回應 `201`，重複 Email 回應 `409`。

`GET /orders` 只回傳目前登入會員的訂單，按訂單分組附上商品明細；`GET /orders?order_id=1` 回傳該會員指定訂單及相同明細。

聊天需登入；對話會在雙方列表中共用，只有聊天室成員能查看或傳送訊息。訊息最多 1000 字，許願池可直接開啟與留言者的聊天室。

需要登入的端點須附：

```http
Authorization: Bearer <token>
X-Auth-Token: <token>
```

常用回應：`200` 成功、`201` 建立成功、`400` 資料錯誤、`401` 未登入或權杖失效、`403` 權限不足、`404` 資源不存在、`409` 重複註冊。
