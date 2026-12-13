-- ============================================================
-- Bar Management System — Initial Schema
-- Generated: 2026-09-13  |  Updated: 2026-12-13  |  18 domains, 79 tables
-- 2026-12-10: re-scope modules folded in from the approved feature designs (DR-031 / DR-032 / DR-033,
--   rev 2 specs 2026-12-09, DR-039, DR-041). Tables or columns marked "PROPOSED" come from a design.md
--   whose P1 is not approved yet — the brief that builds them must get Field's OK on the exact columns first.
-- 2026-12-11: all PROPOSED rows closed for the thesis ER / data dictionary — compliance-lock (DR-044),
--   bottle-keep P1, ml-insight P1 (DR-045), guest-intelligence P1 (Field, in session). No PROPOSED rows remain.
--   String-literal statuses on new tables use VARCHAR + CHECK (no new enum types).
-- ============================================================
-- updated_at is owned by the database (DR-023): the trigger block above the seed data stamps every UPDATE.
-- A table created later with an updated_at column attaches the same trigger in its own migration.

-- ── Extensions ───────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── Enums ────────────────────────────────────────────────────
CREATE TYPE identity_provider   AS ENUM ('line', 'phone_otp');
CREATE TYPE table_seat_kind     AS ENUM ('table', 'counter');
CREATE TYPE visit_state         AS ENUM ('open', 'active', 'idle', 'closed', 'abandoned');
CREATE TYPE visit_open_source   AS ENUM ('pos', 'app', 'qr');  -- where a visit was opened (BRIEF-011 Q3, Field 2026-10-10)
CREATE TYPE item_type           AS ENUM ('simple', 'recipe', 'charge');
CREATE TYPE order_status        AS ENUM ('pending', 'accepted', 'ready', 'sent', 'issue', 'cancelled');  -- per station ticket; cancelled = every item on the ticket cancelled (DR-012, Field 2026-10-10)
CREATE TYPE kitchen_station     AS ENUM ('bar', 'food');  -- station ticket routing; 'both' dropped (DR-012)
CREATE TYPE payment_method      AS ENUM ('promptpay', 'cash');
CREATE TYPE payment_status      AS ENUM ('pending', 'completed', 'failed', 'refunded', 'cancelled');  -- cancelled = staff cancel or 15-min QR timeout (CD-03 Q1, Field 2026-10-04)
CREATE TYPE bottle_keep_status  AS ENUM ('active', 'finished');  -- simple record, no expiry (DR-014 #9)
CREATE TYPE venue_payment_mode  AS ENUM ('own_promptpay', 'gateway');  -- DR-014 #6
CREATE TYPE promptpay_id_type   AS ENUM ('mobile', 'national_id', 'ewallet');  -- DR-014 #6
CREATE TYPE payment_confirmed_via AS ENUM ('webhook', 'manual', 'cash', 'slip_verify');  -- CD-03 F1 + DR-014 #6
CREATE TYPE inv_category        AS ENUM ('A', 'B', 'C');
CREATE TYPE inv_tx_type         AS ENUM ('opening', 'purchase', 'usage', 'cancel', 'waste', 'adjustment', 'count', 'loss');  -- stock P1 (L1: 'void' → cancel / waste; C5: opening)
CREATE TYPE audit_action        AS ENUM ('CREATE', 'UPDATE', 'REJECT');
CREATE TYPE actor_type          AS ENUM ('user', 'system');
CREATE TYPE notification_type   AS ENUM ('table_idle', 'table_opened', 'restock_request', 'low_stock', 'payment_confirmed', 'order_new', 'food_ready', 'call_staff');  -- DR-003 (+ Am. 2: order_new replaces qr_order_new)
CREATE TYPE item_adjustment     AS ENUM ('void', 'comp');  -- DR-016 A: how an order_item left full price

-- ============================================================
-- 1. VENUE & TABLES
-- ============================================================

CREATE TABLE venue (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                     VARCHAR(200) NOT NULL,
  slug                     VARCHAR(100) NOT NULL UNIQUE,
  kitchen_display_enabled  BOOLEAN NOT NULL DEFAULT FALSE,   -- split bar/food tickets + READY step (DR-013, DR-014 #1)
  business_day_cutoff      TIME NOT NULL DEFAULT '06:00',    -- Asia/Bangkok; reports, order numbers, 'until tonight' (DR-014 #4)
  payment_mode             venue_payment_mode NOT NULL DEFAULT 'own_promptpay',  -- DR-014 #6
  promptpay_id             VARCHAR(20),                      -- owner/bar PromptPay for app-generated QR
  promptpay_id_type        promptpay_id_type,
  counter_qr_enabled       BOOLEAN NOT NULL DEFAULT FALSE,   -- DR-014 #5
  shift_close_enabled      BOOLEAN NOT NULL DEFAULT FALSE,   -- DR-014 #7 · kept by shift-cash-close rev 2
  loss_threshold_pct       NUMERIC(5,2) NOT NULL DEFAULT 10, -- stock P1: container loss above this % is flagged
  booking_show_before_min  INT NOT NULL DEFAULT 60,          -- events P1: POS shows a booking X min before
  deposit_per_head         NUMERIC(12,2),                    -- events P1 · DR-039: default deposit per guest; NULL = none
  booking_horizon_months   INT NOT NULL DEFAULT 6,           -- events R20: whole-bar request calendar, months ahead
  alcohol_sale_start       TIME DEFAULT '11:00',             -- compliance-lock (DR-044): reminder + guest-QR hide outside these hours
  alcohol_sale_end         TIME DEFAULT '24:00',             -- compliance-lock (DR-044)
  guest_intelligence_enabled BOOLEAN NOT NULL DEFAULT FALSE, -- guest-intelligence P1: venue opt-in (layer 1 of 2)
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by               UUID,   -- FK added after staff_user
  updated_by               UUID    -- FK added after staff_user
);

CREATE TABLE table_seat (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  label       VARCHAR(50) NOT NULL,
  kind        table_seat_kind NOT NULL DEFAULT 'table',   -- POS grid section (CD-02 Q1)
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  qr_token    VARCHAR(64) UNIQUE,                         -- opaque random token; regenerate = replace (BRIEF-011 Q1, Field 2026-10-04)
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  staff_called_at   TIMESTAMPTZ,                         -- call-staff bell (BRIEF-048); NULL = no bell. Cleared on acknowledge / visit close
  staff_call_reason VARCHAR(10) CHECK (staff_call_reason IN ('bill', 'other', 'transfer')),  -- transfer = guest tapped แจ้งโอนแล้ว (BRIEF-052), cleared when the payment leaves pending
  staff_call_note   VARCHAR(100),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID,
  updated_by  UUID
);

-- ============================================================
-- 2. GUEST & IDENTITY
-- ============================================================

CREATE TABLE customer (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  display_name    VARCHAR(200),
  notes           TEXT,
  avatar_url      VARCHAR(500),
  anonymized_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE customer_identity (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id  UUID NOT NULL REFERENCES customer(id),
  provider     identity_provider NOT NULL,
  external_id  VARCHAR(300),           -- nullable for anonymization (PDPA forget-me)
  display_name VARCHAR(200),
  avatar_url   VARCHAR(500),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_id)
);

CREATE TABLE visit (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  table_seat_id  UUID NOT NULL REFERENCES table_seat(id),
  customer_id    UUID REFERENCES customer(id),   -- nullable — linked post-hoc
  state          visit_state NOT NULL DEFAULT 'open',
  guest_label    VARCHAR(100),                    -- optional name at open (CD-02 open-table; BRIEF-011 Q1)
  opened_by      UUID,                            -- staff who opened it; NULL = guest QR. FK added after staff_user (BRIEF-011 Q3)
  opened_via     visit_open_source NOT NULL DEFAULT 'pos',  -- shown in the join-confirm dialog (CD-14 J2, BRIEF-011 Q3)
  opened_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at      TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Guest QR session (DR-028, BRIEF-047). Opaque cookie token; only its SHA-256 is stored.
-- visit_id NULL = seat-only (expires 2 h sliding); bound to a visit = lives until the visit closes.
CREATE TABLE guest_session (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  token_hash     CHAR(64) NOT NULL UNIQUE,
  table_seat_id  UUID NOT NULL REFERENCES table_seat(id),
  visit_id       UUID REFERENCES visit(id),
  display_name   VARCHAR(30),                 -- guest nickname (CD-06 R3), snapshot to order lines at send
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()   -- trg_guest_session_updated_at (DR-023)
);
CREATE INDEX idx_guest_session_seat ON guest_session(table_seat_id);
CREATE INDEX idx_guest_session_seat_only_expiry ON guest_session(expires_at) WHERE visit_id IS NULL;

CREATE TABLE customer_consent (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id        UUID NOT NULL REFERENCES customer(id),
  data_consent       BOOLEAN NOT NULL DEFAULT FALSE,   -- save preferences & bottle-keep (required for feature)
  marketing_consent  BOOLEAN NOT NULL DEFAULT FALSE,   -- receive LINE promotions (optional)
  consented_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (customer_id)
);

-- ============================================================
-- 3. STAFF IAM
-- ============================================================

CREATE TABLE staff_user (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  display_name  VARCHAR(200) NOT NULL,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  pos_pin_hash  VARCHAR(100),          -- hashed 4-digit PIN for switching on the shared POS (DR-014 #8)
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Back-fill FK now that staff_user exists
ALTER TABLE venue        ADD CONSTRAINT venue_created_by_fk  FOREIGN KEY (created_by)  REFERENCES staff_user(id);
ALTER TABLE venue        ADD CONSTRAINT venue_updated_by_fk  FOREIGN KEY (updated_by)  REFERENCES staff_user(id);
ALTER TABLE table_seat   ADD CONSTRAINT seat_created_by_fk   FOREIGN KEY (created_by)  REFERENCES staff_user(id);
ALTER TABLE table_seat   ADD CONSTRAINT seat_updated_by_fk   FOREIGN KEY (updated_by)  REFERENCES staff_user(id);
ALTER TABLE visit        ADD CONSTRAINT visit_opened_by_fk   FOREIGN KEY (opened_by)   REFERENCES staff_user(id);  -- BRIEF-011 Q3

CREATE TABLE staff_user_identity (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES staff_user(id),
  provider     identity_provider NOT NULL,
  external_id  VARCHAR(300),           -- nullable for anonymization (PDPA forget-me)
  display_name VARCHAR(200),
  avatar_url   VARCHAR(500),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_id)
);

CREATE TABLE staff_group (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name         VARCHAR(100) NOT NULL,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES staff_user(id),
  updated_by   UUID REFERENCES staff_user(id)
);

CREATE TABLE user_group_membership (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES staff_user(id),
  group_id    UUID NOT NULL REFERENCES staff_group(id),
  valid_from  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ,   -- NULL = permanent
  UNIQUE (user_id, group_id)
);

CREATE TABLE policy (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name         VARCHAR(100) NOT NULL,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES staff_user(id),
  updated_by   UUID REFERENCES staff_user(id)
);

CREATE TABLE permission (
  id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  resource  VARCHAR(100) NOT NULL,
  action    VARCHAR(100) NOT NULL,
  UNIQUE (resource, action)
);

CREATE TABLE policy_permission (
  policy_id     UUID NOT NULL REFERENCES policy(id),
  permission_id UUID NOT NULL REFERENCES permission(id),
  PRIMARY KEY (policy_id, permission_id)
);

CREATE TABLE group_policy (
  group_id   UUID NOT NULL REFERENCES staff_group(id),
  policy_id  UUID NOT NULL REFERENCES policy(id),
  PRIMARY KEY (group_id, policy_id)
);

CREATE TABLE user_policy (
  user_id    UUID NOT NULL REFERENCES staff_user(id),
  policy_id  UUID NOT NULL REFERENCES policy(id),
  PRIMARY KEY (user_id, policy_id)
);

-- Pending sign-in requests from LINE accounts that are not registered yet (CD-13 Q1, Field 2026-10-09).
-- Owner/manager approves (creates staff_user + identity + memberships) or rejects.
CREATE TABLE staff_access_request (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider      identity_provider NOT NULL,
  external_id   VARCHAR(300) NOT NULL,
  display_name  VARCHAR(200),
  avatar_url    VARCHAR(500),
  status        VARCHAR(20) NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at    TIMESTAMPTZ,
  decided_by    UUID REFERENCES staff_user(id),
  UNIQUE (provider, external_id)
);

-- ============================================================
-- 4. MENU
-- ============================================================

CREATE TABLE menu_category (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(200) NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

CREATE TABLE menu_item (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id  UUID NOT NULL REFERENCES menu_category(id),
  name         VARCHAR(200) NOT NULL,
  description  TEXT,
  image_key    VARCHAR(500),            -- S3 object key of the menu photo, NULL = no photo (CD-06 Q1, Field 2026-10-09)
  base_price   NUMERIC(10,2) NOT NULL DEFAULT 0,
  item_type    item_type NOT NULL DEFAULT 'simple',
  kitchen_tag  kitchen_station,          -- NULL only for item_type = 'charge' (DR-012)
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_promo     BOOLEAN NOT NULL DEFAULT FALSE,   -- promo analytics split (DR-010)
  is_alcohol   BOOLEAN NOT NULL DEFAULT FALSE,   -- compliance-lock (DR-044): tagged on POS, hidden on guest QR outside hours / on ban days
  sort_order   SMALLINT NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES staff_user(id),
  updated_by   UUID REFERENCES staff_user(id),
  CONSTRAINT chk_menu_item_station CHECK ((item_type = 'charge') = (kitchen_tag IS NULL))  -- DR-012
);

-- Time windows for an item (DR-010). No rows = always available (subject to is_available).
-- days_of_week = the day the window STARTS (DR-010 rule 10); end_time < start_time = crosses midnight.
CREATE TABLE menu_item_availability (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  menu_item_id  UUID NOT NULL REFERENCES menu_item(id) ON DELETE CASCADE,
  days_of_week  SMALLINT[] NOT NULL,          -- ISO 1=Mon … 7=Sun
  start_time    TIME NOT NULL,                -- venue local time (Asia/Bangkok)
  end_time      TIME NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    UUID REFERENCES staff_user(id),
  updated_by    UUID REFERENCES staff_user(id),
  CONSTRAINT chk_avail_time CHECK (start_time <> end_time),
  CONSTRAINT chk_avail_days CHECK (days_of_week <@ ARRAY[1,2,3,4,5,6,7]::SMALLINT[]
                                   AND cardinality(days_of_week) > 0)
);

CREATE TABLE menu_item_variant (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  menu_item_id  UUID NOT NULL REFERENCES menu_item(id),
  name          VARCHAR(200) NOT NULL,
  price         NUMERIC(10,2) NOT NULL,
  is_available  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    UUID REFERENCES staff_user(id),
  updated_by    UUID REFERENCES staff_user(id)
);

CREATE TABLE modifier_group (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(200) NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  min_select  SMALLINT NOT NULL DEFAULT 0,
  max_select  SMALLINT NOT NULL DEFAULT 1,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,   -- DR-024: "delete group" archives; never a hard delete
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

CREATE TABLE modifier_option (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id     UUID NOT NULL REFERENCES modifier_group(id),
  name         VARCHAR(200) NOT NULL,
  price_delta  NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_alcohol   BOOLEAN NOT NULL DEFAULT FALSE,   -- compliance-lock (DR-044): e.g. "+ shot"
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE menu_variant_modifier_group (
  menu_item_variant_id  UUID NOT NULL REFERENCES menu_item_variant(id),
  modifier_group_id     UUID NOT NULL REFERENCES modifier_group(id),
  PRIMARY KEY (menu_item_variant_id, modifier_group_id)
);

-- ============================================================
-- 5. STOCK (features/stock — P1 rev 2 approved 2026-11-22)
-- ============================================================
-- Quantities are in the item's base unit (ml / piece / portion). Never migrated before stock P1,
-- so these tables are defined clean. Stock-driven 86 is derived (qty ≤ 0 and no open override), not stored.

CREATE TABLE inventory_item (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                 VARCHAR(200) NOT NULL,                 -- unique among active items
  category             inv_category NOT NULL DEFAULT 'C',     -- A precise · B loose · C untracked
  unit                 VARCHAR(10) NOT NULL CHECK (unit IN ('ml', 'piece', 'portion')),  -- base unit
  container_name       VARCHAR(50),                           -- e.g. ขวด / ถัง; NULL = no container
  container_size       NUMERIC(12,3),                         -- base units per container; yield is derived from it (C6)
  quantity_on_hand     NUMERIC(12,3) NOT NULL DEFAULT 0,      -- may go negative (override path → loss)
  low_stock_threshold  NUMERIC(12,3),
  auto_86_enabled      BOOLEAN NOT NULL,
  default_supplier_id  UUID,                                  -- FK added after supplier (purchasing)
  purchase_unit        VARCHAR(50),                           -- e.g. ลัง
  units_per_purchase   NUMERIC(12,3),                         -- base units per purchase unit (P8)
  average_cost         NUMERIC(12,4),                         -- weighted average cost per base unit (DR-031)
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,         -- archived, never deleted once it has history
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by           UUID REFERENCES staff_user(id),
  updated_by           UUID REFERENCES staff_user(id)
);

-- Recipe link: many variants → one inventory item (no recipe = not tracked)
CREATE TABLE menu_variant_ingredient (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  menu_item_variant_id  UUID NOT NULL REFERENCES menu_item_variant(id),
  inventory_item_id     UUID NOT NULL REFERENCES inventory_item(id),
  quantity_used         NUMERIC(12,3) NOT NULL,
  UNIQUE (menu_item_variant_id, inventory_item_id)
);

-- Append-only stock ledger — never UPDATE or DELETE.
CREATE TABLE inventory_transaction (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
  tx_type            inv_tx_type NOT NULL,
  delta_quantity     NUMERIC(12,3) NOT NULL,
  reason             VARCHAR(50),                 -- adjustment / waste reason
  unit_cost_snapshot NUMERIC(12,4),               -- cost per base unit at the time — cost sold, waste, loss at cost (P&L)
  reference_type     VARCHAR(100),                -- 'order_item' | 'stock_receipt' | 'container_open' | 'stock_count' | 'manual'
  reference_id       UUID,
  notes              TEXT,
  created_by         UUID REFERENCES staff_user(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Low-stock requests: tap during service or the shift-close checklist; purchasing marks them fulfilled on receive.
CREATE TABLE restock_request (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
  notes              TEXT,
  status             VARCHAR(50) NOT NULL DEFAULT 'pending',   -- pending | acknowledged | fulfilled
  created_by         UUID REFERENCES staff_user(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by         UUID REFERENCES staff_user(id)
);

-- "เปิดของใหม่": one row per container opened; loss of the previous container is computed here (L1).
CREATE TABLE container_open (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_item_id        UUID NOT NULL REFERENCES inventory_item(id),
  opened_by                UUID NOT NULL REFERENCES staff_user(id),
  opened_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  client_key               UUID NOT NULL UNIQUE,          -- idempotency for double taps (C7)
  container_size_snapshot  NUMERIC(12,3) NOT NULL,
  used_since_previous      NUMERIC(12,3),                 -- sold + comp + void after served since the previous open
  missing                  NUMERIC(12,3),
  missing_pct              NUMERIC(6,2),
  over_threshold           BOOLEAN NOT NULL DEFAULT FALSE, -- missing_pct > venue.loss_threshold_pct
  sold_beyond              BOOLEAN NOT NULL DEFAULT FALSE, -- sold more than one container holds
  undone_at                TIMESTAMPTZ                     -- same opener, within 5 s
);

-- "ตัดออกมีเหตุผล": explains part of a container's missing; stock unchanged (C4).
CREATE TABLE loss_explanation (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  container_open_id  UUID NOT NULL REFERENCES container_open(id),
  qty                NUMERIC(12,3) NOT NULL CHECK (qty > 0),
  reason             VARCHAR(50) NOT NULL,
  note               TEXT,
  created_by         UUID NOT NULL REFERENCES staff_user(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- "ยังมีของ": staff override of a stock-driven 86; checked at the next container open or count (L2, L3).
CREATE TABLE stock_override (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
  menu_item_id       UUID NOT NULL REFERENCES menu_item(id),
  staff_id           UUID NOT NULL REFERENCES staff_user(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  system_qty         NUMERIC(12,3) NOT NULL,
  claimed_qty        NUMERIC(12,3),                       -- optional "how many left"
  cleared_at         TIMESTAMPTZ,                         -- stock back above 0
  status             VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'met', 'unmet')),
  unmet_qty          NUMERIC(12,3),
  resolved_by_type   VARCHAR(20) CHECK (resolved_by_type IN ('container_open', 'count')),
  resolved_by_id     UUID,
  checked_by         UUID REFERENCES staff_user(id),
  checked_at         TIMESTAMPTZ,
  check_note         TEXT
);

-- Periodic blind count; one draft at a time.
CREATE TABLE stock_count (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  status        VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'confirmed')),
  counted_by    UUID NOT NULL REFERENCES staff_user(id),
  submitted_at  TIMESTAMPTZ,
  confirmed_by  UUID REFERENCES staff_user(id),
  confirmed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stock_count_line (
  count_id           UUID NOT NULL REFERENCES stock_count(id),
  inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
  counted_qty        NUMERIC(12,3),
  system_qty         NUMERIC(12,3),                       -- frozen at submit
  PRIMARY KEY (count_id, inventory_item_id)
);

-- ============================================================
-- 6. PURCHASING (features/purchasing — P1 rev 2 approved 2026-12-09)
-- ============================================================

CREATE TABLE supplier (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(200) NOT NULL,                    -- unique among active suppliers
  contact_name  VARCHAR(200),
  phone         VARCHAR(20),
  line_id       VARCHAR(100),
  credit_days   INT NOT NULL DEFAULT 0,
  note          TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,            -- archived, never deleted
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    UUID REFERENCES staff_user(id),
  updated_by    UUID REFERENCES staff_user(id)
);

ALTER TABLE inventory_item ADD CONSTRAINT inventory_item_default_supplier_fk
  FOREIGN KEY (default_supplier_id) REFERENCES supplier(id);

CREATE SEQUENCE purchase_order_no_seq;              -- PO-0001 … (BRIEF-091 P-3)

CREATE TABLE purchase_order (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  po_no        VARCHAR(20) NOT NULL UNIQUE,               -- PO-0001 …, from purchase_order_no_seq
  supplier_id  UUID NOT NULL REFERENCES supplier(id),
  status       VARCHAR(15) NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'sent', 'received', 'closed_short', 'cancelled')),
  sent_at      TIMESTAMPTZ,
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES staff_user(id),
  updated_by   UUID REFERENCES staff_user(id)
);

CREATE TABLE purchase_order_line (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  po_id               UUID NOT NULL REFERENCES purchase_order(id),
  line_no             SMALLINT NOT NULL,                    -- 1…n in request order (DR-049)
  inventory_item_id   UUID NOT NULL REFERENCES inventory_item(id),
  qty_purchase_units  NUMERIC(12,3) NOT NULL,
  expected_unit_cost  NUMERIC(12,2),
  UNIQUE (po_id, line_no)
);

-- Goods received — from a PO or a cash buy ("ซื้อหน้าร้าน"). No link to a cash drawer (D4).
CREATE TABLE stock_receipt (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_key      UUID NOT NULL UNIQUE,                   -- idempotent submit
  source          VARCHAR(10) NOT NULL CHECK (source IN ('po', 'cash_buy')),
  po_id           UUID REFERENCES purchase_order(id),
  supplier_id     UUID REFERENCES supplier(id),
  received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total           NUMERIC(12,2) NOT NULL,
  payment_method  VARCHAR(10) NOT NULL CHECK (payment_method IN ('transfer', 'cash')),
  paid            BOOLEAN NOT NULL DEFAULT FALSE,
  due_date        DATE,
  paid_at         TIMESTAMPTZ,
  photo_key       VARCHAR(500),                           -- S3 key of the receipt photo (DR-020)
  cancelled_at    TIMESTAMPTZ,
  cancelled_by    UUID REFERENCES staff_user(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      UUID REFERENCES staff_user(id),
  updated_by      UUID REFERENCES staff_user(id)
);

CREATE TABLE stock_receipt_line (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  receipt_id          UUID NOT NULL REFERENCES stock_receipt(id),
  line_no             SMALLINT NOT NULL,                    -- 1…n in request order (DR-049)
  inventory_item_id   UUID REFERENCES inventory_item(id),  -- NULL = untracked purchase (expense line)
  description         VARCHAR(200) NOT NULL,
  qty_purchase_units  NUMERIC(12,3),
  qty_base_units      NUMERIC(12,3),
  line_total          NUMERIC(12,2) NOT NULL,
  unit_cost_base      NUMERIC(12,4),
  is_expense          BOOLEAN NOT NULL DEFAULT FALSE,       -- no item or a category C item (D3) → P&L expense
  over_ordered        BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (receipt_id, line_no)
);

-- ============================================================
-- 7. ORDER
-- ============================================================

-- One row = one order: what was sent in one go, shown as "#001" (DR-013).
-- An order has 1..3 tickets (bar / food / charge); each ticket has 1..n items.
CREATE TABLE order_record (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id       UUID NOT NULL REFERENCES visit(id),
  order_number   INT  NOT NULL,             -- daily sequence, shown "#001" (DR-013)
  business_date  DATE NOT NULL,             -- business day, 06:00 Asia/Bangkok cut-off (DR-013)
  guest_session_id UUID REFERENCES guest_session(id),  -- NULL = staff order; set = placed from a guest phone (DR-028, BRIEF-048 — "ของฉัน")
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by     UUID REFERENCES staff_user(id),   -- NULL = customer QR order
  updated_by     UUID REFERENCES staff_user(id),
  CONSTRAINT uq_order_number_per_day UNIQUE (business_date, order_number)
);
CREATE INDEX idx_order_guest_session ON order_record(guest_session_id) WHERE guest_session_id IS NOT NULL;

-- One row = one station's part of an order; owns the STATUS (DR-012, DR-013).
-- Split by station only when venue.kitchen_display_enabled; otherwise one 'bar' ticket (+ charge ticket).
CREATE TABLE order_ticket (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id            UUID NOT NULL REFERENCES order_record(id),
  station             kitchen_station,           -- NULL = charge-only ticket, created as 'sent'
  status              order_status NOT NULL DEFAULT 'pending',
  issue_reason        VARCHAR(30),               -- out_of_stock | equipment | other (shown while status = 'issue')
  issue_item_id       UUID,                      -- FK → order_item, added below (circular)
  issue_note          TEXT,                      -- required when issue_reason = 'other'
  issue_reported_by   UUID REFERENCES staff_user(id),
  issue_escalated_at  TIMESTAMPTZ,               -- "ส่งให้ POS" (NULL = not escalated)
  sent_at             TIMESTAMPTZ,               -- served time
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by          UUID REFERENCES staff_user(id),
  updated_by          UUID REFERENCES staff_user(id),   -- name in "กำลังเตรียม · ชื่อ" (CD-08 R14)
  CONSTRAINT uq_ticket_station_per_order UNIQUE NULLS NOT DISTINCT (order_id, station)
);

CREATE TABLE order_item (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id             UUID NOT NULL REFERENCES order_ticket(id),   -- order reached through the ticket (DR-013)
  menu_item_variant_id  UUID NOT NULL REFERENCES menu_item_variant(id),
  item_name_snapshot    VARCHAR(200) NOT NULL,   -- frozen at order time (DR-022) — a later rename never rewrites a past order
  variant_name_snapshot VARCHAR(200) NOT NULL,   -- frozen at order time (DR-022)
  line_no               SMALLINT NOT NULL,       -- 1 … n per order, request order (DR-022)
  quantity              SMALLINT NOT NULL DEFAULT 1,
  unit_price_snapshot   NUMERIC(10,2) NOT NULL,   -- frozen at order time
  ordered_by_name       VARCHAR(100),           -- e.g. 'Filippo' — label shown on order card
  notes                 TEXT,
  cancelled_at          TIMESTAMPTZ,            -- NULL = active; no per-item progress (DR-012, DR-013)
  cancelled_by          UUID REFERENCES staff_user(id),
  cancel_reason         VARCHAR(50),            -- ของหมด / สั่งผิด / ของเสีย … (CD-15 R3)
  cancel_note           TEXT,
  cancel_kind           item_adjustment,        -- DR-016 A: NULL = active · void = off the bill · comp = served at ฿0 (cancelled_* then describe the comp)
  approved_by           UUID REFERENCES staff_user(id),  -- PIN approver; NULL with cancelled_by set = self-approved (flagged); cancelled_by NULL = system (sold-out)
  bottle_keep_id        UUID,                   -- bottle-keep P1: poured from a kept bottle → ฿0, no stock deduction. FK added after bottle_keep
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by            UUID REFERENCES staff_user(id),
  updated_by            UUID REFERENCES staff_user(id),
  CONSTRAINT chk_order_item_adjustment CHECK ((cancel_kind IS NULL) = (cancelled_at IS NULL))  -- DR-016
);

ALTER TABLE order_ticket ADD CONSTRAINT fk_ticket_issue_item
  FOREIGN KEY (issue_item_id) REFERENCES order_item(id);

CREATE TABLE order_item_modifier (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_item_id        UUID NOT NULL REFERENCES order_item(id),
  modifier_option_id   UUID NOT NULL REFERENCES modifier_option(id),
  option_name_snapshot VARCHAR(200) NOT NULL,     -- frozen at order time (DR-022)
  price_delta_snapshot NUMERIC(10,2) NOT NULL     -- frozen at order time
);

-- ============================================================
-- 8. PAYMENT
-- ============================================================

CREATE TABLE payment (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id        UUID NOT NULL REFERENCES visit(id),
  amount          NUMERIC(12,2) NOT NULL,
  method          payment_method NOT NULL DEFAULT 'promptpay',
  status          payment_status NOT NULL DEFAULT 'pending',
  gateway_tx_id   VARCHAR(300) UNIQUE,   -- idempotency key
  qr_payload      TEXT,                  -- gateway QR, or app-generated amount-locked PromptPay payload (DR-014 #6)
  confirmed_via   payment_confirmed_via, -- NULL while pending
  slip_trans_ref  VARCHAR(100) UNIQUE,   -- bank reference from the verified slip — rejects reused slips (DR-014 #6)
  slip_amount     NUMERIC(12,2),         -- amount the bank reports for that slip
  paid_at         TIMESTAMPTZ,
  attempt_id      UUID NOT NULL,         -- groups the parts of one checkout; merge = 1 part (BRIEF-013 Q2)
  part_no         SMALLINT NOT NULL DEFAULT 1,
  part_count      SMALLINT NOT NULL DEFAULT 1,
  status_reason   VARCHAR(30),           -- staff_cancel | guest_cancel | expired | webhook_missing | direct_transfer | other (CD-03 F1; guest_cancel = BRIEF-052)
  status_note     TEXT,                  -- required when status_reason = 'other' (CD-03 F3)
  expires_at      TIMESTAMPTZ,           -- pending QR lifetime, 15 min (CD-03 Q1)
  guest_session_id UUID REFERENCES guest_session(id),  -- NULL = staff created; set = the guest phone that created it — only it may cancel (BRIEF-052)
  reservation_payment_id UUID,           -- set on the completed part that applies a booking deposit (DR-039, DR-041). FK added after reservation_payment
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      UUID REFERENCES staff_user(id),
  updated_by      UUID REFERENCES staff_user(id)
);

CREATE INDEX idx_payment_guest_session ON payment(guest_session_id) WHERE guest_session_id IS NOT NULL;

-- Which orders does this payment cover?
CREATE TABLE payment_order (
  payment_id  UUID NOT NULL REFERENCES payment(id),
  order_id    UUID NOT NULL REFERENCES order_record(id),
  PRIMARY KEY (payment_id, order_id)
);

-- Which split part carries a charge line (CD-03 Q2, BRIEF-013 Q2)
CREATE TABLE payment_charge_item (
  payment_id     UUID NOT NULL REFERENCES payment(id),
  order_item_id  UUID NOT NULL REFERENCES order_item(id),
  PRIMARY KEY (payment_id, order_item_id)
);

-- Money handed back when a deposit is larger than the bill (DR-039).
CREATE TABLE payment_refund (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id  UUID NOT NULL REFERENCES payment(id),
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method      VARCHAR(10) NOT NULL CHECK (method IN ('transfer', 'cash')),
  note        TEXT,
  created_by  UUID REFERENCES staff_user(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Slip ledger (DR-041): a transfer slip is spent once across bills, reservation payments and ticket holds.
-- Inserted in the same transaction as the owner's status change; append-only — a refunded owner keeps its row.
CREATE TABLE used_slip (
  slip_trans_ref  VARCHAR(100) PRIMARY KEY,
  owner_type      VARCHAR(30) NOT NULL CHECK (owner_type IN ('payment', 'reservation_payment', 'ticket_hold')),
  owner_id        UUID NOT NULL,                       -- polymorphic, no FK
  used_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 9. BOTTLE KEEP (features/bottle-keep — level columns dropped by DR-041; P1 approved 2026-12-11)
-- ============================================================

CREATE TABLE bottle_keep (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id         UUID REFERENCES customer(id),          -- optional: most regulars are not LINE-linked
  guest_label         VARCHAR(100),   -- name on the post-it, e.g. 'พี่เอก' (DR-014)
  guest_phone         VARCHAR(20),    -- personal data (PDPA); optional contact for guests not linked to LINE
  order_item_id       UUID REFERENCES order_item(id),        -- the bill line that sold the bottle
  inventory_item_id   UUID NOT NULL REFERENCES inventory_item(id),
  remaining_note      TEXT,           -- free text, e.g. 'ครึ่งขวด' — no level tracking (DR-014, DR-041)
  opened_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at        TIMESTAMPTZ,
  location_note       TEXT,
  status              bottle_keep_status NOT NULL DEFAULT 'active',
  finished_reason     VARCHAR(100),   -- free text, set by owner / manager when marked finished
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by          UUID REFERENCES staff_user(id),
  updated_by          UUID REFERENCES staff_user(id),
  CONSTRAINT bottle_keep_owner_chk CHECK (customer_id IS NOT NULL OR guest_label IS NOT NULL)
);

ALTER TABLE order_item ADD CONSTRAINT order_item_bottle_keep_fk
  FOREIGN KEY (bottle_keep_id) REFERENCES bottle_keep(id);

-- ============================================================
-- 10. AUDIT LOG  (append-only — never UPDATE or DELETE)
-- ============================================================

CREATE TABLE audit_log (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entity          VARCHAR(100) NOT NULL,
  entity_id       UUID NOT NULL,
  action          audit_action NOT NULL,
  changed_fields  JSONB,          -- { field: { from, to } } — null on CREATE
  changed_by      UUID,           -- staff_user id from CLS (no FK — user may be deleted)
  changed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 11. SHIFT CLOSE (features/shift-cash-close — P1 rev 2 approved 2026-12-09)
-- ============================================================
-- One open shift at a time. No cash drawer (S5): totals are a snapshot at close (I-2).

CREATE TABLE shift (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_date            DATE NOT NULL,                 -- venue business day (cut-off)
  opened_by                UUID NOT NULL REFERENCES staff_user(id),
  opened_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_by                UUID REFERENCES staff_user(id),
  closed_at                TIMESTAMPTZ,
  total_transfer_verified  NUMERIC(12,2),                 -- slip-verified / webhook transfers
  total_transfer_manual    NUMERIC(12,2),                 -- hand-confirmed transfers
  total_cash               NUMERIC(12,2),
  manual_count             INT,                           -- number of hand-confirmed transfers
  manual_unchecked         INT,                           -- of those, not ticked as checked at close
  open_tab_count           INT,                           -- live visits at close (DR-065); NULL = closed before the column
  reviewed_by              UUID REFERENCES staff_user(id),
  reviewed_at              TIMESTAMPTZ,
  note                     TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by               UUID REFERENCES staff_user(id),
  updated_by               UUID REFERENCES staff_user(id)
);

-- Manager's tick on a hand-confirmed transfer during close. Un-tick = soft delete; a re-tick is a new row (DR-059).
CREATE TABLE shift_payment_check (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shift_id    UUID NOT NULL REFERENCES shift(id),
  payment_id  UUID NOT NULL REFERENCES payment(id),
  checked_by  UUID NOT NULL REFERENCES staff_user(id),
  checked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note        TEXT,
  deleted_at  TIMESTAMPTZ,
  deleted_by  UUID REFERENCES staff_user(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

-- ============================================================
-- 12. EXPENSES + P&L (features/expenses-pnl — P1 rev 2 approved 2026-12-09)
-- ============================================================
-- Cost sold / waste / loss come from inventory_transaction.unit_cost_snapshot; supplier expense lines
-- are read from stock_receipt_line (is_expense), never copied here.

CREATE TABLE expense_category (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(100) NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  is_system   BOOLEAN NOT NULL DEFAULT FALSE,     -- seeded, e.g. "วัตถุดิบไม่นับสต็อก"
  deleted_at   TIMESTAMPTZ,                        -- soft delete (R5 / PS2)
  deleted_by   UUID REFERENCES staff_user(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

CREATE TABLE expense (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id  UUID NOT NULL REFERENCES expense_category(id),
  amount       NUMERIC(12,2) NOT NULL,
  incurred_on  DATE NOT NULL,
  note         TEXT,
  source       VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'event', 'payroll')),
  source_id    UUID,                               -- event.id / pay_run.id
  deleted_at   TIMESTAMPTZ,                        -- soft delete (R5 / PS2)
  deleted_by   UUID REFERENCES staff_user(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES staff_user(id),
  updated_by   UUID REFERENCES staff_user(id)
);

-- Counted once for every month it is active (no monthly job).
CREATE TABLE recurring_expense (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id   UUID NOT NULL REFERENCES expense_category(id),
  name          VARCHAR(200) NOT NULL,
  amount        NUMERIC(12,2) NOT NULL,
  active_from   DATE NOT NULL,
  active_until  DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    UUID REFERENCES staff_user(id),
  updated_by    UUID REFERENCES staff_user(id)
);

-- ============================================================
-- 13. EVENTS + RESERVATIONS (features/events-reservations — P1 rev 2 approved 2026-12-09 · DR-039 · DR-041)
-- ============================================================

-- Public page venue block — single row, seeded by the events migration (R21, CD-20/21 review 2026-12-10).
CREATE TABLE venue_profile (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name               VARCHAR(200) NOT NULL,
  tagline            VARCHAR(200),
  about_text         TEXT,
  cover_photo_key    VARCHAR(500),                  -- S3 key (DR-020)
  address            TEXT,
  map_url            VARCHAR(500),
  phone              VARCHAR(20),                   -- the venue's public number, tap-to-call
  line_oa_url        VARCHAR(500),
  email              VARCHAR(200),
  socials            JSONB,                         -- { instagram, facebook, … } URLs
  hours              JSONB,                         -- per weekday { open, close, closed }
  getting_here_note  TEXT,
  privacy_notice     TEXT,                          -- PDPA notice for phone numbers collected on the public forms
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         UUID REFERENCES staff_user(id),
  updated_by         UUID REFERENCES staff_user(id)
);

-- Public page gallery (R18): at most 8 active photos, checked by the app. Soft delete (NEST-50).
CREATE TABLE venue_photo (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  photo_key   VARCHAR(500) NOT NULL,               -- S3 key (DR-020)
  sort_order  SMALLINT NOT NULL,
  deleted_at  TIMESTAMPTZ,
  deleted_by  UUID REFERENCES staff_user(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

-- Owner-editable event labels (R19): a label only; behaviour comes from event.kind.
CREATE TABLE event_category (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(50) NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

CREATE TABLE reservation (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  scope           VARCHAR(10) NOT NULL CHECK (scope IN ('seats', 'whole_bar')),
  source          VARCHAR(10) NOT NULL CHECK (source IN ('staff', 'guest')),
  starts_at       TIMESTAMPTZ NOT NULL,
  release_at      TIMESTAMPTZ,                     -- held until; no auto-release
  ends_at         TIMESTAMPTZ,                     -- whole bar only
  guest_name      VARCHAR(100) NOT NULL,
  guest_phone     VARCHAR(20),                     -- purged 30 days after the booking date (I-3)
  headcount       SMALLINT NOT NULL CHECK (headcount > 0),
  note            TEXT,
  consent_at      TIMESTAMPTZ,                     -- guest request consent (PDPA)
  status          VARCHAR(10) NOT NULL DEFAULT 'booked'
                  CHECK (status IN ('requested', 'booked', 'arrived', 'released', 'cancelled', 'declined')),
  visit_id        UUID REFERENCES visit(id),       -- set on "ลูกค้ามาแล้ว"
  phone_purge_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      UUID REFERENCES staff_user(id),   -- NULL = guest request
  updated_by      UUID REFERENCES staff_user(id)
);

CREATE TABLE reservation_seat (
  reservation_id  UUID NOT NULL REFERENCES reservation(id),
  table_seat_id   UUID NOT NULL REFERENCES table_seat(id),
  PRIMARY KEY (reservation_id, table_seat_id)
);

CREATE TABLE event (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kind              VARCHAR(10) NOT NULL CHECK (kind IN ('ticketed', 'open', 'private')),  -- fixed; drives behaviour (R19)
  category_id       UUID REFERENCES event_category(id),  -- owner label, optional (R19)
  title             VARCHAR(200) NOT NULL,
  poster_key        VARCHAR(500),                  -- S3 key
  description       TEXT,
  starts_at         TIMESTAMPTZ NOT NULL,
  ends_at           TIMESTAMPTZ NOT NULL,
  performer         VARCHAR(200),
  performer_fee     NUMERIC(12,2),                 -- flows to expense (source 'event')
  ticket_price      NUMERIC(12,2),
  capacity          INT,
  early_bird_price  NUMERIC(12,2),
  early_bird_until  TIMESTAMPTZ,
  max_per_order     INT NOT NULL DEFAULT 6,        -- ticketing P1
  max_per_phone     INT NOT NULL DEFAULT 10,       -- ticketing P1
  status            VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  reservation_id    UUID REFERENCES reservation(id), -- set for ③ private (whole-bar booking)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by        UUID REFERENCES staff_user(id),
  updated_by        UUID REFERENCES staff_user(id)
);

-- Deposit and whole-bar fee (DR-039, DR-041). A deposit becomes a payment part only at checkout;
-- a fee is never applied to a bill. Slip spent once via used_slip.
CREATE TABLE reservation_payment (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reservation_id  UUID NOT NULL REFERENCES reservation(id),
  kind            VARCHAR(10) NOT NULL CHECK (kind IN ('deposit', 'fee')),
  amount          NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  method          VARCHAR(10) NOT NULL CHECK (method IN ('promptpay', 'cash')),
  status          VARCHAR(10) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'paid', 'applied', 'refunded', 'forfeited')),
  qr_payload      TEXT,
  slip_trans_ref  VARCHAR(100),
  confirmed_via   payment_confirmed_via,
  paid_at         TIMESTAMPTZ,
  resolved_by     UUID REFERENCES staff_user(id),   -- refund / forfeit decision
  resolved_note   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      UUID REFERENCES staff_user(id),
  updated_by      UUID REFERENCES staff_user(id),
  UNIQUE (reservation_id, kind),
  CONSTRAINT chk_reservation_payment_applied CHECK (status <> 'applied' OR kind = 'deposit')
);

ALTER TABLE payment ADD CONSTRAINT payment_reservation_payment_fk
  FOREIGN KEY (reservation_payment_id) REFERENCES reservation_payment(id);

-- ============================================================
-- 14. TICKETING (features/ticketing — P1 rev 2 approved 2026-12-09 · DR-040 · DR-041)
-- ============================================================
-- Ticket money lives on the hold, not on payment (T1). No expiry job: capacity counts holds with expires_at > now() (T3).

CREATE TABLE ticket_hold (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id        UUID NOT NULL REFERENCES event(id),
  buyer_name      VARCHAR(100) NOT NULL,
  buyer_phone     VARCHAR(20),
  consent_at      TIMESTAMPTZ NOT NULL,
  qty             SMALLINT NOT NULL CHECK (qty > 0),
  unit_price      NUMERIC(12,2) NOT NULL,
  amount          NUMERIC(12,2) NOT NULL,
  qr_payload      TEXT NOT NULL,                   -- amount-locked PromptPay
  expires_at      TIMESTAMPTZ NOT NULL,            -- +15 min
  status          VARCHAR(10) NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'paid', 'rejected')),
  slip_trans_ref  VARCHAR(100),                    -- spent once via used_slip (DR-041)
  slip_amount     NUMERIC(12,2),
  paid_at         TIMESTAMPTZ,
  phone_purge_at  TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      UUID REFERENCES staff_user(id),   -- NULL = public buyer
  updated_by      UUID REFERENCES staff_user(id)
);

CREATE TABLE ticket (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id       UUID NOT NULL REFERENCES event(id),
  hold_id        UUID NOT NULL REFERENCES ticket_hold(id),
  code_hash      CHAR(64) NOT NULL UNIQUE,         -- SHA-256 of the signed QR code
  short_code     CHAR(6) NOT NULL,                 -- typed at the door
  checked_in_at  TIMESTAMPTZ,                      -- one use only
  checked_in_by  UUID REFERENCES staff_user(id),
  UNIQUE (event_id, short_code)
);

-- ============================================================
-- 15. STAFF SCHEDULE + PAYROLL LITE (features/staff-schedule — P1 rev 2 approved 2026-12-09)
-- ============================================================
-- Attendance is for pay only — no scores, no ranking (FRD cut: staff performance analytics).

CREATE TABLE roster_shift (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_id    UUID NOT NULL REFERENCES staff_user(id),
  date        DATE NOT NULL,
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

CREATE TABLE attendance (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_id       UUID NOT NULL REFERENCES staff_user(id),
  business_date  DATE NOT NULL,
  in_at          TIMESTAMPTZ NOT NULL,
  out_at         TIMESTAMPTZ,
  in_via         VARCHAR(10) NOT NULL CHECK (in_via IN ('qr', 'manager')),
  out_via        VARCHAR(15) CHECK (out_via IN ('qr', 'manager', 'shift_close')),
  recorded_by    UUID REFERENCES staff_user(id),   -- manager fallback
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by     UUID REFERENCES staff_user(id),
  updated_by     UUID REFERENCES staff_user(id)
);

-- Every edit of a check-in / out time keeps its before / after and reason (W5).
CREATE TABLE attendance_correction (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  attendance_id  UUID NOT NULL REFERENCES attendance(id),
  field          VARCHAR(10) NOT NULL CHECK (field IN ('in_at', 'out_at')),
  before         TIMESTAMPTZ,
  after          TIMESTAMPTZ,
  reason         TEXT NOT NULL,
  corrected_by   UUID NOT NULL REFERENCES staff_user(id),
  corrected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pay_profile (
  staff_id    UUID PRIMARY KEY REFERENCES staff_user(id),
  kind        VARCHAR(10) NOT NULL CHECK (kind IN ('daily', 'monthly')),
  rate        NUMERIC(12,2) NOT NULL,
  period      VARCHAR(10) NOT NULL CHECK (period IN ('weekly', 'biweekly', 'monthly')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

CREATE TABLE pay_run (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  period_start  DATE NOT NULL,
  period_end    DATE NOT NULL,
  status        VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'paid')),
  paid_at       TIMESTAMPTZ,                       -- paid → expense row (source 'payroll')
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    UUID REFERENCES staff_user(id),
  updated_by    UUID REFERENCES staff_user(id)
);

CREATE TABLE pay_run_line (
  run_id    UUID NOT NULL REFERENCES pay_run(id),
  staff_id  UUID NOT NULL REFERENCES staff_user(id),
  days      NUMERIC(5,2) NOT NULL,
  base      NUMERIC(12,2) NOT NULL,
  bonus     NUMERIC(12,2) NOT NULL DEFAULT 0,
  advances  NUMERIC(12,2) NOT NULL DEFAULT 0,
  net       NUMERIC(12,2) NOT NULL,
  PRIMARY KEY (run_id, staff_id)
);

-- Pay advance (W1): deducted in the next pay run, which sets pay_run_id.
CREATE TABLE pay_advance (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_id    UUID NOT NULL REFERENCES staff_user(id),
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method      VARCHAR(10) NOT NULL CHECK (method IN ('transfer', 'cash')),
  given_on    DATE NOT NULL,
  note        TEXT,
  pay_run_id  UUID REFERENCES pay_run(id),
  created_by  UUID REFERENCES staff_user(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 16. COMPLIANCE REMINDER (features/compliance-lock · DR-044 — reminds, never blocks staff sales)
-- ============================================================

-- Preset rows loaded from app/ml/calendar/th_holidays_<year>.csv (alcohol_ban = true) — same file the ML job reads (ml-insight R17).
CREATE TABLE alcohol_ban_day (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  date        DATE NOT NULL UNIQUE,
  name        VARCHAR(200) NOT NULL,              -- e.g. วันมาฆบูชา
  source      VARCHAR(10) NOT NULL CHECK (source IN ('preset', 'owner')),
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID REFERENCES staff_user(id),
  updated_by  UUID REFERENCES staff_user(id)
);

-- ============================================================
-- 17. ML + GUEST INTELLIGENCE (features/ml-insight P1 · guest-intelligence P1 · DR-032 · DR-045)
-- ============================================================
-- ml_* are written only by the daily Python batch job (DB role: read app tables, write ml_* + guest_recommendation).
-- Not audited entities (DR-045): no created_by / updated_by / updated_at; migrations owned by backend TypeORM.
-- Job: insert + commit the run row first, then one transaction per model; NestJS reads the latest succeeded run.

CREATE TABLE ml_model_run (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  model            VARCHAR(20) NOT NULL CHECK (model IN ('forecast', 'anomaly', 'recommendation')),
  run_date         DATE NOT NULL,                       -- business date the run is for
  version          VARCHAR(50) NOT NULL,
  status           VARCHAR(10) NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed')),
  served           VARCHAR(10) CHECK (served IN ('model', 'baseline')),   -- NULL until succeeded; baseline when the model loses (R12)
  started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at      TIMESTAMPTZ,
  period_start     DATE,                                -- training window
  period_end       DATE,
  metrics          JSONB,                               -- e.g. WAPE, precision, hit-rate@k
  baseline_metrics JSONB,                               -- the same metrics for the simple baseline
  error            TEXT,
  CONSTRAINT ml_run_succeeded_chk CHECK (status <> 'succeeded' OR (served IS NOT NULL AND finished_at IS NOT NULL)),
  CONSTRAINT ml_run_failed_chk    CHECK (status <> 'failed' OR error IS NOT NULL)
);

-- M1: usage per stock item per day → reorder hint.
CREATE TABLE ml_forecast (
  run_id             UUID NOT NULL REFERENCES ml_model_run(id),
  inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
  for_date           DATE NOT NULL,
  qty                NUMERIC(12,3) NOT NULL,
  lower              NUMERIC(12,3),
  upper              NUMERIC(12,3),
  PRIMARY KEY (run_id, inventory_item_id, for_date)
);

-- M1: busy level per night shown on the roster.
CREATE TABLE ml_busy_level (
  run_id    UUID NOT NULL REFERENCES ml_model_run(id),
  for_date  DATE NOT NULL,
  level     SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 5),
  PRIMARY KEY (run_id, for_date)
);

-- M2: owner-only alerts — facts + "ควรตรวจสอบ"; may name staff (R15), never a ranking or score per person (I-1).
-- Lives across runs: one row per (kind, source); the job inserts new ones only, facts frozen at first detection.
CREATE TABLE ml_anomaly (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  first_run_id   UUID NOT NULL REFERENCES ml_model_run(id),
  kind           VARCHAR(40) NOT NULL,
  source_type    VARCHAR(30) NOT NULL,
  source_id      UUID NOT NULL,                         -- polymorphic (see kind/source check), no FK
  business_date  DATE NOT NULL,
  facts          JSONB NOT NULL,                        -- numbers for the Thai template; no staff names
  score          NUMERIC(8,4),                          -- internal only; never in an API response
  status         VARCHAR(10) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'seen')),
  seen_by        UUID REFERENCES staff_user(id),
  seen_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ml_anomaly_kind_source_chk CHECK ((kind, source_type) IN (
    ('void_comp_spike', 'shift'), ('manual_payment_share', 'shift'), ('unticked_manual_transfer', 'shift'),
    ('void_after_payment_attempt', 'order_item'), ('container_loss', 'container_open'),
    ('unmet_override', 'stock_override'), ('ticket_no_show', 'event'))),
  CONSTRAINT ml_anomaly_seen_chk CHECK ((status = 'seen') = (seen_at IS NOT NULL AND seen_by IS NOT NULL)),
  CONSTRAINT uq_ml_anomaly_source UNIQUE (kind, source_type, source_id)
);

-- Staff named in an alert as a fact ("void โดย แนน · อนุมัติโดย บีม"). No index on staff_user_id (I-1).
CREATE TABLE ml_anomaly_staff (
  anomaly_id     UUID NOT NULL REFERENCES ml_anomaly(id) ON DELETE CASCADE,
  staff_user_id  UUID NOT NULL REFERENCES staff_user(id),
  role           VARCHAR(10) NOT NULL CHECK (role IN ('actor', 'approver')),
  PRIMARY KEY (anomaly_id, staff_user_id, role)
);

-- M3: item pairs for the owner — directional "guests who order A also order B". Baseline = top co-occurrence pairs.
CREATE TABLE ml_item_pair (
  run_id      UUID NOT NULL REFERENCES ml_model_run(id),
  item_a_id   UUID NOT NULL REFERENCES menu_item(id),
  item_b_id   UUID NOT NULL REFERENCES menu_item(id),
  support     NUMERIC(6,5) NOT NULL CHECK (support BETWEEN 0 AND 1),
  confidence  NUMERIC(6,5) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  lift        NUMERIC(10,4) NOT NULL CHECK (lift >= 0),
  PRIMARY KEY (run_id, item_a_id, item_b_id),
  CHECK (item_a_id <> item_b_id)
);

-- M3: per-guest suggestions for staff (guest intelligence) — written only for customers with both opt-ins.
-- No score stored; "forget me" deletes the customer's rows. Written from the slice after ml_item_pair (ml-insight R19).
CREATE TABLE guest_recommendation (
  run_id        UUID NOT NULL REFERENCES ml_model_run(id),
  customer_id   UUID NOT NULL REFERENCES customer(id),
  menu_item_id  UUID NOT NULL REFERENCES menu_item(id),
  rank          SMALLINT NOT NULL CHECK (rank >= 1),
  PRIMARY KEY (run_id, customer_id, menu_item_id),
  CONSTRAINT uq_guest_rec_rank UNIQUE (run_id, customer_id, rank)
);

-- Staff-set guest flags shown with guest intelligence (preferences only, never spend).
-- 'allergy' is health data (PDPA sensitive): collected only under data consent whose text names allergy info.
CREATE TABLE customer_flag (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id  UUID NOT NULL REFERENCES customer(id),
  kind         VARCHAR(10) NOT NULL CHECK (kind IN ('allergy', 'vip')),
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES staff_user(id),
  updated_by   UUID REFERENCES staff_user(id),
  CONSTRAINT uq_customer_flag_kind UNIQUE (customer_id, kind)
);

-- ============================================================
-- 18. NOTIFICATIONS (DR-003)
-- ============================================================

-- One row per recipient staff (DR-003 A). System-written; staff only set read_at.
-- Not an audited entity (like audit_log). Phase 1 types: order_new, call_staff, food_ready (DR-003 Am. 2).
CREATE TABLE notification (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient_id  UUID NOT NULL REFERENCES staff_user(id),
  type          notification_type NOT NULL,
  title         VARCHAR(200) NOT NULL,       -- Thai UI text, PDPA-safe (seat, order no., counts only)
  body          VARCHAR(500),
  ref_type      VARCHAR(50),                 -- 'order' | 'table_seat' | 'visit' | 'payment' …
  ref_id        UUID,                        -- click-through target (no FK: polymorphic)
  read_at       TIMESTAMPTZ,                 -- NULL = unread
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Expo push token per phone (DR-003 Am. 1). Shared phone: PUT with another staff's token reassigns it.
-- Not an audited entity. DeviceNotRegistered in a ticket / receipt → row deleted.
CREATE TABLE staff_push_token (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_user_id   UUID NOT NULL REFERENCES staff_user(id) ON DELETE CASCADE,
  expo_push_token VARCHAR(255) NOT NULL UNIQUE,   -- 'ExponentPushToken[…]'
  platform        VARCHAR(10) NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

-- Visit lookups
CREATE INDEX idx_visit_table_seat   ON visit(table_seat_id);
CREATE INDEX idx_visit_customer      ON visit(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_visit_state         ON visit(state);
CREATE UNIQUE INDEX uq_visit_live_per_seat ON visit(table_seat_id) WHERE state IN ('open','active','idle');  -- one live visit per seat (BRIEF-011 Q1)
CREATE UNIQUE INDEX uq_menu_category_name ON menu_category (lower(trim(name)));  -- category names unique, hidden included (DR-025)
CREATE UNIQUE INDEX uq_table_seat_label_active ON table_seat (lower(trim(label))) WHERE is_active;  -- active seat labels unique; a retired seat's label can be reused (BRIEF-066)

-- Menu availability windows (DR-010)
CREATE INDEX idx_menu_item_avail_item ON menu_item_availability(menu_item_id);

-- Order lookups
CREATE INDEX idx_order_visit         ON order_record(visit_id);
CREATE INDEX idx_ticket_order        ON order_ticket(order_id);   -- DR-013
CREATE INDEX idx_ticket_status       ON order_ticket(status);
CREATE INDEX idx_shift_business_date ON shift(business_date);
CREATE INDEX idx_order_item_ticket   ON order_item(ticket_id);

-- Payment lookups
CREATE INDEX idx_payment_visit       ON payment(visit_id);
CREATE INDEX idx_payment_status      ON payment(status);
CREATE INDEX idx_payment_order_pay   ON payment_order(payment_id);
CREATE INDEX idx_payment_order_ord   ON payment_order(order_id);
CREATE INDEX idx_payment_visit_status ON payment(visit_id, status);   -- BRIEF-013 Q2

-- IAM lookups
CREATE INDEX idx_membership_user     ON user_group_membership(user_id);
CREATE INDEX idx_membership_group    ON user_group_membership(group_id);
CREATE INDEX idx_membership_valid    ON user_group_membership(valid_until) WHERE valid_until IS NOT NULL;

-- Notification lookups (DR-003)
CREATE INDEX idx_notification_feed   ON notification(recipient_id, created_at DESC);
CREATE INDEX idx_notification_unread ON notification(recipient_id) WHERE read_at IS NULL;
CREATE INDEX idx_staff_push_token_user ON staff_push_token(staff_user_id);

-- Audit log lookups
CREATE INDEX idx_audit_entity        ON audit_log(entity, entity_id);
CREATE INDEX idx_audit_changed_by    ON audit_log(changed_by);
CREATE INDEX idx_audit_changed_at    ON audit_log(changed_at DESC);

-- Stock
CREATE UNIQUE INDEX uq_inventory_item_name_active ON inventory_item (lower(trim(name))) WHERE is_active;
CREATE INDEX idx_inv_tx_item         ON inventory_transaction(inventory_item_id, created_at);
CREATE INDEX idx_inv_tx_reference    ON inventory_transaction(reference_type, reference_id);
CREATE INDEX idx_restock_item        ON restock_request(inventory_item_id);
CREATE INDEX idx_restock_status      ON restock_request(status);
CREATE INDEX idx_container_open_item ON container_open(inventory_item_id, opened_at DESC);
CREATE INDEX idx_stock_override_item ON stock_override(inventory_item_id) WHERE cleared_at IS NULL;
CREATE UNIQUE INDEX uq_stock_count_one_draft ON stock_count ((TRUE)) WHERE status = 'draft';

-- Purchasing
CREATE UNIQUE INDEX uq_supplier_name_active ON supplier (lower(trim(name))) WHERE is_active;
CREATE INDEX idx_po_supplier         ON purchase_order(supplier_id);
CREATE INDEX idx_po_line_po          ON purchase_order_line(po_id);
CREATE INDEX idx_receipt_po          ON stock_receipt(po_id) WHERE po_id IS NOT NULL;
CREATE INDEX idx_receipt_unpaid      ON stock_receipt(due_date) WHERE paid = FALSE AND cancelled_at IS NULL;
CREATE INDEX idx_receipt_line        ON stock_receipt_line(receipt_id);

-- Shift (one open shift — I-1)
CREATE UNIQUE INDEX uq_shift_one_open ON shift ((TRUE)) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX uq_shift_payment_check_live ON shift_payment_check (shift_id, payment_id) WHERE deleted_at IS NULL;  -- DR-059

-- Expenses
CREATE INDEX idx_expense_incurred    ON expense(incurred_on);

-- Events + reservations + ticketing
CREATE UNIQUE INDEX uq_venue_profile_single ON venue_profile ((TRUE));
CREATE UNIQUE INDEX uq_event_category_name_active ON event_category (lower(trim(name))) WHERE is_active;
CREATE INDEX idx_venue_photo_active  ON venue_photo(sort_order) WHERE deleted_at IS NULL;
CREATE INDEX idx_reservation_starts  ON reservation(starts_at);
CREATE INDEX idx_reservation_purge   ON reservation(phone_purge_at) WHERE guest_phone IS NOT NULL;
CREATE INDEX idx_event_starts        ON event(starts_at);
CREATE INDEX idx_ticket_hold_event   ON ticket_hold(event_id, status);
CREATE INDEX idx_ticket_event        ON ticket(event_id);

-- Staff schedule
CREATE INDEX idx_roster_date         ON roster_shift(date);
CREATE INDEX idx_attendance_staff    ON attendance(staff_id, business_date);

-- ML
CREATE UNIQUE INDEX uq_ml_run_succeeded ON ml_model_run(model, run_date) WHERE status = 'succeeded';  -- one result per model per day; latest-run lookup
CREATE INDEX idx_ml_anomaly_open     ON ml_anomaly(business_date DESC) WHERE status = 'new';         -- open list + rail badge
CREATE INDEX idx_ml_anomaly_status   ON ml_anomaly(status, business_date DESC);

-- Bottle keep
CREATE INDEX idx_bottle_customer     ON bottle_keep(customer_id);
CREATE INDEX idx_bottle_status       ON bottle_keep(status);

-- Customer identity
CREATE INDEX idx_cust_identity_cust  ON customer_identity(customer_id);
CREATE INDEX idx_consent_customer    ON customer_consent(customer_id);

-- ── updated_at trigger (DR-023, BRIEF-043) ───────────────────
-- The database sets updated_at on every UPDATE, whoever writes the row: monotonic per row, so a
-- transaction that started first but locks the row second still stamps later than the previous write.
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := GREATEST(now(), OLD.updated_at + interval '1 millisecond');
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_venue_updated_at                  BEFORE UPDATE ON venue                  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_table_seat_updated_at             BEFORE UPDATE ON table_seat             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_customer_updated_at               BEFORE UPDATE ON customer               FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_visit_updated_at                  BEFORE UPDATE ON visit                  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_guest_session_updated_at          BEFORE UPDATE ON guest_session          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_customer_consent_updated_at       BEFORE UPDATE ON customer_consent       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_staff_user_updated_at             BEFORE UPDATE ON staff_user             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_staff_group_updated_at            BEFORE UPDATE ON staff_group            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_policy_updated_at                 BEFORE UPDATE ON policy                 FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_menu_category_updated_at          BEFORE UPDATE ON menu_category          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_menu_item_updated_at              BEFORE UPDATE ON menu_item              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_menu_item_availability_updated_at BEFORE UPDATE ON menu_item_availability FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_menu_item_variant_updated_at      BEFORE UPDATE ON menu_item_variant      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_modifier_group_updated_at         BEFORE UPDATE ON modifier_group         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_modifier_option_updated_at        BEFORE UPDATE ON modifier_option        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_inventory_item_updated_at         BEFORE UPDATE ON inventory_item         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_restock_request_updated_at        BEFORE UPDATE ON restock_request        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_stock_count_updated_at            BEFORE UPDATE ON stock_count            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_supplier_updated_at               BEFORE UPDATE ON supplier               FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_purchase_order_updated_at         BEFORE UPDATE ON purchase_order         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_stock_receipt_updated_at          BEFORE UPDATE ON stock_receipt          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_order_record_updated_at           BEFORE UPDATE ON order_record           FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_order_ticket_updated_at           BEFORE UPDATE ON order_ticket           FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_order_item_updated_at             BEFORE UPDATE ON order_item             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payment_updated_at                BEFORE UPDATE ON payment                FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_bottle_keep_updated_at            BEFORE UPDATE ON bottle_keep            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_shift_updated_at                  BEFORE UPDATE ON shift                  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_shift_payment_check_updated_at    BEFORE UPDATE ON shift_payment_check    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_expense_category_updated_at       BEFORE UPDATE ON expense_category       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_expense_updated_at                BEFORE UPDATE ON expense                FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_recurring_expense_updated_at      BEFORE UPDATE ON recurring_expense      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_venue_profile_updated_at          BEFORE UPDATE ON venue_profile          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_venue_photo_updated_at            BEFORE UPDATE ON venue_photo            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_event_category_updated_at         BEFORE UPDATE ON event_category         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_reservation_updated_at            BEFORE UPDATE ON reservation            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_event_updated_at                  BEFORE UPDATE ON event                  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_reservation_payment_updated_at    BEFORE UPDATE ON reservation_payment    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_ticket_hold_updated_at            BEFORE UPDATE ON ticket_hold            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_roster_shift_updated_at           BEFORE UPDATE ON roster_shift           FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_attendance_updated_at             BEFORE UPDATE ON attendance             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_pay_profile_updated_at            BEFORE UPDATE ON pay_profile            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_pay_run_updated_at                BEFORE UPDATE ON pay_run                FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_alcohol_ban_day_updated_at        BEFORE UPDATE ON alcohol_ban_day        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_customer_flag_updated_at          BEFORE UPDATE ON customer_flag          FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- SEED — permissions (atomic strings, seeded at boot)
-- ============================================================

INSERT INTO permission (resource, action) VALUES
  ('orders',    'create'),
  ('orders',    'void'),
  ('orders',    'view'),
  ('menu',      'manage'),
  ('inventory', 'manage'),
  ('payments',  'view'),
  ('payments',  'process'),
  ('guests',    'view'),
  ('guests',    'manage'),
  ('bottle_keep','manage'),
  ('iam',       'manage'),
  ('venue',     'manage'),
  ('reports',   'view');

-- Re-scope feature permissions (each feature's migration seeds its codes + group grants)
INSERT INTO permission (resource, action) VALUES
  ('inventory', 'open_container'),   -- stock P4 (Staff, Manager)
  ('purchasing','manage'),           -- purchasing P3 (Owner, Manager)
  ('shift',     'manage'),           -- shift-cash-close P3 (Owner, Manager)
  ('finance',   'manage'),           -- expenses-pnl P3 (Owner)
  ('event',     'manage'),           -- events-reservations P4 (Owner, Manager)
  ('reservation','write'),           -- events-reservations P4 (Staff, Manager, Owner)
  ('ticket',    'check_in'),         -- ticketing P2 (Staff, Manager, Owner)
  ('staff',     'schedule'),         -- staff-schedule P3 (Owner, Manager)
  ('payroll',   'manage');           -- staff-schedule P3 (Owner)

-- Event categories (events-reservations R19) — seeded by the events migration
INSERT INTO event_category (name, sort_order) VALUES
  ('Live', 1), ('DJ', 2), ('ธีมไนท์', 3), ('ดูบอล', 4);
