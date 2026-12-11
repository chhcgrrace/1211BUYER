USE white_goose_db;

ALTER TABLE Orders
  MODIFY shipping_status ENUM('未出貨','備貨中','已出貨','已送達') NOT NULL DEFAULT '未出貨';

ALTER TABLE Reviews
  ADD COLUMN product_id INT NULL AFTER target_user_id;

UPDATE Reviews r
JOIN Order_Items oi ON oi.order_id=r.order_id
SET r.product_id=oi.product_id
WHERE r.product_id IS NULL
  AND oi.order_item_id=(SELECT MIN(oi2.order_item_id) FROM Order_Items oi2 WHERE oi2.order_id=r.order_id);

ALTER TABLE Reviews
  MODIFY product_id INT NOT NULL,
  ADD CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES Products(product_id) ON DELETE CASCADE,
  ADD UNIQUE KEY uk_review_order_product (order_id, reviewer_id, product_id);
