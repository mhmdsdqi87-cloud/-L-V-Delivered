# ÉLÉVÉ — Database Design (MySQL 8 / Laravel migrations)

This is the production schema the delivered application's store models exactly. Every table below maps to a key in `ELV.DB.data`; column semantics match the running code, so the port is mechanical.

Conventions: InnoDB, `utf8mb4_unicode_ci`, `id` = BIGINT UNSIGNED AUTO_INCREMENT PK, `created_at`/`updated_at` timestamps on every table, soft deletes (`deleted_at`) on products, categories, coupons, addresses.

## 1. Identity & access

```sql
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,          -- bcrypt (Laravel default)
  role ENUM('admin','customer') NOT NULL DEFAULT 'customer',
  status ENUM('active','blocked') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL, deleted_at TIMESTAMP NULL,
  UNIQUE KEY users_email_unique (email),
  KEY users_role_status_idx (role, status)
) ENGINE=InnoDB;

CREATE TABLE sessions (
  id CHAR(64) PRIMARY KEY,                      -- opaque session token
  user_id BIGINT UNSIGNED NOT NULL,
  device VARCHAR(120) NULL,
  ip_address VARCHAR(45) NULL,
  last_activity_at TIMESTAMP NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY sessions_user_idx (user_id, last_activity_at)
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  email VARCHAR(190) PRIMARY KEY,
  token CHAR(12) NOT NULL,                      -- 6-char code, hashed at rest in prod
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE login_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  ok TINYINT(1) NOT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY login_history_user_idx (user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE addresses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  country VARCHAR(80) NOT NULL, state VARCHAR(80) NOT NULL,
  city VARCHAR(80) NOT NULL, zip VARCHAR(20) NOT NULL,
  address VARCHAR(190) NOT NULL, address2 VARCHAR(190) NULL,
  instructions VARCHAR(255) NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL, deleted_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY addresses_user_idx (user_id)
) ENGINE=InnoDB;
```

## 2. Catalog

```sql
CREATE TABLE categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL,                   -- app-level code e.g. w-dresses
  name VARCHAR(120) NOT NULL,
  `group` ENUM('Women','Men','Accessories') NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL, deleted_at TIMESTAMP NULL,
  UNIQUE KEY categories_slug_unique (slug)
) ENGINE=InnoDB;

CREATE TABLE collections (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  UNIQUE KEY collections_slug_unique (slug)
) ENGINE=InnoDB;

CREATE TABLE products (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(160) NOT NULL,
  sku_base VARCHAR(20) NOT NULL,                -- code e.g. SLP
  name VARCHAR(160) NOT NULL,
  short_description VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  material VARCHAR(255) NULL, care_instructions VARCHAR(255) NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  gender ENUM('women','men','unisex') NOT NULL DEFAULT 'women',
  base_price DECIMAL(10,2) NOT NULL,
  sale_price DECIMAL(10,2) NULL,                -- NULL = not on sale
  status ENUM('published','draft') NOT NULL DEFAULT 'draft',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_new TINYINT(1) NOT NULL DEFAULT 0,
  is_best_seller TINYINT(1) NOT NULL DEFAULT 0,
  popularity SMALLINT NOT NULL DEFAULT 0,
  seo_title VARCHAR(190) NULL, seo_description VARCHAR(190) NULL,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL, deleted_at TIMESTAMP NULL,
  UNIQUE KEY products_slug_unique (slug),
  KEY products_status_idx (status, gender),
  KEY products_category_idx (category_id),
  KEY products_flags_idx (is_featured, is_new, is_best_seller),
  CONSTRAINT products_category_fk FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB;

CREATE TABLE product_images (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  path VARCHAR(255) NOT NULL,
  alt VARCHAR(190) NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  KEY product_images_product_idx (product_id, sort_order)
) ENGINE=InnoDB;

CREATE TABLE product_variants (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  sku VARCHAR(40) NOT NULL,                     -- CODE-COLOR-SIZE, unique
  size VARCHAR(8) NOT NULL,                     -- XS..XXL / ONE (admin-extensible)
  color_code VARCHAR(8) NOT NULL,               -- key into color dictionary
  price_override DECIMAL(10,2) NULL,            -- NULL = inherit product price
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  UNIQUE KEY product_variants_sku_unique (sku),
  KEY product_variants_product_idx (product_id, size, color_code),
  CONSTRAINT product_variants_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE inventory (
  variant_id BIGINT UNSIGNED PRIMARY KEY,       -- 1:1 with variant
  stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_threshold SMALLINT NOT NULL DEFAULT 5,
  reserved INT NOT NULL DEFAULT 0,              -- held by unpaid orders
  updated_at TIMESTAMP NULL,
  CONSTRAINT inventory_variant_fk FOREIGN KEY (variant_id)
    REFERENCES product_variants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE colors (                            -- dictionary: CHM → Champagne/#E8DCC8
  code VARCHAR(8) PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  hex CHAR(7) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE collection_products (
  collection_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id),
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;
```

