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
(1,'PLAVE','????');

INSERT INTO Characters(character_id,series_id,character_name) VALUES
(1,1,'Noah'),(2,1,'Yejun'),(3,1,'Bamby'),(4,1,'Eunho'),(5,1,'Hamin');

INSERT INTO Products(product_id,seller_id,series_id,character_id,title,description,price,stock_quantity,stock_status,created_at,image_path) VALUES
(1,2,1,4,'PLAVE 夏日特輯 Eunho 周邊','PLAVE 夏日特輯 Eunho 周邊，商品圖片為提供的夏日特輯照片。',180,1,'販售中','2026-12-10 12:18:30','product_image/PLAVE夏日特輯_Eunho.png'),
(2,2,1,2,'PLAVE Yejun 大頭照周邊','PLAVE Yejun 大頭照周邊，商品圖片為提供的大頭照。',180,1,'販售中','2026-12-10 12:18:30','product_image/PLAVE大頭照_Yejun.png'),
(3,2,1,3,'PLAVE Bamby 小卡','PLAVE Bamby 小卡，商品圖片為提供的小卡照片。',150,1,'販售中','2026-12-10 12:18:31','product_image/PLAVE小卡_Bamby.png'),
(4,3,1,1,'PLAVE 日專 Noah 單人封面','PLAVE 日專 Noah 單人封面周邊，商品圖片為提供的日專封面照片。',250,1,'販售中','2026-12-10 12:19:31','product_image/PLAVE日專_Noah單人封面.png'),
(5,3,1,5,'PLAVE Hamin 生日卡','PLAVE Hamin 生日卡周邊，商品圖片為提供的生日卡照片。',180,1,'販售中','2026-12-10 12:19:32','product_image/PLAVE生日卡_Hamin.png');

INSERT INTO Wish_Trades(wish_id,user_id,target_series_id,description,trade_type,status,created_at) VALUES
(1,3,NULL,'想交換 PLAVE Noah 小卡，可用 PLAVE 其他角色周邊交換，細節歡迎討論。','求換','尋找中','2026-12-10 12:19:32'),
(2,3,NULL,'徵求 PLAVE Yejun 大頭照周邊，有多餘收藏的話歡迎聯繫。','求換','尋找中','2026-12-10 12:19:32'),
(3,3,NULL,'想用 PLAVE 周邊交換 Hamin 生日卡，交換內容可再討論。','求換','尋找中','2026-12-10 12:19:32'),
(4,3,NULL,'尋找 PLAVE Bamby 小卡，若有意願交換請留言。','求換','尋找中','2026-12-10 12:19:32'),
(5,3,NULL,'徵求 PLAVE 夏日特輯 Eunho 周邊，可用其他 PLAVE 角色收藏品交換。','求換','尋找中','2026-12-10 12:19:33'),
(6,2,NULL,'想換PLAVE周邊，求!','求換','尋找中','2026-12-10 12:22:14');
