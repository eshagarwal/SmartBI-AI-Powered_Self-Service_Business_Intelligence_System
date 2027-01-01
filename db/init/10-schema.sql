-- Table and column names match the SQLite source, misspellings included.
-- The comments are written for the LLM agent that reads this schema.

CREATE TABLE customers (
  customer_id text NOT NULL,
  customer_unique_id text NOT NULL,
  customer_zip_code_prefix integer NOT NULL,
  customer_city text NOT NULL,
  customer_state text NOT NULL
);
COMMENT ON TABLE customers IS 'One row per order, not per person: each order has its own customer_id.';
COMMENT ON COLUMN customers.customer_id IS 'Joins to orders.customer_id, one to one.';
COMMENT ON COLUMN customers.customer_unique_id IS 'The actual person. Use COUNT(DISTINCT customer_unique_id) to count customers or find repeat buyers.';
COMMENT ON COLUMN customers.customer_zip_code_prefix IS 'First 5 digits of the zip code, as an integer, so a leading zero is lost (1003 means 01003).';
COMMENT ON COLUMN customers.customer_city IS 'Lower case, for example sao paulo.';
COMMENT ON COLUMN customers.customer_state IS 'Two-letter Brazilian state code, for example SP.';

CREATE TABLE sellers (
  seller_id text NOT NULL,
  seller_zip_code_prefix integer NOT NULL,
  seller_city text NOT NULL,
  seller_state text NOT NULL
);
COMMENT ON TABLE sellers IS 'Sellers that fulfilled orders on the marketplace, one row each.';
COMMENT ON COLUMN sellers.seller_zip_code_prefix IS 'First 5 digits of the zip code, as an integer, so a leading zero is lost (1003 means 01003).';
COMMENT ON COLUMN sellers.seller_city IS 'Mostly lower case, with some spelling variants.';
COMMENT ON COLUMN sellers.seller_state IS 'Two-letter Brazilian state code, for example SP.';

CREATE TABLE products (
  product_id text NOT NULL,
  product_category_name text,
  product_name_lenght integer,
  product_description_lenght integer,
  product_photos_qty integer,
  product_weight_g integer,
  product_length_cm integer,
  product_height_cm integer,
  product_width_cm integer
);
COMMENT ON TABLE products IS 'Product catalogue, one row per product. There is no product name, only a category.';
COMMENT ON COLUMN products.product_category_name IS 'Category in Portuguese. NULL for 610 products. LEFT JOIN product_category_name_translation for English.';
COMMENT ON COLUMN products.product_name_lenght IS 'Number of characters in the product name. The column name is misspelled in the source.';
COMMENT ON COLUMN products.product_description_lenght IS 'Number of characters in the description. The column name is misspelled in the source.';
COMMENT ON COLUMN products.product_photos_qty IS 'Number of published photos.';
COMMENT ON COLUMN products.product_weight_g IS 'Weight in grams.';

CREATE TABLE product_category_name_translation (
  product_category_name text NOT NULL,
  product_category_name_english text NOT NULL
);
COMMENT ON TABLE product_category_name_translation IS 'English names for product categories. Two categories have none (pc_gamer and portateis_cozinha_e_preparadores_de_alimentos): use LEFT JOIN and COALESCE to the Portuguese name.';

CREATE TABLE orders (
  order_id text NOT NULL,
  customer_id text NOT NULL,
  order_status text NOT NULL,
  order_purchase_timestamp timestamp NOT NULL,
  order_approved_at timestamp,
  order_delivered_carrier_date timestamp,
  order_delivered_customer_date timestamp,
  order_estimated_delivery_date timestamp NOT NULL
);
COMMENT ON TABLE orders IS 'One row per order, placed from 2016-09 to 2018-10. Months before 2017-01 and after 2018-08 hold few orders, so leave them out of trends. Money is in order_items and order_payments.';
COMMENT ON COLUMN orders.customer_id IS 'Joins to customers.customer_id. To identify a person, use customers.customer_unique_id.';
COMMENT ON COLUMN orders.order_status IS 'delivered, shipped, canceled, unavailable, invoiced, processing, created or approved.';
COMMENT ON COLUMN orders.order_purchase_timestamp IS 'When the customer placed the order. Use this for sales over time.';
COMMENT ON COLUMN orders.order_approved_at IS 'When the payment was approved. Can be NULL.';
COMMENT ON COLUMN orders.order_delivered_carrier_date IS 'When the seller handed the order to the carrier. Can be NULL.';
COMMENT ON COLUMN orders.order_delivered_customer_date IS 'When the customer received the order. NULL if not delivered.';
COMMENT ON COLUMN orders.order_estimated_delivery_date IS 'Delivery date promised at purchase, always at midnight. Compare dates, not times, to find late orders.';

CREATE TABLE order_items (
  order_id text NOT NULL,
  order_item_id integer NOT NULL,
  product_id text NOT NULL,
  seller_id text NOT NULL,
  shipping_limit_date timestamp NOT NULL,
  price numeric(10,2) NOT NULL,
  freight_value numeric(10,2) NOT NULL
);
COMMENT ON TABLE order_items IS 'One row per unit sold; there is no quantity column. Joining it to order_payments or order_reviews repeats rows, so aggregate each table by order_id first. 775 orders have no items.';
COMMENT ON COLUMN order_items.order_item_id IS 'Position of the item within its order: 1, 2, 3. Not unique on its own.';
COMMENT ON COLUMN order_items.shipping_limit_date IS 'Deadline for the seller to hand the item to the carrier.';
COMMENT ON COLUMN order_items.price IS 'Price of this unit in Brazilian reais (BRL), without freight.';
COMMENT ON COLUMN order_items.freight_value IS 'Freight charged for this unit in Brazilian reais (BRL).';

