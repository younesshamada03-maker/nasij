'use strict';
// قاعدة البيانات: SQLite المدمجة في Node 22 (node:sqlite) — لا تحتاج أي تثبيت إضافي.
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });

const db = new DatabaseSync(process.env.DB_PATH || path.join(DATA_DIR, 'platform.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('admin','marketer','factory','agent','warehouse')),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  company TEXT,
  city TEXT,
  bank_name TEXT,
  account_holder TEXT,
  rib TEXT,
  whatsapp TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS cities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  delivery_fee REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('factory','marketer_own')),
  name TEXT NOT NULL,
  code TEXT UNIQUE,
  category TEXT,
  description TEXT,
  factory_price REAL NOT NULL DEFAULT 0,
  factory_profit REAL NOT NULL DEFAULT 0,
  wholesale_price REAL NOT NULL DEFAULT 0,
  service_fee REAL NOT NULL DEFAULT 0,
  suggested_price REAL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','hidden','awaiting_stock')),
  tested INTEGER NOT NULL DEFAULT 0,
  test_notes TEXT,
  cover TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  sku TEXT UNIQUE,
  stock INTEGER NOT NULL DEFAULT 0,
  UNIQUE(product_id, size, color)
);
CREATE TABLE IF NOT EXISTS creatives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  file TEXT NOT NULL,
  original_name TEXT,
  size INTEGER,
  uploaded_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  name TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  self_confirm INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  last_hit_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE,
  marketer_id INTEGER NOT NULL REFERENCES users(id),
  store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  external_id TEXT,
  customer_name TEXT,
  phone TEXT,
  city TEXT,
  address TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  self_confirmed INTEGER NOT NULL DEFAULT 0,
  stock_taken INTEGER NOT NULL DEFAULT 0,
  return_received INTEGER NOT NULL DEFAULT 0,
  label_printed INTEGER NOT NULL DEFAULT 0,
  total_price REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  tracking_number TEXT,
  carrier_status TEXT,
  agent_id INTEGER REFERENCES users(id),
  attempts INTEGER NOT NULL DEFAULT 0,
  postponed_to TEXT,
  settled INTEGER NOT NULL DEFAULT 0,
  raw_payload TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at TEXT, shipped_at TEXT, delivered_at TEXT, returned_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_marketer ON orders(marketer_id);
CREATE INDEX IF NOT EXISTS idx_orders_tracking ON orders(tracking_number);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  variant_id INTEGER REFERENCES variants(id),
  raw_sku TEXT,
  raw_title TEXT,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  wholesale_price REAL NOT NULL DEFAULT 0,
  factory_price REAL NOT NULL DEFAULT 0,
  service_fee REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT,
  note TEXT,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no TEXT UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','paid','rejected')),
  delivered_count INTEGER NOT NULL DEFAULT 0,
  returned_count INTEGER NOT NULL DEFAULT 0,
  gross REAL NOT NULL DEFAULT 0,
  fees REAL NOT NULL DEFAULT 0,
  bank_name TEXT, account_holder TEXT, rib TEXT,
  note TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  order_id INTEGER REFERENCES orders(id),
  payout_id INTEGER REFERENCES payouts(id),
  kind TEXT NOT NULL,
  amount REAL NOT NULL,
  gross REAL NOT NULL DEFAULT 0,
  fees REAL NOT NULL DEFAULT 0,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT, action TEXT, detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