## 3. Cart & wishlist (per actor: user id or guest token)

```sql
CREATE TABLE carts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,                 -- NULL for guests
  guest_token CHAR(64) NULL,                    -- set when user_id IS NULL
  coupon_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY carts_actor_idx (user_id, guest_token)
) ENGINE=InnoDB;

CREATE TABLE cart_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cart_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  qty SMALLINT NOT NULL CHECK (qty > 0 AND qty <= 10),
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  UNIQUE KEY cart_items_unique (cart_id, variant_id),
  FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
  FOREIGN KEY (variant_id) REFERENCES product_variants(id)
) ENGINE=InnoDB;

CREATE TABLE wishlists (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  guest_token CHAR(64) NULL,
  created_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY wishlists_actor_idx (user_id, guest_token)
) ENGINE=InnoDB;

CREATE TABLE wishlist_items (
  wishlist_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NULL,
  PRIMARY KEY (wishlist_id, product_id),
  FOREIGN KEY (wishlist_id) REFERENCES wishlists(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;
```

## 4. Orders (snapshot-first)

```sql
CREATE TABLE orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  number VARCHAR(24) NOT NULL,                  -- ELV-YYYYMMDD-#### 
  user_id BIGINT UNSIGNED NULL,                 -- NULL = guest checkout
  email VARCHAR(190) NOT NULL,                  -- contact + tracking credential
  status ENUM('awaiting_payment','pending','paid','processing','shipped','delivered','cancelled','refunded')
        NOT NULL DEFAULT 'awaiting_payment',
  -- address snapshot (never normalised away)
  ship_name VARCHAR(120) NOT NULL, ship_phone VARCHAR(30) NOT NULL,
  ship_country VARCHAR(80) NOT NULL, ship_state VARCHAR(80) NOT NULL,
  ship_city VARCHAR(80) NOT NULL, ship_zip VARCHAR(20) NOT NULL,
  ship_address VARCHAR(190) NOT NULL, ship_address2 VARCHAR(190) NULL,
  ship_instructions VARCHAR(255) NULL,
  shipping_method_id BIGINT UNSIGNED NOT NULL,
  shipping_name VARCHAR(80) NOT NULL,           -- snapshot of method
  shipping_price DECIMAL(10,2) NOT NULL,
  -- money snapshot
  subtotal DECIMAL(10,2) NOT NULL,
  discount_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  tax_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(10,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  coupon_code VARCHAR(40) NULL,
  tracking_number VARCHAR(60) NULL, carrier VARCHAR(80) NULL,
  placed_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  UNIQUE KEY orders_number_unique (number),
  KEY orders_status_idx (status, placed_at),
  KEY orders_user_idx (user_id),
  KEY orders_email_idx (email),
  CONSTRAINT orders_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,              -- NULL if product later hard-deleted
  variant_id BIGINT UNSIGNED NULL,
  sku VARCHAR(40) NOT NULL,                     -- snapshot
  name VARCHAR(160) NOT NULL,                   -- snapshot
  slug VARCHAR(160) NOT NULL, image VARCHAR(255) NOT NULL,
  size VARCHAR(8) NOT NULL, color_name VARCHAR(60) NOT NULL,
  qty SMALLINT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,            -- snapshot (post-sale/override)
  line_total DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  KEY order_items_order_idx (order_id),
  KEY order_items_product_idx (product_id)
) ENGINE=InnoDB;

CREATE TABLE order_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(24) NOT NULL,
  actor VARCHAR(190) NOT NULL,                  -- email or 'system'
  note VARCHAR(255) NULL,
  created_at TIMESTAMP NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  KEY order_history_order_idx (order_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE shipping_methods (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(10) NOT NULL,                    -- std / exp
  name VARCHAR(80) NOT NULL, eta VARCHAR(60) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NULL,
  UNIQUE KEY shipping_methods_code_unique (code)
) ENGINE=InnoDB;
```

