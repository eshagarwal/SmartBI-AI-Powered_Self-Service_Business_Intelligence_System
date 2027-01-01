-- Keys and indexes, added after the load because that is faster.
-- Left out because the data breaks them:
--   order_reviews.review_id as a key: 98,410 distinct values in 99,224 rows
--   leads_closed.seller_id -> sellers: 462 of 842 sellers are not in sellers
--   products.product_category_name -> translation: 2 categories (13 products) have no translation
--   zip code prefixes -> geolocation: a prefix repeats there, and some are missing
ALTER TABLE customers ADD PRIMARY KEY (customer_id);
ALTER TABLE sellers ADD PRIMARY KEY (seller_id);
ALTER TABLE products ADD PRIMARY KEY (product_id);
ALTER TABLE product_category_name_translation ADD PRIMARY KEY (product_category_name);
ALTER TABLE orders ADD PRIMARY KEY (order_id);
ALTER TABLE orders ADD UNIQUE (customer_id);
ALTER TABLE order_items ADD PRIMARY KEY (order_id, order_item_id);
ALTER TABLE order_payments ADD PRIMARY KEY (order_id, payment_sequential);
ALTER TABLE order_reviews ADD PRIMARY KEY (review_id, order_id);
ALTER TABLE leads_qualified ADD PRIMARY KEY (mql_id);
ALTER TABLE leads_closed ADD PRIMARY KEY (mql_id);
ALTER TABLE leads_closed ADD UNIQUE (seller_id);

ALTER TABLE orders ADD FOREIGN KEY (customer_id) REFERENCES customers;
ALTER TABLE order_items ADD FOREIGN KEY (order_id) REFERENCES orders;
ALTER TABLE order_items ADD FOREIGN KEY (product_id) REFERENCES products;
ALTER TABLE order_items ADD FOREIGN KEY (seller_id) REFERENCES sellers;
ALTER TABLE order_payments ADD FOREIGN KEY (order_id) REFERENCES orders;
ALTER TABLE order_reviews ADD FOREIGN KEY (order_id) REFERENCES orders;
ALTER TABLE leads_closed ADD FOREIGN KEY (mql_id) REFERENCES leads_qualified;

CREATE INDEX ON customers (customer_unique_id);
CREATE INDEX ON orders (order_purchase_timestamp);
CREATE INDEX ON order_items (product_id);
CREATE INDEX ON order_items (seller_id);
CREATE INDEX ON order_reviews (order_id);
CREATE INDEX ON products (product_category_name);
CREATE INDEX ON geolocation (geolocation_zip_code_prefix);

VACUUM (ANALYZE);