const DEFAULT_SETTINGS = {
  platform_name: 'Tajer AI BKlika',
  platform_tagline: 'تجارتك الإلكترونية كاملة بنقرة واحدة وبالذكاء الاصطناعي',
  currency: 'درهم',
  payout_interval_days: '2',
  payout_min_amount: '0',
  low_stock_threshold: '5',
  max_call_attempts: '3',
  api_token: crypto.randomBytes(24).toString('hex'),
  delivery_webhook_secret: crypto.randomBytes(16).toString('hex'),
  delivery_provider: 'Assap Delivery',
  delivery_api_base: '',
  delivery_api_key: '',
  delivery_create_path: '',
  // ربط حالات شركة التوصيل بحالات المنصة: "نص الحالة عند الشركة=حالتنا" سطر لكل حالة
  delivery_status_map: [
    'livré=delivered', 'livree=delivered', 'delivered=delivered', 'تم التسليم=delivered',
    'retour=returned', 'returned=returned', 'refusé=returned', 'refuse=returned', 'annulé=returned', 'مرتجع=returned',
    'en cours=shipped', 'expédié=shipped', 'ramassé=shipped', 'in transit=shipped', 'shipped=shipped',
  ].join('\n'),
  whatsapp_enabled: '0',
  whatsapp_api_url: '',
  whatsapp_api_token: '',
  whatsapp_phone_id: '',
  allow_registration: '1',
  require_approval: '0',
  // صفحات الهبوط والذكاء الاصطناعي (المفاتيح نفسها تُقرأ من متغيرات البيئة فقط)
  lp_base_domain: '',
  ai_billing: 'platform',
  ai_price_text: '0',
  ai_price_image: '5',
  ai_price_video: '25',
  ai_text_model: 'claude-opus-5-5',
  // شات Claude داخل المنصة
  ai_chat_model: 'claude-opus-5-5',
  // أقل نقطة جودة لنشر صفحة هبوط (من 100)
  lp_min_score: '70',
  // مختبر الترندات
  lab_enabled: '0',
  lab_hour: '9',
  lab_queries: ['قفطان مغربي 2026', 'عباية تركية', 'موضة إيرانية', 'جلابة عصرية', 'ملابس محجبات ستايل', 'tesettür kombin'].join('\n'),
  lab_days: '3',
  lab_videos_per_query: '15',
  lab_max_ideas: '5',
  lab_images_per_idea: '3',
  lab_threshold_orders: '20',
  lab_window_days: '10',
  lab_max_cpa: '40',
  lab_capacity: '50',
  lab_delivery: 'من 7 حتى 10 أيام',
  lab_last_run: '',
  lab_apify_actor: 'clockworks~tiktok-scraper',
  lab_source: 'instagram',
  lab_ig_actor: 'apify~instagram-hashtag-scraper',
  lab_ig_type: 'reels',
  lab_ig_hashtags: ['إيران: مانتو، لباس_زنانه', 'تركيا: tesettürgiyim، kadıngiyim', 'أوكرانيا: жіночийодяг، одягукраїна', 'كازاخستان: әйелдеркиімі، женскаяодеждаалматы'].join('\n'),
  lab_min_comments: '1000',
  lab_min_buy_share: '20',
  lab_buy_words: 'قیمت، چنده، چند، خرید، سفارش، لینک، fiyat، kaç، sipariş، link، ціна، скільки، замовити، цена، сколько, заказать، баға، қанша، тапсырыс، price، how much، order، الثمن، بشحال، بكم، سعر',
  lab_audience: 'نساء بين 24 و55 سنة (ماشي بنات صغار)، لباس محتشم ومستور، راقي (classe) ويبهر (wow)',
  lab_style_refs: 'بحال البونشوهات والمعاطف الطويلة الراقية اللي صيفطتي من Trendyol',
  radar_actor: 'apify~facebook-ads-scraper',
  radar_default_stock: '25',
  ai_chat_enabled: '1',
  ai_price_chat: '0.5',
  hf_api_base: 'https://api.higgsfield.ai',
  hf_submit_path: '/{model}',
  hf_status_path: '/requests/{id}/status',
  hf_image_model: 'alibaba/qwen-image-3/edit',
  hf_video_model: 'kling-video/v2.6/pro/image-to-video',
  hf_swap_model: '',
  hf_image_template: '{"prompt":"{{prompt}}","image_urls":["{{image_url}}","{{talent_url}}"],"aspect_ratio":"3:4"}',
  hf_video_template: '{"prompt":"{{prompt}}","image_url":"{{image_url}}","duration":5,"aspect_ratio":"9:16","sound":"off"}',
  hf_swap_template: '{"prompt":"{{prompt}}","image_url":"{{image_url}}","video_url":"{{video_url}}"}',
  ads_meta_api_version: 'v21.0',
  // قواعد الإعلانات التي يتبعها Claude ديال المسوّق (تتبدل من الإعدادات)
  ad_cpc_max: '0.25',
  agent_daily_capacity: '120',
  ad_ctr_min: '1',
  ad_cpm_max: '3',
  ad_min_impressions: '1000',
  ad_currency: 'USD',
  usd_mad: '10',
  ad_scaling: '',
  ad_extra_rules: '',
  // واتساب: نموذج معتمد من Meta للرسائل التي تبدأ منا (بمتغير واحد {{1}})
  whatsapp_template: '',
  whatsapp_template_lang: 'ar',
};