## 5. Payments & marketing

```sql
CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  intent_id VARCHAR(40) NOT NULL,               -- pi_… (public reference)
  order_id BIGINT UNSIGNED NOT NULL,
  order_number VARCHAR(24) NOT NULL,            -- signed-payload component
  provider VARCHAR(30) NOT NULL,                -- 'demo' | stripe | adyen | …
  status ENUM('requires_action','succeeded','failed','cancelled','refunded') NOT NULL,
  amount_cents INT NOT NULL,
  currency CHAR(3) NOT NULL,
  intent_at TIMESTAMP NOT NULL, captured_at TIMESTAMP NULL,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  UNIQUE KEY payments_intent_unique (intent_id),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE payment_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  event VARCHAR(40) NOT NULL,                   -- intent.created / callback.verified / …
  payload JSON NULL,
  created_at TIMESTAMP NULL,
  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE coupons (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  type ENUM('percent','fixed','freeship') NOT NULL,
  value DECIMAL(10,2) NOT NULL DEFAULT 0,
  min_order DECIMAL(10,2) NOT NULL DEFAULT 0,
  usage_limit INT UNSIGNED NULL,
  used_count INT UNSIGNED NOT NULL DEFAULT 0,
  per_user_limit INT UNSIGNED NOT NULL DEFAULT 1,
  expires_at TIMESTAMP NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL, deleted_at TIMESTAMP NULL,
  UNIQUE KEY coupons_code_unique (code)
) ENGINE=InnoDB;

CREATE TABLE coupon_usages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  coupon_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  email VARCHAR(190) NOT NULL,
  created_at TIMESTAMP NULL,
  FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  KEY coupon_usages_user_idx (coupon_id, user_id)
) ENGINE=InnoDB;

CREATE TABLE reviews (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  author_name VARCHAR(120) NOT NULL,
  rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title VARCHAR(120) NOT NULL, body TEXT NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  KEY reviews_product_status_idx (product_id, status)
) ENGINE=InnoDB;

CREATE TABLE newsletter_subscribers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  consent TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NULL,
  UNIQUE KEY subscribers_email_unique (email)
) ENGINE=InnoDB;

CREATE TABLE contact_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL, email VARCHAR(190) NOT NULL,
  subject VARCHAR(190) NOT NULL, body TEXT NOT NULL,
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NULL
) ENGINE=InnoDB;
```

## 6. Content & settings

```sql
CREATE TABLE banners (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  placement VARCHAR(30) NOT NULL,               -- 'shop'
  title VARCHAR(120) NOT NULL, sub VARCHAR(190) NULL,
  image VARCHAR(255) NOT NULL, link VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE faq_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  question VARCHAR(190) NOT NULL, answer TEXT NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE policy_documents (                  -- shipping / returns / privacy / terms
  key VARCHAR(20) PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  body JSON NOT NULL,                           -- [{heading, text}, …]
  updated_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE settings (
  `key` VARCHAR(60) PRIMARY KEY,                -- store.name, tax.rate, shipping.free_threshold,
  value JSON NOT NULL,                          -- payment.signing_secret(ref env), seo.*, hero.*, …
  updated_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE audit_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor VARCHAR(190) NOT NULL,
  event VARCHAR(60) NOT NULL,
  payload JSON NULL,
  created_at TIMESTAMP NULL,
  KEY audit_event_idx (event, created_at)
) ENGINE=InnoDB;
```

## 7. i18n columns (prepared for Persian)

Content tables gain per-locale columns rather than duplicate rows:
`ALTER TABLE products ADD COLUMN name_fa VARCHAR(160) NULL, short_description_fa VARCHAR(255) NULL, description_fa TEXT NULL;` — the presentation layer falls back to the default locale when NULL. Interface strings live in `lang/en/*.json` and `lang/fa/*.json` (Laravel), mirroring the shipped `ELV.I18N` dictionaries.

## 8. Indexing rationale

- `products(status, gender)` + flag indexes serve every catalog preset; `orders(status, placed_at)` serves admin queues and the 30-day revenue aggregate without table scans.
- Money columns are DECIMAL(10,2) — never floats; the client mirrors this with cent-rounding (`round2`).
- Snapshots (order items, address, prices) mean historical orders are immutable even when catalog rows change or are deleted — the property the running app demonstrates with `Order snapshot: stored total matches recomputation`.