CREATE TABLE order_payments (
  order_id text NOT NULL,
  payment_sequential integer NOT NULL,
  payment_type text NOT NULL,
  payment_installments integer NOT NULL,
  payment_value numeric(10,2) NOT NULL
);
COMMENT ON TABLE order_payments IS 'Payments for orders. An order can have several rows, for example a voucher and a credit card.';
COMMENT ON COLUMN order_payments.payment_sequential IS 'Number of the payment within its order, starting at 1.';
COMMENT ON COLUMN order_payments.payment_type IS 'credit_card, boleto (bank slip), voucher, debit_card or not_defined.';
COMMENT ON COLUMN order_payments.payment_installments IS 'Number of instalments the customer chose.';
COMMENT ON COLUMN order_payments.payment_value IS 'Amount of this payment in Brazilian reais (BRL).';

CREATE TABLE order_reviews (
  review_id text NOT NULL,
  order_id text NOT NULL,
  review_score integer NOT NULL,
  review_comment_title text,
  review_comment_message text,
  review_creation_date timestamp NOT NULL,
  review_answer_timestamp timestamp NOT NULL
);
COMMENT ON TABLE order_reviews IS 'Customer reviews of orders. 547 orders have more than one review and 768 have none.';
COMMENT ON COLUMN order_reviews.review_id IS 'Not unique: the same review can cover several orders. The key is (review_id, order_id).';
COMMENT ON COLUMN order_reviews.review_score IS 'From 1 (worst) to 5 (best).';
COMMENT ON COLUMN order_reviews.review_comment_title IS 'Free text in Portuguese. Usually NULL.';
COMMENT ON COLUMN order_reviews.review_comment_message IS 'Free text in Portuguese. NULL for more than half of the reviews.';
COMMENT ON COLUMN order_reviews.review_creation_date IS 'When the survey was sent to the customer.';
COMMENT ON COLUMN order_reviews.review_answer_timestamp IS 'When the customer answered the survey.';

CREATE TABLE geolocation (
  geolocation_zip_code_prefix integer NOT NULL,
  geolocation_lat double precision NOT NULL,
  geolocation_lng double precision NOT NULL,
  geolocation_city text NOT NULL,
  geolocation_state text NOT NULL
);
COMMENT ON TABLE geolocation IS 'Coordinates for zip code prefixes: 1 million rows, many per prefix. Never join it directly; first average lat and lng per prefix in a subquery.';
COMMENT ON COLUMN geolocation.geolocation_zip_code_prefix IS 'Matches customer_zip_code_prefix and seller_zip_code_prefix. Not unique; some prefixes are missing.';
COMMENT ON COLUMN geolocation.geolocation_lat IS 'Latitude. A few points lie outside Brazil.';
COMMENT ON COLUMN geolocation.geolocation_lng IS 'Longitude. A few points lie outside Brazil.';
COMMENT ON COLUMN geolocation.geolocation_city IS 'Spelling varies, with and without accents (sao paulo, são paulo).';

CREATE TABLE leads_qualified (
  mql_id text NOT NULL,
  first_contact_date date NOT NULL,
  landing_page_id text NOT NULL,
  origin text
);
COMMENT ON TABLE leads_qualified IS 'Marketing qualified leads (MQL): businesses that asked to sell through Olist, 2017-06 to 2018-05. Conversion rate = rows in leads_closed / rows here, joined on mql_id.';
COMMENT ON COLUMN leads_qualified.origin IS 'Marketing channel: organic_search, paid_search, social, unknown, direct_traffic, email, referral, other, display or other_publicities.';

CREATE TABLE leads_closed (
  mql_id text NOT NULL,
  seller_id text NOT NULL,
  sdr_id text NOT NULL,
  sr_id text NOT NULL,
  won_date timestamp NOT NULL,
  business_segment text,
  lead_type text,
  lead_behaviour_profile text,
  has_company integer,
  has_gtin integer,
  average_stock text,
  business_type text,
  declared_product_catalog_size integer,
  declared_monthly_revenue numeric(12,2) NOT NULL
);
COMMENT ON TABLE leads_closed IS 'Leads that became sellers, one row per deal won.';
COMMENT ON COLUMN leads_closed.mql_id IS 'Joins to leads_qualified.mql_id.';
COMMENT ON COLUMN leads_closed.seller_id IS 'Joins to sellers.seller_id, but only 380 of 842 are in sellers: use LEFT JOIN.';
COMMENT ON COLUMN leads_closed.sdr_id IS 'Sales development representative who handled the lead.';
COMMENT ON COLUMN leads_closed.sr_id IS 'Sales representative who closed the deal.';
COMMENT ON COLUMN leads_closed.lead_behaviour_profile IS 'Sales profile: cat, eagle, wolf, shark, or two of them separated by a comma.';
COMMENT ON COLUMN leads_closed.has_company IS '1 = yes, 0 = no. NULL for most rows.';
COMMENT ON COLUMN leads_closed.has_gtin IS 'Whether the products have GTIN barcodes: 1 = yes, 0 = no. NULL for most rows.';
COMMENT ON COLUMN leads_closed.average_stock IS 'Declared stock as a text range, for example 5-20. NULL for most rows.';
COMMENT ON COLUMN leads_closed.declared_monthly_revenue IS 'Monthly revenue the seller declared, in BRL. 797 of 842 rows are 0, which probably means not declared.';