// ───────────── صفحات الهبوط والتسويق والذكاء الاصطناعي ─────────────
db.exec(`
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'upload',
  file TEXT,
  url TEXT,
  mime TEXT,
  size INTEGER,
  original_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS domains (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  host TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('custom','subdomain')),
  verify_token TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  checked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS landing_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  style TEXT NOT NULL DEFAULT 'luxury',
  lang TEXT NOT NULL DEFAULT 'ar',
  title TEXT NOT NULL,
  content_json TEXT NOT NULL DEFAULT '{}',
  media_json TEXT NOT NULL DEFAULT '[]',
  price REAL NOT NULL DEFAULT 0,
  compare_price REAL,
  offer2_price REAL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','paused')),
  domain_id INTEGER REFERENCES domains(id) ON DELETE SET NULL,
  views INTEGER NOT NULL DEFAULT 0,
  orders_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lp_marketer ON landing_pages(marketer_id);
CREATE INDEX IF NOT EXISTS idx_events_user ON order_events(user_id, created_at);
CREATE TABLE IF NOT EXISTS pixels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('meta','tiktok','snapchat','google_ads','ga4')),
  pixel_id TEXT NOT NULL,
  label TEXT,
  capi_token TEXT,
  event TEXT NOT NULL DEFAULT 'purchase',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ai_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  lp_id INTEGER REFERENCES landing_pages(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  prompt TEXT,
  input_json TEXT,
  external_id TEXT,
  asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
  cost REAL NOT NULL DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_jobs(status);
CREATE TABLE IF NOT EXISTS ad_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('meta','tiktok')),
  account_id TEXT,
  account_name TEXT,
  page_id TEXT,
  token_enc TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(marketer_id, platform)
);
CREATE TABLE IF NOT EXISTS ad_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lp_id INTEGER REFERENCES landing_pages(id) ON DELETE SET NULL,
  platform TEXT NOT NULL,
  name TEXT NOT NULL,
  daily_budget REAL NOT NULL DEFAULT 0,
  country TEXT NOT NULL DEFAULT 'MA',
  age_min INTEGER NOT NULL DEFAULT 18,
  age_max INTEGER NOT NULL DEFAULT 45,
  gender TEXT NOT NULL DEFAULT 'all',
  primary_text TEXT,
  headline TEXT,
  asset_ids TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft',
  external_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
// أعمدة مضافة لاحقاً
function addCol(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addCol('orders', 'lp_id', 'INTEGER');
addCol('users', 'subdomain', 'TEXT');
addCol('users', 'wa_hourly', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'wa_last_digest', 'TEXT');
addCol('users', 'chat_conv', 'INTEGER NOT NULL DEFAULT 1');
addCol('products', 'stage', "TEXT NOT NULL DEFAULT 'catalog'");
addCol('products', 'lab_since', 'TEXT');
addCol('products', 'lab_note', 'TEXT');
addCol('products', 'lab_idea_id', 'INTEGER');
addCol('ai_jobs', 'lab_idea_id', 'INTEGER');
addCol('users', 'chat_busy', 'TEXT');
addCol('users', 'chat_error', 'TEXT');
addCol('products', 'lp_kit', 'TEXT');
addCol('creatives', 'lang', 'TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS lab_ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT,
  description TEXT,
  colors TEXT,
  sizes TEXT,
  why TEXT,
  source_json TEXT,
  ref_asset_id INTEGER,
  images_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'new',
  product_id INTEGER,
  run_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS launches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lp_id INTEGER REFERENCES landing_pages(id) ON DELETE SET NULL,
  store_name TEXT NOT NULL,
  talent_ids TEXT NOT NULL DEFAULT '[]',
  photos INTEGER NOT NULL DEFAULT 5,
  videos INTEGER NOT NULL DEFAULT 1,
  videos_created INTEGER NOT NULL DEFAULT 0,
  auto_publish INTEGER NOT NULL DEFAULT 1,
  ad_platform TEXT,
  ad_budget REAL,
  ad_campaign_id INTEGER,
  base TEXT,
  status TEXT NOT NULL DEFAULT 'generating',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_launches_m ON launches(marketer_id, id);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conv INTEGER NOT NULL DEFAULT 1,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content_json TEXT NOT NULL,
  usage_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_m ON chat_messages(marketer_id, conv, id);
CREATE TABLE IF NOT EXISTS chat_pending (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conv INTEGER NOT NULL DEFAULT 1,
  tool TEXT NOT NULL,
  args_json TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mcp_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  label TEXT,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS talent_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  consent INTEGER NOT NULL DEFAULT 0,
  consent_note TEXT,
  consent_asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ad_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lp_id INTEGER REFERENCES landing_pages(id) ON DELETE SET NULL,
  platform TEXT NOT NULL,
  campaign_ref TEXT,
  ad_name TEXT,
  spend REAL, impressions INTEGER, clicks INTEGER, purchases INTEGER,
  cpc REAL, ctr REAL, cpm REAL,
  verdict TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ad_reports_m ON ad_reports(marketer_id, created_at);
`);

const getSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
const insSetting = db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insSetting.run(k, v);

function setting(key) {
  const row = getSetting.get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value ?? ''));
}
function num(key) { return Number(setting(key)) || 0; }

// Higgsfield: المسارات والنماذج حسب الوثائق الحالية (platform.higgsfield.ai/{model})، غير إلا كانو باقين على القيم القديمة
{
  const OLD = { hf_api_base: 'https://api.higgsfield.ai', hf_submit_path: '/v1/generations', hf_status_path: '/v1/generations/{id}', hf_image_model: '', hf_video_model: '',
    hf_image_template: '{"model":"{{model}}","prompt":"{{prompt}}","input_images":["{{image_url}}","{{talent_url}}"]}',
    hf_video_template: '{"model":"{{model}}","prompt":"{{prompt}}","input_images":["{{image_url}}"]}',
    hf_swap_template: '{"model":"{{model}}","prompt":"{{prompt}}","input_images":["{{image_url}}"],"input_videos":["{{video_url}}"]}' };
  for (const [k, v] of Object.entries(OLD)) { const row = getSetting.get(k); if (!row || row.value === v) setSetting(k, DEFAULT_SETTINGS[k]); }
}

// Higgsfield 2026-12: seedream v4 edit و kling 2.1 ما بقاوش (model_not_found). نبدلو غير إلا كانو باقين على القيم القديمة
{
  const PREV = { hf_api_base: 'https://platform.higgsfield.ai', hf_image_model: 'bytedance/seedream/v4/edit', hf_video_model: 'kling-video/v2.1/pro/image-to-video',
    hf_image_template: '{"prompt":"{{prompt}}","image_urls":["{{image_url}}","{{talent_url}}"]}',
    hf_video_template: '{"prompt":"{{prompt}}","image_url":"{{image_url}}","duration":5}' };
  for (const [k, v] of Object.entries(PREV)) { const row = getSetting.get(k); if (!row || row.value === v) setSetting(k, DEFAULT_SETTINGS[k]); }
}

const q = {
  get: (sql, ...p) => db.prepare(sql).get(...p),
  all: (sql, ...p) => db.prepare(sql).all(...p),
  run: (sql, ...p) => db.prepare(sql).run(...p),
};

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
}

