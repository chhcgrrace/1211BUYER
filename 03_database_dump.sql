CREATE DATABASE IF NOT EXISTS white_goose_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE white_goose_db;
SET time_zone = '+08:00';

CREATE TABLE Users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  status ENUM('active','suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE Anime_Series (
  series_id INT AUTO_INCREMENT PRIMARY KEY,
  series_name VARCHAR(100) NOT NULL,
  category_type VARCHAR(30) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE Characters (
  character_id INT AUTO_INCREMENT PRIMARY KEY,
  series_id INT NOT NULL,
  character_name VARCHAR(100) NOT NULL,
  FOREIGN KEY (series_id) REFERENCES Anime_Series(series_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Products (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  seller_id INT NOT NULL,
  series_id INT,
  character_id INT,
  title VARCHAR(100) NOT NULL,
  description VARCHAR(1000),
  image_path VARCHAR(255) DEFAULT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock_quantity INT NOT NULL DEFAULT 1,
  stock_status ENUM('販售中','已售出','已下架') NOT NULL DEFAULT '販售中',
  delisting_reason ENUM('seller','admin') DEFAULT NULL,
  stock_status_before_delisting ENUM('販售中','已售出') DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (series_id) REFERENCES Anime_Series(series_id) ON DELETE SET NULL,
  FOREIGN KEY (character_id) REFERENCES Characters(character_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE Product_Images (
  image_id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  image_url VARCHAR(255) NOT NULL,
  is_primary BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Product_Bundles (
  bundle_id INT AUTO_INCREMENT PRIMARY KEY,
  main_product_id INT NOT NULL,
  required_product_id INT NOT NULL,
  FOREIGN KEY (main_product_id) REFERENCES Products(product_id) ON DELETE CASCADE,
  FOREIGN KEY (required_product_id) REFERENCES Products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Cart (
  cart_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_cart_user_product (user_id,product_id),
  FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Orders (
  order_id INT AUTO_INCREMENT PRIMARY KEY,
  buyer_id INT NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL,
  shipping_status ENUM('未出貨','備貨中','已出貨','已送達') NOT NULL DEFAULT '未出貨',
  payment_status ENUM('未付款','已付款') NOT NULL DEFAULT '未付款',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (buyer_id) REFERENCES Users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Order_Items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT,
  quantity INT NOT NULL,
  price_at_purchase DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE Payments (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  transaction_id VARCHAR(100),
  amount DECIMAL(10,2) NOT NULL,
  status ENUM('未付款','已付款','失敗') NOT NULL DEFAULT '未付款',
  paid_at DATETIME,
  UNIQUE KEY uk_payments_order (order_id),
  FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Wish_Trades (
  wish_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  target_series_id INT,
  description VARCHAR(1000) NOT NULL,
  trade_type ENUM('求換','求購') NOT NULL,
  status ENUM('尋找中','已達成') NOT NULL DEFAULT '尋找中',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (target_series_id) REFERENCES Anime_Series(series_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE Chat_Rooms (
  room_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  seller_id INT,
  product_id INT,
  status ENUM('open','closed') DEFAULT 'open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (seller_id) REFERENCES Users(user_id) ON DELETE SET NULL,
  FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE Messages (
  message_id INT AUTO_INCREMENT PRIMARY KEY,
  room_id INT NOT NULL,
  sender_id INT NOT NULL,
  receiver_id INT NOT NULL,
  product_id INT,
  content VARCHAR(1000) NOT NULL,
  sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (room_id) REFERENCES Chat_Rooms(room_id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (receiver_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE Reviews (
  review_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  reviewer_id INT NOT NULL,
  target_user_id INT NOT NULL,
  product_id INT NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment VARCHAR(1000),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_review_order_product (order_id,reviewer_id,product_id),
  FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (target_user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Revoked_Tokens (
  token_hash CHAR(64) PRIMARY KEY,
  user_id INT,
  revoked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE Support_Conversations (
  conversation_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  admin_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_support_customer_admin (customer_id,admin_id),
  KEY idx_support_admin_updated (admin_id,updated_at),
  FOREIGN KEY (customer_id) REFERENCES Users(user_id) ON DELETE RESTRICT,
  FOREIGN KEY (admin_id) REFERENCES Users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE Support_Messages (
  message_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  sender_id INT NOT NULL,
  content VARCHAR(1000) NOT NULL,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_support_messages_conversation (conversation_id,message_id),
  FOREIGN KEY (conversation_id) REFERENCES Support_Conversations(conversation_id) ON DELETE RESTRICT,
  FOREIGN KEY (sender_id) REFERENCES Users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_products_series_status ON Products(series_id,stock_status,created_at);
CREATE INDEX idx_products_character ON Products(character_id);
CREATE INDEX idx_messages_pair ON Messages(sender_id,receiver_id,sent_at);
CREATE INDEX idx_orders_buyer_created ON Orders(buyer_id,created_at);
CREATE INDEX idx_wishes_series_status ON Wish_Trades(target_series_id,status);
CREATE INDEX idx_payments_status ON Payments(status);
CREATE INDEX idx_revoked_expires ON Revoked_Tokens(expires_at);

INSERT INTO Users(user_id,username,email,password_hash,role) VALUES
(1,'系統管理員','admin@whitegoose.com','$2y$10$AZLZE1KV4sNCQHFlJteETOeRKcl.3jWvQNn8Nb/puYD46llYoBfau','admin'),
(2,'賣家小白','seller@whitegoose.com','$2y$10$lXgbZ055S.hSbR6axynbF.ae.s5CwUmODY5kdaYVIFWo0fliQ1eGG','customer'),
(3,'買家小鵝','buyer@whitegoose.com','$2y$10$NRylTkm3a62dS2xSclmTu.nn7U7UcigIKQncoJX6GaWWSKvB4XMiG','customer');

INSERT INTO Anime_Series(series_id,series_name,category_type) VALUES
(1,'PLAVE','明星');

INSERT INTO Characters(character_id,series_id,character_name) VALUES
(1,1,'Noah'),(2,1,'Yejun'),(3,1,'Bamby'),(4,1,'Eunho'),(5,1,'Hamin');

INSERT INTO Anime_Series(series_id,series_name,category_type) VALUES
(2,'排球少年！！','運動動漫'),
(3,'第五人格','遊戲周邊'),
(4,'無限暖暖','遊戲周邊'),
(5,'咒術迴戰','動漫周邊'),
(6,'鬼滅之刃','動漫周邊');

INSERT INTO Characters(character_id,series_id,character_name) VALUES
(6,2,'日向翔陽'),
(7,2,'及川徹'),
(8,3,'法羅女士'),
(9,3,'使徒'),
(10,3,'紅蝶'),
(11,3,'雜技演員'),
(12,3,'魔術師'),
(13,3,'約瑟夫'),
(14,3,'作曲家'),
(15,4,'暖暖'),
(16,4,'大喵'),
(17,5,'虎杖悠仁'),
(18,5,'五條悟'),
(19,6,'炭治郎'),
(20,6,'禰豆子'),
(21,6,'善逸'),
(22,6,'煉獄杏壽郎'),
(23,6,'富岡義勇'),
(24,6,'伊之助');

INSERT INTO Products(product_id,seller_id,series_id,character_id,title,description,price,stock_quantity,stock_status,created_at,image_path) VALUES
(1,2,1,4,'PLAVE 夏日特輯 Eunho 周邊','PLAVE 夏日特輯 Eunho 周邊，商品圖片為提供的夏日特輯照片。',180,1,'販售中','2026-12-10 12:18:30','product_image/PLAVE夏日特輯_Eunho.png'),
(2,2,1,2,'PLAVE Yejun 大頭照周邊','PLAVE Yejun 大頭照周邊，商品圖片為提供的大頭照。',180,1,'販售中','2026-12-10 12:18:30','product_image/PLAVE大頭照_Yejun.png'),
(3,2,1,3,'PLAVE Bamby 小卡','PLAVE Bamby 小卡，商品圖片為提供的小卡照片。',150,1,'販售中','2026-12-10 12:18:31','product_image/PLAVE小卡_Bamby.png'),
(4,3,1,1,'PLAVE 日專 Noah 單人封面','PLAVE 日專 Noah 單人封面周邊，商品圖片為提供的日專封面照片。',250,1,'販售中','2026-12-10 12:19:31','product_image/PLAVE日專_Noah單人封面.png'),
(5,3,1,5,'PLAVE Hamin 生日卡','PLAVE Hamin 生日卡周邊，商品圖片為提供的生日卡照片。',180,1,'販售中','2026-12-10 12:19:32','product_image/PLAVE生日卡_Hamin.png');

INSERT INTO Products(product_id,seller_id,series_id,character_id,title,description,price,stock_quantity,stock_status,created_at,image_path) VALUES
(6,2,2,6,'排球少年 日向翔陽壓克力立牌','採用透明壓克力製作，附同款底座，直立尺寸約 15×8 公分，適合桌面展示。',320,3,'販售中','2026-12-11 18:00:00',NULL),
(7,2,2,6,'排球少年 日向翔陽金屬徽章','金屬烤漆徽章，直徑約 58 公釐，背面附安全別針，表面有防刮膜。',180,5,'販售中','2026-12-11 18:01:00',NULL),
(8,3,2,6,'排球少年 日向翔陽造型吊飾','PVC軟膠吊飾搭配金屬扣環，吊飾本體約 7 公分，輕巧可掛於包包。',220,4,'販售中','2026-12-11 18:02:00',NULL),
(9,2,2,7,'排球少年及川徹亞克力立牌','亞克力雙層立牌，含底座，尺寸約 16×9 公分，正反圖案印刷清晰。',350,2,'販售中','2026-12-11 18:03:00',NULL),
(10,3,2,7,'排球少年及川徹迷你公仔','PVC與ABS混合公仔，高約 10 公分，附透明展示底座，細節塗裝完整。',680,1,'販售中','2026-12-11 18:04:00',NULL),

(11,2,3,8,'第五人格法羅女士壓克力立牌','透明壓克力立牌，厚度約 3 公釐，含底座，展示尺寸約 14×8 公分。',300,3,'販售中','2026-12-11 18:05:00',NULL),
(12,3,3,9,'第五人格使徒限定徽章','金屬徽章搭配彩色琺瑯印刷，直徑約 56 公釐，背面附雙夾扣。',240,4,'販售中','2026-12-11 18:06:00',NULL),
(13,2,3,10,'第五人格紅蝶流沙磚','丙烯酸流沙磚，內含閃粉與亮片，尺寸約 8×12 公分，邊角圓滑。',450,2,'販售中','2026-12-11 18:07:00',NULL),
(14,3,3,11,'第五人格雜技演員掛件','雙面印刷亞克力掛件，厚度約 3 公釐，附金屬鍊條及扣環，約 8 公分。',260,5,'販售中','2026-12-11 18:08:00',NULL),
(15,2,3,12,'第五人格魔術師魔法徽章','磁吸式金屬徽章，直徑約 58 公釐，表面亮面膠膜，背面附磁鐵片。',280,3,'販售中','2026-12-11 18:09:00',NULL),
(16,3,3,13,'第五人格約瑟夫角色立牌','雙層亞克力立牌，含彩色底座，尺寸約 15×9 公分，適合桌面收藏。',330,2,'販售中','2026-12-11 18:10:00',NULL),
(17,2,3,14,'第五人格作曲家迷你掛件','壓克力吊飾搭配珠鍊，吊飾約 7 公分，雙面印刷並附透明保護膜。',210,4,'販售中','2026-12-11 18:11:00',NULL),

(18,2,4,15,'無限暖暖暖暖主角立牌','亞克力立牌附透明底座，厚度約 3 公釐，展示高度約 16 公分。',380,3,'販售中','2026-12-11 18:12:00',NULL),
(19,3,4,16,'無限暖暖大喵造型玩偶','柔軟短絨布玩偶，內含PP棉填充，高約 20 公分，縫線牢固。',520,2,'販售中','2026-12-11 18:13:00',NULL),
(20,2,4,15,'無限暖暖暖暖紀念明信片組','卡片採用厚磅銅版紙與亮面印刷，5張一組，單張約 10×15 公分。',250,5,'販售中','2026-12-11 18:14:00',NULL),
(21,3,4,15,'無限暖暖暖暖金屬徽章','金屬烤漆徽章，直徑約 57 公釐，背面附安全別針與防刮透明膜。',190,4,'販售中','2026-12-11 18:15:00',NULL),
(22,2,4,16,'無限暖暖大喵迷你吊飾','毛絨布吊飾搭配金屬鍊扣，尺寸約 9 公分，可掛於鑰匙圈或包包。',290,3,'販售中','2026-12-11 18:16:00',NULL),
(23,3,4,15,'無限暖暖暖暖流沙展示磚','亞克力流沙磚，內含亮片與星點，尺寸約 9×12 公分，附展示支架。',480,1,'販售中','2026-12-11 18:17:00',NULL),

(24,2,5,17,'咒術迴戰虎杖悠仁戰鬥立牌','雙面亞克力立牌附底座，厚度約 3 公釐，展示高度約 15 公分。',340,4,'販售中','2026-12-11 18:18:00',NULL),
(25,3,5,17,'咒術迴戰虎杖悠仁徽章組','金屬徽章兩入組，直徑約 58 公釐，採用亮面保護膜與安全別針。',280,5,'販售中','2026-12-11 18:19:00',NULL),
(26,2,5,17,'咒術迴戰虎杖悠仁PVC吊飾','高密度PVC吊飾搭配金屬扣環，本體約 8 公分，表面防刮塗層。',230,3,'販售中','2026-12-11 18:20:00',NULL),
(27,3,5,18,'咒術迴戰五條悟迷你公仔','PVC塗裝公仔，高約 12 公分，附透明展示底座，眼鏡與髮型細節清楚。',750,2,'販售中','2026-12-11 18:21:00',NULL),
(28,2,5,18,'咒術迴戰五條悟亞克力立牌','透明亞克力立牌附雙層底座，尺寸約 16×9 公分，適合桌面收藏。',360,3,'販售中','2026-12-11 18:22:00',NULL),
(29,3,5,18,'咒術迴戰五條悟金屬徽章','金屬琺瑯徽章，直徑約 56 公釐，背面附安全別針與橡膠扣。',260,4,'販售中','2026-12-11 18:23:00',NULL),

(30,2,6,19,'鬼滅之刃炭治郎桌上立牌','亞克力立牌附厚型底座，厚度約 3 公釐，展示高度約 15 公分。',320,4,'販售中','2026-12-11 18:24:00',NULL),
(31,3,6,20,'鬼滅之刃禰豆子竹筒吊飾','PVC吊飾搭配竹筒造型配件與金屬鍊條，吊飾本體約 7 公分。',240,5,'販售中','2026-12-11 18:25:00',NULL),
(32,2,6,21,'鬼滅之刃善逸雷紋徽章','金屬烤漆徽章，直徑約 58 公釐，採用雷紋印刷與防刮亮面膠膜。',220,3,'販售中','2026-12-11 18:26:00',NULL),
(33,3,6,22,'鬼滅之刃煉獄杏壽郎公仔','PVC與ABS模型公仔，高約 14 公分，附火焰造型底座與精細塗裝。',980,1,'販售中','2026-12-11 18:27:00',NULL),
(34,2,6,23,'鬼滅之刃富岡義勇水柱立牌','透明亞克力立牌附底座，尺寸約 16×9 公分，厚度約 3 公釐。',350,2,'販售中','2026-12-11 18:28:00',NULL),
(35,3,6,24,'鬼滅之刃伊之助山豬面具吊飾','樹脂與金屬鍊條吊飾，山豬面具造型約 8 公分，可掛於鑰匙或包包。',270,4,'販售中','2026-12-11 18:29:00',NULL);

INSERT INTO Wish_Trades(wish_id,user_id,target_series_id,description,trade_type,status,created_at) VALUES
(1,3,NULL,'想交換 PLAVE Noah 小卡，可用 PLAVE 其他角色周邊交換，細節歡迎討論。','求換','尋找中','2026-12-10 12:19:32'),
(2,3,NULL,'徵求 PLAVE Yejun 大頭照周邊，有多餘收藏的話歡迎聯繫。','求換','尋找中','2026-12-10 12:19:32'),
(3,3,NULL,'想用 PLAVE 周邊交換 Hamin 生日卡，交換內容可再討論。','求換','尋找中','2026-12-10 12:19:32'),
(4,3,NULL,'尋找 PLAVE Bamby 小卡，若有意願交換請留言。','求換','尋找中','2026-12-10 12:19:32'),
(5,3,NULL,'徵求 PLAVE 夏日特輯 Eunho 周邊，可用其他 PLAVE 角色收藏品交換。','求換','尋找中','2026-12-10 12:19:33'),
(6,2,NULL,'想換PLAVE周邊，求!','求換','尋找中','2026-12-10 12:22:14');
