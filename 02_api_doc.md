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
|POST/PUT|`/products`|刊登商品、下架自己的商品（`PUT /products/{id}`）、恢復自行下架商品（`PUT /products/{id}/restore`）|
|GET/POST/PUT/DELETE|`/cart`|購物車查詢、新增、更新、刪除|
|GET/POST|`/orders`|查詢目前會員訂單（含商品名稱、數量、單價、小計及總額）與建立訂單|
|POST|`/payments`|建立付款紀錄|
|GET|`/inventory`|取得目前登入者刊登商品及即時庫存數量|
|GET|`/seller-orders`|取得目前登入者刊登商品所對應的買家訂單與明細|
|GET/POST/PUT/DELETE|`/wishes`|許願池查詢、發布、狀態更新、刪除自己的留言（`?wish_id=1`）|
|POST|`/reviews`|新增評價|
|GET/POST|`/conversations`|列出登入者的聊天對象；以 `POST {"user_id":2}` 開啟或建立與該會員的聊天室|
|GET/POST|`/messages?room_id=1`|取得指定聊天室訊息（每2秒輪詢）與傳送訊息（`POST {"room_id":1,"content":"..."}`）|
|GET/PUT|`/staff-users`|管理員會員與停用管理|
|GET/POST|`/support-conversations`|一般會員取得/建立自己的客服對話；客服管理員取得對話列表|
|GET/POST|`/support-messages?conversation_id=1`|取得完整客服訊息紀錄並傳送訊息（每2.5秒輪詢）|
|GET|`/staff-products`|管理員取得全部商品及下架狀態|
|PUT|`/staff-products/{id}/force-delisting`|管理員強制下架商品|
|PUT|`/staff-products/{id}/restore`|管理員恢復強制下架商品|

客服聊天與一般會員私訊使用不同資料表及 API。一般會員只能建立、讀取及傳送自己的客服對話；管理端僅限 `admin@whitegoose.com` 且角色為 `admin` 的帳號，無法以一般會員權杖冒充客服。訊息最多 1000 字，並由伺服器從登入權杖取得寄件者身分。

`POST /products` 需要登入，新增商品歸屬於目前登入的賣家。必填欄位為 `title`、`price`、`stock_quantity`；`series_id`、`character_id`、`description` 與 `image` 可選。含圖片時使用 `multipart/form-data`，圖片限 JPEG、PNG 或 WebP，最大 5 MB；不含圖片時也接受 JSON。名稱最多 100 字、描述最多 1000 字，價格最多兩位小數，庫存須為正整數。舊商品及未上傳圖片的新商品其 `image_path` 為 `NULL`，商品詳情會顯示「無預覽圖片」。賣家可用 `PUT /products/{id}` 下架自己的商品，並以 `PUT /products/{id}/restore` 恢復自己下架且仍有庫存的商品。商品狀態由 `Products.stock_status`、`Products.delisting_reason` 與 `Products.stock_status_before_delisting` 記錄；管理員強制下架的商品一般會員無法恢復，管理員解除強制下架時會恢復下架前狀態。下架商品會從一般商品列表與詳情隱藏，仍可由賣家在 `GET /inventory` 查看，且下架時會從買家購物車移除。

客服管理員可透過 `GET /staff-products` 檢視全部商品，並用 `PUT /staff-products/{id}/force-delisting` 強制下架；只有標記為管理員強制下架的商品可由管理員恢復。加入購物車、更新購物車數量及建立訂單時，後端都會重新檢查商品是否為「販售中」及庫存是否足夠；前端隱藏商品或按鈕不是購買限制。

`POST /users` 可建立一般會員，需提供 `username`、`email`、`password` 和 `password_confirmation`；密碼至少 6 個字元，且兩個密碼欄位必須相同。成功回應 `201`，重複 Email 回應 `409`。

`GET /orders` 只回傳目前登入會員的訂單，按訂單分組附上商品明細；`GET /orders?order_id=1` 回傳該會員指定訂單及相同明細。

聊天需登入；對話會在雙方列表中共用，只有聊天室成員能查看或傳送訊息。訊息最多 1000 字，許願池可直接開啟與留言者的聊天室。

需要登入的端點須附：

```http
Authorization: Bearer <token>
X-Auth-Token: <token>
```

常用回應：`200` 成功、`201` 建立成功、`400` 資料錯誤、`401` 未登入或權杖失效、`403` 權限不足、`404` 資源不存在、`409` 重複註冊。