function audit(actor, action, detail) {
  q.run('INSERT INTO audit(actor, action, detail) VALUES (?,?,?)', String(actor), action, typeof detail === 'string' ? detail : JSON.stringify(detail));
}

addCol('ai_jobs', 'tries', 'INTEGER NOT NULL DEFAULT 0');
addCol('launches', 'engine_run_id', 'INTEGER');
addCol('launches', 'media_source', "TEXT NOT NULL DEFAULT 'ai'");
addCol('launches', 'video_type', "TEXT NOT NULL DEFAULT 'sales'");
addCol('launches', 'ad_caption', 'TEXT');
addCol('launches', 'ad_headline', 'TEXT');
addCol('orders', 'return_reason', 'TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS agency_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL DEFAULT 'meta',
  name TEXT NOT NULL,
  account_id TEXT NOT NULL,
  page_id TEXT,
  pixel_id TEXT,
  token_env TEXT NOT NULL,
  max_marketers INTEGER NOT NULL DEFAULT 20,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS agency_assignments (
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT 'meta',
  agency_id INTEGER NOT NULL REFERENCES agency_accounts(id) ON DELETE CASCADE,
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (marketer_id, platform)
);
CREATE TABLE IF NOT EXISTS niches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'meta_ad_library',
  country TEXT NOT NULL DEFAULT 'TR',
  keywords TEXT NOT NULL DEFAULT '',
  max_age_days INTEGER NOT NULL DEFAULT 7,
  min_duplicates INTEGER NOT NULL DEFAULT 3,
  pick INTEGER NOT NULL DEFAULT 5,
  per_keyword INTEGER NOT NULL DEFAULT 30,
  active INTEGER NOT NULL DEFAULT 1,
  auto_daily INTEGER NOT NULL DEFAULT 0,
  last_run TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS radar_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  niche_id INTEGER NOT NULL REFERENCES niches(id) ON DELETE CASCADE,
  ad_id TEXT NOT NULL,
  page_name TEXT,
  title TEXT,
  body TEXT,
  store_url TEXT,
  ad_url TEXT,
  started_at TEXT,
  age_days REAL,
  duplicates INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  image_urls TEXT,
  video_url TEXT,
  image_assets TEXT,
  video_asset INTEGER,
  keyword TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  product_id INTEGER,
  run_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(niche_id, ad_id)
);
CREATE TABLE IF NOT EXISTS ad_spend (
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'all',
  amount REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (marketer_id, day, platform)
);
CREATE TABLE IF NOT EXISTS big_launches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  launch_id INTEGER REFERENCES launches(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'influencer',
  go_at TEXT NOT NULL,
  expected_orders INTEGER NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'requested',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
addCol('niches', 'include_words', "TEXT NOT NULL DEFAULT ''");
addCol('niches', 'exclude_words', "TEXT NOT NULL DEFAULT ''");
addCol('niches', 'require_store', 'INTEGER NOT NULL DEFAULT 1');
addCol('radar_items', 'is_active', 'INTEGER');
addCol('radar_items', 'ended_at', 'TEXT');
const NICHE_DEFAULT = {
  name: 'بانشو وكاب ومعاطف نسائية · تركيا',
  keywords: ['panço', 'kapüşonlu panço', 'triko panço', 'kürk yakalı panço', 'şal panço', 'panço takım', 'pelerin kaban', 'kaşe kaban kadın', 'uzun kaban kadın', 'tesettür kaban'].join('\n'),
  include: 'panço, panco, poncho, pelerin, kap, kaban, kaşe, şal, triko, manto, ferace, cape',
  exclude: 'erkek, çocuk, bebek, ayakkabı, çanta, bot, çekiliş, avm, mağazamıza, toptan, kiralık, mobilya, havlu, perde',
};
if (!db.prepare('SELECT COUNT(*) c FROM niches').get().c) db.prepare('INSERT INTO niches(name, country, keywords, max_age_days, min_duplicates, per_keyword, include_words, exclude_words) VALUES (?,?,?,?,?,?,?,?)').run(NICHE_DEFAULT.name, 'TR', NICHE_DEFAULT.keywords, 4, 3, 20, NICHE_DEFAULT.include, NICHE_DEFAULT.exclude);

// ───────── التوسع: الأسواق (المغرب والخليج)، التعاونيات، الدروبشيبينغ، الوكالة ─────────
// إضافة أدوار جديدة: SQLite ما كيبدلش CHECK، فكنعاودو بناء جدول users مرة وحدة
(function rolesMigration() {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (!row || row.sql.includes("'client'")) return;
  const sql = row.sql.replace("'agent','warehouse')", "'agent','warehouse','client')").replace(/CREATE TABLE "?users"?/, 'CREATE TABLE users_new');
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    db.exec(sql);
    const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name).join(', ');
    db.exec(`INSERT INTO users_new(${cols}) SELECT ${cols} FROM users`);
    db.exec('DROP TABLE users');
    db.exec('ALTER TABLE users_new RENAME TO users');
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; } finally { db.exec('PRAGMA foreign_keys = ON'); }
})();
db.exec(`
CREATE TABLE IF NOT EXISTS markets (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  symbol TEXT NOT NULL,
  symbol_fr TEXT NOT NULL,
  fx_to_mad REAL NOT NULL DEFAULT 1,
  phone_cc TEXT NOT NULL,
  phone_re TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS biz_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'restaurant',
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  city TEXT, address TEXT, phone TEXT, whatsapp TEXT, instagram TEXT, maps_url TEXT,
  hours TEXT, about TEXT, menu TEXT, colors TEXT,
  logo TEXT, photos_json TEXT NOT NULL DEFAULT '[]',
  site_json TEXT, site_status TEXT NOT NULL DEFAULT 'draft',
  site_views INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS agency_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  service TEXT NOT NULL,
  description TEXT,
  price REAL NOT NULL DEFAULT 0,
  period TEXT NOT NULL DEFAULT 'month',
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agency_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id INTEGER REFERENCES agency_packages(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  brief TEXT,
  price REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'requested',
  paid INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS agency_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES agency_projects(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'image',
  file TEXT NOT NULL,
  original_name TEXT,
  side TEXT NOT NULL DEFAULT 'agency',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS content_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'instagram',
  caption TEXT,
  file_id INTEGER REFERENCES agency_files(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  client_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS dropship_orders (
  order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  supplier TEXT,
  supplier_order_id TEXT,
  status TEXT NOT NULL DEFAULT 'to_place',
  note TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS launch_tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lp_id INTEGER NOT NULL REFERENCES landing_pages(id) ON DELETE CASCADE,
  platforms TEXT NOT NULL DEFAULT '[]',
  budget_usd REAL NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'ready',
  started_at TEXT, decided_at TEXT, decision TEXT, note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
addCol('users', 'kind', "TEXT NOT NULL DEFAULT ''");
addCol('users', 'country', "TEXT NOT NULL DEFAULT 'MA'");
addCol('users', 'store_slug', 'TEXT');
addCol('users', 'store_name', 'TEXT');
addCol('users', 'store_bio', 'TEXT');
addCol('users', 'store_on', 'INTEGER NOT NULL DEFAULT 0');
addCol('cities', 'market', "TEXT NOT NULL DEFAULT 'MA'");
addCol('products', 'market', "TEXT NOT NULL DEFAULT 'MA'");
addCol('products', 'vertical', "TEXT NOT NULL DEFAULT 'clothing'");
addCol('products', 'fulfillment', "TEXT NOT NULL DEFAULT 'stock'");
addCol('products', 'supplier', 'TEXT');
addCol('products', 'supplier_url', 'TEXT');
addCol('products', 'supplier_sku', 'TEXT');
addCol('products', 'supplier_cost', 'REAL');
addCol('products', 'supplier_currency', 'TEXT');
addCol('orders', 'currency', "TEXT NOT NULL DEFAULT 'MAD'");
addCol('orders', 'fx', 'REAL NOT NULL DEFAULT 1');
addCol('orders', 'market', "TEXT NOT NULL DEFAULT 'MA'");
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_store ON users(store_slug)');
{
  // أسعار الصرف تقريبية: الإدارة كتبدلها من «الأسواق»
  const M = [
    ['MA', 'المغرب', 'MAD', 'درهم', 'DH', 1, '212', '^0[5-7]\\d{8}$', 1, 0],
    ['AE', 'الإمارات', 'AED', 'درهم إماراتي', 'AED', 2.75, '971', '^05\\d{8}$', 0, 1],
    ['SA', 'السعودية', 'SAR', 'ريال', 'SAR', 2.7, '966', '^05\\d{8}$', 0, 2],
    ['KW', 'الكويت', 'KWD', 'دينار كويتي', 'KWD', 32.8, '965', '^[569]\\d{7}$', 0, 3],
    ['QA', 'قطر', 'QAR', 'ريال قطري', 'QAR', 2.77, '974', '^[3567]\\d{7}$', 0, 4],
    ['OM', 'عمان', 'OMR', 'ريال عماني', 'OMR', 26.2, '968', '^[79]\\d{7}$', 0, 5],
    ['BH', 'البحرين', 'BHD', 'دينار بحريني', 'BHD', 26.8, '973', '^[36]\\d{7}$', 0, 6],
  ];
  const ins = db.prepare('INSERT OR IGNORE INTO markets(code, name, currency, symbol, symbol_fr, fx_to_mad, phone_cc, phone_re, active, sort) VALUES (?,?,?,?,?,?,?,?,?,?)');
  for (const m of M) ins.run(...m);
  const CITIES = {
    AE: ['دبي', 'أبوظبي', 'الشارقة', 'عجمان', 'رأس الخيمة', 'الفجيرة', 'أم القيوين', 'العين'],
    SA: ['الرياض', 'جدة', 'مكة', 'المدينة المنورة', 'الدمام', 'الخبر', 'الطائف', 'تبوك', 'أبها', 'بريدة'],
    KW: ['مدينة الكويت', 'حولي', 'الفروانية', 'الأحمدي', 'الجهراء', 'مبارك الكبير'],
    QA: ['الدوحة', 'الريان', 'الوكرة', 'الخور', 'أم صلال'],
    OM: ['مسقط', 'صلالة', 'صحار', 'نزوى', 'صور'],
    BH: ['المنامة', 'المحرق', 'الرفاع', 'مدينة عيسى', 'مدينة حمد'],
  };
  const ci = db.prepare('INSERT OR IGNORE INTO cities(name, delivery_fee, market) VALUES (?, 0, ?)');
  for (const [m, list] of Object.entries(CITIES)) for (const c of list) ci.run(c, m);
  if (!db.prepare('SELECT COUNT(*) c FROM agency_packages').get().c) {
    const P = [
      ['موقع إلكتروني', 'website', 'موقع بصفحة واحدة: القائمة أو الخدمات، الصور، الموقع على الخريطة، زر واتساب والحجز', 1500, 'once'],
      ['صور احترافية بالذكاء الاصطناعي', 'photos', '20 صورة للأطباق أو الغرف أو المكان، من صورك الحقيقية', 900, 'month'],
      ['فيديوهات قصيرة', 'videos', '8 فيديوهات ريلز بالمونتاج والنص', 1800, 'month'],
      ['المونتاج', 'editing', 'مونتاج فيديوهاتك: قص، نص، موسيقى، ألوان', 700, 'month'],
      ['إدارة إنستغرام', 'instagram', '12 منشوراً في الشهر بالنص، والرد على الرسائل، وتقرير شهري', 2000, 'month'],
      ['الإعلانات', 'ads', 'إطلاق وتسيير إعلانات Meta وTikTok، الميزانية الإعلانية منفصلة', 1500, 'month'],
    ];
    const pi = db.prepare('INSERT INTO agency_packages(name, service, description, price, period, sort) VALUES (?,?,?,?,?,?)');
    P.forEach((x, i) => pi.run(...x, i));
  }
  if (!db.prepare("SELECT COUNT(*) c FROM niches WHERE name LIKE '%تجميل%'").get().c) db.prepare('INSERT INTO niches(name, country, keywords, max_age_days, min_duplicates, per_keyword, include_words, exclude_words, active) VALUES (?,?,?,?,?,?,?,?,0)').run(
    'منتجات التجميل والعناية · تركيا', 'TR', ['cilt bakım serumu', 'saç bakım yağı', 'doğal sabun', 'kolajen krem', 'leke kremi', 'kirpik serumu'].join('\n'), 4, 3, 20,
    'serum, krem, yağ, bakım, sabun, maske, kolajen, cilt, saç, kirpik', 'erkek, çocuk, bebek, çekiliş, toptan, kiralık, mobilya');
}
// ───── وكيل واتساب والـ Autopilot ديال الإعلانات ─────
db.exec(`
CREATE TABLE IF NOT EXISTS wa_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  lead_id INTEGER,
  marketer_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'darija',
  stage TEXT NOT NULL DEFAULT 'confirm',
  opted_out INTEGER NOT NULL DEFAULT 0,
  needs_human INTEGER NOT NULL DEFAULT 0,
  reminded INTEGER NOT NULL DEFAULT 0,
  followed_up INTEGER NOT NULL DEFAULT 0,
  last_in_at TEXT,
  last_out_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wa_threads_phone ON wa_threads(phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_threads_order ON wa_threads(order_id);
CREATE TABLE IF NOT EXISTS wa_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL REFERENCES wa_threads(id) ON DELETE CASCADE,
  dir TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text',
  body TEXT NOT NULL,
  action TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  error TEXT,
  wa_id TEXT,
  simulated INTEGER NOT NULL DEFAULT 0,
  by_user INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wa_msg_thread ON wa_messages(thread_id, id);
CREATE TABLE IF NOT EXISTS wa_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lp_id INTEGER REFERENCES landing_pages(id) ON DELETE CASCADE,
  name TEXT, phone TEXT NOT NULL, city TEXT, variant_id INTEGER,
  consent INTEGER NOT NULL DEFAULT 0,
  recovered INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wa_leads_phone ON wa_leads(phone);
CREATE TABLE IF NOT EXISTS autopilot (
  marketer_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0,
  every_min INTEGER NOT NULL DEFAULT 60,
  auto_pause INTEGER NOT NULL DEFAULT 0,
  raise_pct REAL NOT NULL DEFAULT 20,
  max_budget REAL NOT NULL DEFAULT 0,
  max_cpa REAL NOT NULL DEFAULT 0,
  quiet_hours TEXT NOT NULL DEFAULT '',
  last_run TEXT,
  last_note TEXT
);
CREATE TABLE IF NOT EXISTS autopilot_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marketer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id INTEGER REFERENCES ad_campaigns(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  target TEXT,
  label TEXT,
  before_val TEXT,
  after_val TEXT,
  reason TEXT NOT NULL,
  data_json TEXT,
  status TEXT NOT NULL DEFAULT 'proposed',
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ap_actions ON autopilot_actions(marketer_id, status, id);
`);
addCol('users', 'wa_upsell_pct', 'REAL NOT NULL DEFAULT 0');
for (const [k, v] of Object.entries({ wa_agent_mode: 'off', wa_quiet_start: '22', wa_quiet_end: '9', wa_max_out: '6', wa_tpl_confirm: '', wa_tpl_followup: '', wa_tpl_recovery: '', wa_lead_capture: '0' })) insSetting.run(k, v);

// الاسم الجديد للمنصة: كنبدلو غير إلا كانت الإدارة باقة على الاسم القديم
{
  const up = db.prepare('UPDATE settings SET value = ? WHERE key = ? AND value = ?');
  up.run('Tajer AI BKlika', 'platform_name', 'نسيج');
  up.run('تجارتك الإلكترونية كاملة بنقرة واحدة وبالذكاء الاصطناعي', 'platform_tagline', 'منصة الأفلييت للملابس في المغرب');
}

module.exports = { db, q, tx, setting, setSetting, num, audit, DATA_DIR, DEFAULT_SETTINGS };
