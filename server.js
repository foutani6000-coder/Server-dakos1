#!/usr/bin/env node
'use strict';
/*
 ╔══════════════════════════════════════════════════════════════════════════╗
 ║  Sedhok — server.js  (خادم تطبيق Sedhok + لوحة الأدمن)                    ║
 ║  ملف واحد، بدون أي اعتماديات (Node 18+ فقط)، يعمل على Termux وأي استضافة.  ║
 ╚══════════════════════════════════════════════════════════════════════════╝

 التشغيل:   node server.js
 لوحة الأدمن (متصفح):   http://127.0.0.1:3000/admin     (admin / admin123 — غيّرها فوراً)

 متغيرات البيئة (كلها اختيارية):
   PORT=3000  HOST=0.0.0.0  DATA_DIR=./data  PUBLIC_URL=https://example.com
   ADMIN_USER=admin  ADMIN_PASS=admin123      (تُستعمل أول تشغيل فقط، ثم تُحفظ مُشفّرة)
   API_KEY=            (إن وُضع: كل طلب يجب أن يحمل توكن مستخدم أو Bearer API_KEY)
   GOOGLE_CLIENT_ID=   (اختياري: معرّفات إضافية مفصولة بفواصل؛ معرّف Sedhook Web مقبول دائماً في /auth/google)
   FACEBOOK_APP_ID=  FACEBOOK_APP_SECRET=   (اختياريان: يتحقق /auth/facebook أن الرمز صادر لتطبيقك ويسمح بربط الحساب بالبريد)
   SEED_DEMO=1         (يملأ قاعدة البيانات الفارغة بـ 10 مسلسلات تجريبية)
   COUNT_VIEWS=1       (زيادة مشاهدات المسلسل عند فتح حلقاته؛ 0 لإيقافه)
 ضبط الاستهلاك (كلها اختيارية — القيم الافتراضية مناسبة):
   HEARTBEAT_SAVE_MS=300000   أقصى تكرار لحفظ نبضة المستخدم الواحد في القاعدة (5 دقائق)
   VIEW_SAVE_MS=600000        أقصى تكرار لحفظ عدّاد المشاهدات (10 دقائق)
   NEON_BACKUP_MS=120000      النسخة الاحتياطية في Neon كل دقيقتين بدل كل حفظ (0 = مع كل حفظ كما كان)
   ONLINE_MS=360000           مدة «متصل الآن» بعد آخر نبضة (يجب أن تكون أكبر من فاصل نبضات التطبيق)
   ACTIVITY_KEEP_DAYS=14      مدة الاحتفاظ بسجلات الأحداث والتحميلات (لا علاقة لها بالمسلسلات/الحلقات/الصور)
   USER_UPLOAD_MAX_KB=1024    أقصى حجم لصورة يرفعها مستخدم عادي (الأدمن يبقى بحدّ MAX_UPLOAD_MB)
   USER_ANIM_MAX_KB=3072      أقصى حجم لصورة متحركة (GIF / WebP متحرك) للصورة الشخصية والغلاف
   USER_UPLOADS_PER_DAY=30    USER_UPLOAD_MB_PER_DAY=12   حصة الرفع اليومية لكل مستخدم
   TRUST_PROXY_HOPS=          عدد البروكسيات الموثوقة أمام الخادم (يُكتشف تلقائياً؛ 2 إن وُجد Cloudflare أمام Railway مثلاً)
   MAX_UPLOAD_MB=8     CORS_ORIGIN=*     ALLOW_REGISTER=1

 قاعدة البيانات (Neon Postgres — اختيارية لكنها لازمة على Vercel بدون Volume):
   DATABASE_URL=postgresql://USER:PASS@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require
        (من لوحة Neon: Connect ← انسخ Connection string ← الـ Pooled connection). بدون هذا المتغيّر تُحفظ البيانات في DATA_DIR/data.json.
        يُنشئ الخادم جدولَين تلقائياً (sedhok_kv و sedhok_files) ويتصل عبر Neon HTTP، فلا يحتاج أي حزمة npm.
        إن وُجد data.json محلي والقاعدة فارغة يُستورد تلقائياً أول تشغيل.

 النشر على Vercel:    vercel --prod  (يستعمل vercel.json: server.js كدالة Serverless تستقبل كل المسارات) ← Environment Variables: DATABASE_URL, ADMIN_PASS
        ملاحظات: حدّ حجم الطلب في Vercel هو 4.5MB (رفع الصور ≤ 4MB).
        على Vercel يُعاد تحميل البيانات من Neon عند تغيّر نسختها، ويُنتظر حفظ كل تعديل قبل إرسال الردّ.

 توزيع المهام بين سيرفرين (اختياري، يُفعَّل بضبط PEER_URL):
   SERVER_ROLE=light|heavy|both   (يُكتشف تلقائياً: Vercel = heavy؛ both = بلا توزيع)
   PEER_URL=https://رابط-السيرفر-الآخر
        - السيرفر الخفيف يحوّل المهام الثقيلة (رفع الصور، /search، /catalog، /genres، /home، /library/sync،
          /series/:id/episodes، وكل مسارات /admin) إلى السيرفر الثقيل، ويعالج الباقي بنفسه.
        - إن تعطّل الثقيل (انقطاع/مهلة/5xx) يُعلَّم متعطّلاً 45 ثانية ويتولى الخفيف مهامه فوراً، ثم يُجرَّب من جديد فإذا عاد رجعت إليه المهام.
        - السيرفر الثقيل يعالج كل ما يصله بنفسه (فيتولى المهام الخفيفة إن تعطّل الخفيف، لأن التطبيق يحوّلها إليه).
        - طلبات الكتابة لا تُعاد محلياً إلا عند فشل الاتصال كلياً بالسيرفر الآخر، منعاً للتنفيذ المزدوج.
        - السيرفران يشتركان في قاعدة Neon نفسها (نفس DATABASE_URL) فلا تضيع أي بيانات.

 ربط التطبيق:  API_BASE_URL في build_config.json = رابط هذا الخادم (يُقبل أيضاً مع بادئة /api).

 فهرس المسارات (من الأصغر إلى الأكبر) — التفصيل في الأقسام أدناه:
  [1]  النظام:        GET /  /health  /app-version  /config   +   /uploads/*
  [2]  الحساب:        POST /auth/{register,login,google,forgot-password,reset-password}
                      GET|POST /users/me      GET /users/:id
  [3]  الكتالوج:      GET /home  /search  /catalog/:section  /genres/:genre
                      GET /series  /series/:id  /series/:id/{episodes,related}
                      POST /series/:id/rating
  [4]  التعليقات:     GET|POST /series/:id/comments  /series/:id/episodes/:key/comments
                      POST .../comments/:cid/like
  [5]  الأخبار والإشعارات: GET /news  /news/:id  /notifications
  [6]  المكتبة:       GET /library   POST /library/{sync,lists,lists/:id/items}
  [7]  المنشورات:     GET|POST /posts   POST /posts/:id/{react,vote}   GET /posts/:id/reactions   GET|POST /posts/:id/comments
  [8]  المحادثات:     GET|POST /chats   GET|POST /chats/:id/messages   POST /series/:id/share
  [9]  المجموعات:     /groups ... (إنشاء/انضمام/أدوار/رسائل)
  [11] التواصل:       POST /auth/facebook   GET|POST /users/me/{privacy,about}   /friends/*   /users/:id/{friends,followers,following,follow,unfollow}
                      POST /posts/:id/{edit,delete}  /posts|series/.../comments/:cid/{react,edit,delete}   POST /activity/{heartbeat,events,download}  /watch/progress
  [13] الحظر:        POST /users/:id/{block,unblock}   GET /users/me/blocks   (الحظر يفكّ الصداقة/المتابعة ويخفي المنشورات والتعليقات ويمنع المراسلة)
  [12] الإبلاغ:       POST /posts/:id/report  /users/:id/report   +  GET /admin/reports[/:id]  POST /admin/reports/:id/{resolve,dismiss}  DELETE /admin/reports/:id
  [10] الأدمن:        POST /admin/login  +  /admin/* (أعمال، حلقات، رئيسية، أخبار، منشورات،
                      تعليقات، أعضاء، إشعارات، مجموعات، إعدادات، نسخ احتياطي، رفع صور)  +  GET /admin (اللوحة)
*/

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ════════════════════════════════════════════════════════════════════════
//  الإعدادات
// ════════════════════════════════════════════════════════════════════════
const ENV = process.env;
const PORT = parseInt(ENV.PORT || '3000', 10);
const HOST = ENV.HOST || '0.0.0.0';
const DATABASE_URL = ENV.DATABASE_URL || ENV.POSTGRES_URL || ENV.NEON_DATABASE_URL || '';
const PG = !!DATABASE_URL; // true = كل البيانات والصور في Neon Postgres
const SERVERLESS = !!(ENV.VERCEL || ENV.AWS_LAMBDA_FUNCTION_NAME || ENV.SERVERLESS === '1');
const DATA_DIR = path.resolve(ENV.DATA_DIR || (SERVERLESS ? path.join(require('os').tmpdir(), 'sedhok-data') : path.join(__dirname, 'data')));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'data.json');
const PUBLIC_URL = (ENV.PUBLIC_URL
  || (ENV.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + ENV.VERCEL_PROJECT_PRODUCTION_URL : '')).replace(/\/+$/, '');
const API_KEY = ENV.API_KEY || '';
// معرّف Web الذي يضعه التطبيق في serverClientId (Sedhook Web). يُقبل دائماً كجمهور (aud) لرمز Google،
// ويمكن إضافة معرّفات أخرى في GOOGLE_CLIENT_ID مفصولة بفواصل.
const GOOGLE_WEB_CLIENT_ID = '609379171015-8sp6opumbff39mbhkn18qv0905a5l4ss.apps.googleusercontent.com';
const GOOGLE_CLIENT_IDS = [...new Set([...(ENV.GOOGLE_CLIENT_ID || '').split(',').map((x) => x.trim()).filter(Boolean), GOOGLE_WEB_CLIENT_ID])];
const FB_APP_ID = ENV.FACEBOOK_APP_ID || '';
const FB_APP_SECRET = ENV.FACEBOOK_APP_SECRET || '';
const COUNT_VIEWS = ENV.COUNT_VIEWS !== '0';
const ALLOW_REGISTER = ENV.ALLOW_REGISTER !== '0';
const MAX_UPLOAD = Math.max(1, parseFloat(ENV.MAX_UPLOAD_MB || (PG ? '4' : '8'))) * 1024 * 1024; // في Neon/Vercel الحدّ العملي ~4MB
const MAX_JSON = 6 * 1024 * 1024;
const CORS_ORIGIN = ENV.CORS_ORIGIN || '*';
const TOKEN_TTL_USER = 10 * 365 * 24 * 3600 * 1000; // ~10 سنوات: لا تنتهي الجلسة إلا بتسجيل الخروج من التطبيق
const TOKEN_TTL_ADMIN = 12 * 3600 * 1000; // 12 ساعة
const NEW_EPISODE_DAYS = 14; // نافذة إشعارات «حلقة جديدة»

// ───────── ضبط الاستهلاك: تقليل الكتابات والسجلات المتراكمة ─────────
const envInt = (k, d) => { const n = parseInt(ENV[k], 10); return Number.isFinite(n) ? n : d; };
const HEARTBEAT_SAVE_MS = envInt('HEARTBEAT_SAVE_MS', 300000); // نبضة المستخدم تُحدَّث في الذاكرة كل مرة، وتُكتب في القاعدة كل 5 دقائق فقط
const VIEW_SAVE_MS = envInt('VIEW_SAVE_MS', 600000);           // عدّاد المشاهدات: نفس الأسلوب (يُحفظ مع أي حفظ آخر أو كل 10 دقائق)
const NEON_BACKUP_MS = envInt('NEON_BACKUP_MS', 120000);       // الكتابة إلى Neon الاحتياطية كل دقيقتين (الفرق يتراكم تلقائياً)
const ACTIVITY_KEEP_DAYS = envInt('ACTIVITY_KEEP_DAYS', 14);
const CHAT_KEEP = 300;       // رسائل المحادثة الخاصة المحفوظة (كانت 2000)
const GROUP_KEEP = 500;      // رسائل المجموعة المحفوظة (كانت 3000)
const EVENTS_KEEP = 1000;    // أحداث النشاط في الذاكرة (كانت 5000)
const DOWNLOADS_KEEP = 3000; // سجل التحميلات في الذاكرة (كانت 20000)
const USER_UPLOAD_MAX = Math.max(50, envInt('USER_UPLOAD_MAX_KB', 1024)) * 1024; // صور المستخدمين ≤ 1MB
const USER_ANIM_MAX = Math.max(USER_UPLOAD_MAX, envInt('USER_ANIM_MAX_KB', 3072) * 1024); // الصور المتحركة (GIF / WebP متحرك) ≤ 3MB — الصورة الشخصية والغلاف
const USER_UPLOADS_PER_DAY = envInt('USER_UPLOADS_PER_DAY', 30);
const USER_UPLOAD_BYTES_PER_DAY = Math.max(1, parseFloat(ENV.USER_UPLOAD_MB_PER_DAY || '12')) * 1048576;
const TRUST_PROXY_HOPS = ENV.TRUST_PROXY_HOPS !== undefined && ENV.TRUST_PROXY_HOPS !== '' ? Math.max(0, envInt('TRUST_PROXY_HOPS', 0)) : null;

// ───────── توزيع المهام بين سيرفرين (خفيف + ثقيل) ─────────
const SERVER_ROLE = (() => {
  const r = String(ENV.SERVER_ROLE || '').toLowerCase();
  if (['light', 'heavy', 'both'].includes(r)) return r;
  if (ENV.VERCEL) return 'heavy';
  return 'both';
})();
const PEER_URL = (ENV.PEER_URL || '').trim().replace(/\/+$/, '');
const PEER_COOLDOWN = parseInt(ENV.PEER_COOLDOWN_MS || '45000', 10);   // مدة اعتبار السيرفر الآخر متعطّلاً قبل تجربته من جديد
const PEER_TIMEOUT = 25 * 1000;
const HEAVY_PREFIXES = ['/admin', '/search', '/catalog', '/genres', '/library/sync', '/home'];

if (!PG) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ════════════════════════════════════════════════════════════════════════
//  أدوات عامة
// ════════════════════════════════════════════════════════════════════════
const now = () => Date.now();
const uid = (p) => p + '_' + now().toString(36) + crypto.randomBytes(4).toString('hex');
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const str = (v, max = 5000) => (v == null ? '' : String(v)).trim().slice(0, max);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const toInt = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const toNum = (v, d = 0) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : d; };
const bool = (v, d = false) => (v === undefined || v === null || v === '' ? d : v === true || v === 'true' || v === '1' || v === 1 || v === 'on');
const uniq = (a) => [...new Set(a)];
const qHeight = (q) => toInt(String(q).replace(/[^0-9]/g, ''), 0);
const pad2 = (n) => String(n).padStart(2, '0');
const dateLabel = (t) => { const d = new Date(t); return d.getFullYear() + '/' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()); };

/** قائمة نصوص من مصفوفة أو نص مفصول بفاصلة/سطر (يقبل ، أيضاً) */
function strList(v) {
  if (Array.isArray(v)) return uniq(v.map((e) => (isObj(e) ? str(e.name || e.title || '') : str(e))).filter(Boolean));
  if (typeof v === 'string') return uniq(v.split(/[,،\n]/).map((e) => e.trim()).filter(Boolean));
  return [];
}

/** قائمة سيرفرات التطبيق الاحتياطية (vercel ...): https فقط، بلا تكرار، حتى 10 */
function cleanServers(v) {
  if (!Array.isArray(v)) return null;
  const seen = new Set(); const out = [];
  for (const s of v) {
    if (!isObj(s)) continue;
    const url = str(s.url, 300).replace(/\/+$/, '');
    if (!/^https:\/\/[^\s\/]+(\/[^\s]*)?$/i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, label: str(s.label, 40), on: s.on !== false });
  }
  return out.slice(0, 10);
}

/** وقت نسبي بالعربية كما يعرضه التطبيق (النص يُعرض كما هو) */
function rel(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((now() - ts) / 1000));
  if (s < 45) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 2) return 'قبل دقيقة';
  if (m < 3) return 'قبل دقيقتين';
  if (m < 11) return 'قبل ' + m + ' دقائق';
  if (m < 60) return 'قبل ' + m + ' دقيقة';
  const h = Math.floor(m / 60);
  if (h < 2) return 'قبل ساعة';
  if (h < 3) return 'قبل ساعتين';
  if (h < 11) return 'قبل ' + h + ' ساعات';
  if (h < 24) return 'قبل ' + h + ' ساعة';
  const d = Math.floor(h / 24);
  if (d < 2) return 'أمس';
  if (d < 3) return 'قبل يومين';
  if (d < 11) return 'قبل ' + d + ' أيام';
  return dateLabel(ts);
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (m) => new HttpError(400, m || 'طلب غير صالح');
const unauthorized = (m) => new HttpError(401, m || 'يلزم تسجيل الدخول');
const forbidden = (m) => new HttpError(403, m || 'غير مسموح');
const notFound = (m) => new HttpError(404, m || 'غير موجود');
const conflict = (m) => new HttpError(409, m || 'تعارض');

// ════════════════════════════════════════════════════════════════════════
//  التشفير والتوكنات
// ════════════════════════════════════════════════════════════════════════
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return salt + ':' + h;
}
function checkPassword(pw, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, h] = stored.split(':');
  const x = crypto.scryptSync(String(pw), salt, 32);
  const y = Buffer.from(h, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const b64u = (b) => Buffer.from(b).toString('base64url');
function signToken(payload, ttl) {
  const body = b64u(JSON.stringify({ ...payload, exp: now() + ttl }));
  const sig = crypto.createHmac('sha256', db.secret).update(body).digest('base64url');
  return body + '.' + sig;
}
function verifyToken(tok) {
  if (!tok || typeof tok !== 'string' || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const exp = crypto.createHmac('sha256', db.secret).update(body).digest('base64url');
  const a = Buffer.from(sig || ''); const b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp > now() ? p : null;
  } catch { return null; }
}

// ════════════════════════════════════════════════════════════════════════
//  قاعدة البيانات (ملف JSON بحفظ ذري)
// ════════════════════════════════════════════════════════════════════════
const DEFAULT_TYPES = ['مسلسل عربي', 'مسلسل تركي', 'مسلسل أجنبي', 'مسلسل كوري'];
const DEFAULT_GENRES = ['دراما', 'إثارة', 'تاريخي', 'رومانسي', 'انتقام', 'غموض', 'جريمة', 'خيال علمي', 'أكشن', 'كوميديا', 'عائلي', 'فانتازيا', 'رعب', 'مغامرات'];
const DEFAULT_COUNTRIES = ['السعودية', 'مصر', 'لبنان', 'سوريا', 'الكويت', 'الإمارات', 'تركيا', 'الولايات المتحدة', 'المملكة المتحدة', 'كوريا الجنوبية', 'اليابان', 'فرنسا'];
const QUALITY_OPTIONS = ['144p', '320p', '720p', '1080p'];
const STATUS_OPTIONS = ['مستمر', 'مكتمل', 'متوقف', 'سيعرض قريباً'];
const HOME_SECTIONS = {
  hero: 'الهيرو (الأعمال المميّزة)', moods: 'شرائح التصنيفات', continue: 'أكمل المشاهدة', top10: 'أفضل 10',
  types: 'صفوف الأنواع', discover: 'بانر الاكتشاف', suggestions: 'اقتراحات لك', latest: 'أحدث الحلقات', genres: 'صفوف التصنيفات',
};
const BADGES = ['none', 'purple', 'blue', 'yellow'];
const REACTIONS = ['like', 'love', 'laugh', 'wow', 'sad'];

function emptyDb() {
  return {
    v: 1,
    secret: crypto.randomBytes(32).toString('hex'),
    admin: { user: ENV.ADMIN_USER || 'admin', pass: hashPassword(ENV.ADMIN_PASS || 'admin123'), default_pass: !ENV.ADMIN_PASS },
    settings: {
      types: DEFAULT_TYPES.slice(), genres: DEFAULT_GENRES.slice(), countries: DEFAULT_COUNTRIES.slice(),
      adblock: true, announcement: { on: false, text: '' }, sections: {}, featured: [], hidden: [], servers: [], social: { facebook: '', telegram: '' }, share: { image: '', link: '', text: '' },
    },
    series: [], episodes: {}, news: [], posts: [], comments: [], users: [], ratings: {}, libraries: {},
    broadcasts: [], chats: [], groups: [], resets: {},
    friendships: [], friend_requests: [], follows: [], watch: {}, activity: { seen: {}, events: [], downloads: [] },
    reports: [], community_lists: [],
  };
}

let db = emptyDb();
let saveTimer = null;
let dirty = false;

// ───────── Neon Postgres عبر HTTP (بدون أي اعتماديات) ─────────
let PG_HTTP = '';
if (PG) {
  try { PG_HTTP = ENV.NEON_HTTP_URL || ('https://' + new URL(DATABASE_URL).hostname + '/sql'); } catch { console.error('⚠ DATABASE_URL غير صالح'); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pgQuery(query, params = []) {
  // خطاف اختبار فقط: دالة Neon وهمية تُحقن في globalThis قبل require.
  if (typeof globalThis !== 'undefined' && globalThis.__DUAL_TEST_PG) return globalThis.__DUAL_TEST_PG(query, params);
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(PG_HTTP, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': DATABASE_URL },
        body: JSON.stringify({ query, params }),
        signal: AbortSignal.timeout(25000),
      });
      const txt = await r.text(); let j = null;
      try { j = JSON.parse(txt); } catch { /* ignore */ }
      if (!r.ok) { const e = new Error('Neon ' + r.status + ': ' + ((j && j.message) || txt.slice(0, 200))); e.status = r.status; throw e; }
      return j || { rows: [] };
    } catch (e) {
      lastErr = e;
      if (e.status && e.status < 500 && e.status !== 429) break; // خطأ دائم (SQL/صلاحيات): لا إعادة
      await sleep(500 * (i + 1)); // Neon قد يكون «نائماً»: ننتظر ونعيد
    }
  }
  throw lastErr;
}
let pgReady = null;
function pgInit() {
  if (!pgReady) {
    pgReady = (async () => {
      await pgQuery('create table if not exists sedhok_kv (k text primary key, v text not null, ver bigint not null default 1, updated_at timestamptz not null default now())');
      await pgQuery('create table if not exists sedhok_files (name text primary key, mime text, data text not null, created_at timestamptz not null default now())');
    })().catch((e) => { pgReady = null; throw e; });
  }
  return pgReady;
}
let pgVer = 0; // نسخة صف البيانات التي حمّلناها/حفظناها آخر مرة

/** عمليات في الخلفية (رفع/حذف صور في Neon) — على Vercel يُنتظر اكتمالها قبل إرسال الردّ */
const pending = new Set();
function track(p) {
  const q = p.catch((e) => console.error('⚠ عملية قاعدة بيانات فشلت:', e.message));
  pending.add(q); q.finally(() => pending.delete(q));
  return q;
}

// ───────── ملفات الصور: قرص محلي أو Neon ─────────
const fileCache = new Map();
function cacheFile(name, buf) { fileCache.set(name, buf); if (fileCache.size > 60) fileCache.delete(fileCache.keys().next().value); }
function filePut(name, buf, mime) {
  if (!PG && !MONGO_ON) { fs.writeFileSync(path.join(UPLOAD_DIR, name), buf); return; }
  cacheFile(name, buf);
  if (PG) track(pgInit().then(() => pgQuery('insert into sedhok_files (name, mime, data) values ($1, $2, $3) on conflict (name) do update set data = excluded.data, mime = excluded.mime', [name, mime || '', buf.toString('base64')])));
  if (MONGO_ON) track(mongoFileUpsert(name, buf, mime)); // الأغلفة: Mongo أساسية
  if (dualMode === 'neon') track(neonJournalAppend([{ collection: 'files', entity_id: name, op: 'upsert', at: now() }])); // للدمج العائد
}
async function fileGet(name) {
  if (!PG && !MONGO_ON) { const fp = path.join(UPLOAD_DIR, name); return fp.startsWith(UPLOAD_DIR) && fs.existsSync(fp) ? fs.readFileSync(fp) : null; }
  if (fileCache.has(name)) return fileCache.get(name);
  if (MONGO_ON) { const buf = await mongoFileGet(name); if (buf) { cacheFile(name, buf); return buf; } }
  if (PG) {
    try {
      await pgInit();
      const r = await pgQuery('select data from sedhok_files where name = $1', [name]);
      const row = r.rows && r.rows[0];
      if (row) { const buf = Buffer.from(row.data, 'base64'); cacheFile(name, buf); return buf; }
    } catch (e) { /* Neon فشلت — لا نسخة */ }
  }
  return null;
}
function fileDel(name) {
  if (!PG && !MONGO_ON) { try { fs.unlinkSync(path.join(UPLOAD_DIR, name)); } catch { /* ignore */ } return; }
  fileCache.delete(name);
  if (PG) track(pgInit().then(() => pgQuery('delete from sedhok_files where name = $1', [name])));
  if (MONGO_ON) track(mongoFileDel(name));
  if (dualMode === 'neon') track(neonJournalAppend([{ collection: 'files', entity_id: name, op: 'delete', at: now() }]));
}
async function fileNames() {
  if (!PG) { try { return fs.readdirSync(UPLOAD_DIR); } catch { return []; } }
  await pgInit();
  const r = await pgQuery('select name from sedhok_files');
  return (r.rows || []).map((x) => x.name);
}

// ───────── تحميل وحفظ البيانات ─────────
function normalizeDb(fresh) {
  db.settings = Object.assign(emptyDb().settings, db.settings || {});
  for (const k of ['series', 'news', 'posts', 'comments', 'users', 'broadcasts', 'chats', 'groups', 'friendships', 'friend_requests', 'follows', 'reports']) if (!Array.isArray(db[k])) db[k] = [];
  for (const k of ['episodes', 'ratings', 'libraries', 'resets', 'watch']) if (!isObj(db[k])) db[k] = {};
  if (!isObj(db.activity)) db.activity = {};
  if (!isObj(db.activity.seen)) db.activity.seen = {};
  if (!Array.isArray(db.activity.events)) db.activity.events = [];
  if (!Array.isArray(db.activity.downloads)) db.activity.downloads = [];
  if (!db.secret) db.secret = crypto.randomBytes(32).toString('hex');
  if (fresh && ENV.SEED_DEMO === '1') seedDemo();
  ensureTeamUser();
}
async function readDbRow() {
  await pgInit();
  const r = await pgQuery('select v, ver from sedhok_kv where k = $1', ['db']);
  const row = r.rows && r.rows[0];
  return row ? { j: JSON.parse(row.v), ver: Number(row.ver) } : null;
}
async function loadDb() {
  let fresh = true;
  let lastErr = null;
  // 1) Mongo أساسية (تحميل كامل مرة واحدة عند الإقلاع البارد فقط).
  if (MONGO_ON) {
    try { if (await mongoLoadDoc()) { fresh = false; console.log('  البيانات: MongoDB Atlas (أساسية)'); } }
    catch (e) { lastErr = e; console.error('⚠ تعذّر التحميل من Mongo:', String(e.message).slice(0, 200)); }
  }
  // 2) Neon المُقسَّمة احتياطية (إن لم تُحمَّل Mongo).
  if (fresh && NEON_ON) {
    try { if (await neonLoadDoc()) fresh = false; }
    catch (e) { lastErr = e; console.error('⚠ تعذّر التحميل من Neon المُقسَّمة:', String(e.message).slice(0, 200)); }
  }
  // خطأ اتصال في قاعدة مضبوطة يوقف التشغيل عمداً: لا نبدأ بقاعدة فارغة
  // أو بملف محلي قديم فنكتب فوق بيانات حقيقية.
  if (fresh && lastErr && (MONGO_ON || NEON_ON)) throw new Error('تعذّر الاتصال بقاعدتي البيانات: ' + lastErr.message);
  // 3) بلا قواعد (وضع ملف محلي) أو أول إنشاء: استيراد data.json إن وُجد.
  if (fresh) {
    try {
      const j = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (isObj(j)) { db = Object.assign(emptyDb(), j); fresh = false; console.log('  استيراد data.json المحلي'); }
    } catch (e) {
      if (e.code !== 'ENOENT') {
        try { fs.copyFileSync(DB_FILE, DB_FILE + '.corrupt-' + now()); } catch { /* ignore */ }
        console.error('⚠ تعذّرت قراءة data.json — حُفظت نسخة تالفة وسيبدأ الخادم بقاعدة جديدة:', e.message);
      }
    }
  }
  normalizeDb(fresh);
  if (fresh) await saveNow(); // أول إنشاء فقط: يبذر الوثيقة إلى Mongo + Neon
}
let saving = null;
function saveNow() {
  dirty = false;
  clearTimeout(saveTimer);
  if (!PG && !MONGO_ON) {
    const tmp = DB_FILE + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DB_FILE);
    } catch (e) { console.error('⚠ فشل حفظ البيانات:', e.message); }
    return Promise.resolve();
  }
  const run = async () => {
    // وضع Neon (احتياطي — Mongo متوقفة): كتابة Neon المُقسَّمة + سجل دمج.
    if (dualMode === 'neon') {
      const ok = await neonSaveDiff();
      if (!ok) dirty = true;
      return;
    }
    // الوضع الطبيعي (Mongo أساسية): فرق الكيانات فقط → Mongo، ثم كتابة
    // مزدوجة إلى Neon المُقسَّمة. لا مستند كامل في أي خطوة.
    try {
      const ok = await mongoSaveDiff();
      if (!ok) throw new Error('حفظ Mongo جزئي أو فاشل');
      await maybeNeonBackup(true); // حفظ صريح: نسخ فوري قسري إلى Neon (لا تأجيل) ليبقى ضمان الكتابة المزدوجة — التأجيل للحفظ الروتيني فقط
    } catch (e) {
      dirty = true;
      console.error('⚠ فشل حفظ البيانات في Mongo:', e.message);
      if (NEON_ON) {
        try { if (await neonFailoverSave()) { dirty = false; return; } }
        catch (fe) { console.error('⚠ فشل التبديل إلى Neon:', String(fe.message).slice(0, 200)); }
      }
      if (!SERVERLESS) { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 5000); }
    }
  };
  saving = (saving || Promise.resolve()).then(run);
  return saving;
}
function save() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}
async function flushAll() {
  if (dirty) await saveNow(); else if (saving) await saving;
  await Promise.allSettled([...pending]);
}
if (!SERVERLESS) {
  process.on('exit', () => { if (!PG && dirty) saveNow(); });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { try { await flushAll(); await flushNeonBackup(); } catch { /* ignore */ } process.exit(0); });
}
/** Vercel: كل طلب قد يصل لنسخة مختلفة من الدالة؛ نعيد تحميل البيانات إن تغيّرت نسختها في Neon */
let lastSync = 0;
async function syncIfStale(force) {
  if (!SERVERLESS || dirty) return;
  if (!force && now() - lastSync < 3000) return;
  lastSync = now();
  // الوضع الطبيعي: استطلاع رخيص لساعة Mongo (مستند meta الصغير)؛ وإن
  // تقدّمت، جلب الكيانات المتغيرة فقط — لا قراءة كاملة أبداً.
  if (dualMode === 'mongo' && MONGO_ON) {
    try {
      const meta = await mongoGetMeta();
      const clock = meta ? Number(meta.mongo_clock || 0) : 0;
      if (clock && clock !== lastMongoClockSeen) {
        // لا تقدّم العدّاد إلا عند نجاح التطبيق؛ عند فشل الاستطلاع
        // (mongoApplyChangesSince يعيد false) يبقى العدّاد القديم ليُعاد
        // الاستطلاع من النقطة نفسها في الطلب التالي — وإلا فُوّتت تلك
        // التغييرات نهائياً (انقسام نسخ).
        const ok = await mongoApplyChangesSince(lastMongoClockSeen);
        if (ok) lastMongoClockSeen = clock;
      }
    } catch (e) {
      if (NEON_ON) { try { await neonEnterIdleFailover(); } catch (fe) { console.error('⚠ فشل التبديل إلى Neon:', String(fe.message).slice(0, 200)); } }
    }
    return;
  }
  // وضع Neon: عادت Mongo؟ جرّب الدمج العائد؛ وإلا استطلع تغييرات Neon.
  if (dualMode === 'neon' && NEON_ON) {
    if (MONGO_ON) {
      try {
        const meta = await mongoGetMeta();
        if (meta) { await tryMergeBack(); return; }
      } catch { /* ما زالت متوقفة */ }
    }
    try {
      const maxVer = await neonGetMaxVer();
      if (maxVer > neonVerSeq) await neonApplyChangesSince(neonVerSeq);
    } catch { /* ignore */ }
    return;
  }
}

// ════════════════════════════════════════════════════════════════════════
//  قاعدة البيانات المزدوجة — v2: MongoDB Atlas M0 (أساسية) + Neon (احتياطية)
//  التصميم الكامل: DUAL_DB_DESIGN.md
//  ────────────────────────────────────────────────────────────────────
//  • Mongo أساسية (بلا حوسبة محدودة)؛ Neon احتياطية بسجلات مستقلة
//    (sedhok_records) — لا مستند كامل في أي مكان.
//  • الكتابة: فرق الكيانات فقط عند كل saveNow → Mongo أولاً ثم Neon.
//  • عند فشل Mongo: الكتابة إلى Neon + سجل دمج عائد (merge_queue في Neon).
//  • عند عودة Mongo: دمج عائد حسب المعرّف (اتحاد)؛ وإن تقدّم mongo_clock
//    أثناء التوقف يُدمج اتحادياً تلقائياً (تُملأ الحقول الغائبة فقط، ولا
//    يُكتب فوق بيانات أحدث ولا يُمسح شيء أبداً).
//  • الحذف تومبستون {_deleted:true} لا حذف فعلي — ليظهر في استطلاع
//    «المتغير منذ» فتلتقطه النسخ الأخرى.
//  • بلا MONGODB_URI (أو بلا حزمة mongodb): الوضع neon فقط (سلوك Neon
//    القديم مع التقسيم)؛ وبلا PG: وضع mongo فقط.
//  • حارس مهم: وثيقة ذاكرة فارغة لا تمحو أي نسخة أبداً (dualIsDocEmpty).
// ════════════════════════════════════════════════════════════════════════
const MONGODB_URI = (ENV.MONGODB_URI || '').trim();
const MONGO_DB_NAME = (ENV.MONGO_DB_NAME || 'sedhok').trim() || 'sedhok';
const MONGO_CONNECT_TIMEOUT = parseInt(ENV.MONGO_CONNECT_TIMEOUT_MS || '5000', 10);
let MongoClient = null;
try { MongoClient = require('mongodb').MongoClient; } catch { /* حزمة mongodb غير مثبّتة: وضع neon فقط */ }
// خطاف اختبار فقط: عميل وهمي يُحقن في globalThis قبل require — يجعل
// MONGO_ON صحيحاً في الاختبارات بلا حزمة mongodb مثبّتة.
if (typeof globalThis !== 'undefined' && globalThis.__DUAL_TEST_MONGO) MongoClient = { __test: true };
// Mongo أساسية: تعمل إن وُجد المحرك + MONGODB_URI. Neon احتياطية: تعمل إن وُجد PG.
const MONGO_ON = !!MONGODB_URI && !!MongoClient;
const NEON_ON = !!PG;
const DUAL_ENABLED = MONGO_ON && NEON_ON; // كتابة مزدوجة ممكنة فقط بوجود الاثنين

// حالة الوضع المزدوج (في الذاكرة فقط — كل نسخة Vercel لها حالتها)
let dualMode = MONGO_ON ? 'mongo' : 'neon'; // 'mongo' (أساسية) | 'neon' (احتياطية)
let mongoVerAtFailover = 0;    // mongo_clock لحظة التوقف (لكشف كتابة أثناء التوقف)
let dualClock = 0;             // ساعة Mongo الأحادية (ذرّية عبر findOneAndUpdate)
let lastMergeStatus = 'clean'; // 'clean' | 'failover' | 'merged' ('needs_review' قيمة قديمة لم يعد الكود يضبطها — الدمج الاتحادي يحلّ محل التعليق)
let mongoDownUntil = 0;        // حتى متى نعتبر Mongo متعطلة (بعد فشل)
let mongoSnapshot = null;      // آخر نسخة من db زُامنت إلى Mongo
let neonSnapshot = null;       // آخر نسخة من db زُامنت إلى Neon المُقسَّمة
let mongoMerging = false;      // قفل ضد دمجين عائدين متزامنين
let mongoSyncLogAt = 0;        // آخر تحذير فشل مزامنة (لمنع إغراق السجل)
let mongoIndexesDone = false;
let mongoClientP = null;
let neonVerSeq = 0;            // آخر ver رأيناه في Neon (لاستطلاع المتغير)
let lastMongoClockSeen = 0;    // آخر mongo_clock رأيناه (لاستطلاع المتغير)

// عدّادا تقدير البايتات اليومية (لميزانية 1–5MB — Atlas هو المرجع النهائي)
let mongoBytesToday = 0;
let mongoBytesDay = new Date().toISOString().slice(0, 10);
let neonBytesToday = 0;
let neonBytesDay = mongoBytesDay;
function mongoBytesAdd(n) { const d = new Date().toISOString().slice(0, 10); if (d !== mongoBytesDay) { mongoBytesDay = d; mongoBytesToday = 0; } mongoBytesToday += n; }
function neonBytesAdd(n) { const d = new Date().toISOString().slice(0, 10); if (d !== neonBytesDay) { neonBytesDay = d; neonBytesToday = 0; } neonBytesToday += n; }

function dualLogWarn(m) { if (now() - mongoSyncLogAt > 60000) { mongoSyncLogAt = now(); console.error(m); } }
function dualIsDocEmpty(d) { return (!d || ((d.series || []).length === 0 && (d.users || []).length === 0)); }

// ───────── مخزن Mongo (غلاف رفيع فوق تعريف mongodb الرسمي) ─────────
async function mongoDb() {
  // خطاف اختبار فقط: عميل وهمي يُحقن في globalThis قبل require.
  if (typeof globalThis !== 'undefined' && globalThis.__DUAL_TEST_MONGO) {
    const c = globalThis.__DUAL_TEST_MONGO;
    return typeof c.db === 'function' ? c.db(MONGO_DB_NAME) : c;
  }
  if (!MONGO_ON) return null;
  if (now() < mongoDownUntil) return null;
  try {
    if (!mongoClientP) {
      // إصلاح بطء الإقلاع البارد: مجمّع 10 اتصالات بدل 5 — كل اتصال ينفّذ عملية واحدة في آن واحد،
      // فمع 5 كانت الـ22 قراءة تتسلسل على نحو 5 جولات بدل 3 (الاتصالات تُفتح عند الحاجة فقط).
      mongoClientP = new MongoClient(MONGODB_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: MONGO_CONNECT_TIMEOUT }).connect()
        .catch((e) => { mongoClientP = null; throw e; });
    }
    return (await mongoClientP).db(MONGO_DB_NAME);
  } catch (e) {
    mongoDownUntil = now() + 30000;
    dualLogWarn('⚠ Mongo غير متاحة: ' + String((e && e.message) || e).slice(0, 200));
    return null;
  }
}
async function mongoColl(name) { const d = await mongoDb(); return d ? d.collection(name) : null; }
function mongoDown(e) { mongoDownUntil = now() + 30000; dualLogWarn('⚠ خطأ Mongo: ' + String((e && e.message) || e).slice(0, 200)); }

// كتابة مشروطة بـ _sync_ver: نسخة قديمة لا تكتب فوق نسخة أحدث أبداً.
// (upsert مع فلتر الإصدار قد يرمي E11000 عند وجود نسخة أحدث — يُعامل كتخطٍّ لا كخطأ.)
async function mongoUpsert(collName, id, doc, syncVer) {
  const c = await mongoColl(collName); if (!c) return false;
  try {
    const body = { ...doc, _id: id, _sync_ver: syncVer };
    const r = await c.updateOne(
      { _id: id, $or: [{ _sync_ver: { $exists: false } }, { _sync_ver: { $lte: syncVer } }] },
      { $set: body }, { upsert: true });
    return (r.modifiedCount + r.upsertedCount) > 0 || r.matchedCount > 0;
  } catch (e) {
    if (e && (e.code === 11000 || /duplicate key/i.test(String(e.message || '')))) return false; // نسخة أحدث موجودة — تخطٍّ صحيح
    mongoDown(e); return false;
  }
}
async function mongoRemove(collName, id, syncVer) {
  const c = await mongoColl(collName); if (!c) return false;
  try {
    // تومبستون بدل الحذف الفعلي: ليظهر الحذف في استطلاع «المتغير منذ»
    // (mongoFindChanged) فتلتقطه النسخ الأخرى؛ وتتجاهله قراءات التحميل.
    const r = await c.updateOne(
      { _id: id, $or: [{ _sync_ver: { $exists: false } }, { _sync_ver: { $lte: syncVer } }] },
      { $set: { _id: id, _deleted: true, _sync_ver: syncVer } }, { upsert: true });
    return (r.modifiedCount + r.upsertedCount) > 0 || r.matchedCount > 0;
  } catch (e) {
    if (e && (e.code === 11000 || /duplicate key/i.test(String(e.message || '')))) return false;
    mongoDown(e); return false;
  }
}
// الكيانات المتغيرة منذ ساعة (بما فيها التومبستون) — الاستطلاع الرخيص.
// ملاحظة: مجموعة 'files' (الأغلفة، base64) مستثناة عمداً — الأغلفة تُقرأ
// عند الطلب فقط عبر mongoFileGet وتُحفظ في fileCache، ولا تعيش في وثيقة
// الذاكرة أبداً (dualUpsertIntoDoc يتجاهلها)، فسحبها هنا نقل مهدور.
// الحدّ شمولي ($gte) لا حصري ($gt) — عمداً: ساعة meta تُرفع ذرّياً
// (mongoNextClock) قبل كتابة البيانات، فنسخة تستطلع بين الرفع والكتابة
// ترى الساعة الجديدة ولا تجد البيانات بعد؛ ولو تقدّم عدّادها حينها
// (مع $gt) لما عادت لتلك البيانات أبداً لأنها تحمل الساعة نفسها.
// مع $gte يعيد الاستطلاع التالي جلب الكيانات ذات الساعة الحدّية نفسها،
// وإعادة تطبيقها آمنة (dualUpsertIntoDoc يدمج بالمعرّف، والأحداث تُمنع
// من التكرار بمفتاح تجزئة المحتوى).
async function mongoFindChanged(sinceClock) {
  const d = await mongoDb(); if (!d) return null;
  const names = ['meta', 'settings', 'series', 'episodes', 'users', 'libraries', 'ratings', 'watch', 'resets', 'news', 'posts', 'comments', 'broadcasts', 'chats', 'groups', 'reports', 'friendships', 'friend_requests', 'follows', 'activity_seen', 'activity_events', 'activity_downloads'];
  const out = [];
  // إصلاح بطء الإقلاع البارد: قراءة المجموعات بالتوازي (Promise.all) بدل التتابع
  // (for + await) — المجموعات مستقلة؛ الترتيب محفوظ لأن Promise.all يعيد النتائج بترتيب names.
  try {
    const results = await Promise.all(names.map((n) => d.collection(n).find({ _sync_ver: { $gte: sinceClock } }).toArray()));
    results.forEach((docs, i) => { for (const doc of docs) out.push({ coll: names[i], doc }); });
    return out;
  } catch (e) { mongoDown(e); return null; }
}
async function mongoFindAll(collName) {
  const c = await mongoColl(collName); if (!c) return null;
  try { return await c.find({}).toArray(); } catch (e) { mongoDown(e); return null; }
}
async function mongoFindOne(collName, id) {
  const c = await mongoColl(collName); if (!c) return null;
  try { return await c.findOne({ _id: id }); } catch (e) { mongoDown(e); return null; }
}
async function mongoCount(collName) {
  const c = await mongoColl(collName); if (!c) return null;
  try { return await c.countDocuments({}); } catch (e) { mongoDown(e); return null; }
}
async function mongoGetMeta() { return mongoFindOne('meta', 'meta'); }
async function mongoSetMeta(patch) {
  const c = await mongoColl('meta'); if (!c) return false;
  try { await c.updateOne({ _id: 'meta' }, { $set: patch }, { upsert: true }); return true; }
  catch (e) { mongoDown(e); return false; }
}
async function mongoEnsureIndexes() {
  if (mongoIndexesDone || !MONGO_ON) return;
  const d = await mongoDb(); if (!d) return;
  const specs = [
    ['episodes', { series_id: 1, season: 1, number: 1 }, { unique: true }],
    ['episodes', { series_id: 1, added_at: -1 }, {}],
    ['users', { email: 1 }, { unique: true, sparse: true }],
    ['users', { google_sub: 1 }, { unique: true, sparse: true }],
    ['ratings', { series_id: 1, user_id: 1 }, { unique: true }],
    ['watch', { user_id: 1, updated_at: -1 }, {}],
    ['resets', { exp: 1 }, { expireAfterSeconds: 0 }],
    ['comments', { scope: 1, ref: 1, ep: 1, at: -1 }, {}],
    ['posts', { author_id: 1, at: -1 }, {}],
    ['chats', { members: 1 }, {}],
    ['groups', { code: 1 }, { unique: true, sparse: true }],
    ['broadcasts', { at: -1 }, {}],
    ['news', { at: -1 }, {}],
    ['activity_events', { user_id: 1, at: -1 }, {}],
    ['activity_downloads', { user_id: 1, at: -1 }, {}],
  ];
  // إصلاح بطء الإقلاع البارد: إنشاء الفهارس كلها بالتوازي (Promise.all) بدل واحد تلو الآخر —
  // الفهارس مستقلة عن بعضها، فتتحول 15 رحلة شبكة متتالية إلى رحلة واحدة تقريباً.
  try { await Promise.all(specs.map(([coll, spec, opts]) => d.collection(coll).createIndex(spec, opts))); mongoIndexesDone = true; }
  catch (e) { dualLogWarn('⚠ فشل إنشاء فهارس Mongo (تُعاد لاحقاً): ' + String(e.message).slice(0, 150)); }
}
// قراءة كل المجموعات (للمصالحة والتحميل من Mongo) — كائن {collection: [docs]}
// ملاحظة: مجموعة 'files' (أغلفة المسلسلات، base64، عدة ميغا) مستثناة عمداً —
// mongoDocsToDoc لا يضعها في وثيقة الذاكرة أبداً (تُقرأ عند الطلب فقط عبر
// mongoFileGet + fileCache)، فقراءتها عند كل إقلاع بارد كانت تنقل ميغات
// ثم تُرمى. استثناؤها يقلّص كل تحميل كامل إلى بيانات الوثيقة فقط (~1MB).
async function mongoReadAll() {
  const d = await mongoDb(); if (!d) return null;
  const names = ['meta', 'settings', 'series', 'episodes', 'users', 'libraries', 'ratings', 'watch', 'resets', 'news', 'posts', 'comments', 'broadcasts', 'chats', 'groups', 'reports', 'friendships', 'friend_requests', 'follows', 'activity_seen', 'activity_events', 'activity_downloads'];
  const out = {};
  // إصلاح بطء الإقلاع البارد: قراءة الـ22 مجموعة بالتوازي في Promise.all واحد ثم توزيعها
  // على أسمائها بنفس ترتيب names؛ عند فشل أي قراءة يُسجَّل الخطأ وتُعاد null كما كان.
  try { const res = await Promise.all(names.map((n) => d.collection(n).find({}).toArray())); names.forEach((n, i) => { out[n] = res[i]; }); return out; }
  catch (e) { mongoDown(e); return null; }
}

// ───────── دوال نقية (بلا IO) — قابلة للاختبار: تُصدَّر في module.exports._dual ─────────
function stableStringify(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
}
function contentHash(v) { return crypto.createHash('sha256').update(stableStringify(v)).digest('hex').slice(0, 16); }
const stripSync = (d) => { const o = { ...d }; delete o._id; delete o._sync_ver; return o; };
const cloneDoc = (d) => JSON.parse(JSON.stringify(d));
const KNOWN_TOP_KEYS = ['v', 'secret', 'admin', 'settings', 'series', 'episodes', 'news', 'posts', 'comments', 'users', 'ratings', 'libraries', 'broadcasts', 'chats', 'groups', 'resets', 'friendships', 'friend_requests', 'follows', 'watch', 'activity', 'reports'];
function dualUnknownExtra(doc) {
  const extra = {};
  for (const k of Object.keys(doc || {})) if (!KNOWN_TOP_KEYS.includes(k)) extra[k] = doc[k];
  return extra;
}
// معرّف مستقر لكيانات بلا id (نادر — كل الكيانات الحية لها id):
// تجزئة المحتوى. (ملاحظة: split_db.py يولّد n_0/p_0... للبذرة الأولى،
// فأول مصالحة بعد البذرة تعيد ترميز هذه الكيانات النادرة فقط، بلا فقدان.)
function flatId(coll, e) { return (e && e.id) ? String(e.id) : coll + '_' + contentHash(e); }

// فرق وثيقتين إلى عمليات Mongo: [{coll, id, op: 'upsert'|'delete', doc?}]
// مطابقة تماماً لتخطيط split_db.py (نفس المجموعات ونفس صيغ _id).
function diffDocs(a, b) {
  const ops = [];
  const eq = (x, y) => stableStringify(x) === stableStringify(y);
  const byId = (list, idOf) => { const m = new Map(); for (const e of list || []) m.set(idOf(e), e); return m; };
  const diffList = (coll, aList, bList, idOf, toDoc) => {
    const am = byId(aList, idOf), bm = byId(bList, idOf);
    for (const [id, e] of bm) if (!am.has(id) || !eq(am.get(id), e)) ops.push({ coll, id, op: 'upsert', doc: toDoc ? toDoc(e) : stripSync(e) });
    for (const id of am.keys()) if (!bm.has(id)) ops.push({ coll, id, op: 'delete' });
  };
  diffList('series', a.series, b.series, (s) => s.id);
  const flatEps = (doc) => { const m = new Map(); for (const [sid, list] of Object.entries(doc.episodes || {})) for (const e of list || []) m.set(sid + ':' + (e.season || 1) + ':' + e.number, { sid, e }); return m; };
  const aE = flatEps(a), bE = flatEps(b);
  for (const [k, { sid, e }] of bE) { const prev = aE.get(k); if (!prev || !eq(prev.e, e)) ops.push({ coll: 'episodes', id: k, op: 'upsert', doc: { series_id: sid, key: (e.season || 1) * 10000 + e.number, ...stripSync(e) } }); }
  for (const k of aE.keys()) if (!bE.has(k)) ops.push({ coll: 'episodes', id: k, op: 'delete' });
  diffList('users', a.users, b.users, (u) => u.id);
  diffList('libraries',
    Object.entries(a.libraries || {}).map(([uid_, lib]) => ({ user_id: uid_, ...lib })),
    Object.entries(b.libraries || {}).map(([uid_, lib]) => ({ user_id: uid_, ...lib })),
    (l) => l.user_id);
  const flatRatings = (doc) => { const m = new Map(); for (const [sid, per] of Object.entries(doc.ratings || {})) for (const [uid_, r] of Object.entries(per || {})) m.set(sid + ':' + uid_, { series_id: sid, user_id: uid_, rating: r }); return m; };
  const aR = flatRatings(a), bR = flatRatings(b);
  for (const [k, v] of bR) if (!aR.has(k) || !eq(aR.get(k), v)) ops.push({ coll: 'ratings', id: k, op: 'upsert', doc: v });
  for (const k of aR.keys()) if (!bR.has(k)) ops.push({ coll: 'ratings', id: k, op: 'delete' });
  const flatWatch = (doc) => { const m = new Map(); for (const [uid_, per] of Object.entries(doc.watch || {})) for (const [k, w] of Object.entries(per || {})) m.set(uid_ + ':' + k, { user_id: uid_, ...w }); return m; };
  const aW = flatWatch(a), bW = flatWatch(b);
  for (const [k, v] of bW) if (!aW.has(k) || !eq(aW.get(k), v)) ops.push({ coll: 'watch', id: k, op: 'upsert', doc: v });
  for (const k of aW.keys()) if (!bW.has(k)) ops.push({ coll: 'watch', id: k, op: 'delete' });
  diffList('resets',
    Object.entries(a.resets || {}).map(([t, r]) => ({ _k: t, ...r })),
    Object.entries(b.resets || {}).map(([t, r]) => ({ _k: t, ...r })),
    (r) => r._k, (r) => { const o = stripSync(r); delete o._k; return o; });
  for (const coll of ['news', 'posts', 'comments', 'broadcasts', 'chats', 'groups', 'reports', 'community_lists']) {
    diffList(coll, a[coll], b[coll], (e) => flatId(coll, e));
  }
  diffList('friendships', a.friendships, b.friendships, (e) => e.a + ':' + e.b);
  diffList('friend_requests', a.friend_requests, b.friend_requests, (e) => e.from + ':' + e.to);
  diffList('follows', a.follows, b.follows, (e) => e.from + ':' + e.to);
  diffList('activity_seen',
    Object.entries((a.activity || {}).seen || {}).map(([uid_, v]) => ({ user_id: uid_, ...v })),
    Object.entries((b.activity || {}).seen || {}).map(([uid_, v]) => ({ user_id: uid_, ...v })),
    (v) => v.user_id);
  diffList('activity_events', (a.activity || {}).events, (b.activity || {}).events, (e) => 'ev_' + contentHash(e));
  diffList('activity_downloads', (a.activity || {}).downloads, (b.activity || {}).downloads, (e) => 'dl_' + contentHash(e));
  if (!eq(a.settings || {}, b.settings || {})) ops.push({ coll: 'settings', id: 'settings', op: 'upsert', doc: { ...(b.settings || {}) } });
  const metaOf = (d) => ({ doc_version: d.v, secret: d.secret, admin: d.admin, extra: dualUnknownExtra(d) });
  if (!eq(metaOf(a), metaOf(b))) ops.push({ coll: 'meta', id: 'meta', op: 'upsert', doc: metaOf(b) });
  return ops;
}

// إعادة تركيب الوثيقة من مجموعات Mongo (عكس split_db.py تماماً).
function mongoDocsToDoc(all) {
  for (const k of Object.keys(all)) all[k] = (all[k] || []).filter((d) => !(d && d._deleted)); // تخطَّ التومبستون
  const strip = (d) => { const o = { ...d }; delete o._id; delete o._sync_ver; return o; };
  const doc = { v: 1, secret: '', admin: {}, settings: {}, series: [], episodes: {}, news: [], posts: [], comments: [], users: [], ratings: {}, libraries: {}, broadcasts: [], chats: [], groups: [], resets: {}, friendships: [], friend_requests: [], follows: [], watch: {}, activity: { seen: {}, events: [], downloads: [] }, reports: [], community_lists: [] };
  const meta = (all.meta || [])[0];
  if (meta) {
    doc.v = meta.doc_version || 1;
    if (meta.secret) doc.secret = meta.secret;
    if (meta.admin) doc.admin = meta.admin;
    if (meta.extra) Object.assign(doc, meta.extra);
  }
  const settings = (all.settings || [])[0];
  if (settings) doc.settings = strip(settings);
  doc.series = (all.series || []).map(strip);
  for (const e of all.episodes || []) {
    const s = strip(e); const sid = e.series_id;
    delete s.series_id; delete s.key; // key يُحسب عند القراءة (episodePublic)
    if (!sid) continue;
    (doc.episodes[sid] = doc.episodes[sid] || []).push(s);
  }
  for (const list of Object.values(doc.episodes)) sortEpisodes(list);
  doc.users = (all.users || []).map(strip);
  for (const l of all.libraries || []) { const u = strip(l); const uid_ = l.user_id; delete u.user_id; if (uid_) doc.libraries[uid_] = u; }
  for (const r of all.ratings || []) { (doc.ratings[r.series_id] = doc.ratings[r.series_id] || {})[r.user_id] = r.rating; }
  for (const w of all.watch || []) {
    const u = strip(w); const uid_ = w.user_id; delete u.user_id;
    const k = String(w._id).slice(String(uid_).length + 1);
    if (uid_ && k) (doc.watch[uid_] = doc.watch[uid_] || {})[k] = u;
  }
  for (const r of all.resets || []) doc.resets[r._id] = strip(r);
  for (const name of ['news', 'posts', 'comments', 'broadcasts', 'chats', 'groups', 'reports', 'community_lists']) doc[name] = (all[name] || []).map(strip);
  for (const name of ['friendships', 'friend_requests', 'follows']) doc[name] = (all[name] || []).map(strip);
  for (const s of all.activity_seen || []) { const u = strip(s); const uid_ = s.user_id; delete u.user_id; if (uid_) doc.activity.seen[uid_] = u; }
  doc.activity.events = (all.activity_events || []).map(strip);
  doc.activity.downloads = (all.activity_downloads || []).map(strip);
  return doc;
}

// بذرة Mongo من وثيقة كاملة: {collection: [{_id, ...doc}]} (للبذرة الأولى والاختبار).
function docToMongoSeed(doc) {
  const empty = { v: 1, secret: '', admin: {}, settings: {}, series: [], episodes: {}, news: [], posts: [], comments: [], users: [], ratings: {}, libraries: {}, broadcasts: [], chats: [], groups: [], resets: {}, friendships: [], friend_requests: [], follows: [], watch: {}, activity: { seen: {}, events: [], downloads: [] }, reports: [], community_lists: [] };
  const ops = diffDocs(empty, doc);
  const out = {};
  for (const op of ops) { if (op.op !== 'upsert') continue; (out[op.coll] = out[op.coll] || []).push({ _id: op.id, ...op.doc }); }
  return out;
}

// كتابة كيان Mongo واحد داخل وثيقة (للدمج العائد). تعيد false إن تعذّر التطبيق.
function dualUpsertIntoDoc(doc, coll, id, mdoc) {
  const d = stripSync(mdoc);
  switch (coll) {
    case 'series': { const i = doc.series.findIndex((s) => s.id === id); if (i >= 0) doc.series[i] = d; else doc.series.push(d); return true; }
    case 'episodes': {
      const sid = mdoc.series_id; if (!sid) return false;
      const list = (doc.episodes[sid] = doc.episodes[sid] || []);
      const clean = { ...d }; delete clean.series_id; delete clean.key;
      const i = list.findIndex((e) => (e.season || 1) === (clean.season || 1) && e.number === clean.number);
      if (i >= 0) list[i] = clean; else list.push(clean);
      sortEpisodes(list); return true;
    }
    case 'users': { const i = doc.users.findIndex((u) => u.id === id); if (i >= 0) doc.users[i] = d; else doc.users.push(d); return true; }
    case 'libraries': { const o = { ...d }; delete o.user_id; doc.libraries[mdoc.user_id || id] = o; return true; }
    case 'ratings': { if (!mdoc.series_id || !mdoc.user_id) return false; (doc.ratings[mdoc.series_id] = doc.ratings[mdoc.series_id] || {})[mdoc.user_id] = mdoc.rating; return true; }
    case 'watch': {
      const uid_ = mdoc.user_id; if (!uid_) return false;
      const k = String(id).slice(String(uid_).length + 1); if (!k) return false;
      const w = { ...d }; delete w.user_id;
      (doc.watch[uid_] = doc.watch[uid_] || {})[k] = w; return true;
    }
    case 'resets': { doc.resets[id] = d; return true; }
    case 'news': case 'posts': case 'comments': case 'broadcasts': case 'chats': case 'groups': case 'reports': {
      const list = doc[coll];
      const i = list.findIndex((x) => (x.id ? x.id === id : coll + '_' + contentHash(x) === id));
      if (i >= 0) list[i] = d; else list.push(d); return true;
    }
    case 'friendships': case 'friend_requests': case 'follows': {
      const list = doc[coll];
      const keyOf = (x) => (coll === 'friendships' ? x.a + ':' + x.b : x.from + ':' + x.to);
      const i = list.findIndex((x) => keyOf(x) === id);
      if (i >= 0) list[i] = d; else list.push(d); return true;
    }
    case 'activity_seen': { const o = { ...d }; delete o.user_id; doc.activity.seen[mdoc.user_id || id] = o; return true; }
    case 'activity_events': { const k = 'ev_' + contentHash(d); if (!doc.activity.events.some((e) => 'ev_' + contentHash(e) === k)) doc.activity.events.push(d); return true; }
    case 'activity_downloads': { const k = 'dl_' + contentHash(d); if (!doc.activity.downloads.some((e) => 'dl_' + contentHash(e) === k)) doc.activity.downloads.push(d); return true; }
    case 'settings': { doc.settings = d; return true; }
    case 'meta': {
      if (mdoc.doc_version !== undefined) doc.v = mdoc.doc_version;
      if (mdoc.secret) doc.secret = mdoc.secret;
      if (mdoc.admin) doc.admin = mdoc.admin;
      if (mdoc.extra) Object.assign(doc, mdoc.extra);
      return true;
    }
    default: return false;
  }
}
function dualRemoveFromDoc(doc, coll, id) {
  switch (coll) {
    case 'series': { const i = doc.series.findIndex((s) => s.id === id); if (i < 0) return false; doc.series.splice(i, 1); delete doc.episodes[id]; return true; }
    case 'episodes': {
      const parts = String(id).split(':'); const sid = parts[0];
      const list = doc.episodes[sid]; if (!list) return false;
      const i = list.findIndex((e) => (e.season || 1) === Number(parts[1]) && e.number === Number(parts[2]));
      if (i < 0) return false; list.splice(i, 1); return true;
    }
    case 'users': {
      const i = doc.users.findIndex((u) => u.id === id); if (i < 0) return false;
      doc.users.splice(i, 1); delete doc.libraries[id];
      for (const uid_ of Object.keys(doc.watch)) { for (const k of Object.keys(doc.watch[uid_] || {})) if (k.startsWith(id + ':')) delete doc.watch[uid_][k]; }
      for (const sid of Object.keys(doc.ratings)) delete doc.ratings[sid][id];
      return true;
    }
    case 'libraries': { if (!doc.libraries[id]) return false; delete doc.libraries[id]; return true; }
    case 'ratings': { const idx = String(id).indexOf(':'); const sid = id.slice(0, idx), uid_ = id.slice(idx + 1); if (!doc.ratings[sid] || !(uid_ in doc.ratings[sid])) return false; delete doc.ratings[sid][uid_]; return true; }
    case 'watch': { const idx = String(id).indexOf(':'); const uid_ = id.slice(0, idx), k = id.slice(idx + 1); if (!doc.watch[uid_] || !(k in doc.watch[uid_])) return false; delete doc.watch[uid_][k]; return true; }
    case 'resets': { if (!(id in doc.resets)) return false; delete doc.resets[id]; return true; }
    case 'news': case 'posts': case 'comments': case 'broadcasts': case 'chats': case 'groups': case 'reports': {
      const list = doc[coll];
      const i = list.findIndex((x) => (x.id ? x.id === id : coll + '_' + contentHash(x) === id));
      if (i < 0) return false; list.splice(i, 1); return true;
    }
    case 'friendships': case 'friend_requests': case 'follows': {
      const list = doc[coll];
      const keyOf = (x) => (coll === 'friendships' ? x.a + ':' + x.b : x.from + ':' + x.to);
      const i = list.findIndex((x) => keyOf(x) === id);
      if (i < 0) return false; list.splice(i, 1); return true;
    }
    case 'activity_seen': { if (!doc.activity.seen[id]) return false; delete doc.activity.seen[id]; return true; }
    case 'activity_events': { const i = doc.activity.events.findIndex((e) => 'ev_' + contentHash(e) === id); if (i < 0) return false; doc.activity.events.splice(i, 1); return true; }
    case 'activity_downloads': { const i = doc.activity.downloads.findIndex((e) => 'dl_' + contentHash(e) === id); if (i < 0) return false; doc.activity.downloads.splice(i, 1); return true; }
    case 'settings': case 'meta': case 'files': return false; // لا تُحذف أبداً من الوثيقة
    default: return false;
  }
}

// دمج اتحادي لحقول كيانين (للدمج العائد عند تقدّم ساعة Mongo أثناء
// التوقف): يملأ الحقول الغائبة/الفارغة في نسخة Mongo من نسخة Neon،
// ويوحّد القوائم (بلا تكرار)، ولا يكتب فوق قيمة غير فارغة أبداً ولا
// يحذف شيئاً — اتحاد لا كتابة فوق.
function unionMergeEntity(mongoDoc, neonDoc) {
  const out = { ...mongoDoc };
  const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
  const unionArrays = (a, b) => {
    const seen = new Set(a.map((x) => stableStringify(x)));
    const merged = [...a];
    for (const x of b) { const k = stableStringify(x); if (!seen.has(k)) { seen.add(k); merged.push(x); } }
    return merged;
  };
  for (const k of Object.keys(neonDoc || {})) {
    const mv = out[k], nv = neonDoc[k];
    if (mv === undefined || isEmpty(mv)) { out[k] = nv; continue; }
    if (Array.isArray(mv) && Array.isArray(nv)) { out[k] = unionArrays(mv, nv); continue; }
    if (mv && nv && typeof mv === 'object' && typeof nv === 'object') { out[k] = unionMergeEntity(mv, nv); continue; }
    // قيمة غير فارغة في الطرفين وتختلف: تبقى نسخة Mongo (الأساسية).
  }
  return out;
}
// الكيان الحالي في الوثيقة (للدمج الاتحادي): الكيان نفسه إن وُجد، وnull
// إن غاب، وundefined إن كان النوع غير مدعوم للبحث (يُتخطَّى للمراجعة).
function dualGetFromDoc(doc, coll, id) {
  switch (coll) {
    case 'series': return doc.series.find((s) => s.id === id) || null;
    case 'episodes': {
      const parts = String(id).split(':'); const list = doc.episodes[parts[0]];
      if (!list) return null;
      return list.find((e) => (e.season || 1) === Number(parts[1]) && e.number === Number(parts[2])) || null;
    }
    case 'users': return doc.users.find((u) => u.id === id) || null;
    case 'libraries': return (id in (doc.libraries || {})) ? doc.libraries[id] : null;
    case 'ratings': { const idx = String(id).indexOf(':'); const sid = id.slice(0, idx), uid_ = id.slice(idx + 1); return (doc.ratings[sid] && (uid_ in doc.ratings[sid])) ? doc.ratings[sid][uid_] : null; }
    case 'watch': { const idx = String(id).indexOf(':'); const uid_ = id.slice(0, idx), k = id.slice(idx + 1); return (doc.watch[uid_] && (k in doc.watch[uid_])) ? doc.watch[uid_][k] : null; }
    case 'resets': return (id in (doc.resets || {})) ? doc.resets[id] : null;
    case 'news': case 'posts': case 'comments': case 'broadcasts': case 'chats': case 'groups': case 'reports': {
      const list = doc[coll] || [];
      return list.find((x) => (x.id ? x.id === id : coll + '_' + contentHash(x) === id)) || null;
    }
    case 'friendships': case 'friend_requests': case 'follows': {
      const list = doc[coll] || [];
      const keyOf = (x) => (coll === 'friendships' ? x.a + ':' + x.b : x.from + ':' + x.to);
      return list.find((x) => keyOf(x) === id) || null;
    }
    case 'activity_seen': return (id in ((doc.activity || {}).seen || {})) ? doc.activity.seen[id] : null;
    case 'activity_events': return (doc.activity.events || []).find((e) => 'ev_' + contentHash(e) === id) || null;
    case 'activity_downloads': return (doc.activity.downloads || []).find((e) => 'dl_' + contentHash(e) === id) || null;
    case 'settings': return doc.settings || null;
    default: return undefined;
  }
}

// تطبيق سجل الدمج العائد على الوثيقة الأساسية (نسخة عنها — لا يمسّ الأصل).
// قاعدة التعارض: كيانات السجل تأتي من مخزن التوقف حتماً (الأساسية كانت
// متوقفة فلا يمكن أن تكون قد تغيّرت من جهتها)؛ وما عداها يبقى كما هو.
// unionSafe=true (تقدّمت ساعة Mongo أثناء التوقف): الدمج اتحاد لا كتابة
// فوق — الكيان الغائب يُضاف، والموجود في الطرفين تُدمج حقوله (تُملأ
// الغائبة/الفارغة فقط)، والحذف يُتخطَّى (لا مسح أبداً). التعارضات تُسجَّل
// في conflicts للمراجعة دون تعطيل الدمج.
function applyMergeBack(baseDoc, entries, sourceById, unionSafe) {
  const doc = JSON.parse(JSON.stringify(baseDoc));
  let applied = 0; const skipped = []; const conflicts = [];
  for (const e of entries) {
    if (e.op === 'delete') {
      if (unionSafe) { skipped.push(e.collection + ':' + e.entity_id + ' (حذف: مُتخطَّى في الدمج الاتحادي — لا مسح)'); continue; }
      if (dualRemoveFromDoc(doc, e.collection, e.entity_id)) applied++;
      else skipped.push(e.collection + ':' + e.entity_id + ' (حذف: غير موجود في Neon)');
      continue;
    }
    const m = sourceById[e.collection] && sourceById[e.collection].get(e.entity_id);
    if (!m) { skipped.push(e.collection + ':' + e.entity_id + ' (بلا نسخة في Mongo)'); continue; }
    if (unionSafe) {
      // الأحداث: موجودة أصلاً بنفس المفتاح تعني تكراراً — تُتخطَّى.
      if (e.collection === 'activity_events' || e.collection === 'activity_downloads') {
        const cur = dualGetFromDoc(doc, e.collection, e.entity_id);
        if (cur) { skipped.push(e.collection + ':' + e.entity_id + ' (موجود أصلاً — لا تكرار)'); continue; }
        if (dualUpsertIntoDoc(doc, e.collection, e.entity_id, m)) applied++;
        else skipped.push(e.collection + ':' + e.entity_id + ' (تعذّر التطبيق)');
        continue;
      }
      const cur = dualGetFromDoc(doc, e.collection, e.entity_id);
      if (cur === undefined) { skipped.push(e.collection + ':' + e.entity_id + ' (تعارض: يُراجَع يدوياً — أُبقيت نسخة Mongo)'); conflicts.push(e.collection + ':' + e.entity_id); continue; }
      if (cur === null) {
        if (dualUpsertIntoDoc(doc, e.collection, e.entity_id, m)) applied++;
        else skipped.push(e.collection + ':' + e.entity_id + ' (تعذّر التطبيق)');
        continue;
      }
      if (cur && typeof cur === 'object' && !Array.isArray(cur)) {
        const merged = unionMergeEntity(cur, stripSync(m));
        if (dualUpsertIntoDoc(doc, e.collection, e.entity_id, merged)) { applied++; conflicts.push(e.collection + ':' + e.entity_id + ' (اتحاد حقول)'); }
        else skipped.push(e.collection + ':' + e.entity_id + ' (تعذّر التطبيق)');
      } else {
        skipped.push(e.collection + ':' + e.entity_id + ' (تعارض قيمة: أُبقيت نسخة Mongo)');
        conflicts.push(e.collection + ':' + e.entity_id);
      }
      continue;
    }
    if (dualUpsertIntoDoc(doc, e.collection, e.entity_id, m)) applied++;
    else skipped.push(e.collection + ':' + e.entity_id + ' (تعذّر التطبيق)');
  }
  return { doc, applied, skipped, conflicts };
}

// ───────── طبقة Neon المُقسَّمة (الاحتياطية) — سجلات مستقلة ─────────
// نفس حبيبات Mongo تماماً (سلسلة/حلقة/مستخدم كسجلات مستقلة) فتلمس الكتابة
// السجل المتغير فقط، ولا تعيد أي قراءة تنزيل المستند الكامل أبداً.
// جدول sedhok_records (يُنشأ في SETUP_CHECKLIST.md؛ يُنشأ هنا احتياطياً).
let neonTableReady = false;
async function neonEnsureTable() {
  if (neonTableReady || !NEON_ON) return true;
  try {
    await pgQuery('create table if not exists sedhok_records (kind text not null, id text not null, v text not null, ver bigint not null, updated_at timestamptz not null default now(), primary key (kind, id))');
    await pgQuery('create index if not exists sedhok_records_ver_idx on sedhok_records (ver)');
    await pgQuery('create sequence if not exists sedhok_ver_seq');
    neonTableReady = true; return true;
  } catch (e) { dualLogWarn('⚠ تعذّر إنشاء جدول sedhok_records: ' + String(e.message).slice(0, 150)); return false; }
}
// upsert سجلات (دفعات 50) — ver من التسلسل العام داخل الاستعلام نفسه
// (ذرّي ومشترك بين النسخ). الحذف يُخزَّن تومبستون {_deleted:true} ليظهر
// في استطلاع «المتغير منذ» بدل أن يختفي بصمت.
async function neonSaveOps(ops) {
  if (!NEON_ON || !ops.length) return 0;
  await neonEnsureTable();
  let done = 0;
  for (let i = 0; i < ops.length; i += 50) {
    const chunk = ops.slice(i, i + 50);
    const vals = []; const params = [];
    chunk.forEach((op, j) => {
      const b = j * 3;
      vals.push('($' + (b + 1) + ', $' + (b + 2) + ', $' + (b + 3) + ", nextval('sedhok_ver_seq'))");
      params.push(op.coll, op.id, JSON.stringify(op.op === 'delete' ? { _deleted: true } : op.doc));
    });
    const sql = 'insert into sedhok_records (kind, id, v, ver) values ' + vals.join(', ') + " on conflict (kind, id) do update set v = excluded.v, ver = nextval('sedhok_ver_seq'), updated_at = now()";
    try { await pgQuery(sql, params); done += chunk.length; neonBytesAdd(params.reduce((n, p) => n + String(p).length, 0)); }
    catch (e) { dualLogWarn('⚠ فشلت كتابة دفعة Neon: ' + String(e.message).slice(0, 150)); }
  }
  return done;
}
async function neonLoadAll() {
  if (!NEON_ON) return null;
  await neonEnsureTable();
  try {
    const r = await pgQuery('select kind, id, v, ver from sedhok_records');
    return (r.rows || []).map((row) => ({ kind: row.kind, id: row.id, v: row.v, ver: Number(row.ver || 0) }));
  } catch (e) { dualLogWarn('⚠ تعذّرت قراءة Neon المُقسَّمة: ' + String(e.message).slice(0, 150)); return null; }
}
async function neonLoadKind(kind) {
  if (!NEON_ON) return null;
  try {
    const r = await pgQuery('select id, v from sedhok_records where kind = $1', [kind]);
    return (r.rows || []).map((row) => ({ id: row.id, v: row.v }));
  } catch (e) { dualLogWarn('⚠ تعذّرت قراءة سجلات Neon (' + kind + '): ' + String(e.message).slice(0, 150)); return null; }
}
async function neonLoadRecord(kind, id) {
  if (!NEON_ON) return null;
  try {
    const r = await pgQuery('select v from sedhok_records where kind = $1 and id = $2', [kind, id]);
    const row = r.rows && r.rows[0];
    if (!row) return null;
    const d = JSON.parse(row.v);
    return (d && d._deleted) ? null : d;
  } catch (e) { dualLogWarn('⚠ تعذّرت قراءة سجل Neon: ' + String(e.message).slice(0, 150)); return null; }
}
// نفس تحويل mongoDocsToDoc لكن من صفوف Neon؛ يتخطى التومبستون.
function neonDocsToDoc(rows) {
  const all = {};
  for (const row of rows || []) {
    let d; try { d = JSON.parse(row.v); } catch { continue; }
    if (d && d._deleted) continue;
    (all[row.kind] = all[row.kind] || []).push(d);
  }
  return mongoDocsToDoc(all);
}
function docToNeonRecords(doc) {
  const seed = docToMongoSeed(doc);
  const recs = [];
  for (const [coll, docs] of Object.entries(seed)) for (const d of docs) recs.push({ op: 'upsert', coll, id: String(d._id), doc: d });
  return recs;
}
// السجلات المتغيرة منذ ver (بما فيها التومبستون) — الاستطلاع الرخيص.
async function neonReadChanges(sinceVer) {
  if (!NEON_ON) return null;
  try {
    const r = await pgQuery('select kind, id, v, ver from sedhok_records where ver > $1 order by ver limit 1000', [sinceVer]);
    return (r.rows || []).map((row) => ({ kind: row.kind, id: row.id, v: row.v, ver: Number(row.ver || 0) }));
  } catch (e) { dualLogWarn('⚠ تعذّر استطلاع تغييرات Neon: ' + String(e.message).slice(0, 150)); return null; }
}
async function neonGetMaxVer() {
  if (!NEON_ON) return 0;
  try { const r = await pgQuery('select max(ver) as m from sedhok_records'); return Number((r.rows && r.rows[0] && r.rows[0].m) || 0); }
  catch { return 0; }
}
async function neonSetMeta(patch) {
  const rows = await neonLoadKind('meta');
  const cur = {};
  for (const r of rows || []) { try { const d = JSON.parse(r.v); if (d && d._id === 'meta') Object.assign(cur, d); } catch { /* ignore */ } }
  const next = Object.assign({}, cur, patch, { _id: 'meta' });
  return (await neonSaveOps([{ op: 'upsert', coll: 'meta', id: 'meta', doc: next }])) === 1;
}
// سجل الدمج العائد — سجلات kind='merge_queue' في Neon نفسها (لأن Mongo
// غير متاحة أثناء التوقف فلا يمكن أن يسكن السجل فيها).
async function neonJournalAppend(entries) {
  if (!NEON_ON || !entries.length) return false;
  const ops = entries.map((en) => ({ op: 'upsert', coll: 'merge_queue', id: en.collection + '|' + en.entity_id + '|' + now() + '_' + uid('j'), doc: en }));
  return (await neonSaveOps(ops)) === ops.length;
}
async function neonJournalRead() {
  const rows = await neonLoadKind('merge_queue');
  if (!rows) return null;
  const out = [];
  for (const row of rows) { try { const e = JSON.parse(row.v); e._qid = row.id; out.push(e); } catch { /* ignore */ } }
  return out.sort((a, b) => (a.at || 0) - (b.at || 0));
}
async function neonJournalClear(qids) {
  if (!qids || !qids.length) return true;
  try {
    for (const id of qids) await pgQuery('delete from sedhok_records where kind = $1 and id = $2', ['merge_queue', id]);
    return true;
  } catch (e) { dualLogWarn('⚠ تعذّر مسح سجل الدمج: ' + String(e.message).slice(0, 150)); return false; }
}
// تحميل الوثيقة من Neon المُقسَّمة (إقلاع احتياطي): true محمّلة،
// false فارغة، ويرمي عند خطأ اتصال.
async function neonLoadDoc() {
  const rows = await neonLoadAll();
  if (!rows) throw new Error('تعذّر تحميل Neon المُقسَّمة');
  if (!rows.length) return false;
  const doc = neonDocsToDoc(rows);
  if (dualIsDocEmpty(doc)) return false;
  db = Object.assign(emptyDb(), doc);
  normalizeDb(false);
  dualMode = 'neon';
  mongoVerAtFailover = dualClock;
  neonSnapshot = cloneDoc(db);
  neonVerSeq = rows.reduce((n, r) => Math.max(n, Number(r.ver || 0)), 0);
  lastMergeStatus = 'failover';
  console.log('  البيانات: Neon المُقسَّمة (وضع احتياطي — Mongo غير متاحة)');
  return true;
}

// ───────── محرك المزامنة والتبديل (Mongo أساسية) ─────────
// اللقطة: إن كانت meta.mongo_clock تطابق ساعة هذه النسخة فالذاكرة هي نسخة
// Mongo أصلاً (بلا قراءة كاملة)؛ وإلا تُحمَّل لقطة Mongo كاملة مرة واحدة
// لكل نسخة باردة، ثم يُصلح الفرق بالكتابة العادية.
async function mongoEnsureSnapshot() {
  if (mongoSnapshot) return 'cached';
  const meta = await mongoGetMeta();
  const clock = meta ? Number(meta.mongo_clock || 0) : 0;
  if (meta && clock === dualClock) { mongoSnapshot = cloneDoc(db); lastMongoClockSeen = clock; return 'in-sync'; }
  const all = await mongoReadAll();
  if (!all) throw new Error('تعذّرت قراءة Mongo');
  mongoSnapshot = mongoDocsToDoc(all);
  const m = (all.meta || [])[0];
  dualClock = Math.max(dualClock, Number((m && m.mongo_clock) || 0));
  lastMongoClockSeen = dualClock;
  await mongoEnsureIndexes();
  return 'loaded';
}
async function neonEnsureSnapshot(forceLoad) {
  if (neonSnapshot) return 'cached';
  const rows = await neonLoadKind('meta');
  let synced = -1;
  for (const r of rows || []) { try { const d = JSON.parse(r.v); if (d && d._id === 'meta') synced = Number(d.mongo_clock_synced || 0); } catch { /* ignore */ } }
  // الاختصار «in-sync» آمن فقط عندما تكون الذاكرة مطابقة لحالة Neon
  // (بلا تعديلات معلّقة). في neonSaveDiff توجد تعديلات معلّقة حتماً
  // (وهذا سبب الحفظ أصلاً)، فأخذ الذاكرة الحالية كلقطة يجعل الفرق
  // فارغاً ويضيع التعديل (بلا كتابة وبلا سجل) — لذلك يُجبر التحميل
  // الحقيقي من Neon عند forceLoad.
  if (!forceLoad && synced >= 0 && synced === dualClock) { neonSnapshot = cloneDoc(db); return 'in-sync'; }
  const all = await neonLoadAll();
  if (!all) throw new Error('تعذّرت قراءة Neon المُقسَّمة');
  neonSnapshot = neonDocsToDoc(all);
  neonVerSeq = all.reduce((n, r) => Math.max(n, Number(r.ver || 0)), 0);
  return 'loaded';
}
// ساعة Mongo أحادية ذرّية (findOneAndUpdate مع $inc) — مشتركة بين كل نسخ
// Vercel، فلا تتساوى ساعتان ولا تكتب نسخة قديمة فوق كيان أحدث.
async function mongoNextClock() {
  const c = await mongoColl('meta'); if (!c) return null;
  try {
    const r = await c.findOneAndUpdate({ _id: 'meta' }, { $inc: { mongo_clock: 1 } }, { upsert: true, returnDocument: 'after' });
    const d = r && (r.value || r);
    return d ? Number(d.mongo_clock || 0) : null;
  } catch (e) { mongoDown(e); return null; }
}
async function mongoApplyOps(ops, syncVer) {
  let ok = 0;
  for (const op of ops) {
    const applied = op.op === 'upsert' ? await mongoUpsert(op.coll, op.id, op.doc, syncVer) : await mongoRemove(op.coll, op.id, syncVer);
    if (applied) { ok++; mongoBytesAdd(op.doc ? JSON.stringify(op.doc).length : 0); }
  }
  return ok;
}
// الحفظ الرئيسي إلى Mongo (فرق الكيانات فقط) — يعيد true عند النجاح الكامل.
async function mongoSaveDiff() {
  if (!MONGO_ON) return false;
  try {
    await mongoEnsureSnapshot();
    if (dualIsDocEmpty(db)) return false;
    const raw = diffDocs(mongoSnapshot, db);
    const ops = dropLogDeletes(raw);
    if (!ops.length) { if (raw.length) mongoSnapshot = cloneDoc(db); return true; }
    const clock = await mongoNextClock();
    if (!clock) return false;
    dualClock = clock;
    const applied = await mongoApplyOps(ops, clock);
    if (applied !== ops.length) { dualLogWarn('⚠ كتابة Mongo جزئية: ' + applied + '/' + ops.length + ' — تُعاد في الحفظ التالي'); return false; }
    mongoSnapshot = cloneDoc(db);
    lastMongoClockSeen = clock;
    return true;
  } catch (e) { dualLogWarn('⚠ فشلت الكتابة إلى Mongo: ' + String(e.message).slice(0, 200)); return false; }
}
// الكتابة المزدوجة إلى Neon المُقسَّمة بعد حفظ Mongo (لا تفشل الطلب أبداً).
// سجلات النشاط (أحداث/تحميلات): القصّ الدوري للقائمة في الذاكرة لا يُكتب كحذف (يولّد تومبستون دائماً في Neon/Mongo).
// التنظيف الفعلي بالعمر يتم في pruneOldActivity. لا علاقة لهذا بالمسلسلات أو الحلقات أو الصور.
const LOG_COLLS = ['activity_events', 'activity_downloads'];
const dropLogDeletes = (ops) => ops.filter((op) => !(op.op === 'delete' && LOG_COLLS.includes(op.coll)));
// النسخة الاحتياطية في Neon مؤجَّلة: كل NEON_BACKUP_MS بدل كل حفظ. الفرق يُحسب دائماً من لقطة Neon
// فيتراكم تلقائياً ولا يضيع شيء؛ وعند فشل Mongo يكتب neonFailoverSave كل الفرق المتراكم.
let lastNeonBackup = now(); // من لحظة الإقلاع: النسخة الباردة لا تفتح Neon عند أول حفظ
let neonBackupPending = false;
let neonBackupTimer = null;
let neonMetaClock = -1;     // آخر mongo_clock_synced كُتب فعلاً في Neon (يمنع كتابة meta بلا تغيير)
async function maybeNeonBackup(force) {
  if (!NEON_ON || dualMode !== 'mongo') return;
  const t = now();
  if (!force && NEON_BACKUP_MS > 0 && t - lastNeonBackup < NEON_BACKUP_MS) {
    neonBackupPending = true;
    if (!SERVERLESS && !neonBackupTimer) { // خادم دائم: مؤقّت يكمل النسخ بعد انتهاء المهلة حتى لو لم يأتِ حفظ جديد
      neonBackupTimer = setTimeout(() => {
        neonBackupTimer = null;
        saving = (saving || Promise.resolve()).then(() => maybeNeonBackup(true)).catch(() => {});
      }, NEON_BACKUP_MS - (t - lastNeonBackup) + 500);
      if (neonBackupTimer.unref) neonBackupTimer.unref();
    }
    return;
  }
  lastNeonBackup = t; neonBackupPending = false;
  await neonBackupWrite();
}
async function flushNeonBackup() {
  if (!neonBackupPending) return;
  saving = (saving || Promise.resolve()).then(() => maybeNeonBackup(true)).catch(() => {});
  await saving;
}
async function neonBackupWrite() {
  if (!NEON_ON) return;
  try {
    if ((await neonEnsureSnapshot()) === 'in-sync') neonMetaClock = dualClock;
    if (dualIsDocEmpty(db)) return;
    const raw = diffDocs(neonSnapshot, db);
    const ops = dropLogDeletes(raw);
    if (!ops.length) {
      if (raw.length) neonSnapshot = cloneDoc(db);
      if (neonMetaClock !== dualClock && await neonSetMeta({ mongo_clock_synced: dualClock })) neonMetaClock = dualClock;
      return;
    }
    const applied = await neonSaveOps(ops);
    if (applied === ops.length) {
      neonSnapshot = cloneDoc(db);
      if (await neonSetMeta({ mongo_clock_synced: dualClock })) neonMetaClock = dualClock;
    } else dualLogWarn('⚠ مزامنة Neon جزئية: ' + applied + '/' + ops.length + ' — تُعاد في الحفظ التالي');
  } catch (e) { dualLogWarn('⚠ فشلت المزامنة إلى Neon: ' + String(e.message).slice(0, 200)); }
}
// كتابة في وضع Neon (Mongo متوقفة): سجلات مستهدفة + سجل دمج عائد.
async function neonSaveDiff() {
  if (!NEON_ON) return false;
  try {
    await neonEnsureSnapshot(true); // تحميل حقيقي: توجد تعديلات معلّقة (اختصار in-sync يضيعها)
    if (dualIsDocEmpty(db)) return false;
    const raw = diffDocs(neonSnapshot, db);
    const ops = dropLogDeletes(raw);
    if (!ops.length) { if (raw.length) neonSnapshot = cloneDoc(db); return true; }
    const applied = await neonSaveOps(ops);
    if (applied !== ops.length) { dualLogWarn('⚠ كتابة Neon جزئية أثناء التوقف: ' + applied + '/' + ops.length); return false; }
    // السجل إلزامي: كتابة بلا قيد دمج = كتابة تضيع عند العودة — فشل هنا
    // يعني بقاء dirty وإعادة المحاولة في الحفظ التالي.
    const journaled = await neonJournalAppend(ops.map((op) => ({ collection: op.coll, entity_id: op.id, op: op.op, at: now() })));
    if (!journaled) { dualLogWarn('⚠ تعذّر إلحاق سجل الدمج — تُعاد الكتابة في الحفظ التالي'); return false; }
    neonSnapshot = cloneDoc(db);
    return true;
  } catch (e) { dualLogWarn('⚠ فشلت الكتابة إلى Neon أثناء التوقف: ' + String(e.message).slice(0, 200)); return false; }
}
// التبديل إلى Neon من داخل saveNow (فشل حفظ Mongo):
// لا نعيد تحميل الوثيقة من Neon هنا أبداً — نسخة الذاكرة أحدث
// (تحوي التعديل الذي فشل حفظه)، فنكتب فرقها إلى Neon مباشرة.
async function neonFailoverSave() {
  if (dualMode !== 'mongo') return false;
  dualMode = 'neon';
  mongoVerAtFailover = dualClock;
  lastMergeStatus = 'failover';
  console.error('⚠ فشل الحفظ في Mongo — التبديل إلى Neon الاحتياطية');
  return neonSaveDiff();
}
// التبديل إلى Neon من syncIfStale (Mongo لا تستجيب والذاكرة بلا تعديلات
// معلّقة): لا إعادة تحميل — الفرق يُزامَن إلى Neon + السجل.
async function neonEnterIdleFailover() {
  if (dualMode !== 'mongo') return;
  dualMode = 'neon';
  mongoVerAtFailover = dualClock;
  lastMergeStatus = 'failover';
  console.error('⚠ Mongo لا تستجيب — التبديل إلى Neon الاحتياطية');
  try {
    await neonEnsureSnapshot();
    const ops = dropLogDeletes(diffDocs(neonSnapshot, db));
    if (ops.length) {
      const applied = await neonSaveOps(ops);
      if (applied === ops.length) {
        const journaled = await neonJournalAppend(ops.map((op) => ({ collection: op.coll, entity_id: op.id, op: op.op, at: now() })));
        if (journaled) neonSnapshot = cloneDoc(db); // بلا سجل لا نحدّث اللقطة — يُعاد الفرق لاحقاً
      }
    }
  } catch (e) { dualLogWarn('⚠ فشلت مصالحة Neon بعد التبديل: ' + String(e.message).slice(0, 200)); }
}
// تطبيق الكيانات المتغيرة من Mongo على نسخة الذاكرة (استطلاع رخيص).
async function mongoApplyChangesSince(sinceClock) {
  const changed = await mongoFindChanged(sinceClock);
  if (!changed) return false;
  for (const { coll, doc } of changed) {
    if (doc._deleted) dualRemoveFromDoc(db, coll, doc._id);
    else dualUpsertIntoDoc(db, coll, doc._id, doc);
    mongoBytesAdd(JSON.stringify(doc).length);
  }
  normalizeDb(false);
  return true;
}
// تطبيق السجلات المتغيرة من Neon على نسخة الذاكرة.
async function neonApplyChangesSince(sinceVer) {
  const rows = await neonReadChanges(sinceVer);
  if (!rows) return false;
  let maxVer = sinceVer;
  for (const row of rows) {
    maxVer = Math.max(maxVer, Number(row.ver || 0));
    if (row.kind === 'merge_queue' || row.kind === 'meta' || row.kind === 'files') continue;
    let d; try { d = JSON.parse(row.v); } catch { continue; }
    if (d && d._deleted) dualRemoveFromDoc(db, row.kind, row.id);
    else dualUpsertIntoDoc(db, row.kind, row.id, d);
  }
  neonVerSeq = maxVer;
  normalizeDb(false);
  return true;
}
// تحميل الوثيقة كاملة من Mongo (يُستخدم عند الإقلاع فقط — لا نسخة ذاكرة بعد).
// يعيد true عند التحميل، false عند الفراغ، ويرمي عند خطأ اتصال.
async function mongoLoadDoc() {
  // إصلاح بطء الإقلاع البارد: إنشاء الفهارس مستقل عن القراءة، فيعملان معاً في Promise.all
  // بدل أن ينتظر الفهرسُ انتهاءَ القراءة (يوفّر دفعة شبكة كاملة). mongoEnsureIndexes تتولى أخطاءها بنفسها.
  const [all] = await Promise.all([mongoReadAll(), mongoEnsureIndexes()]);
  if (!all) throw new Error('تعذّر تحميل البيانات من Mongo');
  const doc = mongoDocsToDoc(all);
  const hasMeta = !!(all.meta || []).length;
  if (dualIsDocEmpty(doc) && !hasMeta) return false;
  db = Object.assign(emptyDb(), doc);
  normalizeDb(false);
  dualMode = 'mongo';
  const meta = (all.meta || [])[0];
  dualClock = Math.max(0, Number((meta && meta.mongo_clock) || 0));
  lastMongoClockSeen = dualClock;
  mongoSnapshot = cloneDoc(db);
  return true; // الفهارس أُنشئت أعلاه بالتوازي مع القراءة
}
// الدمج العائد عند عودة Mongo (يُستدعى من syncIfStale).
// حارس مركزي: وثيقة Neon تُنسخ أولاً وتُستعاد عند أي فشل — لا مسح صامت أبداً.
async function tryMergeBack() {
  if (!MONGO_ON || dualMode !== 'neon' || mongoMerging) return 'skip';
  mongoMerging = true;
  const neonDoc = cloneDoc(db); // نسخة Neon قبل الدمج — تُستعاد عند أي فشل
  try {
    const meta = await mongoGetMeta();
    if (!meta) return 'skip'; // Mongo ما زالت غير متاحة
    const currentClock = Number(meta.mongo_clock || 0);
    // تقدّم الساعة أثناء التوقف كان يعلّق الدمج نهائياً (needs_review) —
    // انقسام دائم بين النسخ. الآن يُدمج تلقائياً باتحاد آمن: الكيانات
    // الغائبة تُضاف، والموجودة في الطرفين تُدمج حقولها دون كتابة فوق،
    // والحذف يُتخطَّى. (لا مسح أبداً؛ التعارضات تُسجَّل للمراجعة دون
    // تعطيل الدمج.)
    const unionSafe = currentClock !== mongoVerAtFailover;
    if (unionSafe) console.error('⚠ تقدّم mongo_clock أثناء التوقف (' + mongoVerAtFailover + ' -> ' + currentClock + ') — دمج اتحادي تلقائي (لا تعليق)');
    const journal = await neonJournalRead();
    if (!journal || !journal.length) {
      const loaded = await mongoLoadDoc();
      if (!loaded || (!dualIsDocEmpty(neonDoc) && dualIsDocEmpty(db))) {
        db = neonDoc; dualMode = 'neon'; // استعادة — Mongo فارغة رغم وجود بيانات في Neon
        console.error('⚠ الدمج العائد أُلغي: Mongo فارغة رغم وجود بيانات في Neon — نبقى في وضع Neon');
        return 'failed';
      }
      await neonSetMeta({ mongo_clock_synced: dualClock, merge_status: 'clean' });
      lastMergeStatus = 'clean';
      console.log('  عادت Mongo — بلا كتابات أثناء التوقف، عودة نظيفة');
      return 'clean';
    }
    const last = new Map();
    for (const e of journal) last.set(e.collection + '|' + e.entity_id, e);
    const entries = [...last.values()];
    const neonById = {};
    for (const e of entries) {
      if (e.op !== 'upsert' || e.collection === 'files') continue;
      const d = await neonLoadRecord(e.collection, e.entity_id);
      if (d) (neonById[e.collection] = neonById[e.collection] || new Map()).set(e.entity_id, d);
    }
    const loaded = await mongoLoadDoc();
    if (!loaded) {
      // Mongo فارغة تماماً: البذرة الكاملة من وثيقة Neon هي الدمج الصحيح.
      db = neonDoc; dualMode = 'mongo'; mongoSnapshot = null; neonSnapshot = cloneDoc(db);
      await saveNow(); // يبذر الوثيقة كلها إلى Mongo (فرق من لقطة فارغة)
      await mergeFilesBack(entries);
      await neonJournalClear(journal.map((j) => j._qid));
      await neonSetMeta({ mongo_clock_synced: dualClock, merge_status: 'merged' });
      lastMergeStatus = 'merged';
      console.log('  عادت Mongo فارغة — بُذرت من Neon');
      return 'merged:seed';
    }
    if (!dualIsDocEmpty(neonDoc) && dualIsDocEmpty(db)) {
      db = neonDoc; dualMode = 'neon';
      console.error('⚠ الدمج العائد أُلغي: تحميل Mongo أعاد وثيقة فارغة — نبقى في وضع Neon');
      return 'failed';
    }
    // الوثيقة الأساسية: نسخة Mongo الحالية (محمّلة أعلاه)
    const merged = applyMergeBack(db, entries, neonById, unionSafe);
    db = Object.assign(emptyDb(), merged.doc);
    normalizeDb(false);
    await saveNow(); // يكتب المدموج إلى Mongo + يزامنه إلى Neon
    await mergeFilesBack(entries);
    await neonJournalClear(journal.map((j) => j._qid));
    await neonSetMeta({ mongo_clock_synced: dualClock, merge_status: 'merged' });
    lastMergeStatus = 'merged';
    if (merged.skipped.length) console.error('⚠ دمج عائد: تخطّى ' + merged.skipped.length + ' قيداً: ' + merged.skipped.slice(0, 5).join('؛ '));
    if (merged.conflicts && merged.conflicts.length) console.error('⚠ دمج عائد: ' + merged.conflicts.length + ' تعارضاً (اتحاد آمن — أُبقيت نسخة Mongo): ' + merged.conflicts.slice(0, 5).join('؛ '));
    console.log('  عادت Mongo — دُمجت ' + merged.applied + ' كتابة من Neon');
    return 'merged:' + merged.applied;
  } catch (e) {
    db = neonDoc; dualMode = 'neon'; // استعادة عند أي فشل
    console.error('⚠ فشل الدمج العائد (نبقى في وضع Neon):', String(e.message).slice(0, 200));
    return 'failed';
  } finally { mongoMerging = false; }
}
// دمج ملفات الأغلفة العائدة (Neon sedhok_files ← Mongo files).
async function mergeFilesBack(entries) {
  let n = 0;
  for (const e of entries) {
    if (e.collection !== 'files') continue;
    try {
      if (e.op === 'delete') { const c = await mongoColl('files'); if (c) await c.deleteOne({ _id: e.entity_id }); n++; continue; }
      const r = await pgQuery('select data, mime from sedhok_files where name = $1', [e.entity_id]);
      const row = r.rows && r.rows[0];
      if (!row) continue;
      await mongoFileUpsert(e.entity_id, Buffer.from(row.data, 'base64'), row.mime || '');
      n++;
    } catch (fe) { console.error('⚠ فشل دمج ملف عائد:', e.entity_id, String(fe.message).slice(0, 150)); }
  }
  return n;
}

// ───────── حالة القاعدة المزدوجة (رخيصة — بلا أي استدعاء قاعدة) ─────────
function dualStatus() {
  return {
    mode: dualMode,
    mongo: !MONGO_ON ? 'not_configured' : (dualMode === 'mongo' ? 'ok' : (now() < mongoDownUntil ? 'error' : 'standby')),
    neon: !NEON_ON ? 'not_configured' : (dualMode === 'neon' ? 'ok' : 'standby'),
    mongo_clock: dualClock,
    neon_ver: neonVerSeq,
    merge_status: lastMergeStatus,
    cache_ttl_sec: 300,
  };
}
async function dualStatusVerbose() {
  const s = dualStatus();
  let journal = null;
  if (NEON_ON) { const j = await neonJournalRead(); journal = j ? j.length : null; }
  return {
    ...s,
    journal_pending: journal,
    mongo_bytes_today_estimate: mongoBytesToday, mongo_bytes_day: mongoBytesDay,
    neon_bytes_today_estimate: neonBytesToday,
    series: db.series.length, users: db.users.length,
    episodes: Object.values(db.episodes).reduce((n, l) => n + (l ? l.length : 0), 0),
  };
}

// ───────── إشعارات ?since= (دالة نقية — للاختبار) ─────────
// الاستطلاع الهادئ يرد [] بدل 60 عنصراً. نفس شكل الرد — بلا كسر للعقد.
function notificationsSince(items, sinceMs) {
  const s = Number(sinceMs) || 0;
  if (!s) return items;
  return items.filter((x) => Number(x._at || x.created_ts || 0) > s);
}

// ───────── ملفات الأغلفة في الوضع المزدوج (Mongo أساسية + Neon احتياطي) ─────────
// لا فيديو هنا أبداً — الأغلفة والصور فقط (كيلوبايتات). الفيديو ينزّل من
// المضيف إلى الهاتف مباشرة ولا يمر بأي قاعدة (§2.9 في التصميم).
async function mongoFileUpsert(name, buf, mime) {
  const c = await mongoColl('files'); if (!c) return false;
  try {
    await c.updateOne({ _id: name }, { $set: { name, mime: mime || '', data: buf.toString('base64'), _sync_ver: dualClock }, $setOnInsert: { created_at: now() } }, { upsert: true });
    mongoBytesAdd(buf.length);
    return true;
  } catch (e) { mongoDown(e); return false; }
}
async function mongoFileDel(name) {
  const c = await mongoColl('files'); if (!c) return false;
  try { const r = await c.deleteOne({ _id: name }); return r.deletedCount > 0; }
  catch (e) { mongoDown(e); return false; }
}
async function mongoFileGet(name) {
  const d = await mongoFindOne('files', name);
  if (!d || !d.data) return null;
  mongoBytesAdd(d.data.length);
  return Buffer.from(d.data, 'base64');
}

// ───────── جسر Firebase الداخلي (للـ Worker — المسار الافتراضي لمسارات /api/*) ─────────
// الـ Worker يتحقق من Firebase ID Token بنفسه ثم يستدعي هذا المسار بسرّ
// داخلي مشترك (INTERNAL_BRIDGE_SECRET). يقرأ/يكتب نسخة الذاكرة (المحمّلة
// من Mongo في وضع الاحتياطي) ويمرّر الكتابة عبر save() فتسلك الكتابة
// المزدوجة/السجل كأي كتابة أخرى. بلا سرّ: المسار معطّل (404).
function bridgeUserPublic(u) {
  return { id: u.id, name: u.name, email: u.email || '', avatar_url: u.avatar_url || '', bio: u.bio || '', badge: u.badge || 'none', joined: u.joined || '', created_at: u.created_at || 0 };
}
function bridgeLinkOrCreateUser(claims) {
  const email = String(claims.email || '').toLowerCase();
  const googleSub = claims.firebase && claims.firebase.identities && Array.isArray(claims.firebase.identities['google.com'])
    ? String(claims.firebase.identities['google.com'][0] || '') : '';
  let u = db.users.find((x) => x.firebase_uid && x.firebase_uid === claims.sub)
    || (email ? db.users.find((x) => String(x.email || '').toLowerCase() === email) : null);
  let created = false;
  if (!u) {
    u = {
      id: uid('u'), name: str(claims.name || email.split('@')[0] || 'مستخدم', 60) || 'مستخدم',
      email, pass: '', google_sub: googleSub, firebase_uid: claims.sub,
      avatar_url: String(claims.picture || '').startsWith('https://') ? String(claims.picture).slice(0, 500) : '',
      bio: '', badge: 'none', banned: false,
      joined: 'منذ ' + new Date().getFullYear(), created_at: now(), pv: 0,
    };
    db.users.push(u); created = true;
  } else {
    if (!u.firebase_uid) u.firebase_uid = claims.sub;
    if (!u.google_sub && googleSub) u.google_sub = googleSub;
  }
  return { user: u, created };
}
function bridgeUserSettings(u) {
  const DEF = { notifications: true, download_quality: '720p', autoplay: false, theme: 'system' };
  return { ...DEF, ...(isObj(u.settings) ? u.settings : {}) };
}
function bridgeLib(uid_) {
  const lib = getLibrary(uid_);
  if (!Array.isArray(lib.favorites)) lib.favorites = [];
  if (!Array.isArray(lib.watchlist)) lib.watchlist = [];
  if (!Array.isArray(lib.followed)) lib.followed = [];
  return lib;
}
function firebaseBridgeAction(action, b) {
  const findByUid = (uid_) => db.users.find((x) => x.firebase_uid === uid_) || null;
  const needUser = (uid_) => { const u = findByUid(uid_); if (!u) throw unauthorized('الحساب غير مربوط'); return u; };
  switch (action) {
    case 'verify': {
      const claims = b.claims || {};
      if (!claims.sub) throw bad('claims.sub مطلوب');
      const { user, created } = bridgeLinkOrCreateUser(claims);
      if (created) save();
      return { ok: true, created, firebase_uid: claims.sub, user: bridgeUserPublic(user) };
    }
    case 'me': return { ok: true, user: bridgeUserPublic(needUser(b.uid)) };
    case 'profile_get': {
      const u = needUser(b.uid);
      return { ok: true, user: bridgeUserPublic(u), stats: (() => { const lib = bridgeLib(u.id); return { followed: lib.followed.length, favorites: lib.favorites.length, watchlist: lib.watchlist.length }; })() };
    }
    case 'profile_put': {
      const u = needUser(b.uid);
      const name = str(b.name, 60);
      if (name !== '' && name.length < 2) throw bad('الاسم قصير جداً');
      if (b.avatar_url !== undefined) { const a = str(b.avatar_url, 500); if (a !== '' && !a.startsWith('https://')) throw bad('رابط الصورة غير صالح'); }
      if (b.bio !== undefined && str(b.bio, 300).length > 300) throw bad('النبذة طويلة جداً');
      if (name !== '') u.name = name;
      if (b.avatar_url !== undefined) u.avatar_url = str(b.avatar_url, 500);
      if (b.bio !== undefined) u.bio = str(b.bio, 300);
      save();
      return { ok: true, user: bridgeUserPublic(u) };
    }
    case 'settings_get': return { ok: true, settings: bridgeUserSettings(needUser(b.uid)) };
    case 'settings_put': {
      const u = needUser(b.uid);
      const next = {};
      if (typeof b.notifications === 'boolean') next.notifications = b.notifications;
      if (['144p', '320p', '720p', '1080p'].includes(b.download_quality)) next.download_quality = b.download_quality;
      if (typeof b.autoplay === 'boolean') next.autoplay = b.autoplay;
      if (['system', 'light', 'dark'].includes(b.theme)) next.theme = b.theme;
      if (!Object.keys(next).length) throw bad('لا توجد إعدادات صالحة');
      u.settings = { ...bridgeUserSettings(u), ...next };
      save();
      return { ok: true, settings: bridgeUserSettings(u) };
    }
    case 'favorites_get': case 'watchlist_get': {
      const field = action === 'favorites_get' ? 'favorites' : 'watchlist';
      const u = needUser(b.uid);
      const lib = bridgeLib(u.id);
      // كما في الـ Worker تماماً: كائنات المسلسلات الخام المخزّنة (لا العرض العام).
      return { ok: true, [field]: lib[field].map((sid) => seriesById(sid)).filter(Boolean) };
    }
    case 'favorites_add': case 'watchlist_add': {
      const field = action === 'favorites_add' ? 'favorites' : 'watchlist';
      const u = needUser(b.uid);
      const sid = str(b.series_id, 60);
      if (!sid) throw bad('series_id مطلوب');
      if (!seriesById(sid)) throw notFound('المسلسل غير موجود');
      const lib = bridgeLib(u.id);
      if (!lib[field].includes(sid)) lib[field].push(sid);
      save();
      return { ok: true, [field]: lib[field].slice() };
    }
    case 'favorites_remove': case 'watchlist_remove': {
      const field = action === 'favorites_remove' ? 'favorites' : 'watchlist';
      const u = needUser(b.uid);
      const sid = str(b.series_id, 60);
      const lib = bridgeLib(u.id);
      lib[field] = lib[field].filter((x) => x !== sid);
      save();
      return { ok: true, [field]: lib[field].slice() };
    }
    default: throw bad('إجراء غير معروف: ' + action);
  }
}
async function firebaseBridgeRoute(req, body) {
  const secret = ENV.INTERNAL_BRIDGE_SECRET || '';
  if (!secret || req.headers['x-sedhok-internal'] !== secret) throw notFound();
  return firebaseBridgeAction(str(body.action, 40), body || {});
}

// ════════════════════════════════════════════════════════════════════════
//  مساعدات النماذج
// ════════════════════════════════════════════════════════════════════════
let REQ_BASE = PUBLIC_URL; // يُحدَّث لكل طلب (ملفات /uploads تُرجَع كروابط مطلقة)
function absUrl(u) {
  if (!u) return u;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('/uploads/')) return REQ_BASE + u;
  return u;
}
/** رابط http/https فقط (أو /uploads/ محلي). يمنع javascript: وغيره */
function safeUrl(u) {
  const s = str(u, 2048);
  if (!s) return '';
  // رابط مطلق لملف مرفوع على هذا الخادم يُحفظ كمسار نسبي (يصمد إن تغيّر النطاق)
  const up = /^https?:\/\/[^\/\s]+(\/uploads\/[\w.\-]+)$/i.exec(s);
  if (up && REQ_BASE && s.toLowerCase().startsWith(REQ_BASE.toLowerCase() + '/')) return up[1];
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  if (/^\/uploads\/[\w.\-]+$/.test(s)) return s;
  return '';
}
function badgeKey(v) {
  if (v === true) return 'blue';
  const t = str(v).toLowerCase();
  if (['purple', 'violet', 'بنفسجي'].includes(t)) return 'purple';
  if (['blue', 'verified', 'أزرق'].includes(t)) return 'blue';
  if (['yellow', 'gold', 'أصفر'].includes(t)) return 'yellow';
  return 'none';
}
const userById = (id) => db.users.find((u) => u.id === id);

// ───────── التوثيق: أزرق (بطلب بعد الشروط) · أصفر (100 ساعة مشاهدة تلقائياً) · بنفسجي (فريق Sedhok فقط) ─────────
const YELLOW_WATCH_SECS = 100 * 3600;
const VERIFY_MIN_WATCH_SECS = 3600;   // ساعة مشاهدة على الأقل لطلب الأزرق
const VERIFY_MIN_ACCOUNT_DAYS = 7;
// ───────── مجاميع المشاهدة (مصدرها السيرفر) ─────────
// chapters_read و reading_seconds في GET /users/:id يحسبهما السيرفر من:
//   1) POST /watch/progress  ← المصدر الأساسي: u.wstats = { secs:{سلسلة:ثوانٍ}, done:{سلسلة:[مفاتيح الحلقات المكتملة]} }
//      (الثواني = فرق موضع التشغيل بين نداءين، محدود بالزمن الفعلي المنقضي؛ الحلقة المكتملة = 92% فأكثر كما في التطبيق).
//   2) POST /library/sync  ← احتياطي/توافق مع النسخ القديمة (اتحاد الحلقات، وأكبر قيمة للثواني لكل مسلسل).
// WATCH_TRUST_SYNC=0 يلغي المصدر (2) كلياً فلا يعتمد الرقم على ما يرسله الهاتف.
const WATCH_TRUST_SYNC = ENV.WATCH_TRUST_SYNC !== '0';
const WATCH_DONE_RATIO = 0.92;           // نفس عتبة saveWatch في التطبيق
const WATCH_FIRST_CREDIT_MS = 30000;     // أقصى رصيد لأول نداء عن حلقة (قد يكون استئنافاً من منتصفها)
const WATCH_MAX_CREDIT_MS = 300000;      // أقصى رصيد لنداء واحد
const WATCH_DONE_KEEP = 5000;            // أقصى حلقات مكتملة محفوظة لكل مسلسل
const n0 = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
function wstatsOf(u) {
  if (!u.wstats || typeof u.wstats !== 'object') u.wstats = {};
  if (!isObj(u.wstats.secs)) u.wstats.secs = {};
  if (!isObj(u.wstats.done)) u.wstats.done = {};
  return u.wstats;
}
/** {chapters, secs}: عدد الحلقات المشاهَدة (بلا تكرار) وإجمالي ثواني المشاهدة، للعضو u */
function activityTotals(u) {
  const lib = (WATCH_TRUST_SYNC && db.libraries && db.libraries[u.id]) || {};
  const ws = u.wstats || {}; const wsecs = ws.secs || {}; const wdone = ws.done || {};
  const lsecs = lib.reading_seconds || {}; const lread = lib.read_chapters || {};
  let chapters = 0; let secs = 0;
  for (const sid of new Set([...Object.keys(wsecs), ...Object.keys(wdone), ...Object.keys(lsecs), ...Object.keys(lread)])) {
    secs += Math.max(n0(wsecs[sid]), n0(lsecs[sid]));
    chapters += new Set([...(Array.isArray(wdone[sid]) ? wdone[sid] : []), ...(Array.isArray(lread[sid]) ? lread[sid] : [])]).size;
  }
  return { chapters, secs };
}
function watchSecsOf(u) {
  if (u.watch_secs === undefined) u.watch_secs = activityTotals(u).secs;
  return u.watch_secs;
}
// ───────── الأختام وسلاسل الأيام: يحسبها السيرفر ويمنحها وحده ─────────
// الهاتف لا يستطيع كتابة: stamps / best_streak / best_day_chapters / night_seconds / read_days / companion_streak.
// المصدر الوحيد: POST /watch/progress (ثوانٍ موثّقة بالزمن الفعلي) + قوائم المكتبة المحفوظة في الحساب.
const STAMP_DEFS = [
  ['first_stamp', 'chapters', 1], ['chapters_10', 'chapters', 10], ['chapters_50', 'chapters', 50], ['chapters_200', 'chapters', 200], ['chapters_500', 'chapters', 500],
  ['time_60', 'minutes', 60], ['time_600', 'minutes', 600], ['time_3000', 'minutes', 3000],
  ['streak_3', 'streak', 3], ['streak_7', 'streak', 7], ['streak_30', 'streak', 30], ['streak_100', 'streak', 100],
  ['started_5', 'started', 5], ['started_20', 'started', 20],
  ['follow_1', 'followed', 1], ['follow_10', 'followed', 10], ['fav_5', 'favorites', 5],
  ['rec_1', 'recommended', 1], ['rec_5', 'recommended', 5],
  ['night_30', 'nightMinutes', 30], ['marathon_5', 'bestDayChapters', 5],
].map(([id, stat, target]) => ({ id, stat, target }));
const STAMP_DAY_MIN_SECS = 60;        // اليوم يُحتسب في السلسلة إذا شاهد فيه 60 ثانية موثّقة على الأقل
const STAMP_DAYS_KEEP = 400;
const STAMP_EP_MIN_RATIO = 0.4;       // الحلقة لا تُحتسب مكتملة إلا إذا وُثّق مشاهدة 40% منها فعلياً
const STAMP_EP_MIN_UNKNOWN_MS = 120000;
// my_ratings: مصدره الوحيد جدول db.ratings (يُبنى عند كل قراءة ولا يُخزَّن نسخة ثانية في app_state)
// companion_xp: يُخزَّن في user.companion.xp ويُقبل بقاعدة «الأكبر يفوز» (انظر companionXpOf / mergeCompanionXp)
const SERVER_OWNED_STATE_KEYS = ['stamps', 'best_streak', 'best_day_chapters', 'night_seconds', 'read_days', 'companion_streak', 'companion_day', 'my_ratings', 'companion_xp'];
const COMPANION_XP_MAX = 10000;       // سقف معقول (أعلى مستوى في التطبيق عند 120 نقطة)
const COMPANION_CHECKIN_XP = 8;       // نقاط الزيارة اليومية الأولى (نفس قيمة التطبيق)
const companionOf = (u) => (isObj(u.companion) ? u.companion : (u.companion = { day: '', streak: 0 }));
/** نقاط الرفيق المحفوظة؛ تُرحَّل منها القيمة القديمة المخزّنة في app_state مرة واحدة */
function companionXpOf(u) {
  const c = companionOf(u);
  if (isObj(u.app_state) && 'companion_xp' in u.app_state) {
    c.xp = Math.max(n0(c.xp), Math.min(COMPANION_XP_MAX, n0(u.app_state.companion_xp)));
    delete u.app_state.companion_xp;
  }
  c.xp = Math.min(COMPANION_XP_MAX, n0(c.xp));
  return c.xp;
}
/** السيرفر يقبل الرقم الأكبر الذي يرسله التطبيق (لا ينقص أبداً، ولا يتجاوز السقف) */
function mergeCompanionXp(u, v) {
  const n = Number(v);
  const cur = companionXpOf(u);
  if (!Number.isFinite(n)) return cur;
  const c = companionOf(u);
  c.xp = Math.max(cur, Math.min(COMPANION_XP_MAX, n0(n)));
  return c.xp;
}
/** تقييماتي {series_id: 1..10} تُبنى من جدول التقييمات الأصلي فقط (بلا نسخة مكررة) */
function myRatingsOf(u) {
  const out = {}; let n = 0;
  for (const [sid, m] of Object.entries(db.ratings || {})) {
    if (!m || m[u.id] === undefined) continue;
    const r = toInt(m[u.id], 0); if (r < 1 || r > 10) continue;
    if (!seriesById(sid)) continue;
    out[sid] = r;
    if (++n >= 500) break;
  }
  return out;
}
const clampTz = (v) => Math.max(-720, Math.min(840, toInt(v, 0)));
const dayKeyAt = (t, tz) => new Date(t + tz * 60000).toISOString().slice(0, 10);
function currentStreakOf(ws, t) {
  const tz = clampTz(ws.tz); const d = isObj(ws.dsecs) ? ws.dsecs : {};
  const has = (k) => (Number(d[k]) || 0) >= STAMP_DAY_MIN_SECS;
  let ts = t; let k = dayKeyAt(ts, tz);
  if (!has(k)) { ts -= 86400000; k = dayKeyAt(ts, tz); }
  let n = 0;
  while (has(k) && n < 4000) { n++; ts -= 86400000; k = dayKeyAt(ts, tz); }
  return n;
}
function stampStatsOf(u) {
  const ws = wstatsOf(u); const lib = bridgeLib(u.id); const t = now();
  let chapters = 0; let secs = 0; let started = 0;
  for (const v of Object.values(ws.done)) chapters += Array.isArray(v) ? v.length : 0;
  for (const v of Object.values(ws.secs)) { const n = Number(v) || 0; secs += n; if (n >= 60) started++; }
  const alive = (a) => new Set((Array.isArray(a) ? a : []).map(String).filter((x) => seriesById(x))).size;
  const cur = currentStreakOf(ws, t);
  return {
    chapters, minutes: Math.floor(secs / 60), started, followed: alive(lib.followed), favorites: alive(lib.favorites), recommended: alive(lib.recommended),
    streak: Math.max(cur, n0(ws.best_streak)), current_streak: cur, nightMinutes: Math.floor(n0(ws.night_secs) / 60), bestDayChapters: n0(ws.best_day), secs,
  };
}
/** يمنح الأختام المستحقة (ولا يسحبها أبداً). يعيد معرّفات الأختام الجديدة. */
function grantStamps(u) {
  const t = now(); const st = stampStatsOf(u); const ws = wstatsOf(u);
  if (st.current_streak > n0(ws.best_streak)) ws.best_streak = st.current_streak;
  if (!isObj(u.stamps)) u.stamps = {};
  const fresh = [];
  for (const d of STAMP_DEFS) if (!u.stamps[d.id] && (st[d.stat] || 0) >= d.target) { u.stamps[d.id] = t; fresh.push(d.id); }
  return fresh;
}
/** الحقول التي يملكها السيرفر وحده، تُدمج في /users/me/state فتتغلّب على أي شيء قديم محفوظ من الهاتف */
function serverOwnedState(u) {
  grantStamps(u);
  const ws = wstatsOf(u); const st = stampStatsOf(u); const c = isObj(u.companion) ? u.companion : {};
  const days = Object.keys(isObj(ws.dsecs) ? ws.dsecs : {}).filter((k) => (Number(ws.dsecs[k]) || 0) >= STAMP_DAY_MIN_SECS).sort();
  return {
    stamps: { ...u.stamps }, best_streak: st.streak, best_day_chapters: st.bestDayChapters, night_seconds: n0(ws.night_secs),
    read_days: days, companion_streak: n0(c.streak), companion_day: c.day || '',
    companion_xp: companionXpOf(u), my_ratings: myRatingsOf(u),
    stamp_stats: { chapters: st.chapters, minutes: st.minutes, started: st.started, followed: st.followed, favorites: st.favorites, recommended: st.recommended, streak: st.streak, current_streak: st.current_streak, nightMinutes: st.nightMinutes, bestDayChapters: st.bestDayChapters },
  };
}
/** العلامة الفعلية: البنفسجي يمنحه الأدمن فقط ويتقدّم، ثم الأصفر تلقائياً عند 100 ساعة، ثم المخزَّنة */
function effBadge(u) {
  const b = (u && u.badge) || 'none';
  if (b === 'purple') return 'purple';
  if (u && watchSecsOf(u) >= YELLOW_WATCH_SECS) return 'yellow';
  return b;
}
/** شروط الأزرق (نفس شروط التطبيق). أول 7 = الصورة والمعلومات الشخصية */
function verifyChecks(u) {
  const e = u.extras || {}; const has = (v) => str(v).length > 0;
  const days = u.created_at ? Math.floor((now() - u.created_at) / 86400000) : 9999;
  return [
    { key: 'avatar', label: 'صورة بروفايل شخصية', ok: has(u.avatar_url) },
    { key: 'name', label: 'اسم حقيقي (3 أحرف فأكثر)', ok: str(u.name).length >= 3 && u.name !== 'مشاهد Sedhok' },
    { key: 'bio', label: 'نبذة تعريفية (15 حرفاً فأكثر)', ok: str(u.bio).length >= 15 },
    { key: 'country', label: 'الدولة', ok: has(e.country) },
    { key: 'city', label: 'المدينة', ok: has(e.city) },
    { key: 'birthday', label: 'تاريخ الميلاد', ok: has(e.birthday) },
    { key: 'gender', label: 'الجنس', ok: has(e.gender) },
    { key: 'age', label: 'مضى على حسابك ' + VERIFY_MIN_ACCOUNT_DAYS + ' أيام', ok: days >= VERIFY_MIN_ACCOUNT_DAYS },
    { key: 'watch', label: 'شاهدت ساعة واحدة على الأقل', ok: watchSecsOf(u) >= VERIFY_MIN_WATCH_SECS },
  ];
}
const seriesById = (id) => db.series.find((s) => s.id === id);
const isHidden = (id) => db.settings.hidden.includes(id);
const visibleSeries = () => db.series.filter((s) => !isHidden(s.id));

function userPublic(u, withEmail) {
  const o = { id: u.id, name: u.name, avatar_url: absUrl(u.avatar_url || ''), bio: u.bio || '', badge: effBadge(u), joined: u.joined || '' };
  if (withEmail) { o.email = u.email || ''; o.is_admin = false; }
  return o;
}
function authorInfo(userId, fallbackName) {
  const u = userById(userId);
  return { author: u ? u.name : (fallbackName || 'مشاهد'), author_id: userId || '', badge: u ? effBadge(u) : 'none', author_avatar: u ? absUrl(u.avatar_url || '') : '' };
}

/** تقييم العمل: متوسط تقييمات المستخدمين مع احتساب تقييم الأدمن كأنه 10 أصوات */
function effectiveRating(s) {
  const r = db.ratings[s.id];
  const vals = r ? Object.values(r) : [];
  const base = s.rating || 0;
  if (!vals.length) return base;
  const sum = vals.reduce((a, b) => a + b, 0);
  const w = base > 0 ? 10 : 0;
  return Math.round(((base * w + sum) / (w + vals.length)) * 100) / 100;
}
function seriesPublic(s) {
  const eps = db.episodes[s.id];
  return {
    id: s.id, title: s.title, cover: absUrl(s.cover) || null, type: s.type, status: s.status,
    episodes: eps && eps.length ? eps.length : s.episodes || 0, rating: effectiveRating(s),
    rating_count: db.ratings[s.id] ? Object.keys(db.ratings[s.id]).length : 0, views: s.views || 0,
    genres: s.genres || [], synopsis: s.synopsis || '', is_new: !!s.is_new, notify: s.notify !== false, year: s.year, seasons: s.seasons || 1,
    country: s.country || '', qualities: s.qualities || [], cast: s.cast || [],
  };
}
function episodePublic(e) {
  return {
    number: e.number, season: e.season, key: e.season * 10000 + e.number, title: e.title, description: e.description || '',
    duration: e.duration || 0, thumb: absUrl(e.thumb) || null, date: e.date || '', is_new: !!e.is_new,
    sources: (e.sources || []).map((x) => ({ quality: x.quality, url: x.url, size_mb: x.size_mb || 0 })),
    subtitles: (e.subtitles || []).map((x) => ({ lang: x.lang, url: x.url, label: x.label || '' })),
    player_url: e.player_url || '',
    doodstream_url: e.doodstream_url || '',
    player_urls: e.player_urls || {},
    download_urls: e.download_urls || {},
    intro_start: e.intro_start || 0,
    intro_end: e.intro_end || 0,
  };
}

/** يقبل sources كقائمة أو خريطة {"720p":"url"} أو رابطاً واحداً (يصبح جودة «auto») */
function normSources(raw, single) {
  const out = [];
  if (Array.isArray(raw)) {
    for (const e of raw) {
      if (!isObj(e)) continue;
      const url = safeUrl(e.url || e.src || e.link);
      if (!url) continue;
      out.push({ quality: str(e.quality || e.label || e.q || 'auto', 20), url, size_mb: Math.max(0, toInt(e.size_mb || e.size || e.mb, 0)) });
    }
  } else if (isObj(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      const url = safeUrl(isObj(v) ? v.url || v.src : v);
      if (url) out.push({ quality: str(k, 20), url, size_mb: isObj(v) ? Math.max(0, toInt(v.size_mb || v.size, 0)) : 0 });
    }
  }
  if (!out.length && single) { const u = safeUrl(single); if (u) out.push({ quality: 'auto', url: u, size_mb: 0 }); }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.quality) ? false : (seen.add(x.quality), true))).sort((a, b) => qHeight(a.quality) - qHeight(b.quality));
}
function normSubtitles(raw) {
  const out = [];
  if (Array.isArray(raw)) {
    for (const e of raw) {
      if (!isObj(e)) continue;
      const url = safeUrl(e.url || e.src || e.link);
      if (url) out.push({ lang: str(e.lang || e.language || e.code, 10).toLowerCase(), url, label: str(e.label || e.name || e.title, 40) });
    }
  } else if (isObj(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      const url = safeUrl(isObj(v) ? v.url : v);
      if (url) out.push({ lang: str(k, 10).toLowerCase(), url, label: isObj(v) ? str(v.label || v.name, 40) : '' });
    }
  }
  return out;
}
/** معرّفات المشغلات الـ27 المسموحة في player_urls (مطابقة لـ PlayerRegistry في التطبيق) */
const PLAYER_IDS = ['mp4plus', 'anafast', 'streamzo', 'anaplayer', 'vidmoly', 'arabhd', 'estream', 'okhd', 'film77', 'cimanow', 'vdesk', 'vidspeed', 'vidoba', 'cdnplus', 'ok.ru', 'youdbox', 'filemoon', 'mixdrop', 'fembed', 'voe', 'streamwish', 'vidshare', 'vidbm', 'extreamnow', 'ryderjet', 'hgcloud', 'ghbrisk'];
const PLAYER_LABELS = { mp4plus: 'MP4Plus', anafast: 'AnaFast', streamzo: 'Streamzo', anaplayer: 'AnaPlayer', vidmoly: 'VidMoly', arabhd: 'Arab HD', estream: 'estream', okhd: 'OKHD', film77: 'Film77', cimanow: 'Cima Now', vdesk: 'VDesk', vidspeed: 'VidSpeed', vidoba: 'Vidoba', cdnplus: 'CDNPlus', 'ok.ru': 'OK.ru', youdbox: 'Youdbox', filemoon: 'FileMoon', mixdrop: 'MixDrop', fembed: 'Fembed', voe: 'VOE', streamwish: 'StreamWish', vidshare: 'VidShare', vidbm: 'VidBM', extreamnow: 'ExtreamNow', ryderjet: 'Ryderjet', hgcloud: 'HGCloud', ghbrisk: 'Ghbrisk' };
/** يطبّع خريطة player_urls: مفاتيح من القائمة المسموحة فقط وقيم http(s) صالحة (safeUrl).
    غياب الحقل في التحديث الجزئي يُبقي القيمة السابقة (مثل doodstream_url). */
function normPlayerUrls(raw, prev) {
  if (raw === undefined) return prev && prev.player_urls ? { ...prev.player_urls } : {};
  if (!isObj(raw)) return {};
  const out = {};
  for (const id of PLAYER_IDS) {
    const url = safeUrl(raw[id]);
    if (url) out[id] = url;
  }
  return out;
}
/** يطبّع خريطة download_urls: نفس قواعد player_urls (قائمة مسموحة + safeUrl
    + إبقاء السابق عند غياب الحقل في التحديث الجزئي). */
function normDownloadUrls(raw, prev) {
  if (raw === undefined) return prev && prev.download_urls ? { ...prev.download_urls } : {};
  if (!isObj(raw)) return {};
  const out = {};
  for (const id of PLAYER_IDS) {
    const url = safeUrl(raw[id]);
    if (url) out[id] = url;
  }
  return out;
}
/** توقيت مقدمة الحلقة بالثواني. غياب الحقلين في التحديث الجزئي يُبقي السابق؛ نهاية ≤ بداية = بلا مقدمة (0,0). */
function normIntro(b, prev) {
  const sec = (k) => clamp(toInt(b[k] !== undefined ? b[k] : (prev && prev[k]) || 0, 0), 0, 86400);
  const start = sec('intro_start'); const end = sec('intro_end');
  return end > start ? { intro_start: start, intro_end: end } : { intro_start: 0, intro_end: 0 };
}
function normEpisode(b, prev) {
  const number = toInt(b.number ?? b.episode ?? (prev && prev.number), 0);
  const season = toInt(b.season ?? (prev && prev.season), 1) || 1;
  if (number < 1) throw bad('رقم الحلقة يجب أن يكون 1 فأكثر');
  const player = b.player_url !== undefined || b.player !== undefined || b.embed !== undefined ? str(b.player_url || b.player || b.embed, 2048) : (prev ? prev.player_url : '');
  if (player && !safeUrl(player) && !/^<iframe/i.test(player)) throw bad('رابط المشغّل يجب أن يبدأ بـ http:// أو https://');
  const dood = b.doodstream_url !== undefined ? str(b.doodstream_url, 2048) : (prev && prev.doodstream_url) || '';
  if (dood && !/^https?:\/\/[^\s]+$/i.test(dood)) throw bad('رابط DoodStream يجب أن يبدأ بـ http:// أو https://');
  const playerUrls = normPlayerUrls(b.player_urls, prev);
  const downloadUrls = normDownloadUrls(b.download_urls, prev);
  const hasSources = b.sources !== undefined || b.qualities !== undefined || b.url !== undefined || b.video_url !== undefined || b.video !== undefined || b.link !== undefined;
  const sources = hasSources
    ? normSources(b.sources ?? b.qualities, b.url || b.video_url || b.video || b.link)
    : (prev ? prev.sources : []);
  if (hasSources) {
    const given = Array.isArray(b.sources ?? b.qualities) ? (b.sources ?? b.qualities).length : isObj(b.sources ?? b.qualities) ? Object.keys(b.sources ?? b.qualities).length : 0;
    if (given > sources.length) throw bad('روابط الجودات يجب أن تبدأ بـ http:// أو https://');
  }
  const subtitles = b.subtitles !== undefined || b.subs !== undefined ? normSubtitles(b.subtitles ?? b.subs) : (prev ? prev.subtitles : []);
  const th = b.thumb !== undefined || b.thumbnail !== undefined || b.image !== undefined ? safeUrl(b.thumb || b.thumbnail || b.image) : (prev ? prev.thumb : '');
  return {
    number, season,
    title: str(b.title ?? b.name ?? (prev && prev.title), 200) || ('الحلقة ' + number),
    description: str(b.description ?? b.synopsis ?? (prev ? prev.description : ''), 3000),
    duration: Math.max(0, toInt(b.duration ?? b.minutes ?? (prev ? prev.duration : 0), 0)),
    thumb: th || '',
    date: str(b.date ?? (prev ? prev.date : ''), 40) || dateLabel(now()),
    is_new: b.is_new !== undefined || b.new !== undefined ? bool(b.is_new ?? b.new) : (prev ? !!prev.is_new : true),
    sources, subtitles, player_url: player, doodstream_url: dood, player_urls: playerUrls, download_urls: downloadUrls,
    ...normIntro(b, prev),
    added_at: prev && prev.added_at ? prev.added_at : now(),
  };
}
const sortEpisodes = (l) => l.sort((a, b) => (a.season !== b.season ? a.season - b.season : a.number - b.number));

/** مزامنة عدد الحلقات والمواسم والجودات في العمل بعد أي تغيير على حلقاته */
function syncSeriesFromEpisodes(id) {
  const s = seriesById(id);
  if (!s) return;
  const eps = db.episodes[id] || [];
  let seasons = 1; const qs = new Set();
  for (const e of eps) {
    if (e.season > seasons) seasons = e.season;
    for (const v of e.sources || []) if (v.url && v.quality && v.quality !== 'auto') qs.add(v.quality);
  }
  s.episodes = eps.length; s.seasons = seasons;
  if (qs.size) s.qualities = [...qs].sort((a, b) => qHeight(a) - qHeight(b));
}

function normSeries(b, prev) {
  const title = str(b.title ?? (prev && prev.title), 200);
  if (!title) throw bad('أدخل عنوان العمل');
  const p = prev || {};
  const pick = (k, d) => (b[k] !== undefined ? b[k] : p[k] !== undefined ? p[k] : d);
  const cover = b.cover !== undefined ? safeUrl(b.cover) : (p.cover || '');
  const q = strList(pick('qualities', [])).sort((a, c) => qHeight(a) - qHeight(c));
  return {
    id: p.id || str(b.id, 60) || uid('s'),
    title, cover, type: str(pick('type', db.settings.types[0] || 'مسلسل عربي'), 60), status: str(pick('status', 'مستمر'), 30),
    episodes: Math.max(0, toInt(pick('episodes', 0), 0)), seasons: Math.max(1, toInt(pick('seasons', 1), 1)),
    rating: clamp(toNum(pick('rating', 0), 0), 0, 10), views: Math.max(0, toInt(pick('views', 0), 0)),
    genres: strList(pick('genres', [])), synopsis: str(pick('synopsis', ''), 5000), is_new: bool(pick('is_new', false)), notify: bool(pick('notify', true)),
    year: toInt(pick('year', new Date().getFullYear()), new Date().getFullYear()), country: str(pick('country', ''), 60),
    qualities: q, cast: strList(pick('cast', [])), created_at: p.created_at || now(),
  };
}

function getLibrary(userId) {
  if (!db.libraries[userId]) db.libraries[userId] = { followed: [], read_chapters: {}, progress: {}, reading_seconds: {}, recommended: [], lists: [] };
  return db.libraries[userId];
}

function ensureTeamUser() {
  if (!userById('u_team')) {
    db.users.push({ id: 'u_team', name: 'فريق Sedhok', email: '', pass: '', avatar_url: '', bio: 'الحساب الرسمي لفريق Sedhok.', badge: 'purple', banned: false, joined: 'منذ البداية', created_at: now(), system: true });
  }
}

// ════════════════════════════════════════════════════════════════════════
//  بيانات تجريبية (SEED_DEMO=1 أو من لوحة الأدمن ← الإعدادات ← إعادة البيانات التجريبية)
// ════════════════════════════════════════════════════════════════════════
const DEMO_VIDEO = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
const DEMO_SERIES = [
  ['m1', 'ظلال الصحراء', 'مسلسل عربي', 'السعودية', 2025, 30, 2, 1250000, 9.5, ['144p', '320p', '720p', '1080p'], ['دراما', 'إثارة', 'تاريخي'], 0, 'في قلب الصحراء، تتقاطع مصائر ثلاث عائلات حول بئر قديم يخبّئ سرّاً يهدد حدود القبائل. صراع على الأرض والشرف والذاكرة.'],
  ['m2', 'ليالي الياسمين', 'مسلسل عربي', 'لبنان', 2024, 30, 1, 842000, 9.1, ['144p', '320p', '720p'], ['رومانسي', 'دراما'], 0, 'طبيبة عائدة إلى مدينتها القديمة تلتقي بحبّها الأول في ظروف لم تتوقعها، وبين الماضي والحاضر تتشابك الحكايات.'],
  ['m3', 'سلطان الغروب', 'مسلسل تركي', 'تركيا', 2023, 60, 3, 2100000, 8.8, ['144p', '320p', '720p', '1080p'], ['دراما', 'تاريخي', 'انتقام'], 0, 'حين يسقط القصر في ليلة واحدة، يعود الوريث المنسيّ بهويّة جديدة ليستعيد عرشاً بُني على الخيانة.'],
  ['m4', 'Silent Harbor', 'مسلسل أجنبي', 'الولايات المتحدة', 2022, 24, 2, 3400000, 8.4, ['320p', '720p', '1080p'], ['غموض', 'جريمة', 'إثارة'], 0, 'محقّقة تصل إلى ميناء صغير هادئ، فتكتشف أن كل سكانه يخفون الحقيقة نفسها عن اختفاء عامل قبل عشرين عاماً.'],
  ['m5', 'Seoul Midnight', 'مسلسل كوري', 'كوريا الجنوبية', 2026, 16, 1, 96000, 7.0, ['144p', '320p', '720p'], ['رومانسي', 'غموض'], 1, 'مصمّمة أزياء تعمل ليلاً في ورشة قديمة، وكل فستان تخيطه يكشف سرّاً عن زبونه الذي لم يلتقِ بها قط.'],
  ['m6', 'قلب الحجر', 'مسلسل تركي', 'تركيا', 2026, 40, 2, 410000, 8.2, ['144p', '320p', '720p', '1080p'], ['رومانسي', 'دراما'], 1, 'قصر حجري على الساحل يجمع عائلتين متخاصمتين، وزواج مدبّر يضع قلبين في مواجهة إرث من الثأر.'],
  ['m7', 'The Last Signal', 'مسلسل أجنبي', 'المملكة المتحدة', 2021, 10, 1, 276000, 9.26, ['720p', '1080p'], ['خيال علمي', 'إثارة'], 0, 'فريق مراقبة يلتقط إشارة من المستقبل تحذّر من حدثٍ يقع بعد ساعات، وكلما حاولوا منعه اقترب أكثر.'],
  ['m8', 'Iron Orchard', 'مسلسل أجنبي', 'الولايات المتحدة', 2024, 36, 3, 735000, 8.9, ['144p', '320p', '720p', '1080p'], ['أكشن', 'دراما', 'جريمة'], 0, 'عائلة تدير بستاناً ريفياً تخفي تحت أشجاره إمبراطورية تهريب، وابنهم الأصغر يقرّر كسر القاعدة الأولى.'],
  ['m9', 'Moonlit Palace', 'مسلسل كوري', 'كوريا الجنوبية', 2025, 20, 1, 38000, 6.8, ['320p', '720p', '1080p'], ['تاريخي', 'رومانسي'], 1, 'أميرة تتنكّر في زيّ خادمة لتكشف مؤامرة في القصر، فتجد نفسها أمام حارس يعرف سرّها منذ البداية.'],
  ['m10', 'بيت الحكايات', 'مسلسل عربي', 'مصر', 2020, 15, 1, 188000, 8.0, ['144p', '320p'], ['كوميديا', 'عائلي'], 0, 'عائلة كبيرة تجتمع في بيت الجدّة كل صيف، وكل حكاية تُروى على المائدة تقلب موازين الأسرة رأساً على عقب.'],
];
const DEMO_EP_TITLES = ['البداية', 'وعد قديم', 'الغريب', 'ليلة العاصفة', 'أسرار مدفونة', 'المواجهة', 'ما بعد الصمت', 'خيط رفيع', 'العودة', 'الحقيقة', 'نقطة اللاعودة', 'الوجه الآخر', 'حافة الليل', 'ثمن الولاء', 'خيانة', 'ظلّ الماضي', 'الصفقة', 'الفجر الأخير'];

function seedDemo() {
  const t = now();
  db.series = []; db.episodes = {};
  for (const r of DEMO_SERIES) {
    const [id, title, type, country, year, episodes, seasons, views, rating, qualities, genres, isNew, synopsis] = r;
    db.series.push({ id, title, cover: '', type, status: 'مستمر', episodes, seasons, rating, views, genres, synopsis, is_new: !!isNew, notify: true, year, country, qualities, cast: [], created_at: t });
    const perSeason = Math.ceil(episodes / seasons); const list = []; let g = 0;
    for (let sn = 1; sn <= seasons; sn++) {
      for (let n = 1; n <= perSeason && g < episodes; n++) {
        g++;
        const dur = 38 + ((g * 7) % 22); const latest = g === episodes;
        list.push({
          number: n, season: sn, title: DEMO_EP_TITLES[(g - 1) % DEMO_EP_TITLES.length],
          description: 'تتصاعد الأحداث في هذه الحلقة بينما تتكشّف خيوط جديدة، ويجد الأبطال أنفسهم أمام قرار يغيّر مسار القصة.',
          duration: dur, thumb: '', date: latest ? dateLabel(t) : '2026/' + pad2(1 + (g % 11)) + '/' + pad2(1 + (g % 27)), is_new: latest,
          sources: [['144p', 2.0], ['320p', 5.1], ['720p', 16.0], ['1080p', 33.0]].filter(([q]) => qualities.includes(q)).map(([q, m]) => ({ quality: q, url: DEMO_VIDEO, size_mb: Math.round(dur * m) })),
          subtitles: [], player_url: '', added_at: latest ? t : t - 40 * 86400000,
        });
      }
    }
    db.episodes[id] = list;
  }
  db.news = [
    { id: 'n1', title: 'إطلاق النسخة التجريبية من Sedhok', body: 'أهلاً بك في Sedhok! هذه نسخة تجريبية لتجربة كل الواجهات قبل الإصدار.', category: 'إعلان', image: '', at: t },
    { id: 'n2', title: 'حلقات جديدة هذا الأسبوع', body: 'تمت إضافة حلقات جديدة لعدة مسلسلات. تابع مسلسلاتك المفضلة لتصلك الإشعارات.', category: 'تحديث', image: '', at: t - 86400000 },
    { id: 'n3', title: 'تحسينات المشاهدة', body: 'المشاهدة عبر المشغّل الخاص والتحميل بأربع جودات عبر المتصفح داخل التطبيق متاحان الآن.', category: 'ميزات', image: '', at: t - 2 * 86400000 },
  ];
  const demoUsers = [
    ['u_nora', 'نورا', 'purple', 'منذ 2023', 'من فريق Sedhok. أحب الفانتازيا والدراما، وأرشّح لكم كل أسبوع عملاً يستحق.'],
    ['u_yaser', 'أبو ياسر', 'blue', 'منذ 2024', 'متابع للمسلسلات منذ 15 عاماً، موثّق ومهتم بالنقاش الهادئ.'],
    ['u_layla', 'ليلى', 'yellow', 'منذ 2024', 'مترجمة معتمدة. أترجم الأعمال الكورية وأحب الرومانسية والفانتازيا.'],
    ['u_saif', 'سيف', 'none', 'منذ 2025', 'أبحث دائماً عن قصة بحبكة محكمة.'],
  ];
  for (const [id, name, badge, joined, bio] of demoUsers) {
    if (!userById(id)) db.users.push({ id, name, email: '', pass: '', avatar_url: '', bio, badge, banned: false, joined, created_at: t, demo: true });
  }
  db.libraries.u_nora = { followed: [], read_chapters: {}, progress: {}, reading_seconds: {}, recommended: ['m1', 'm3', 'm2'], lists: [] };
  db.libraries.u_yaser = { followed: [], read_chapters: {}, progress: {}, reading_seconds: {}, recommended: ['m4', 'm2'], lists: [] };
  db.posts = [
    { id: 'p1', author_id: 'u_nora', tag: 'توصية', body: 'شاهدت الحلقة الأخيرة للتو ولا أصدّق النهاية! أي مسلسل تنصحونني به بعد هذا؟', images: [], poll: null, reactions: {}, base_reactions: { like: 26, love: 15, wow: 7 }, at: t - 3600000 },
    { id: 'p2', author_id: 'u_yaser', tag: 'نقاش', body: 'برأيكم: هل الأفضل مشاهدة المسلسل حلقة حلقة أم إنهاء الموسم دفعة واحدة؟', images: [], reactions: {}, base_reactions: { like: 19, laugh: 8, wow: 4 }, at: t - 3 * 3600000,
      poll: { question: 'ما وقتك المفضل لمشاهدة المسلسلات؟', options: [{ id: 'o1', text: 'في المساء', base: 41 }, { id: 'o2', text: 'في نهاية الأسبوع', base: 27 }, { id: 'o3', text: 'حسب المسلسل', base: 12 }], votes: {} } },
    { id: 'p3', author_id: 'u_layla', tag: 'ترجمة', body: 'ننتظر حلقات جديدة هذا الأسبوع، تابعوا مسلسلاتكم المفضلة لتصلكم الإشعارات.', images: [], poll: null, reactions: {}, base_reactions: { like: 14, love: 8 }, at: t - 26 * 3600000 },
    { id: 'p3b', author_id: 'u_saif', tag: 'ترشيح', body: 'أفضل مسلسلات الغموض التي شاهدتموها هذا العام؟ أبحث عن قصة بحبكة محكمة.', images: [], poll: null, reactions: {}, base_reactions: { like: 11, wow: 6 }, at: t - 27 * 3600000 },
  ];
  db.comments = []; db.ratings = {}; db.broadcasts = []; db.settings.featured = []; db.settings.hidden = [];
  db.reports = (db.reports || []).filter((r) => r.type !== 'post');
}

// ════════════════════════════════════════════════════════════════════════
//  HTTP: قراءة الجسم، multipart، رفع الصور، الردود
// ════════════════════════════════════════════════════════════════════════
function readBody(req, limit) {
  if (req._buf) return Promise.resolve(req._buf); // الجسم قُرئ سابقاً عند محاولة التحويل للسيرفر الآخر
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'الحجم أكبر من المسموح')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/** محلل multipart/form-data بسيط: يعيد {fields, files:{name:[{filename,type,data}]}} */
function parseMultipart(buf, boundary) {
  const fields = {}; const files = {};
  const delim = Buffer.from('--' + boundary);
  let pos = buf.indexOf(delim);
  while (pos !== -1) {
    const next = buf.indexOf(delim, pos + delim.length);
    if (next === -1) break;
    let part = buf.subarray(pos + delim.length, next);
    if (part.subarray(0, 2).toString() === '--') break;
    if (part.subarray(0, 2).toString() === '\r\n') part = part.subarray(2);
    const hEnd = part.indexOf('\r\n\r\n');
    if (hEnd !== -1) {
      const head = part.subarray(0, hEnd).toString('utf8');
      let data = part.subarray(hEnd + 4);
      if (data.length >= 2 && data[data.length - 2] === 13 && data[data.length - 1] === 10) data = data.subarray(0, data.length - 2);
      const nm = /name="([^"]*)"/i.exec(head);
      const fn = /filename="([^"]*)"/i.exec(head);
      const ct = /content-type:\s*([^\r\n]+)/i.exec(head);
      if (nm) {
        if (fn) (files[nm[1]] = files[nm[1]] || []).push({ filename: fn[1], type: ct ? ct[1].trim().toLowerCase() : '', data });
        else fields[nm[1]] = data.toString('utf8');
      }
    }
    pos = next;
  }
  return { fields, files };
}

/** يقرأ الجسم كـ JSON أو urlencoded أو multipart. النتيجة: {body, files} */
async function parseRequest(req, limit) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return { body: {}, files: {} };
  const buf = await readBody(req, ct.startsWith('multipart/') ? MAX_UPLOAD * 6 + 1024 * 1024 : limit);
  if (!buf.length) return { body: {}, files: {} };
  if (ct.startsWith('multipart/form-data')) {
    const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(req.headers['content-type'] || '');
    if (!m) throw bad('multipart غير صالح');
    const r = parseMultipart(buf, m[1] || m[2]);
    return { body: r.fields, files: r.files };
  }
  if (ct.includes('application/x-www-form-urlencoded')) return { body: Object.fromEntries(new URLSearchParams(buf.toString('utf8'))), files: {} };
  try {
    const j = JSON.parse(buf.toString('utf8'));
    return { body: isObj(j) ? j : {}, files: {} };
  } catch { throw bad('JSON غير صالح'); }
}

const IMG_TYPES = {
  png: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  jpg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  gif: (b) => b.length > 6 && b.subarray(0, 3).toString() === 'GIF',
  webp: (b) => b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
};
/** يحفظ صورة مرفوعة (بعد فحص محتواها الحقيقي) ويعيد مسارها /uploads/xxx */
const fmtSize = (n) => (n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' ميغابايت' : Math.round(n / 1024) + ' كيلوبايت');
/** هل الملف صورة متحركة؟ (GIF أو WebP متحرك: VP8X مع علم الحركة) */
function isAnimatedImage(b) {
  if (!b || b.length < 21) return false;
  if (b.subarray(0, 3).toString() === 'GIF') return true;
  return b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' && b.subarray(12, 16).toString() === 'VP8X' && (b[20] & 0x02) === 0x02;
}
const userMax = (f) => (f && f.data && isAnimatedImage(f.data) ? USER_ANIM_MAX : USER_UPLOAD_MAX);
function checkImage(file, max) {
  if (!file || !file.data || !file.data.length) throw bad('ملف فارغ');
  if (file.data.length > max) throw new HttpError(413, 'الصورة أكبر من ' + fmtSize(max) + '، صغّرها ثم أعد المحاولة');
  const ext = Object.keys(IMG_TYPES).find((k) => IMG_TYPES[k](file.data));
  if (!ext) throw bad('الملف ليس صورة مدعومة (png / jpg / gif / webp)');
  return ext;
}
function storeImage(file, max) {
  const ext = checkImage(file, max);
  const name = now().toString(36) + crypto.randomBytes(6).toString('hex') + '.' + ext;
  filePut(name, file.data, MIME[ext]);
  return '/uploads/' + name;
}
/** رفع الأدمن (الحدّ MAX_UPLOAD). لا تمرّر له فهرساً: يُستعمل مع .map(saveImage) */
function saveImage(file) { return storeImage(file, MAX_UPLOAD); }
/** رفع المستخدم العادي: سقف حجم أصغر + حصة يومية (تُسجَّل في سجل العضو فتصمد عبر نسخ Vercel). يتحقق من الكل قبل حفظ أي ملف. */
function saveUserImages(user, list) {
  const files = (list || []).filter(Boolean);
  files.forEach((f) => checkImage(f, userMax(f)));
  const day = new Date().toISOString().slice(0, 10);
  const q = user.upl && user.upl.d === day ? user.upl : { d: day, n: 0, b: 0 };
  const n = q.n + files.length; const b = q.b + files.reduce((a, f) => a + f.data.length, 0);
  if (n > USER_UPLOADS_PER_DAY || b > USER_UPLOAD_BYTES_PER_DAY) throw new HttpError(429, 'وصلت للحد اليومي لرفع الصور، حاول غداً');
  const paths = files.map((f) => storeImage(f, userMax(f)));
  user.upl = { d: day, n, b };
  return paths;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
async function serveUpload(res, name) {
  if (!/^[\w.\-]+$/.test(name)) throw notFound();
  const data = await fileGet(name);
  if (!data) throw notFound();
  const ext = name.split('.').pop().toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': data.length,
    'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': CORS_ORIGIN, 'Content-Security-Policy': "default-src 'none'", 'X-Sedhok-DB': dualMode,
  });
  res.end(data);
}

function send(res, status, data, extra) {
  const body = data === undefined ? '' : JSON.stringify(data);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': CORS_ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'X-Sedhok-DB': dualMode,
  }, extra || {}));
  res.end(body);
}

// ════════════════════════════════════════════════════════════════════════
//  الموجّه (Router) والمصادقة
// ════════════════════════════════════════════════════════════════════════
const routes = [];
/** auth: 'user' (إلزامي) | 'optional' (يتعرّف على المستخدم إن وُجد) | 'admin' | 'none' */
function route(method, pattern, auth, handler) {
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:([a-zA-Z_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, rx, keys, auth, handler, pattern });
}
const GET = (p, a, h) => route('GET', p, a, h);
const POST = (p, a, h) => route('POST', p, a, h);
const PUT = (p, a, h) => route('PUT', p, a, h);
const PATCH = (p, a, h) => route('PATCH', p, a, h);
const DEL = (p, a, h) => route('DELETE', p, a, h);

function bearer(req) {
  const h = String(req.headers.authorization || '');
  return h.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() : '';
}
function identify(req) {
  const tok = bearer(req);
  const out = { user: null, admin: false, apiKey: false };
  if (!tok) return out;
  if (API_KEY && tok.length === API_KEY.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(API_KEY))) { out.apiKey = true; return out; }
  const p = verifyToken(tok);
  if (!p) return out;
  if (p.adm) { out.admin = p.sub === db.admin.user && p.v === (db.admin.v || 0); return out; }
  const u = userById(p.sub);
  if (u && !u.deleted && (p.pv || 0) === (u.pv || 0)) out.user = u;
  return out;
}

// حد معدل بسيط (لكل IP) لمسارات الدخول وكلمات المرور
const attempts = new Map();
function rateLimit(ip, key, max, windowMs) {
  const k = key + '|' + ip; const t = now();
  const a = (attempts.get(k) || []).filter((x) => t - x < windowMs);
  if (a.length >= max) throw new HttpError(429, 'محاولات كثيرة. حاول لاحقاً.');
  a.push(t); attempts.set(k, a);
}
setInterval(() => { const t = now(); for (const [k, v] of attempts) if (!v.some((x) => t - x < 3600000)) attempts.delete(k); }, 600000).unref();

function isPrivateIp(ip) {
  const s = String(ip || '').toLowerCase().replace(/^::ffff:/, '');
  if (s === '::1' || /^f[cd][0-9a-f]{2}:/.test(s) || s.startsWith('fe80:')) return true;
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(s);
  if (!m) return false;
  const a = +m[1]; const b = +m[2];
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254);
}
/** عنوان العميل بلا ثقة عمياء بـ X-Forwarded-For (أول قيمة يضعها العميل نفسه فيزوّرها ليتجاوز حدّ المعدّل).
 *  نقرأ القيمة التي أضافها البروكسي الموثوق (من اليمين). بلا بروكسي: عنوان الاتصال المباشر. */
function clientIp(req) {
  const sock = String(req.socket.remoteAddress || '');
  const hdr = (k) => String(req.headers[k] || '').split(',')[0].trim();
  if (ENV.VERCEL) { const v = hdr('x-vercel-forwarded-for') || hdr('x-real-ip'); if (v) return v; }
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
  const hops = TRUST_PROXY_HOPS !== null ? TRUST_PROXY_HOPS : (ENV.VERCEL || isPrivateIp(sock) ? 1 : 0); // اتصال من شبكة خاصة = بروكسي استضافة
  if (hops > 0 && parts.length) return parts[Math.max(0, parts.length - hops)];
  return sock;
}
function baseUrl(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || (req.socket.encrypted ? 'https' : 'http');
  return proto + '://' + (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:' + PORT);
}

function userSession(u) {
  return signToken({ sub: u.id, pv: u.pv || 0 }, TOKEN_TTL_USER);
}
function adminSession() {
  return signToken({ sub: db.admin.user, adm: 1, v: db.admin.v || 0 }, TOKEN_TTL_ADMIN);
}
const needUser = (ctx) => { if (!ctx.user) throw unauthorized(); return ctx.user; };
function needActive(ctx) {
  const u = needUser(ctx);
  if (u.banned) throw forbidden('حسابك محظور');
  return u;
}

// ════════════════════════════════════════════════════════════════════════
//  [1] النظام
// ════════════════════════════════════════════════════════════════════════
GET('/', 'none', () => ({ name: 'Sedhok API', status: 'ok', admin: '/admin', health: '/health' }));
GET('/health', 'none', () => ({ ok: true, role: SERVER_ROLE, peer: PEER_URL ? (peerDownUntil > now() ? 'down' : 'up') : 'none', storage: MONGO_ON ? 'mongo' : (PG ? 'neon' : 'file'), runtime: SERVERLESS ? 'serverless' : 'server', time: new Date().toISOString(), series: db.series.length, users: db.users.length, db: dualMode, neon: dualStatus().neon, mongo: dualStatus().mongo }));
/** أحدث إصدار للتطبيق (عام، بلا مفتاح API). يُقرأ من db.settings.app_version إن وُجد وإلا القيم الافتراضية. */
const APP_VERSION_DEFAULT = {
  latest_version: '1.1.0', build_number: 60, force_update: false, notes: '',
  download_url: 'https://github.com/foutani500-rgb/sedhok-releases/releases/download/v1.1.0/sedhok-arm64-v8a.apk',
};
GET('/app-version', 'none', () => {
  const v = isObj(db.settings.app_version) ? db.settings.app_version : {};
  const d = APP_VERSION_DEFAULT;
  const build = Number(v.build_number);
  return {
    latest_version: str(v.latest_version, 40) || d.latest_version,
    build_number: Number.isFinite(build) && v.build_number !== '' && v.build_number != null ? Math.trunc(build) : d.build_number,
    download_url: str(v.download_url, 2048) || d.download_url,
    force_update: bool(v.force_update, d.force_update),
    notes: v.notes == null ? d.notes : str(v.notes, 2000),
  };
});
/** تحديث رقم إصدار التطبيق (يستدعيه سير عمل البناء تلقائياً بعد كل بناء ناجح). يحفظ في db.settings.app_version فيتزامن إلى Mongo ثم Neon عبر save(). */
POST('/admin/app-version', 'admin', ({ body }) => {
  const v = str(body.latest_version, 40).replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v)) throw bad('latest_version غير صالح (مثال: 1.1.0)');
  const build = Number(body.build_number);
  if (!Number.isFinite(build) || build < 0) throw bad('build_number غير صالح');
  const url = str(body.download_url, 2048);
  if (!/^https:\/\//.test(url)) throw bad('download_url يجب أن يبدأ بـ https://');
  db.settings.app_version = {
    latest_version: v,
    build_number: Math.trunc(build),
    download_url: url,
    force_update: bool(body.force_update, false),
    notes: body.notes == null ? '' : str(body.notes, 2000),
  };
  save();
  return { ok: true, app_version: db.settings.app_version };
});
// قاعدة البيانات المزدوجة: حالة مفصلة (أدمن) + جسر Firebase الداخلي + عدّ رخيص للتحقق.
GET('/admin/db-status', 'admin', async () => dualStatusVerbose());
GET('/admin/series/:id/episodes/count', 'admin', ({ params }) => {
  const s = seriesById(params.id);
  if (!s) throw notFound('المسلسل غير موجود');
  return { ok: true, series_id: s.id, count: (db.episodes[s.id] || []).length };
});
POST('/_internal/firebase', 'none', async ({ req, body }) => firebaseBridgeRoute(req, body || {}));
/** إعدادات عامة (التطبيق الحالي يضبطها محلياً؛ متاحة لأي نسخة تريد قراءتها من السيرفر) */
const socialLinks = () => ({ facebook: str((db.settings.social || {}).facebook, 2048), telegram: str((db.settings.social || {}).telegram, 2048) });
/** بطاقة «مشاركة التطبيق»: صورة ورابط ونص يضبطها الأدمن */
const shareInfo = () => { const sh = db.settings.share || {}; return { image: absUrl(safeUrl(sh.image)), link: safeUrl(sh.link), text: str(sh.text, 500) }; };
GET('/config', 'none', () => ({
  types: db.settings.types, genres: db.settings.genres, countries: db.settings.countries, qualities: QUALITY_OPTIONS,
  statuses: STATUS_OPTIONS, adblock: db.settings.adblock !== false, announcement: db.settings.announcement,
  sections: Object.fromEntries(Object.keys(HOME_SECTIONS).map((k) => [k, db.settings.sections[k] !== false])),
  servers: (db.settings.servers || []).filter((x) => x.on !== false), // سيرفرات التطبيق الاحتياطية المفعّلة
  social: socialLinks(), // روابط «تواصل معنا» (فيسبوك/تليجرام)
  share: shareInfo(), // صورة ورابط ونص «مشاركة التطبيق»
}));

// ════════════════════════════════════════════════════════════════════════
//  [2] الحساب: /auth/* و /users/*
// ════════════════════════════════════════════════════════════════════════
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const sessionReply = (u) => ({ token: userSession(u), user: userPublic(u, true) });

POST('/auth/register', 'none', ({ body, ip }) => {
  if (!ALLOW_REGISTER) throw forbidden('التسجيل مغلق حالياً');
  rateLimit(ip, 'register', 10, 3600000);
  const name = str(body.name, 60); const email = str(body.email, 200).toLowerCase(); const password = String(body.password || '');
  if (name.length < 2) throw bad('الاسم قصير جداً');
  if (!EMAIL_RX.test(email)) throw bad('بريد إلكتروني غير صالح');
  if (password.length < 8) throw bad('كلمة المرور 8 أحرف على الأقل');
  if (password.length > 200) throw bad('كلمة المرور طويلة جداً');
  if (db.users.some((u) => u.email === email)) throw conflict('هذا البريد مسجّل مسبقاً');
  const u = { id: uid('u'), name, email, pass: hashPassword(password), avatar_url: '', bio: '', badge: 'none', banned: false, joined: 'منذ ' + new Date().getFullYear(), created_at: now(), pv: 0 };
  db.users.push(u); save();
  return sessionReply(u);
});

POST('/auth/login', 'none', ({ body, ip }) => {
  rateLimit(ip, 'login', 15, 15 * 60000);
  const email = str(body.email, 200).toLowerCase(); const password = String(body.password || '');
  if (!EMAIL_RX.test(email)) throw bad('بريد إلكتروني غير صالح');
  const u = db.users.find((x) => x.email && x.email === email && !x.deleted);
  if (!u) throw notFound('هذا الحساب غير موجود. اضغط «إنشاء حساب» للتسجيل.');
  if (!u.pass) throw bad('هذا الحساب مسجّل عبر Google أو فيسبوك. ادخل بنفس الطريقة.');
  if (!checkPassword(password, u.pass)) throw unauthorized('كلمة المرور غير صحيحة');
  if (u.banned) throw forbidden('هذا الحساب محظور');
  return sessionReply(u);
});

function httpsGetJson(u) {
  return new Promise((resolve, reject) => {
    const r = https.get(u, { timeout: 8000 }, (res) => {
      let d = ''; res.on('data', (c) => { d += c; if (d.length > 20000) r.destroy(); });
      res.on('end', () => { try { resolve({ status: res.statusCode, json: JSON.parse(d) }); } catch (e) { reject(e); } });
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
  });
}
POST('/auth/google', 'none', async ({ body, ip }) => {
  rateLimit(ip, 'google', 20, 15 * 60000);
  const idToken = str(body.id_token, 4096);
  if (!idToken) throw bad('id_token مطلوب');
  let info;
  try {
    const r = await httpsGetJson('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken));
    if (r.status !== 200) throw new Error('invalid');
    info = r.json;
  } catch { throw unauthorized('رمز Google غير صالح'); }
  if (!GOOGLE_CLIENT_IDS.includes(info.aud) || !['accounts.google.com', 'https://accounts.google.com'].includes(info.iss)) throw unauthorized('رمز Google غير موجّه لهذا التطبيق');
  if (info.email_verified !== 'true' && info.email_verified !== true) throw unauthorized('بريد Google غير موثّق');
  const email = str(info.email, 200).toLowerCase();
  let u = db.users.find((x) => x.google_sub === info.sub) || db.users.find((x) => x.email === email);
  if (!u) {
    u = { id: uid('u'), name: str(info.name || email.split('@')[0], 60), email, pass: '', google_sub: info.sub, avatar_url: str(info.picture, 500).startsWith('https://') ? str(info.picture, 500) : '', bio: '', badge: 'none', banned: false, joined: 'منذ ' + new Date().getFullYear(), created_at: now(), pv: 0 };
    db.users.push(u);
  } else if (!u.google_sub) u.google_sub = info.sub;
  save();
  return sessionReply(u);
});

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
function makeResetToken(u) {
  const token = crypto.randomBytes(20).toString('hex');
  for (const [k, v] of Object.entries(db.resets)) if (v.exp < now()) delete db.resets[k];
  db.resets[sha(token)] = { uid: u.id, exp: now() + 3600000 };
  save();
  return token;
}
POST('/auth/forgot-password', 'none', ({ body, ip }) => {
  rateLimit(ip, 'forgot', 8, 3600000);
  const email = str(body.email, 200).toLowerCase();
  const u = EMAIL_RX.test(email) ? db.users.find((x) => x.email === email) : null;
  if (u) {
    const tok = makeResetToken(u);
    // لا يوجد بريد صادر مدمج: الرمز يُطبع هنا ويستطيع الأدمن إصداره من لوحته أيضاً
    console.log('🔑 رمز استعادة كلمة المرور لـ ' + email + ' (صالح ساعة): ' + tok);
  }
  return { message: 'إن كان البريد مسجّلاً فستصلك تعليمات الاستعادة', ok: true };
});
POST('/auth/reset-password', 'none', ({ body, ip }) => {
  rateLimit(ip, 'reset', 10, 3600000);
  const rec = db.resets[sha(str(body.token, 200))];
  const password = String(body.password || '');
  if (!rec || rec.exp < now()) throw bad('الرمز غير صالح أو منتهٍ');
  if (password.length < 8) throw bad('كلمة المرور 8 أحرف على الأقل');
  const u = userById(rec.uid);
  if (!u) throw bad('الرمز غير صالح');
  u.pass = hashPassword(password); u.pv = (u.pv || 0) + 1;
  delete db.resets[sha(str(body.token, 200))]; save();
  return { ok: true, message: 'تم تغيير كلمة المرور' };
});

GET('/users/me', 'user', ({ user }) => ({ user: userPublic(user, true) }));
POST('/users/me', 'user', ({ user, body }) => {
  const name = str(body.name, 60);
  if (name) { if (name.length < 2) throw bad('الاسم قصير جداً'); user.name = name; }
  if (body.avatar_url !== undefined) {
    const a = str(body.avatar_url, 500);
    user.avatar_url = a === '' ? '' : (safeUrl(a) || user.avatar_url);
  }
  if (body.bio !== undefined) user.bio = str(body.bio, 300);
  save();
  return { user: userPublic(user, true) };
});
PUT('/users/me', 'user', (c) => routes.find((r) => r.method === 'POST' && r.pattern === '/users/me').handler(c));

/** GET /users/me/verification → {badge, verified, checks:[{key,label,ok}], profile_complete, can_verify} */
GET('/users/me/verification', 'user', ({ user }) => {
  const checks = verifyChecks(user);
  return { badge: effBadge(user), verified: (user.badge || 'none') !== 'none', checks, profile_complete: checks.slice(0, 7).every((c) => c.ok), can_verify: checks.every((c) => c.ok) };
});
/** POST /users/me/verify: يمنح الأزرق إن تحققت كل الشروط (السيرفر هو الحكم). البنفسجي لا يُطلب أبداً. */
POST('/users/me/verify', 'user', ({ user }) => {
  needActive({ user });
  const checks = verifyChecks(user);
  if ((user.badge || 'none') === 'none') {
    const bad_ = checks.filter((c) => !c.ok);
    if (bad_.length) { const e = bad('لم تكتمل شروط التوثيق: ' + bad_.map((c) => c.label).join('، ')); e.checks = checks; throw e; }
    user.badge = 'blue'; save();
  }
  return { ok: true, badge: effBadge(user), checks };
});

GET('/users/:id', 'optional', ({ params, user }) => {
  const u = userById(params.id);
  if (!u || u.deleted) throw notFound('المستخدم غير موجود');
  const viewer = user || null; const vid = viewer ? viewer.id : '';
  if (vid && hasBlocked(u.id, vid)) throw notFound('المستخدم غير موجود');
  if (vid && hasBlocked(vid, u.id)) {
    // أنا حاظره: بطاقة مختصرة فقط مع blocked:true
    return { ...userPublic(u), blocked: true, relation: 'none', following: false, posts: [], recommendations: [], friends_preview: [],
      extras: {}, privacy: privacyOf(u), friends_count: 0, followers_count: 0, following_count: 0, mutual_friends: 0 };
  }
  const relation = relationOf(vid, u.id); const pr = privacyOf(u);
  // حساب خاص: يرى كل شيء صاحبه وأصدقاؤه فقط؛ غيرهم يرون الاسم والصورة والغلاف
  const locked = pr.private_account && relation !== 'self' && relation !== 'friends';
  const allow = (k) => !locked && audienceAllows(pr[k], relation);
  let chapters = 0; let secs = 0; let recs = [];
  let savedN = 0; let listsN = 0; let ratingsN = 0; let commentsN = 0; const taste = {};
  if (allow('activity')) {
    const lib = db.libraries[u.id] || {};
    const tot = activityTotals(u); chapters = tot.chapters; secs = tot.secs;
    recs = (Array.isArray(lib.recommended) ? lib.recommended : Object.keys(lib.recommended || {}))
      .map((id) => seriesById(String(id))).filter((s) => s && !isHidden(s.id)).map((s) => ({ series: seriesPublic(s), note: '' }));
    // إحصاءات البروفايل العام الجديد: محفوظ / قوائم عامة / تقييمات / تعليقات / ذوق المشاهدة
    const followed = (lib.followed || []).filter((sid) => { const s = seriesById(String(sid)); return s && !isHidden(s.id); });
    savedN = followed.length;
    listsN = (lib.lists || []).filter((l) => l.is_public || relation === 'self').length;
    const ratedIds = [];
    for (const [sid, m] of Object.entries(db.ratings || {})) if (m && m[u.id] !== undefined) ratedIds.push(sid);
    ratingsN = ratedIds.length;
    commentsN = db.comments.filter((c) => c.user_id === u.id).length;
    const weight = {}; // وزن كل عمل: متابَع=1، قُيّم=1، شوهدت حلقاته=1، موصى به=2
    const bump = (sid, w) => { weight[sid] = (weight[sid] || 0) + w; };
    followed.forEach((sid) => bump(String(sid), 1));
    ratedIds.forEach((sid) => bump(sid, 1));
    Object.keys(lib.read_chapters || {}).forEach((sid) => bump(sid, 1));
    recs.forEach((r) => bump(r.series.id, 2));
    const gen = {};
    for (const [sid, w] of Object.entries(weight)) {
      const s = seriesById(sid); if (!s || isHidden(s.id)) continue;
      for (const g of (s.genres || [])) gen[g] = (gen[g] || 0) + w;
    }
    const top = Math.max(0, ...Object.values(gen));
    if (top > 0) Object.entries(gen).sort((a, b) => b[1] - a[1]).slice(0, 8).forEach(([g, n]) => { taste[g] = Math.round((n / top) * 100); });
  }
  // معرّف @ للعرض: الاسم اللاتيني إن وُجد وإلا user + آخر 5 من المعرّف (لا يكشف البريد)
  const handle = (String(u.handle || '').replace(/^@/, '') || (String(u.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 14) || 'user') + String(u.id).replace(/[^a-z0-9]/gi, '').slice(-5)).toLowerCase();
  const ex = extrasOf(u); const showAbout = allow('details'); const showStory = allow('story');
  const extras = {
    ...(showAbout ? ex : { country: '', city: '', hometown: '', work: '', education: '', relationship: '', partner: '', birthday: '', gender: '', website: '', interests: [] }),
    cover_url: ex.cover_url, joined_at: locked ? 0 : ex.joined_at,
    story_text: showStory ? ex.story_text : '', story_image: showStory ? ex.story_image : '', story_at: showStory ? ex.story_at : 0,
  };
  const fr = uniq(friendIds(u.id)).map(liveUser).filter(Boolean);
  return {
    ...userPublic(u), ...(locked ? { bio: '' } : {}), locked, is_private: pr.private_account, blocked: false, handle, chapters_read: chapters, reading_seconds: secs, recommendations: recs,
    saved_count: savedN, lists_count: listsN, ratings_count: ratingsN, comments_count: commentsN, taste,
    posts: u.banned || locked ? [] : db.posts.filter((p) => p.author_id === u.id && canPost(p, viewer, 'view')).sort((a, b) => b.at - a.at).slice(0, 30).map((p) => postPublic(p, viewer)),
    extras, privacy: pr, relation, following: !!vid && db.follows.some((f) => f.from === vid && f.to === u.id),
    friends_count: fr.length, followers_count: liveCount(followerIds(u.id)), following_count: liveCount(followingIds(u.id)),
    mutual_friends: vid && relation !== 'self' ? mutualCount(vid, u.id) : 0,
    friends_preview: allow('friends_list') ? fr.slice(0, 6).map((x) => personPublic(x, vid)) : [],
  };
});

// ════════════════════════════════════════════════════════════════════════
//  [3] الكتالوج: /home /search /catalog /genres /series
// ════════════════════════════════════════════════════════════════════════
function sections() {
  const vis = visibleSeries();
  const byViews = vis.slice().sort((a, b) => (b.views || 0) - (a.views || 0));
  const fresh = [...vis.filter((s) => s.is_new), ...vis.filter((s) => !s.is_new)];
  const feat = db.settings.featured;
  const featured = feat.length ? feat.map((id) => vis.find((s) => s.id === id)).filter(Boolean) : vis.slice(0, 5);
  return { featured, suggestions: vis.slice().reverse(), latest: fresh, popular: byViews };
}
GET('/home', 'none', ({ q }) => {
  const s = sections();
  // ?limit=<n>: حد أقصى لكل قسم (بلا limit: الكل كما قبل — توافق مع التطبيق الحالي).
  const lim = parseInt(q.limit, 10);
  const cap = (arr) => (lim > 0 ? arr.slice(0, Math.min(lim, 200)) : arr);
  return {
    featured: cap(s.featured).map(seriesPublic), suggestions: cap(s.suggestions).map(seriesPublic),
    latest: cap(s.latest).map(seriesPublic), popular: cap(s.popular).map(seriesPublic),
    // إضافات اختيارية (لا يقرؤها التطبيق الحالي)
    announcement: db.settings.announcement, sections: Object.fromEntries(Object.keys(HOME_SECTIONS).map((k) => [k, db.settings.sections[k] !== false])),
  };
});

function paginate(list, q) {
  const page = Math.max(1, toInt(q.page, 1)); const limit = clamp(toInt(q.limit, 20), 1, 100);
  return { items: list.slice((page - 1) * limit, page * limit).map(seriesPublic), page, limit, total: list.length };
}
GET('/catalog/:section', 'none', ({ params, q }) => {
  const s = sections()[params.section];
  if (!s) throw notFound('قسم غير معروف');
  return paginate(s, q);
});
GET('/genres/:genre', 'none', ({ params, q }) => {
  const g = decodeURIComponent(params.genre);
  const l = visibleSeries().filter((s) => (s.genres || []).includes(g)).sort((a, b) => (b.views || 0) - (a.views || 0));
  return paginate(l, q);
});

const csv = (v) => (v ? String(v).split(/[,،]/).map((x) => x.trim()).filter(Boolean) : []);
/** البحث والفلاتر: كل الوسائط التي يرسلها التطبيق (search_filters.dart) */
function searchSeries(q) {
  const term = str(q.q, 200).toLowerCase();
  const types = csv(q.type); const statuses = csv(q.status); const genres = csv(q.genres); const exclude = csv(q.exclude);
  const all = (q.genre_mode || 'all') !== 'any';
  const countries = csv(q.country); const quals = csv(q.quality);
  const epMin = q.chapters_min || q.episodes_min; const epMax = q.chapters_max || q.episodes_max;
  const minRating = toNum(q.min_rating, 0); const minViews = toInt(q.min_views, 0);
  const yFrom = q.year_from ? toInt(q.year_from) : null; const yTo = q.year_to ? toInt(q.year_to) : null; const yExact = q.year ? toInt(q.year) : null;
  const sMin = q.seasons_min ? toInt(q.seasons_min) : null; const sMax = q.seasons_max ? toInt(q.seasons_max) : null;
  const onlyNew = bool(q.only_new || q.new);
  const rows = visibleSeries().map(seriesPublic).filter((s) => {
    if (term && !s.title.toLowerCase().includes(term) && !s.cast.some((c) => c.toLowerCase().includes(term))) return false;
    if (types.length && !types.includes(s.type)) return false;
    if (statuses.length && !statuses.includes(s.status)) return false;
    if (genres.length && !(all ? genres.every((g) => s.genres.includes(g)) : genres.some((g) => s.genres.includes(g)))) return false;
    if (exclude.some((g) => s.genres.includes(g))) return false;
    if (epMin && s.episodes < toInt(epMin)) return false;
    if (epMax && s.episodes > toInt(epMax)) return false;
    if (minRating > 0 && s.rating < minRating) return false;
    if (minViews > 0 && s.views < minViews) return false;
    if (yExact && s.year !== yExact) return false;
    if (yFrom !== null && s.year < yFrom) return false;
    if (yTo !== null && s.year > yTo) return false;
    if (countries.length && !countries.includes(s.country)) return false;
    if (sMin !== null && s.seasons < sMin) return false;
    if (sMax !== null && s.seasons > sMax) return false;
    if (quals.length && !quals.some((x) => s.qualities.includes(x))) return false;
    if (onlyNew && !s.is_new) return false;
    return true;
  });
  const created = Object.fromEntries(db.series.map((s) => [s.id, s.created_at || 0]));
  const sorters = {
    views: (a, b) => b.views - a.views, rating: (a, b) => b.rating - a.rating, chapters: (a, b) => b.episodes - a.episodes,
    episodes: (a, b) => b.episodes - a.episodes, chapters_asc: (a, b) => a.episodes - b.episodes, year: (a, b) => b.year - a.year,
    seasons: (a, b) => b.seasons - a.seasons, title: (a, b) => a.title.localeCompare(b.title, 'ar'),
    new: (a, b) => (b.is_new ? 1 : 0) - (a.is_new ? 1 : 0) || (created[b.id] || 0) - (created[a.id] || 0),
  };
  rows.sort(sorters[q.sort] || sorters.new);
  // ?since=<ms>: الاستطلاع التفاضلي — يعيد فقط الأعمال الجديدة أو التي أُضيفت
  // لها حلقات منذ since. بلا since: القائمة الكاملة كما قبل (توافق مع العملاء القدامى).
  const sinceMs = parseInt(q.since, 10) || 0;
  if (sinceMs) {
    const changed = new Set();
    for (const s of db.series) {
      if ((s.created_at || 0) >= sinceMs) { changed.add(s.id); continue; }
      for (const e of db.episodes[s.id] || []) { if (e.added_at && e.added_at >= sinceMs) { changed.add(s.id); break; } }
    }
    return rows.filter((r) => changed.has(r.id));
  }
  return rows;
}
GET('/search', 'none', ({ q }) => {
  const rows = searchSeries(q);
  if (q.page || q.limit) { const p = paginate(rows.map((r) => seriesById(r.id)), q); return p; }
  return rows;
});
GET('/series', 'none', ({ q }) => {
  const rows = searchSeries(q);
  const lim = parseInt(q.limit, 10);
  return lim > 0 ? rows.slice(0, Math.min(lim, 500)) : rows; // ?limit=<n>: حد أقصى (بلا limit: الكل كما قبل)
});
GET('/series/:id', 'optional', ({ params, user }) => {
  const s = seriesById(params.id);
  if (!s || isHidden(s.id)) throw notFound('العمل غير موجود');
  const out = seriesPublic(s);
  out.my_rating = user && db.ratings[s.id] ? db.ratings[s.id][user.id] || 0 : 0;
  out.rating_count = db.ratings[s.id] ? Object.keys(db.ratings[s.id]).length : 0;
  return out;
});

const viewSeen = new Map();
let lastViewSave = 0;
/** العدّاد يزداد في الذاكرة دائماً ويُكتب مع أي حفظ آخر؛ حفظ مستقل كل VIEW_SAVE_MS فقط (بدل حفظ مع كل مشاهدة) */
function viewsSave() { if (now() - lastViewSave > VIEW_SAVE_MS) { lastViewSave = now(); lazySave(); } }
GET('/series/:id/episodes', 'none', ({ params, ip, q }) => {
  rateLimit(ip, 'eps', 150, 60000); // يمنع سحب روابط كل الحلقات آلياً (150 طلباً/دقيقة لكل IP أكثر بكثير من الاستعمال الطبيعي)
  const s = seriesById(params.id);
  if (!s || isHidden(s.id)) throw notFound('العمل غير موجود');
  if (COUNT_VIEWS) {
    const k = ip + '|' + s.id; const t = now();
    if (!viewSeen.has(k) || t - viewSeen.get(k) > 30 * 60000) { viewSeen.set(k, t); s.views = (s.views || 0) + 1; viewsSave(); }
    if (viewSeen.size > 20000) viewSeen.clear();
  }
  // ?since=<ms>: يعيد فقط الحلقات المضافة منذ since. ?limit=<n>: حد أقصى. بلا وسائط: الكل كما قبل.
  let list = sortEpisodes((db.episodes[s.id] || []).slice());
  const sinceMs = parseInt(q.since, 10) || 0;
  if (sinceMs) list = list.filter((e) => e.added_at && e.added_at >= sinceMs);
  const lim = parseInt(q.limit, 10);
  if (lim > 0) list = list.slice(0, Math.min(lim, 500));
  return list.map(episodePublic);
});
// ── أحدث الحلقات عبر كل المسلسلات (أُضيف 2026-12-10 — التطبيق يعرض قسم «أحدث الحلقات»
//    من /home لكن لم يكن فيه مسار مستقل لقائمة حلقات) ──
GET('/episodes/latest', 'none', ({ q }) => {
  const sinceMs = parseInt(q.since, 10) || 0;
  const all = [];
  for (const s of visibleSeries()) {
    for (const e of db.episodes[s.id] || []) {
      if (!e.added_at) continue;
      if (sinceMs && e.added_at < sinceMs) continue;
      all.push({ ...episodePublic(e), series_id: s.id, series_title: s.title, added_at: e.added_at });
    }
  }
  all.sort((a, b) => b.added_at - a.added_at);
  return pageList(all, q, 20);
});
GET('/series/:id/related', 'none', ({ params, q }) => {
  const s = seriesById(params.id);
  if (!s) throw notFound('العمل غير موجود');
  const limit = clamp(toInt(q.limit, 12), 1, 50);
  const score = (x) => (x.genres || []).filter((g) => (s.genres || []).includes(g)).length;
  const l = visibleSeries().filter((x) => x.id !== s.id && score(x) > 0)
    .sort((a, b) => score(b) - score(a) || (b.views || 0) - (a.views || 0)).slice(0, limit);
  return { items: l.map(seriesPublic) };
});
POST('/series/:id/rating', 'user', ({ params, body, user }) => {
  const s = seriesById(params.id);
  if (!s || isHidden(s.id)) throw notFound('العمل غير موجود');
  const r = toInt(body.rating, 0);
  if (r < 1 || r > 10) throw bad('التقييم يجب أن يكون من 1 إلى 10');
  (db.ratings[s.id] = db.ratings[s.id] || {})[user.id] = r; save();
  return { ok: true, rating: effectiveRating(s), count: Object.keys(db.ratings[s.id]).length, my_rating: r };
});

// ════════════════════════════════════════════════════════════════════════
//  [4] التعليقات (أعمال / حلقات / منشورات)
// ════════════════════════════════════════════════════════════════════════
const postedAt = new Map();
function throttle(userId, max = 12, windowMs = 60000) {
  const t = now(); const a = (postedAt.get(userId) || []).filter((x) => t - x < windowMs);
  if (a.length >= max) throw new HttpError(429, 'أرسلت الكثير خلال وقت قصير. انتظر قليلاً.');
  a.push(t); postedAt.set(userId, a);
}
/** تفاعلات التعليق {userId: key}. التعليقات القديمة (likes) تُعدّ تفاعل «إعجاب» */
function reactMap(c) {
  if (!c.reacts) { c.reacts = {}; for (const id of c.likes || []) c.reacts[id] = 'like'; }
  return c.reacts;
}
function commentPublic(c, viewer) {
  const a = authorInfo(c.user_id, c.author_name);
  const rm = reactMap(c); const counts = {};
  for (const r of Object.values(rm)) counts[r] = (counts[r] || 0) + 1;
  const mine = viewer ? rm[viewer.id] || null : null;
  return {
    id: c.id, series_id: c.ref, episode: c.ep, author: a.author, author_id: a.author_id, author_avatar: a.author_avatar, badge: a.badge, text: c.text,
    created_at: rel(c.at), created_ts: c.at, likes: Object.keys(rm).length, liked: !!mine, reactions: counts, my_reaction: mine,
    edited: !!c.edited, parent_id: c.parent_id || null,
    mine: !!(viewer && c.user_id === viewer.id),
  };
}
const commentsOf = (scope, ref, ep) => db.comments.filter((c) => c.scope === scope && c.ref === ref && (c.ep || null) === (ep || null));
function listComments(scope, ref, ep, viewer, q) {
  const limit = clamp(toInt(q.limit, 300), 1, 500);
  return commentsOf(scope, ref, ep).filter((c) => !(viewer && blockedEither(viewer.id, c.user_id))).sort((a, b) => b.at - a.at).slice(0, limit).map((c) => commentPublic(c, viewer));
}
function addComment(scope, ref, ep, user, body) {
  const text = str(body.text, 2000);
  if (!text) throw bad('اكتب نص التعليق');
  const parent = body.parent_id ? String(body.parent_id) : null;
  if (parent && !commentsOf(scope, ref, ep).some((c) => c.id === parent)) throw bad('التعليق الأصلي غير موجود');
  needVoice(user);
  throttle(user.id);
  const c = { id: uid('c'), scope, ref, ep: ep || null, user_id: user.id, text, parent_id: parent, likes: [], reacts: {}, at: now() };
  db.comments.push(c); save();
  return commentPublic(c, user);
}
const findComment = (scope, ref, ep, cid) => {
  const c = db.comments.find((x) => x.id === cid && x.scope === scope && x.ref === ref && (x.ep || null) === (ep || null));
  if (!c) throw notFound('التعليق غير موجود');
  return c;
};
function likeComment(scope, ref, ep, cid, user) {
  const c = findComment(scope, ref, ep, cid);
  const rm = reactMap(c);
  const had = !!rm[user.id];
  if (had) delete rm[user.id]; else rm[user.id] = 'like';
  c.likes = Object.keys(rm); save();
  return { ok: true, liked: !had, likes: c.likes.length };
}
/** POST .../comments/:cid/react {reaction: key|null} — واحد من خمسة تفاعلات أو null لسحبه */
function reactComment(scope, ref, ep, cid, user, body) {
  needActive({ user });
  const c = findComment(scope, ref, ep, cid);
  const r = body.reaction === null || body.reaction === undefined || body.reaction === '' ? null : str(body.reaction, 10).toLowerCase();
  if (r !== null && !REACTIONS.includes(r)) throw bad('تفاعل غير معروف');
  const rm = reactMap(c);
  if (r === null) delete rm[user.id]; else rm[user.id] = r;
  c.likes = Object.keys(rm); save();
  const o = commentPublic(c, user);
  return { ok: true, reactions: o.reactions, my_reaction: o.my_reaction, likes: o.likes };
}
/** POST .../comments/:cid/edit {text} — لصاحب التعليق فقط */
function editComment(scope, ref, ep, cid, user, body) {
  needActive({ user }); needVoice(user);
  const c = findComment(scope, ref, ep, cid);
  if (c.user_id !== user.id) throw forbidden('لا يمكنك تعديل تعليق غيرك');
  const text = str(body.text, 2000);
  if (!text) throw bad('اكتب نص التعليق');
  if (text !== c.text) { c.text = text; c.edited = true; }
  save();
  return commentPublic(c, user);
}
/** POST .../comments/:cid/delete — صاحب التعليق، أو صاحب المنشور لتعليقات منشوره ([ownerId]) */
function deleteComment(scope, ref, ep, cid, user, ownerId) {
  const c = findComment(scope, ref, ep, cid);
  if (c.user_id !== user.id && !(ownerId && ownerId === user.id)) throw forbidden('لا تملك صلاحية حذف هذا التعليق');
  const kill = new Set([c.id]);
  for (let grew = true; grew;) { grew = false; for (const x of db.comments) if (x.parent_id && kill.has(x.parent_id) && !kill.has(x.id)) { kill.add(x.id); grew = true; } }
  db.comments = db.comments.filter((x) => !kill.has(x.id)); save();
  return { ok: true, deleted: kill.size };
}
function checkEpisode(sid, key) {
  const s = seriesById(sid);
  if (!s || isHidden(s.id)) throw notFound('العمل غير موجود');
  const k = toInt(key, 0);
  if (!(db.episodes[sid] || []).some((e) => e.season * 10000 + e.number === k)) throw notFound('الحلقة غير موجودة');
  return k;
}
const checkSeries = (id) => { const s = seriesById(id); if (!s || isHidden(s.id)) throw notFound('العمل غير موجود'); return s.id; };

GET('/series/:id/comments', 'optional', ({ params, user, q }) => listComments('series', checkSeries(params.id), null, user, q));
POST('/series/:id/comments', 'user', ({ params, user, body }) => { needActive({ user }); return addComment('series', checkSeries(params.id), null, user, body); });
POST('/series/:id/comments/:cid/like', 'user', ({ params, user }) => likeComment('series', checkSeries(params.id), null, params.cid, user));
GET('/series/:id/episodes/:key/comments', 'optional', ({ params, user, q }) => listComments('series', params.id, checkEpisode(params.id, params.key), user, q));
POST('/series/:id/episodes/:key/comments', 'user', ({ params, user, body }) => { needActive({ user }); return addComment('series', params.id, checkEpisode(params.id, params.key), user, body); });
POST('/series/:id/episodes/:key/comments/:cid/like', 'user', ({ params, user }) => likeComment('series', params.id, checkEpisode(params.id, params.key), params.cid, user));
POST('/series/:id/comments/:cid/react', 'user', ({ params, user, body }) => reactComment('series', checkSeries(params.id), null, params.cid, user, body));
POST('/series/:id/comments/:cid/edit', 'user', ({ params, user, body }) => editComment('series', checkSeries(params.id), null, params.cid, user, body));
POST('/series/:id/comments/:cid/delete', 'user', ({ params, user }) => deleteComment('series', checkSeries(params.id), null, params.cid, user, ''));
POST('/series/:id/episodes/:key/comments/:cid/react', 'user', ({ params, user, body }) => reactComment('series', params.id, checkEpisode(params.id, params.key), params.cid, user, body));
POST('/series/:id/episodes/:key/comments/:cid/edit', 'user', ({ params, user, body }) => editComment('series', params.id, checkEpisode(params.id, params.key), params.cid, user, body));
POST('/series/:id/episodes/:key/comments/:cid/delete', 'user', ({ params, user }) => deleteComment('series', params.id, checkEpisode(params.id, params.key), params.cid, user, ''));

// ════════════════════════════════════════════════════════════════════════
//  [5] الأخبار والإشعارات
// ════════════════════════════════════════════════════════════════════════
const newsPublic = (n) => ({ id: n.id, title: n.title, body: n.body, created_at: rel(n.at), created_ts: n.at, category: n.category || 'أخبار', image: absUrl(n.image) || null });
GET('/news', 'none', ({ q }) => db.news.slice().sort((a, b) => b.at - a.at).slice(0, clamp(toInt(q.limit, 100), 1, 200)).map(newsPublic));
GET('/news/:id', 'none', ({ params }) => {
  const n = db.news.find((x) => x.id === params.id);
  if (!n) throw notFound('الخبر غير موجود');
  return newsPublic(n);
});
GET('/notifications', 'optional', ({ q, user }) => {
  // الإشعارات تشمل كل ما يُنشر: حلقات جديدة، مسلسلات جديدة، أخبار، وإشعارات الأدمن.
  // (سابقاً كانت الحلقات فقط وللمسلسلات المتابَعة فقط، فلا يظهر خبر ولا مسلسل جديد.)
  let ids = csv(q.series_ids);
  if (!ids.length && user) ids = getLibrary(user.id).followed;
  const followed = new Set(ids);
  const out = [];
  const since = now() - NEW_EPISODE_DAYS * 86400000;

  // 1) حلقات جديدة: لكل المسلسلات الظاهرة (آخر 3 حلقات لكل مسلسل حتى لا تغرق القائمة عند الإضافة الجماعية)
  for (const s of db.series) {
    if (isHidden(s.id) || s.notify === false) continue;
    const fresh = (db.episodes[s.id] || []).filter((e) => e.added_at && e.added_at >= since)
      .sort((a, b) => b.added_at - a.added_at).slice(0, 3);
    for (const e of fresh) {
      out.push({
        id: 'ep_' + s.id + '_' + (e.season * 10000 + e.number), kind: 'episode',
        title: 'حلقة جديدة · ' + s.title,
        body: 'صدرت الحلقة ' + e.number + (s.seasons > 1 ? ' من الموسم ' + e.season : '') + ' وهي متاحة الآن للمشاهدة والتحميل',
        created_at: rel(e.added_at), created_ts: e.added_at, series_id: s.id, chapter: e.number,
        followed: followed.has(s.id), read: false, _at: e.added_at,
      });
    }
  }

  // 2) مسلسلات/أعمال جديدة نُشرت حديثاً
  for (const s of db.series.slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0)).slice(0, 10)) {
    if (isHidden(s.id) || s.notify === false || !s.created_at || s.created_at < since) continue;
    out.push({
      id: 'sr_' + s.id, kind: 'series', title: 'عمل جديد · ' + s.title,
      body: s.synopsis ? String(s.synopsis).slice(0, 140) : 'أُضيف عمل جديد إلى الموقع، تفضّل بمشاهدته الآن',
      image: s.cover ? absUrl(s.cover) : null,
      created_at: rel(s.created_at), created_ts: s.created_at, series_id: s.id, chapter: null,
      followed: followed.has(s.id), read: false, _at: s.created_at,
    });
  }

  // 3) الأخبار
  for (const n of db.news) {
    if (!n.at || n.at < since) continue;
    out.push({
      id: 'nw_' + n.id, kind: 'news', title: 'خبر · ' + n.title,
      body: String(n.body || '').replace(/\s+/g, ' ').slice(0, 140),
      image: n.image ? absUrl(n.image) : null,
      created_at: rel(n.at), created_ts: n.at, series_id: null, news_id: n.id, chapter: null, read: false, _at: n.at,
    });
  }

  // 4) إشعارات الأدمن العامة (ضمن نافذة الأيام الأخيرة فقط — لا إشعارات قديمة).
  for (const b of db.broadcasts) {
    if (!b.at || b.at < since) continue;
    out.push({ id: 'bc_' + b.id, kind: 'broadcast', title: b.title, body: b.body, image: b.image ? absUrl(b.image) : null, created_at: rel(b.at), created_ts: b.at, series_id: b.series_id || null, chapter: null, heads_up: !!b.heads_up, read: false, _at: b.at });
  }

  // ?since=<ms>: الاستطلاع الدوري يأخذ الجديد فقط (الاستطلاع الهادئ يرد []).
  // بلا since (عملاء قدامى): أحدث 10 فقط — حتى لا تُجلب القائمة كاملة كل استطلاع.
  const sinceMs = parseInt(q.since, 10) || 0;
  const list = sinceMs ? notificationsSince(out, sinceMs) : out;
  return list.sort((a, b) => b._at - a._at).slice(0, sinceMs ? 60 : 10).map(({ _at, ...r }) => r);
});

/** إشعارات الأدمن لشريط إشعارات الهاتف. يفحصها التطبيق دورياً (WorkManager) حتى وهو مغلق.
 *  بلا since (أول تشغيل): لا إشعارات، فقط «now» حتى لا يرى المستخدم الجديد إشعارات قديمة.
 *  مع since: الأحدث من since (الأقدم أولاً، حتى 5). now = ساعة السيرفر بالميلي ثانية. */
GET('/broadcasts', 'none', ({ q }) => {
  const t = now();
  const since = parseInt(q.since, 10) || 0;
  if (!since) return { now: t, broadcasts: [] };
  const list = db.broadcasts.filter((b) => b.at > since).sort((a, b) => a.at - b.at).slice(0, 5)
    .map((b) => ({ id: String(b.id), title: b.title, body: b.body, image: b.image ? absUrl(b.image) : '', series_id: b.series_id || '', heads_up: !!b.heads_up, created_at_ms: b.at }));
  return { now: t, broadcasts: list };
});

// ════════════════════════════════════════════════════════════════════════
//  [6] المكتبة: /library
// ════════════════════════════════════════════════════════════════════════
GET('/library', 'user', ({ user }) => {
  const lib = getLibrary(user.id);
  const history = [];
  for (const [sid, p] of Object.entries(lib.progress || {})) {
    const s = seriesById(sid);
    history.push({ series_id: sid, title: s ? s.title : 'عمل', chapter: isObj(p) ? (p.c ?? p.chapter ?? '') : '', page: isObj(p) ? (p.p ?? p.page ?? '') : '' });
  }
  return {
    followed: lib.followed.map(seriesById).filter((s) => s && !isHidden(s.id)).map(seriesPublic),
    lists: lib.lists.map((l) => ({
      id: l.id, name: l.name, is_public: !!l.is_public, items: l.items,
      series: l.items.map(seriesById).filter((s) => s && !isHidden(s.id)).map(seriesPublic),
    })),
    history,
  };
});
/** حالة مكتبة الحساب كاملة (المتابعات، المفضلة، المشاهدة لاحقاً، التقدّم، مواضع الحلقات).
 *  تُحفظ كلها داخل حساب المستخدم على السيرفر؛ تحميلات الحلقات وحدها تبقى على الهاتف. */
GET('/library/state', 'user', ({ user }) => {
  const lib = bridgeLib(user.id);
  const watch = {};
  for (const w of Object.values(db.watch[user.id] || {})) {
    if (!isObj(w) || !w.series_id) continue;
    (watch[w.series_id] = watch[w.series_id] || {})[w.episode_key] = { p: w.position_ms, d: w.duration_ms, t: w.updated_at };
  }
  return {
    followed: lib.followed.slice(), favorites: lib.favorites.slice(), watchlist: lib.watchlist.slice(),
    progress: isObj(lib.progress) ? lib.progress : {}, watch, server_time: now(),
  };
});
POST('/library/sync', 'user', ({ user, body }) => {
  const lib = bridgeLib(user.id);
  // merge=true: أول مزامنة من جهاز (أو بيانات ضيف): اتحاد لا استبدال، فلا يمسح جهاز نظيف ما في الحساب.
  const merge = body.merge === true;
  const setIds = (field, arr) => {
    const ids = uniq(arr.map((x) => str(x, 60)).filter(Boolean)).slice(0, 2000);
    lib[field] = merge ? uniq([...ids, ...(Array.isArray(lib[field]) ? lib[field] : [])]).slice(0, 2000) : ids;
  };
  if (Array.isArray(body.followed_series)) setIds('followed', body.followed_series);
  if (Array.isArray(body.favorites)) setIds('favorites', body.favorites);
  if (Array.isArray(body.watchlist)) setIds('watchlist', body.watchlist);
  if (isObj(body.read_chapters)) {
    // دمج (اتحاد) لا استبدال: جهاز جديد/نظيف لا يمسح ما سجّله السيرفر
    if (!isObj(lib.read_chapters)) lib.read_chapters = {};
    for (const [k, v] of Object.entries(body.read_chapters).slice(0, 2000)) {
      if (!Array.isArray(v)) continue;
      const sid = str(k, 60); const old = Array.isArray(lib.read_chapters[sid]) ? lib.read_chapters[sid] : [];
      lib.read_chapters[sid] = uniq([...old, ...v.map((n) => toInt(n))]).slice(0, 5000);
    }
  }
  if (isObj(body.progress)) {
    const prev = isObj(lib.progress) ? lib.progress : {};
    const next = merge ? { ...prev } : {};
    for (const [k, v] of Object.entries(body.progress).slice(0, 2000)) {
      const sid = str(k, 60);
      if (isObj(v) && !(merge && next[sid])) next[sid] = { c: toInt(v.c, 1), p: toInt(v.p, 1), t: toInt(v.t, 1) };
    }
    lib.progress = next;
  }
  // مواضع الحلقات: يُحتفظ بالأحدث وقتاً لكل حلقة (لا تُحتسب كوقت مشاهدة؛ وقت المشاهدة يأتي من /watch/progress)
  const mine = db.watch[user.id] = db.watch[user.id] || {};
  if (isObj(body.watch)) {
    let n = 0;
    for (const [sidRaw, eps] of Object.entries(body.watch)) {
      if (!isObj(eps)) continue;
      const sid = str(sidRaw, 60);
      for (const [kRaw, w] of Object.entries(eps)) {
        if (++n > 3000) break;
        const key = toInt(kRaw, 0); if (!isObj(w) || key <= 0) continue;
        const t = Math.max(0, toInt(w.t, 0)); const k = sid + ':' + key;
        if (mine[k] && (mine[k].updated_at || 0) >= t) continue;
        mine[k] = { series_id: sid, episode_key: key, position_ms: Math.max(0, toInt(w.p, 0)), duration_ms: Math.max(0, toInt(w.d, 0)), updated_at: t || now() };
      }
    }
  }
  // حذف صريح من «أكمل المشاهدة»: "sid:key" لحلقة أو "sid:*" لمسلسل كامل
  if (Array.isArray(body.watch_clear)) {
    for (const item of body.watch_clear.slice(0, 500)) {
      const [sid, key] = String(item).split(':');
      if (!sid) continue;
      for (const k of Object.keys(mine)) if (mine[k].series_id === sid && (key === '*' || String(mine[k].episode_key) === key)) delete mine[k];
    }
  }
  if (isObj(body.reading_seconds)) {
    // أكبر قيمة لكل مسلسل (لا تنقص أبداً بسبب جهاز جديد)
    if (!isObj(lib.reading_seconds)) lib.reading_seconds = {};
    for (const [k, v] of Object.entries(body.reading_seconds).slice(0, 2000)) {
      const sid = str(k, 60);
      lib.reading_seconds[sid] = Math.max(toInt(lib.reading_seconds[sid], 0), Math.max(0, toInt(v)));
    }
  }
  if (isObj(body.reading_seconds) || isObj(body.read_chapters)) user.watch_secs = activityTotals(user).secs; // يغذّي الأصفر (100 ساعة)
  if (Array.isArray(body.recommended)) lib.recommended = uniq(body.recommended.map((x) => str(x, 60)).filter(Boolean)).slice(0, 200);
  const freshStamps = grantStamps(user);
  save();
  return { ok: true, new_stamps: freshStamps };
});
POST('/library/lists', 'user', ({ user, body }) => {
  const name = str(body.name, 60);
  if (!name) throw bad('اسم القائمة مطلوب');
  const lib = getLibrary(user.id);
  if (lib.lists.length >= 100) throw bad('وصلت للحد الأقصى من القوائم');
  const l = { id: uid('l'), name, is_public: bool(body.is_public), items: [] };
  lib.lists.push(l); save();
  return { ok: true, ...l };
});
POST('/library/lists/:id/items', 'user', ({ user, params, body }) => {
  const l = getLibrary(user.id).lists.find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  const sid = str(body.series_id, 60);
  if (!seriesById(sid)) throw bad('العمل غير موجود');
  if (l.items.length >= 500 && !l.items.includes(sid)) throw bad('وصلت للحد الأقصى من الأعمال في القائمة');
  if (!l.items.includes(sid)) l.items.unshift(sid);
  save();
  return { ok: true, items: l.items };
});
/** تعديل قائمة: الاسم و/أو عامة/خاصة */
POST('/library/lists/:id/update', 'user', ({ user, params, body }) => {
  const l = getLibrary(user.id).lists.find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (body.name != null) { const n = str(body.name, 60); if (!n) throw bad('اسم القائمة مطلوب'); l.name = n; }
  if (body.is_public != null) l.is_public = bool(body.is_public);
  save();
  return { ok: true, id: l.id, name: l.name, is_public: !!l.is_public };
});
/** حذف قائمة كاملة (الأعمال نفسها لا تُحذف) */
POST('/library/lists/:id/delete', 'user', ({ user, params }) => {
  const lib = getLibrary(user.id);
  const i = lib.lists.findIndex((x) => x.id === params.id);
  if (i < 0) throw notFound('القائمة غير موجودة');
  lib.lists.splice(i, 1);
  save();
  return { ok: true };
});
/** إزالة عمل من قائمة */
POST('/library/lists/:id/items/remove', 'user', ({ user, params, body }) => {
  const l = getLibrary(user.id).lists.find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  const sid = str(body.series_id, 60);
  l.items = l.items.filter((x) => x !== sid);
  save();
  return { ok: true, items: l.items };
});
DEL('/library/lists/:id/items/:sid', 'user', ({ user, params }) => {
  const l = getLibrary(user.id).lists.find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  l.items = l.items.filter((x) => x !== params.sid); save();
  return { ok: true, items: l.items };
});
DEL('/library/lists/:id', 'user', ({ user, params }) => {
  const lib = getLibrary(user.id);
  if (!lib.lists.some((x) => x.id === params.id)) throw notFound('القائمة غير موجودة');
  lib.lists = lib.lists.filter((x) => x.id !== params.id); save();
  return { ok: true };
});

// ════════════════════════════════════════════════════════════════════════
//  [6ج] قوائم المجتمع العامة: /community/lists  (أُضيفت 2026-12-10 —
//  التطبيق جاهز لها بنموذج CommunityList مع toJson/fromJson لكنها كانت
//  محلية فقط في الهاتف، والسيرفر لم يكن فيه أي مسار لها)
// ════════════════════════════════════════════════════════════════════════
/** ترقيم صفحات لقوائم ليست مسلسلات (paginate يمرّر seriesPublic فلا يصلح إلا للمسلسلات) */
function pageList(list, q, defLimit) {
  const page = Math.max(1, toInt(q.page, 1));
  const limit = clamp(toInt(q.limit, defLimit || 20), 1, 100);
  return { items: list.slice((page - 1) * limit, page * limit), page, limit, total: list.length };
}
const communityLists = () => (db.community_lists || (db.community_lists = []));
function communityListPublic(l, viewer) {
  return {
    id: l.id, owner_id: l.owner_id, owner_name: l.owner_name, title: l.title,
    description: l.description || '', topics: l.topics || [], is_public: !!l.is_public,
    items: (l.items || []).map((x) => ({ series_id: x.series_id, note: x.note || '', added_at: x.added_at || 0 })),
    followers: (l.followed_by || []).length, copies: l.copies || 0,
    featured: !!l.featured, hidden: !!l.hidden,
    comments: (l.comments || []).map((c) => ({ id: c.id, author: c.author || '', author_id: c.author_id || '', text: c.text || '', created_at: rel(c.at), created_ts: c.at })),
    suggestions: (l.suggestions || []).map((s) => ({ title: s.title || '', series_id: s.series_id || '', status: s.status || 'pending', by: s.by || '', by_name: s.by_name || '', created_at: rel(s.at), created_ts: s.at })),
    mine: !!(viewer && l.owner_id === viewer.id),
    followed: !!(viewer && (l.followed_by || []).includes(viewer.id)),
    created_at: rel(l.at), created_ts: l.at,
  };
}
function findCommunityList(id, viewer) {
  const l = communityLists().find((x) => x.id === id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (l.hidden && !(viewer && viewer.id === l.owner_id)) throw notFound('القائمة غير موجودة');
  if (!l.is_public && !(viewer && viewer.id === l.owner_id)) throw notFound('القائمة غير موجودة');
  return l;
}
/** تصفّح القوائم العامة (?topic= ?owner_id= ?featured=true ?sort=newest|popular) */
GET('/community/lists', 'optional', ({ q, user }) => {
  let list = communityLists().filter((l) => !l.hidden && l.is_public);
  if (q.topic) list = list.filter((l) => (l.topics || []).includes(q.topic));
  if (q.owner_id) list = list.filter((l) => l.owner_id === q.owner_id);
  if (q.featured === 'true') list = list.filter((l) => l.featured);
  list = list.slice();
  if (q.sort === 'newest') list.sort((a, b) => (b.at || 0) - (a.at || 0));
  else list.sort((a, b) => (((b.followed_by || []).length + (b.copies || 0)) - ((a.followed_by || []).length + (a.copies || 0))));
  return pageList(list.map((l) => communityListPublic(l, user)), q);
});
GET('/community/lists/:id', 'optional', ({ params, user }) => communityListPublic(findCommunityList(params.id, user), user));
GET('/users/:id/community-lists', 'optional', ({ params, q, user }) => {
  const list = communityLists().filter((l) => l.owner_id === params.id && !l.hidden && (l.is_public || (user && user.id === params.id)));
  return pageList(list.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map((l) => communityListPublic(l, user)), q);
});
POST('/community/lists', 'user', ({ user, body }) => {
  const title = str(body.title, 80);
  if (!title) throw bad('اسم القائمة مطلوب');
  if (communityLists().filter((x) => x.owner_id === user.id).length >= 20) throw bad('وصلت إلى حد 20 قائمة');
  const items = Array.isArray(body.items) ? body.items.slice(0, 100).map((x) => ({ series_id: String(x.series_id || x.id || ''), note: str(x.note, 200), added_at: now() })).filter((x) => x.series_id && seriesById(x.series_id)) : [];
  const l = {
    id: uid('cl'), owner_id: user.id, owner_name: user.name || 'عضو', title,
    description: str(body.description, 500),
    topics: Array.isArray(body.topics) ? body.topics.map((t) => str(t, 30)).filter(Boolean).slice(0, 10) : [],
    is_public: body.is_public !== false, items, followed_by: [], copies: 0,
    featured: false, hidden: false, comments: [], suggestions: [], at: now(),
  };
  communityLists().unshift(l); save();
  return communityListPublic(l, user);
});
PUT('/community/lists/:id', 'user', ({ user, params, body }) => {
  const l = communityLists().find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (l.owner_id !== user.id) throw forbidden('ليست قائمتك');
  if (body.title !== undefined) { const t = str(body.title, 80); if (!t) throw bad('اسم القائمة فارغ'); l.title = t; }
  if (body.description !== undefined) l.description = str(body.description, 500);
  if (Array.isArray(body.topics)) l.topics = body.topics.map((t) => str(t, 30)).filter(Boolean).slice(0, 10);
  if (body.is_public !== undefined) l.is_public = !!body.is_public;
  save();
  return communityListPublic(l, user);
});
DEL('/community/lists/:id', 'user', ({ user, params }) => {
  const l = communityLists().find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (l.owner_id !== user.id) throw forbidden('ليست قائمتك');
  db.community_lists = communityLists().filter((x) => x.id !== params.id); save();
  return { ok: true };
});
POST('/community/lists/:id/items', 'user', ({ user, params, body }) => {
  const l = communityLists().find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (l.owner_id !== user.id) throw forbidden('ليست قائمتك');
  const sid = str(body.series_id, 60);
  if (!sid || !seriesById(sid)) throw notFound('العمل غير موجود');
  if ((l.items || []).length >= 100) throw bad('وصلت القائمة إلى حد 100 عمل');
  if ((l.items || []).some((x) => x.series_id === sid)) throw bad('العمل موجود في القائمة أصلاً');
  l.items = [...(l.items || []), { series_id: sid, note: str(body.note, 200), added_at: now() }]; save();
  return communityListPublic(l, user);
});
POST('/community/lists/:id/items/remove', 'user', ({ user, params, body }) => {
  const l = communityLists().find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (l.owner_id !== user.id) throw forbidden('ليست قائمتك');
  const sid = str(body.series_id, 60);
  l.items = (l.items || []).filter((x) => x.series_id !== sid); save();
  return communityListPublic(l, user);
});
POST('/community/lists/:id/follow', 'user', ({ user, params }) => {
  const l = findCommunityList(params.id, user);
  l.followed_by = l.followed_by || [];
  const i = l.followed_by.indexOf(user.id);
  if (i >= 0) l.followed_by.splice(i, 1); else l.followed_by.push(user.id);
  save();
  return communityListPublic(l, user);
});
POST('/community/lists/:id/copy', 'user', ({ user, params }) => {
  const l = findCommunityList(params.id, user);
  const lib = getLibrary(user.id);
  const copy = { id: uid('l'), name: l.title, is_public: false, items: (l.items || []).map((x) => x.series_id) };
  lib.lists.push(copy);
  l.copies = (l.copies || 0) + 1; save();
  return { ok: true, list: copy, copies: l.copies };
});
POST('/community/lists/:id/comments', 'user', ({ user, params, body }) => {
  const l = findCommunityList(params.id, user);
  const text = str(body.text, 1000);
  if (!text) throw bad('اكتب تعليقاً');
  l.comments = l.comments || [];
  l.comments.push({ id: uid('cm'), author: user.name || 'عضو', author_id: user.id, text, at: now() });
  save();
  return communityListPublic(l, user);
});
POST('/community/lists/:id/suggest', 'user', ({ user, params, body }) => {
  const l = findCommunityList(params.id, user);
  const title = str(body.title, 120);
  const sid = str(body.series_id, 60);
  if (!title && !sid) throw bad('حدّد العمل المقترح');
  if (sid && !seriesById(sid)) throw notFound('العمل غير موجود');
  l.suggestions = l.suggestions || [];
  l.suggestions.push({ title: title || '', series_id: sid || '', status: 'pending', by: user.id, by_name: user.name || 'عضو', at: now() });
  save();
  return communityListPublic(l, user);
});
GET('/admin/community-lists', 'admin', ({ q }) => {
  const list = communityLists().slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  return pageList(list.map((l) => communityListPublic(l, null)), q);
});
POST('/admin/community-lists/:id/moderate', 'admin', ({ params, body }) => {
  const l = communityLists().find((x) => x.id === params.id);
  if (!l) throw notFound('القائمة غير موجودة');
  if (body.featured !== undefined) l.featured = !!body.featured;
  if (body.hidden !== undefined) l.hidden = !!body.hidden;
  save();
  return communityListPublic(l, null);
});
DEL('/admin/community-lists/:id', 'admin', ({ params }) => {
  if (!communityLists().some((x) => x.id === params.id)) throw notFound('القائمة غير موجودة');
  db.community_lists = communityLists().filter((x) => x.id !== params.id); save();
  return { ok: true };
});

// ════════════════════════════════════════════════════════════════════════
//  [7] المنشورات: /posts
// ════════════════════════════════════════════════════════════════════════
function postPublic(p, viewer) {
  // منشور مجتمع: يُعرض باسم الحساب المخصّص المخزّن على المنشور نفسه (أُضيف في الدمج 2026-12-10)
  const a = p.community
    ? { author: p.author_name || 'مشاهد', author_id: p.author_id, badge: p.author_badge || 'none', author_avatar: absUrl(p.author_avatar || '') }
    : authorInfo(p.author_id, 'مشاهد');
  const rx = {};
  for (const [k, v] of Object.entries(p.base_reactions || {})) rx[k] = v;
  for (const r of Object.values(p.reactions || {})) rx[r] = (rx[r] || 0) + 1;
  let poll = null;
  if (p.poll) {
    const votes = p.poll.votes || {};
    poll = {
      question: p.poll.question,
      options: p.poll.options.map((o) => ({ id: o.id, text: o.text, votes: (o.base || 0) + Object.values(votes).filter((v) => v === o.id).length })),
      my_vote: viewer ? votes[viewer.id] || null : null,
    };
  }
  return {
    id: p.id, author: a.author, author_id: a.author_id, author_avatar: a.author_avatar, badge: a.badge, body: p.body, tag: p.tag || '',
    created_at: rel(p.at), created_ts: p.at, comments: db.comments.filter((c) => c.scope === 'post' && c.ref === p.id).length,
    images: (p.images || []).map(absUrl), poll, reactions: rx, my_reaction: viewer ? (p.reactions || {})[viewer.id] || null : null,
    privacy: postPriv(p), edited: !!p.edited,
    mine: !!(viewer && p.author_id === viewer.id),
  };
}
const postVisible = (p) => { const u = userById(p.author_id); return !(u && u.banned); };
/** [viewer] اختياري: إن مُرِّر (حتى null) يُطبَّق عليه تقييد «من يرى المنشور» (يُعاد 404 لمن لا يحق له) */
function findPost(id, viewer) {
  const p = db.posts.find((x) => x.id === id);
  if (!p || !postVisible(p) || (viewer !== undefined && !canPost(p, viewer, 'view'))) throw notFound('المنشور غير موجود');
  return p;
}
GET('/posts', 'optional', ({ user, q }) => {
  const page = Math.max(1, toInt(q.page, 1)); const limit = clamp(toInt(q.limit, 50), 1, 100);
  let l = db.posts.filter((p) => postVisible(p) && canPost(p, user, 'view'));
  if (user) l = l.filter((p) => !blockedEither(user.id, p.author_id));
  if (q.tag) l = l.filter((p) => p.tag === q.tag);
  if (q.user_id) l = l.filter((p) => p.author_id === q.user_id);
  return l.sort((a, b) => b.at - a.at).slice((page - 1) * limit, page * limit).map((p) => postPublic(p, user));
});

/** يبني استفتاءً من JSON {question, options:[نص | {text}]} (2 إلى 5 خيارات) */
function buildPoll(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { throw bad('صيغة الاستفتاء غير صالحة'); } }
  if (!isObj(j)) return null;
  const question = str(j.question, 200);
  const opts = (Array.isArray(j.options) ? j.options : []).map((o) => str(isObj(o) ? o.text || o.label : o, 100)).filter(Boolean);
  if (!question) throw bad('سؤال الاستفتاء مطلوب');
  if (opts.length < 2 || opts.length > 5) throw bad('الاستفتاء من 2 إلى 5 خيارات');
  return { question, options: opts.map((text, i) => ({ id: 'o' + (i + 1), text, base: 0 })), votes: {} };
}
POST('/posts', 'user', ({ user, body, files }) => {
  needActive({ user }); needVoice(user);
  const text = str(body.body ?? body.text, 5000);
  const imgs = (files.images || files['images[]'] || files.image || []).slice(0, 4);
  const poll = buildPoll(body.poll);
  if (!text && !imgs.length && !poll) throw bad('اكتب نصاً أو أرفق صورة');
  throttle(user.id, 6, 60000);
  const p = { id: uid('p'), author_id: user.id, tag: str(body.tag, 30), body: text, images: saveUserImages(user, imgs), poll, reactions: {}, base_reactions: {}, privacy: mergePrivacy(body.privacy, privacyDefaults(user)), at: now() };
  db.posts.unshift(p); save();
  return postPublic(p, user);
});
DEL('/posts/:id', 'user', ({ user, params }) => {
  const p = findPost(params.id);
  if (p.author_id !== user.id) throw forbidden('لا يمكنك حذف منشور غيرك');
  deletePostCascade(p.id); save();
  return { ok: true };
});
POST('/posts/:id/react', 'user', ({ user, params, body }) => {
  needActive({ user });
  const p = findPost(params.id, user);
  if (!canPost(p, user, 'react')) throw forbidden('صاحب المنشور قيّد التفاعل');
  const r = body.reaction === null || body.reaction === undefined || body.reaction === '' ? null : str(body.reaction, 10).toLowerCase();
  if (r !== null && !REACTIONS.includes(r)) throw bad('تفاعل غير معروف');
  p.reactions = p.reactions || {};
  if (r === null) delete p.reactions[user.id]; else p.reactions[user.id] = r;
  save();
  const o = postPublic(p, user);
  return { ok: true, reactions: o.reactions, my_reaction: o.my_reaction };
});
/** GET /posts/:id/reactions → {reactions:[{id,name,badge,avatar_url,bio,mutual,reaction}], total}
 *  من تفاعل مع المنشور: متاح لأي شخص يحق له رؤية المنشور (الزائر أيضاً). يستثني المحذوفين ومن بينه وبين السائل حظر.
 *  الترتيب: أنا أولاً، ثم أصدقائي، ثم البقية من الأحدث. (base_reactions أرقام تجريبية بلا هويات فلا تظهر هنا) */
GET('/posts/:id/reactions', 'optional', ({ params, user }) => {
  const p = findPost(params.id, user || null);
  const vid = user ? user.id : '';
  const mine = [], friends = [], others = [];
  for (const [uid_, r] of Object.entries(p.reactions || {}).reverse()) {
    if (!REACTIONS.includes(r)) continue;
    const u = liveUser(uid_);
    if (!u || (vid && blockedEither(vid, u.id))) continue;
    const row = { ...personPublic(u, vid), reaction: r };
    if (vid && u.id === vid) mine.push(row);
    else if (vid && areFriends(vid, u.id)) friends.push(row);
    else others.push(row);
  }
  const list = [...mine, ...friends, ...others];
  return { reactions: list, total: list.length };
});
POST('/posts/:id/vote', 'user', ({ user, params, body }) => {
  needActive({ user });
  const p = findPost(params.id, user);
  if (!p.poll) throw bad('لا يوجد استفتاء في هذا المنشور');
  const opt = body.option_id === null || body.option_id === undefined || body.option_id === '' ? null : str(body.option_id, 20);
  if (opt !== null && !p.poll.options.some((o) => o.id === opt)) throw bad('خيار غير موجود');
  p.poll.votes = p.poll.votes || {};
  if (opt === null || p.poll.votes[user.id] === opt) delete p.poll.votes[user.id]; else p.poll.votes[user.id] = opt;
  save();
  return { ok: true, poll: postPublic(p, user).poll };
});
GET('/posts/:id/comments', 'optional', ({ params, user, q }) => listComments('post', findPost(params.id, user || null).id, null, user, q));
POST('/posts/:id/comments', 'user', ({ params, user, body }) => {
  needActive({ user });
  const p = findPost(params.id, user);
  if (!canPost(p, user, 'comment')) throw forbidden('صاحب المنشور قيّد التعليق');
  return addComment('post', p.id, null, user, body);
});
POST('/posts/:id/comments/:cid/like', 'user', ({ params, user }) => likeComment('post', findPost(params.id, user).id, null, params.cid, user));
POST('/posts/:id/comments/:cid/react', 'user', ({ params, user, body }) => reactComment('post', findPost(params.id, user).id, null, params.cid, user, body));
POST('/posts/:id/comments/:cid/edit', 'user', ({ params, user, body }) => editComment('post', findPost(params.id, user).id, null, params.cid, user, body));
POST('/posts/:id/comments/:cid/delete', 'user', ({ params, user }) => { const p = findPost(params.id, user); return deleteComment('post', p.id, null, params.cid, user, p.author_id); });

function deletePostCascade(id) {
  const p = db.posts.find((x) => x.id === id);
  if (p) for (const img of p.images || []) removeUpload(img);
  db.posts = db.posts.filter((x) => x.id !== id);
  db.comments = db.comments.filter((c) => !(c.scope === 'post' && c.ref === id));
  // البلاغات المعلّقة على منشور محذوف لم يبقَ ما يُراجَع فيها. المعالَجة تبقى سجلاً للإشراف
  db.reports = db.reports.filter((r) => !(r.type === 'post' && r.target_id === id && r.status === 'pending'));
}
function removeUpload(u) {
  const m = /^\/uploads\/([\w.\-]+)$/.exec(u || '');
  if (m) fileDel(m[1]);
}

// ════════════════════════════════════════════════════════════════════════
//  [8] المحادثات: /chats (رسائل مباشرة بين مستخدمين)
// ════════════════════════════════════════════════════════════════════════
function chatFor(me, other) {
  return db.chats.find((c) => c.members.includes(me) && c.members.includes(other));
}
function chatPublic(c, me) {
  const otherId = c.members.find((m) => m !== me) || me;
  const o = userById(otherId); const last = c.messages[c.messages.length - 1];
  return {
    id: c.id, user_id: otherId, name: o ? o.name : 'مشاهد', badge: o ? effBadge(o) : 'none',
    last_message: last ? last.text : '', time: last ? rel(last.at) : '', updated_at: last ? last.at : c.at,
    unread: c.messages.filter((m) => m.from !== me && !(m.read || []).includes(me)).length,
  };
}
function chatMine(user, id) {
  const c = db.chats.find((x) => x.id === id);
  if (!c || !c.members.includes(user.id)) throw notFound('المحادثة غير موجودة');
  return c;
}
GET('/chats', 'user', ({ user }) => db.chats.filter((c) => c.members.includes(user.id) && c.messages.length)
  .map((c) => chatPublic(c, user.id)).sort((a, b) => b.updated_at - a.updated_at));
/** بدء محادثة مع مستخدم (أو استرجاع الموجودة) — {user_id} */
POST('/chats', 'user', ({ user, body }) => {
  needActive({ user });
  const other = userById(str(body.user_id, 60));
  if (!other || other.id === user.id || other.deleted) throw bad('مستخدم غير صالح');
  if (blockedEither(user.id, other.id)) throw forbidden('لا يمكن مراسلة هذا المستخدم');
  let c = chatFor(user.id, other.id);
  if (!c) { c = { id: uid('ch'), members: [user.id, other.id], messages: [], at: now() }; db.chats.push(c); save(); }
  return chatPublic(c, user.id);
});
/** بطاقة المسلسل المرفقة برسالة مشاركة (حيّة: التقييم وعدد الحلقات محدّثان). null إن حُذف المسلسل أو أُخفي. */
const chatSeriesCard = (m) => { const s = seriesById(m.series_id); return s && !isHidden(s.id) ? seriesPublic(s) : null; };
GET('/chats/:id/messages', 'user', ({ user, params }) => {
  const c = chatMine(user, params.id);
  let changed = false;
  for (const m of c.messages) if (m.from !== user.id && !(m.read || []).includes(user.id)) { (m.read = m.read || []).push(user.id); changed = true; }
  if (changed) save();
  return c.messages.slice(-300).map((m) => ({ id: m.id, text: m.text, mine: m.from === user.id, created_at: rel(m.at), created_ts: m.at, ...(m.series_id ? { series: chatSeriesCard(m) } : {}) }));
});
POST('/chats/:id/messages', 'user', ({ user, params, body }) => {
  needActive({ user }); needVoice(user);
  const c = chatMine(user, params.id);
  if (c.members.some((m) => m !== user.id && blockedEither(user.id, m))) throw forbidden('لا يمكن مراسلة هذا المستخدم');
  const text = str(body.text, 2000);
  if (!text) throw bad('الرسالة فارغة');
  throttle('m' + user.id, 40, 60000);
  const m = { id: uid('m'), from: user.id, text, at: now(), read: [] };
  c.messages.push(m); if (c.messages.length > CHAT_KEEP) c.messages.splice(0, c.messages.length - CHAT_KEEP);
  save();
  return { id: m.id, text, mine: true, created_at: rel(m.at), created_ts: m.at };
});
/** مشاركة مسلسل مع أصدقاء: {user_ids:[...]}. تصل كبطاقة داخل المحادثة الخاصة بكل صديق (للأصدقاء فقط). */
POST('/series/:id/share', 'user', ({ user, params, body }) => {
  needActive({ user }); needVoice(user);
  const s = seriesById(params.id);
  if (!s || isHidden(s.id)) throw notFound('المسلسل غير موجود');
  const ids = uniq((Array.isArray(body.user_ids) ? body.user_ids : []).map((x) => str(x, 60)).filter(Boolean)).slice(0, 200);
  if (!ids.length) throw bad('اختر صديقاً واحداً على الأقل');
  throttle('sh' + user.id, 10, 60000);
  const text = `شارك معك مسلسل «${s.title}»`;
  let sent = 0;
  for (const id of ids) {
    const other = userById(id);
    if (!other || other.id === user.id || other.deleted || !areFriends(user.id, other.id) || blockedEither(user.id, other.id)) continue;
    let c = chatFor(user.id, other.id);
    if (!c) { c = { id: uid('ch'), members: [user.id, other.id], messages: [], at: now() }; db.chats.push(c); }
    c.messages.push({ id: uid('m'), from: user.id, text, at: now(), read: [], series_id: s.id });
    if (c.messages.length > CHAT_KEEP) c.messages.splice(0, c.messages.length - CHAT_KEEP);
    sent++;
  }
  if (sent) save();
  return { ok: true, sent, skipped: ids.length - sent };
});

// ════════════════════════════════════════════════════════════════════════
//  [9] المجموعات: /groups (نفس منطق groups.dart: مسؤول / مشرفون / أعضاء)
// ════════════════════════════════════════════════════════════════════════
const JOIN_MODES = ['auto', 'manual', 'closed'];
const gNewCode = () => { const ch = 'abcdefghjkmnpqrstuvwxyz23456789'; let c; do { c = Array.from(crypto.randomBytes(8), (b) => ch[b % ch.length]).join(''); } while (db.groups.some((g) => g.code === c)); return c; };
const gRole = (g, id) => (g.owner === id ? 'owner' : !g.members.some((m) => m.id === id) ? 'none' : g.mods.includes(id) ? 'mod' : 'member');
const gManage = (g, id) => ['owner', 'mod'].includes(gRole(g, id));
function gCanEditInfo(g, id) {
  const r = gRole(g, id);
  if (r === 'none') return false;
  if (r === 'owner') return true;
  if (r === 'mod') return g.mods_edit || g.members_edit;
  return g.members_edit;
}
const gName = (id) => { const u = userById(id); return u ? u.name : 'مشاهد'; };
function groupPublic(g, me) {
  const role = gRole(g, me); const last = g.messages[g.messages.length - 1];
  return {
    id: g.id, code: g.code, link: 'sedhok://group/' + g.code, name: g.name, desc: g.desc, photo: absUrl(g.photo) || '', owner: g.owner,
    public: g.public, frozen: !!g.frozen, mode: g.mode, mods_edit: g.mods_edit, members_edit: g.members_edit, members_count: g.members.length,
    role, is_member: role !== 'none', pending: g.requests.some((r) => r.id === me),
    requests_count: gManage(g, me) ? g.requests.length : 0, can_edit: gCanEditInfo(g, me), can_manage: gManage(g, me),
    last_message: last ? { text: last.t, sender: gName(last.s), at: last.at, time: rel(last.at) } : null, created_at: g.at,
  };
}
/** المجموعة بالمعرّف أو بالرمز/الرابط. الخاصة لا تظهر في «اكتشف» لكن تُفتح لمن يملك الرمز أو المعرّف. */
function findGroup(idOrCode) {
  const s = str(idOrCode, 200);
  let g = db.groups.find((x) => x.id === s);
  if (!g) { const m = /([A-Za-z0-9]{6,12})\/?\s*$/.exec(s); if (m) g = db.groups.find((x) => x.code === m[1].toLowerCase()); }
  if (!g) throw notFound('المجموعة غير موجودة');
  return g;
}
const gTouch = (g) => { g.members = g.members.filter((m) => userById(m.id)); };
const groupSort = (a, b) => ((b.messages.at(-1) || {}).at || b.at) - ((a.messages.at(-1) || {}).at || a.at);

/** GET /groups?since=<etag> — التطبيق يسأل «هل تغيّر شيء منذ آخر مرة؟»: إن لم يتغيّر يرد السيرفر {unchanged:true, etag} بلا بيانات.
 *  البصمة تُحسب من محتوى الرد لهذا المستخدم دون حقل «time» النسبي (منذ دقيقة…) كي لا يتغيّر وحده مع الوقت. */
GET('/groups', 'user', ({ user, q }) => {
  const out = {
    mine: db.groups.filter((g) => gRole(g, user.id) !== 'none').sort(groupSort).map((g) => groupPublic(g, user.id)),
    discover: db.groups.filter((g) => g.public && gRole(g, user.id) === 'none').map((g) => groupPublic(g, user.id)),
    pending_for_me: db.groups.filter((g) => g.owner === user.id).reduce((a, g) => a + g.requests.length, 0),
  };
  const etag = contentHash(JSON.parse(JSON.stringify(out, (k, v) => (k === 'time' ? undefined : v))));
  if (q && str(q.since, 64) === etag) return { unchanged: true, etag };
  return { ...out, etag };
});
POST('/groups', 'user', ({ user, body }) => {
  needActive({ user });
  const name = str(body.name, 60);
  if (!name) throw bad('اسم المجموعة مطلوب');
  if (db.groups.filter((g) => g.owner === user.id).length >= 20) throw bad('وصلت للحد الأقصى من المجموعات');
  const mode = JOIN_MODES.includes(body.mode) ? body.mode : 'manual';
  const g = { id: uid('g'), code: gNewCode(), name, desc: str(body.description ?? body.desc, 500), owner: user.id, public: bool(body.public ?? body.is_public, true), mode,
    photo: safeUrl(body.photo), mods_edit: true, members_edit: false, mods: [], members: [{ id: user.id, at: now() }], requests: [], messages: [], at: now() };
  db.groups.push(g); save();
  return groupPublic(g, user.id);
});
GET('/groups/:id', 'user', ({ user, params }) => groupPublic(findGroup(params.id, user.id, true), user.id));
function updateGroup({ user, params, body }) {
  const g = findGroup(params.id, user.id, true);
  const me = user.id; const owner = g.owner === me;
  const wantsAdmin = ['public', 'is_public', 'mode', 'mods_edit', 'members_edit'].some((k) => body[k] !== undefined);
  if (wantsAdmin && !owner) throw forbidden('هذه الإعدادات للمسؤول فقط');
  if ((body.name !== undefined || body.description !== undefined || body.desc !== undefined || body.photo !== undefined) && !gCanEditInfo(g, me)) throw forbidden('لا تملك صلاحية تعديل معلومات المجموعة');
  if (body.name !== undefined && str(body.name, 60)) g.name = str(body.name, 60);
  if (body.description !== undefined || body.desc !== undefined) g.desc = str(body.description ?? body.desc, 500);
  if (body.photo !== undefined) g.photo = safeUrl(body.photo);
  if (body.public !== undefined || body.is_public !== undefined) g.public = bool(body.public ?? body.is_public);
  if (body.mods_edit !== undefined) g.mods_edit = bool(body.mods_edit);
  if (body.members_edit !== undefined) g.members_edit = bool(body.members_edit);
  if (body.mode !== undefined) {
    if (!JOIN_MODES.includes(body.mode)) throw bad('نمط انضمام غير صالح');
    g.mode = body.mode;
    if (g.mode === 'auto') { for (const r of g.requests) if (!g.members.some((m) => m.id === r.id)) g.members.push({ id: r.id, at: now() }); g.requests = []; }
    else if (g.mode === 'closed') g.requests = [];
  }
  save();
  return groupPublic(g, me);
}
PATCH('/groups/:id', 'user', updateGroup);
PUT('/groups/:id', 'user', updateGroup);
DEL('/groups/:id', 'user', ({ user, params }) => {
  const g = findGroup(params.id, user.id, true);
  if (g.owner !== user.id) throw forbidden('المسؤول فقط يحذف المجموعة');
  db.groups = db.groups.filter((x) => x.id !== g.id); save();
  return { ok: true };
});
POST('/groups/:id/join', 'user', ({ user, params }) => {
  needActive({ user });
  const g = findGroup(params.id, user.id, true);
  let result;
  if (gRole(g, user.id) !== 'none') result = 'already';
  else if (g.requests.some((r) => r.id === user.id)) result = 'pending';
  else if (g.mode === 'closed') result = 'closed';
  else if (g.mode === 'auto') { g.members.push({ id: user.id, at: now() }); result = 'joined'; }
  else { g.requests.push({ id: user.id, at: now() }); result = 'pending'; }
  save();
  return { result, group: groupPublic(g, user.id) };
});
POST('/groups/:id/cancel-request', 'user', ({ user, params }) => {
  const g = findGroup(params.id, user.id, true);
  g.requests = g.requests.filter((r) => r.id !== user.id); save();
  return { ok: true };
});
POST('/groups/:id/leave', 'user', ({ user, params }) => {
  const g = findGroup(params.id, user.id, true);
  if (gRole(g, user.id) === 'none') throw bad('لست عضواً في المجموعة');
  const wasOwner = g.owner === user.id;
  g.members = g.members.filter((m) => m.id !== user.id); g.mods = g.mods.filter((m) => m !== user.id);
  if (wasOwner) {
    if (!g.members.length) db.groups = db.groups.filter((x) => x.id !== g.id);
    else {
      const sorted = g.members.slice().sort((a, b) => a.at - b.at);
      const next = sorted.find((m) => g.mods.includes(m.id)) || sorted[0];
      g.owner = next.id; g.mods = g.mods.filter((m) => m !== next.id);
    }
  }
  save();
  return { ok: true };
});
GET('/groups/:id/members', 'user', ({ user, params }) => {
  const g = findGroup(params.id, user.id, true);
  if (gRole(g, user.id) === 'none') throw forbidden('للأعضاء فقط');
  gTouch(g);
  return g.members.map((m) => ({ id: m.id, name: gName(m.id), role: gRole(g, m.id), joined_at: m.at, badge: effBadge(userById(m.id) || {}) }));
});
GET('/groups/:id/requests', 'user', ({ user, params }) => {
  const g = findGroup(params.id, user.id, true);
  if (!gManage(g, user.id)) throw forbidden('للمسؤول والمشرفين فقط');
  return g.requests.filter((r) => userById(r.id)).map((r) => ({ id: r.id, name: gName(r.id), at: r.at }));
});
function decideRequest(approve) {
  return ({ user, params }) => {
    const g = findGroup(params.id, user.id, true);
    if (!gManage(g, user.id)) throw forbidden('للمسؤول والمشرفين فقط');
    const i = g.requests.findIndex((r) => r.id === params.uid);
    if (i < 0) throw notFound('الطلب غير موجود');
    const r = g.requests.splice(i, 1)[0];
    if (approve && !g.members.some((m) => m.id === r.id)) g.members.push({ id: r.id, at: now() });
    save();
    return { ok: true };
  };
}
POST('/groups/:id/requests/:uid/approve', 'user', decideRequest(true));
POST('/groups/:id/requests/:uid/reject', 'user', decideRequest(false));
DEL('/groups/:id/members/:uid', 'user', ({ user, params }) => {
  const g = findGroup(params.id, user.id, true);
  const target = params.uid;
  if (target === g.owner || target === user.id) throw forbidden('لا يمكن إزالة المسؤول أو نفسك (استعمل المغادرة)');
  const allowed = g.owner === user.id || (gRole(g, user.id) === 'mod' && !g.mods.includes(target));
  if (!allowed) throw forbidden('لا تملك صلاحية إزالة هذا العضو');
  g.members = g.members.filter((m) => m.id !== target); g.mods = g.mods.filter((m) => m !== target); save();
  return { ok: true };
});
POST('/groups/:id/moderators/:uid', 'user', ({ user, params, body }) => {
  const g = findGroup(params.id, user.id, true);
  if (g.owner !== user.id) throw forbidden('المسؤول فقط يعيّن المشرفين');
  if (params.uid === g.owner || !g.members.some((m) => m.id === params.uid)) throw bad('عضو غير صالح');
  const on = bool(body.on ?? body.moderator, true);
  g.mods = on ? uniq([...g.mods, params.uid]) : g.mods.filter((m) => m !== params.uid); save();
  return { ok: true, role: gRole(g, params.uid) };
});
GET('/groups/:id/messages', 'user', ({ user, params, q }) => {
  const g = findGroup(params.id, user.id, true);
  if (gRole(g, user.id) === 'none') throw forbidden('للأعضاء فقط');
  const after = toInt(q.after, 0);
  return g.messages.filter((m) => m.at > after).slice(-300).map((m) => ({ id: m.id, sender_id: m.s, sender: gName(m.s), text: m.t, mine: m.s === user.id, at: m.at, time: rel(m.at) }));
});
POST('/groups/:id/messages', 'user', ({ user, params, body }) => {
  needActive({ user }); needVoice(user);
  const g = findGroup(params.id, user.id, true);
  if (g.frozen) throw forbidden('المجموعة مجمّدة من الإدارة');
  if (gRole(g, user.id) === 'none') throw forbidden('للأعضاء فقط');
  const text = str(body.text, 2000);
  if (!text) throw bad('الرسالة فارغة');
  throttle('g' + user.id, 40, 60000);
  const m = { id: uid('gm'), s: user.id, t: text, at: now() };
  g.messages.push(m); if (g.messages.length > GROUP_KEEP) g.messages.splice(0, g.messages.length - GROUP_KEEP);
  save();
  return { id: m.id, sender_id: user.id, sender: user.name, text, mine: true, at: m.at, time: rel(m.at) };
});

// ════════════════════════════════════════════════════════════════════════
//  [11] التواصل الاجتماعي: الخصوصية، الصداقة، المتابعة، البروفايل، فيسبوك، وتتبّع النشاط
//       (عقد التطبيق: docs/SOCIAL_API.md و docs/ADMIN_API.md)
// ════════════════════════════════════════════════════════════════════════
const REL_STATUSES = ['single', 'in_relationship', 'engaged', 'married', 'complicated', 'separated', 'widowed'];
const PRIVACY_KEYS = ['details', 'friends_list', 'posts', 'comments', 'reactions', 'activity', 'story'];
const EVENT_TYPES = ['session', 'watch', 'finish', 'comment', 'post', 'chat', 'group', 'follow', 'friend', 'other'];
const ONLINE_MS = envInt('ONLINE_MS', 360000); // «متصل الآن» = آخر نبضة أقل من 6 دقائق (التطبيق يرسل كل 2–3 دقائق)

const needVoice = (u) => { if (u && u.muted) throw forbidden('حسابك مكتوم حالياً ولا يمكنك الإرسال'); };

/** حفظ مؤجّل (للنبضات المتكررة) كي لا نكتب الملف كله كل 30 ثانية لكل مستخدم */
let lazyTimer = null;
function lazySave() {
  dirty = true;
  if (lazyTimer) return;
  lazyTimer = setTimeout(() => { lazyTimer = null; if (dirty) saveNow(); }, 15000);
  if (lazyTimer.unref) lazyTimer.unref();
}

// ───────── الخصوصية ─────────
/** يقبل everyone | friends | only_me (وأشكالاً قديمة) */
function audience(v, d = 'everyone') {
  const t = str(v, 20);
  if (t === 'everyone' || t === 'الجميع') return 'everyone';
  if (t === 'friends' || t === 'الأصدقاء') return 'friends';
  if (['only_me', 'onlyMe', 'me', 'private', 'أنا فقط'].includes(t)) return 'only_me';
  return d;
}
function privacyOf(u) {
  const p = (u && u.privacy) || {};
  const o = {};
  for (const k of PRIVACY_KEYS) o[k] = audience(p[k]);
  o.allow_requests = p.allow_requests !== false;
  o.allow_follow = p.allow_follow !== false;
  o.private_account = p.private_account === true;   // حساب خاص: غير الأصدقاء يرون الصورة والغلاف والاسم فقط
  return o;
}
function audienceAllows(aud, relation) {
  if (relation === 'self') return true;
  if (aud === 'everyone') return true;
  if (aud === 'friends') return relation === 'friends';
  return false;
}
function privacyDefaults(u) { const d = privacyOf(u); return { view: d.posts, comment: d.comments, react: d.reactions }; }
/** خصوصية المنشور {view, comment, react} من JSON (نص أو كائن) فوق قيمة أساسية */
function mergePrivacy(raw, base) {
  let j = raw;
  if (typeof raw === 'string' && raw) { try { j = JSON.parse(raw); } catch { j = null; } }
  if (!isObj(j)) return { ...base };
  return { view: audience(j.view, base.view), comment: audience(j.comment, base.comment), react: audience(j.react, base.react) };
}
function postPriv(p) { const x = p.privacy || {}; return { view: audience(x.view), comment: audience(x.comment), react: audience(x.react) }; }
/** هل يستطيع [viewer] (قد يكون null) فعل [what] = view|comment|react على المنشور؟ */
function canPost(p, viewer, what) {
  return audienceAllows(postPriv(p)[what], relationOf(viewer ? viewer.id : '', p.author_id));
}

// ───────── العلاقات ─────────
const liveUser = (id) => { const u = userById(id); return u && !u.deleted && !u.banned ? u : null; };
const areFriends = (a, b) => db.friendships.some((f) => (f.a === a && f.b === b) || (f.a === b && f.b === a));
const friendIds = (id) => db.friendships.filter((f) => f.a === id || f.b === id).map((f) => (f.a === id ? f.b : f.a)).filter((x) => { const u = userById(x); return u && !u.deleted; });
const followerIds = (id) => db.follows.filter((f) => f.to === id).map((f) => f.from);
const followingIds = (id) => db.follows.filter((f) => f.from === id).map((f) => f.to);
/** عدد المعرّفات الفريدة لأعضاء حقيقيين (غير محذوفين ولا محظورين من الإدارة) — نفس ما تعرضه القوائم */
const liveCount = (ids) => uniq(ids).filter((x) => liveUser(x)).length;
function mutualCount(a, b) { const fa = new Set(friendIds(a)); return uniq(friendIds(b)).filter((x) => fa.has(x) && liveUser(x)).length; }
/** none | friends | request_sent | request_received | self */
function relationOf(viewerId, targetId) {
  if (!viewerId) return 'none';
  if (viewerId === targetId) return 'self';
  if (areFriends(viewerId, targetId)) return 'friends';
  if (db.friend_requests.some((r) => r.from === viewerId && r.to === targetId)) return 'request_sent';
  if (db.friend_requests.some((r) => r.from === targetId && r.to === viewerId)) return 'request_received';
  return 'none';
}
function personPublic(u, viewerId) {
  return {
    id: u.id, name: u.name, badge: effBadge(u), avatar_url: absUrl(u.avatar_url || ''), bio: u.bio || '',
    mutual: viewerId && viewerId !== u.id ? mutualCount(viewerId, u.id) : 0,
  };
}
/** قائمة أشخاص: تستبعد المحذوف، وأي عضو بينه وبين السائل حظر (من أي طرف) */
const peopleList = (ids, viewer) => uniq(ids).map(liveUser).filter((u) => u && !(viewer && blockedEither(viewer.id, u.id))).map((u) => personPublic(u, viewer ? viewer.id : ''));
// ───────── حظر الأعضاء (يُخزَّن في user.blocked = [معرّفات]) ─────────
const blockedIds = (id) => { const u = userById(id); return u && Array.isArray(u.blocked) ? u.blocked : []; };
const hasBlocked = (a, b) => !!a && !!b && blockedIds(a).includes(b);
const blockedEither = (a, b) => hasBlocked(a, b) || hasBlocked(b, a);
function otherUser(id, me) {
  const u = userById(str(id, 60));
  if (!u || u.deleted || u.id === me.id) throw bad('مستخدم غير صالح');
  if (blockedEither(me.id, u.id)) throw forbidden(hasBlocked(me.id, u.id) ? 'لقد حظرت هذا المستخدم. ألغِ الحظر أولاً.' : 'لا يمكن التفاعل مع هذا المستخدم');
  return u;
}
function listTarget(id, viewer) {
  const t = id === 'me' && viewer ? userById(viewer.id) : userById(id);
  if (!t || t.deleted) throw notFound('المستخدم غير موجود');
  if (viewer && viewer.id !== t.id) {
    if (hasBlocked(t.id, viewer.id)) throw notFound('المستخدم غير موجود');   // نفس سلوك GET /users/:id
    if (hasBlocked(viewer.id, t.id)) throw forbidden('لقد حظرت هذا المستخدم');
  }
  const lrel = relationOf(viewer ? viewer.id : '', t.id);
  if (privacyOf(t).private_account && lrel !== 'self' && lrel !== 'friends') throw forbidden('هذا الحساب خاص');
  if (!audienceAllows(privacyOf(t).friends_list, lrel)) throw forbidden('هذه القائمة خاصة');
  return t;
}

// ───────── معلومات «حول» ─────────
function extrasOf(u) {
  const e = u.extras || {};
  return {
    country: e.country || '', city: e.city || '', hometown: e.hometown || '', work: e.work || '', education: e.education || '',
    relationship: e.relationship || '', partner: e.partner || '', birthday: e.birthday || '', gender: e.gender || '', website: e.website || '',
    interests: Array.isArray(e.interests) ? e.interests : [], cover_url: absUrl(e.cover_url || ''),
    story_text: e.story_text || '', story_image: absUrl(e.story_image || ''), story_at: e.story_at || 0, joined_at: u.created_at || 0,
  };
}

/** يزيل كل أثر اجتماعي/نشاط لعضو محذوف */
function purgeSocial(id) {
  db.friendships = db.friendships.filter((f) => f.a !== id && f.b !== id);
  db.friend_requests = db.friend_requests.filter((r) => r.from !== id && r.to !== id);
  db.follows = db.follows.filter((f) => f.from !== id && f.to !== id);
  delete db.activity.seen[id]; delete db.watch[id];
  db.activity.events = db.activity.events.filter((e) => e.user_id !== id);
  db.activity.downloads = (db.activity.downloads || []).filter((d) => d.user_id !== id);
  // بلاغات العضو المحذوف: ما أرسله، وما قُدّم عليه أو على منشوراته
  db.reports = db.reports.filter((r) => r.reporter_id !== id && r.target_owner_id !== id && !(r.type === 'user' && r.target_id === id));
  for (const p of db.posts) if (p.reactions) delete p.reactions[id];
  for (const c of db.comments) { if (c.reacts) delete c.reacts[id]; c.likes = (c.likes || []).filter((x) => x !== id); }
}

// ───────── تسجيل الدخول عبر فيسبوك ─────────
/** POST /auth/facebook {access_token} → {token, user}. التحقق عبر graph.facebook.com؛ ومع FACEBOOK_APP_ID/SECRET يُتحقق أن الرمز صادر لتطبيقك. */
POST('/auth/facebook', 'none', async ({ body, ip }) => {
  rateLimit(ip, 'facebook', 20, 15 * 60000);
  const token = str(body.access_token, 4096);
  if (!token) throw bad('access_token مطلوب');
  let info; let appChecked = false;
  try {
    if (FB_APP_ID && FB_APP_SECRET) {
      const d = await httpsGetJson('https://graph.facebook.com/debug_token?input_token=' + encodeURIComponent(token) + '&access_token=' + encodeURIComponent(FB_APP_ID + '|' + FB_APP_SECRET));
      const dd = d.json && d.json.data;
      if (d.status !== 200 || !dd || !dd.is_valid || String(dd.app_id) !== FB_APP_ID) throw new Error('invalid');
      appChecked = true;
    }
    const r = await httpsGetJson('https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=' + encodeURIComponent(token));
    if (r.status !== 200 || !r.json || !r.json.id) throw new Error('invalid');
    info = r.json;
  } catch { throw unauthorized('رمز فيسبوك غير صالح'); }
  const fbId = str(info.id, 40);
  const email = EMAIL_RX.test(str(info.email, 200).toLowerCase()) ? str(info.email, 200).toLowerCase() : '';
  let u = db.users.find((x) => x.facebook_id === fbId && !x.deleted);
  // الربط بحساب موجود بالبريد لا يتم إلا إن تأكدنا أن الرمز لتطبيقك (حماية من الاستيلاء)
  if (!u && appChecked && email) u = db.users.find((x) => x.email === email && !x.deleted);
  if (!u) {
    const pic = info.picture && info.picture.data && str(info.picture.data.url, 500);
    u = {
      id: uid('u'), name: str(info.name || (email ? email.split('@')[0] : 'مشاهد'), 60) || 'مشاهد',
      email: email && !db.users.some((x) => x.email === email) ? email : '', pass: '', facebook_id: fbId,
      avatar_url: pic && pic.startsWith('https://') ? pic : '', bio: '', badge: 'none', banned: false,
      joined: 'منذ ' + new Date().getFullYear(), created_at: now(), pv: 0,
    };
    db.users.push(u);
  } else if (!u.facebook_id) u.facebook_id = fbId;
  save();
  return sessionReply(u);
});

// ───────── خصوصية الحساب وبياناتي ─────────
GET('/users/me/privacy', 'user', ({ user }) => ({ privacy: privacyOf(user) }));
POST('/users/me/privacy', 'user', ({ user, body }) => {
  const src = isObj(body.privacy) ? body.privacy : body;
  const cur = privacyOf(user);
  for (const k of PRIVACY_KEYS) if (src[k] !== undefined) cur[k] = audience(src[k], cur[k]);
  for (const k of ['allow_requests', 'allow_follow']) if (src[k] !== undefined) cur[k] = bool(src[k], true);
  if (src.private_account !== undefined) cur.private_account = bool(src.private_account, false);
  else if (src.is_private !== undefined) cur.private_account = bool(src.is_private, false);
  user.privacy = cur; save();
  return { ok: true, privacy: cur };
});
/** POST /uploads (مستخدم مسجّل): multipart بحقل file → {path, url}. للصورة الشخصية والغلاف وصورة القصة. */
POST('/uploads', 'user', ({ user, files }) => {
  needActive({ user });
  throttle(user.id + ':up', 20, 60000);
  const f = (files.file || files.image || files.images || [])[0];
  if (!f) throw bad('أرفق صورة في الحقل file');
  const path_ = saveUserImages(user, [f])[0]; save(); // save: لتسجيل الحصة اليومية في سجل العضو
  return { path: path_, url: absUrl(path_) };
});
/** POST /users/me/about: country, city, hometown, work, education, relationship, partner, birthday, gender, website, interests, cover_url, story_text, story_image, story_at */
POST('/users/me/about', 'user', ({ user, body }) => {
  const e = user.extras = isObj(user.extras) ? user.extras : {};
  const prevT = e.story_text || ''; const prevI = e.story_image || '';
  const put = (k, max) => { if (body[k] !== undefined) e[k] = str(body[k], max); };
  put('country', 60); put('city', 60); put('hometown', 60); put('work', 100); put('education', 100); put('partner', 60); put('birthday', 20); put('gender', 20);
  if (body.relationship !== undefined) { const r = str(body.relationship, 30); e.relationship = REL_STATUSES.includes(r) ? r : ''; }
  if (body.website !== undefined) e.website = safeUrl(body.website);
  if (body.interests !== undefined) e.interests = strList(body.interests).map((x) => x.slice(0, 40)).slice(0, 20);
  if (body.cover_url !== undefined) e.cover_url = safeUrl(body.cover_url);
  if (body.story_text !== undefined) e.story_text = str(body.story_text, 300);
  if (body.story_image !== undefined) e.story_image = safeUrl(body.story_image);
  // وقت القصة يحدّده الخادم (تنتهي بعد 24 ساعة) ولا يُؤخذ من العميل
  if (!e.story_text && !e.story_image) e.story_at = 0;
  else if ((e.story_text || '') !== prevT || (e.story_image || '') !== prevI || !e.story_at) e.story_at = now();
  save();
  return { ok: true, extras: extrasOf(user) };
});

// ───────── الصداقة ─────────
/** POST /friends/:id/request → {status: "sent" | "friends"} (إن كان بينكما طلب وارد يُقبل مباشرة) */
POST('/friends/:id/request', 'user', ({ user, params }) => {
  needActive({ user });
  const t = otherUser(params.id, user);
  throttle('fr' + user.id, 30, 60000);
  if (areFriends(user.id, t.id)) return { status: 'friends' };
  if (db.friend_requests.some((r) => r.from === user.id && r.to === t.id)) return { status: 'sent' };
  const inc = db.friend_requests.findIndex((r) => r.from === t.id && r.to === user.id);
  if (inc >= 0) { db.friend_requests.splice(inc, 1); db.friendships.push({ a: t.id, b: user.id, at: now() }); save(); return { status: 'friends' }; }
  if (t.banned) throw forbidden('لا يمكن إرسال طلب لهذا الحساب');
  if (!privacyOf(t).allow_requests) throw forbidden('هذا المستخدم لا يستقبل طلبات صداقة');
  if (db.friend_requests.filter((r) => r.from === user.id).length >= 200) throw bad('لديك طلبات معلّقة كثيرة. ألغِ بعضها أولاً.');
  db.friend_requests.push({ from: user.id, to: t.id, at: now() }); save();
  return { status: 'sent' };
});
POST('/friends/:id/cancel', 'user', ({ user, params }) => {
  db.friend_requests = db.friend_requests.filter((r) => !(r.from === user.id && r.to === params.id)); save();
  return { ok: true };
});
POST('/friends/:id/accept', 'user', ({ user, params }) => {
  needActive({ user });
  if (areFriends(user.id, params.id)) return { ok: true, status: 'friends' };
  const i = db.friend_requests.findIndex((r) => r.from === params.id && r.to === user.id);
  if (i < 0) throw notFound('الطلب غير موجود');
  const from = userById(params.id);
  db.friend_requests.splice(i, 1);
  if (from && !from.deleted) db.friendships.push({ a: params.id, b: user.id, at: now() });
  save();
  return { ok: true, status: 'friends' };
});
POST('/friends/:id/decline', 'user', ({ user, params }) => {
  db.friend_requests = db.friend_requests.filter((r) => !(r.from === params.id && r.to === user.id)); save();
  return { ok: true };
});
POST('/friends/:id/remove', 'user', ({ user, params }) => {
  db.friendships = db.friendships.filter((f) => !((f.a === user.id && f.b === params.id) || (f.a === params.id && f.b === user.id))); save();
  return { ok: true };
});
/** GET /friends/requests?direction=in|out */
GET('/friends/requests', 'user', ({ user, q }) => {
  const incoming = str(q.direction, 5) !== 'out';
  const l = db.friend_requests.filter((r) => (incoming ? r.to : r.from) === user.id).sort((a, b) => b.at - a.at);
  return peopleList(l.map((r) => (incoming ? r.from : r.to)), user);
});
/** GET /friends/suggestions: أصدقاء الأصدقاء أولاً ثم الأحدث انضماماً */
GET('/friends/suggestions', 'user', ({ user }) => {
  const mine = new Set(friendIds(user.id));
  const blocked = new Set([user.id, ...mine]);
  for (const r of db.friend_requests) { if (r.from === user.id) blocked.add(r.to); if (r.to === user.id) blocked.add(r.from); }
  for (const u of db.users) if (blockedEither(user.id, u.id)) blocked.add(u.id);
  const score = new Map();
  for (const f of mine) for (const x of friendIds(f)) if (!blocked.has(x)) score.set(x, (score.get(x) || 0) + 1);
  return db.users.filter((u) => liveUser(u.id) && !u.system && !blocked.has(u.id) && privacyOf(u).allow_requests)
    .sort((a, b) => (score.get(b.id) || 0) - (score.get(a.id) || 0) || (b.created_at || 0) - (a.created_at || 0))
    .slice(0, 30).map((u) => personPublic(u, user.id));
});

// ───────── الحظر ─────────
/** POST /users/:id/block → يحظر العضو ويفكّ الصداقة والمتابعة وطلبات الصداقة بين الطرفين */
POST('/users/:id/block', 'user', ({ user, params }) => {
  const t = userById(str(params.id, 60));
  if (!t || t.deleted) throw notFound('المستخدم غير موجود');
  if (t.id === user.id) throw bad('لا يمكنك حظر نفسك');
  if (t.system) throw bad('لا يمكن حظر هذا الحساب');
  throttle('bl' + user.id, 30, 60000);
  if (!Array.isArray(user.blocked)) user.blocked = [];
  if (!user.blocked.includes(t.id)) {
    if (user.blocked.length >= 500) throw bad('وصلت للحد الأقصى من المحظورين');
    user.blocked.push(t.id);
  }
  const me = user.id;
  db.friendships = db.friendships.filter((f) => !((f.a === me && f.b === t.id) || (f.a === t.id && f.b === me)));
  db.friend_requests = db.friend_requests.filter((r) => !((r.from === me && r.to === t.id) || (r.from === t.id && r.to === me)));
  db.follows = db.follows.filter((f) => !((f.from === me && f.to === t.id) || (f.from === t.id && f.to === me)));
  save();
  return { ok: true, blocked: true, id: t.id };
});
/** POST /users/:id/unblock */
POST('/users/:id/unblock', 'user', ({ user, params }) => {
  if (Array.isArray(user.blocked)) { user.blocked = user.blocked.filter((x) => x !== params.id); save(); }
  return { ok: true, blocked: false, id: params.id };
});
/** GET /users/me/blocks → {blocked: [{id,name,badge,avatar_url,bio,mutual}]} */
GET('/users/me/blocks', 'user', ({ user }) => ({
  blocked: blockedIds(user.id).map(userById).filter((u) => u && !u.deleted).map((u) => personPublic(u, user.id)),
}));

// ───────── قوائم المستخدم والمتابعة ─────────
// ───────── حالة المستخدم المتزامنة (إعدادات + رفيق + أختام + إشعارات مقروءة…) ─────────
// كل ما كان يُحفظ على الهاتف وحده (عدا تحميل الحلقات) يُحفظ هنا في حساب المستخدم.
const STATE_KEYS = {
  theme: 'str', accent_id: 'str', font_scale: 'num', data_mode: 'num', preferred_quality: 'str', subtitle_lang: 'str',
  player_auto_next: 'bool', player_skip_seconds: 'num', player_intro_default: 'num', episodes_newest_first: 'bool',
  companion_name: 'str', companion_mood: 'num', companion_color: 'num', companion_accessory: 'num',
  companion_streak: 'num', companion_day: 'str', stamps: 'obj', read_days: 'arr', read_notifs: 'arr',
  hidden_notifs: 'arr', recent_searches: 'arr', best_streak: 'num', best_day_chapters: 'num', night_seconds: 'num',
  profile_bio: 'str', onboarded: 'bool', guide_seen: 'arr', guide_enabled: 'bool',
};
function cleanState(body) {
  const out = {};
  for (const [k, t] of Object.entries(STATE_KEYS)) {
    if (SERVER_OWNED_STATE_KEYS.includes(k)) continue; // الأختام والسلاسل يحسبها السيرفر فقط
    if (!(k in body)) continue;
    const v = body[k];
    if (t === 'str') out[k] = str(v, 200);
    else if (t === 'num') { const n = Number(v); if (Number.isFinite(n)) out[k] = n; }
    else if (t === 'bool') out[k] = bool(v);
    else if (t === 'arr' && Array.isArray(v)) out[k] = v.slice(0, 500).map((x) => str(x, 80));
    else if (t === 'obj' && isObj(v)) {
      const o = {}; let n = 0;
      for (const [kk, vv] of Object.entries(v)) { if (n++ >= 500) break; o[str(kk, 80)] = typeof vv === 'number' ? vv : str(vv, 80); }
      out[k] = o;
    }
  }
  return out;
}
const stateOut = (user) => { const o = { ...(isObj(user.app_state) ? user.app_state : {}), ...serverOwnedState(user) }; return o; };
GET('/users/me/state', 'user', ({ user }) => { const st = stateOut(user); save(); return { state: st, updated_at: user.app_state_at || 0 }; });
/** POST /users/me/device {token, platform} — يسجّل رمز FCM لجهاز هذا الحساب (يُنقل من أي حساب آخر سجّله قبله) */
POST('/users/me/device', 'user', ({ user, body }) => {
  throttle('dv' + user.id, 20, 60000);
  const token = str(body.token, 400);
  if (token.length < 20) throw bad('رمز الجهاز غير صالح');
  const platform = str(body.platform, 20).toLowerCase() || 'android';
  for (const u of db.users) if (u.id !== user.id && Array.isArray(u.devices) && u.devices.some((d) => d.token === token)) u.devices = u.devices.filter((d) => d.token !== token);
  const list = (Array.isArray(user.devices) ? user.devices : []).filter((d) => d.token !== token);
  list.unshift({ token, platform, at: now() });
  user.devices = list.slice(0, 5);
  save();
  return { ok: true, devices: user.devices.length };
});
/** POST /users/me/device/delete {token} — عند تسجيل الخروج: لا تصل إشعارات هذا الحساب لهذا الجهاز بعدها */
POST('/users/me/device/delete', 'user', ({ user, body }) => {
  const token = str(body.token, 400);
  if (Array.isArray(user.devices)) user.devices = token ? user.devices.filter((d) => d.token !== token) : [];
  save();
  return { ok: true };
});
/** POST /companion/checkin {tz_offset_min} — سلسلة زيارات الرفيق يحسبها السيرفر بيوم السيرفر */
POST('/companion/checkin', 'user', ({ user, body }) => {
  const t = now(); const ws = wstatsOf(user);
  if (body && body.tz_offset_min !== undefined) ws.tz = clampTz(body.tz_offset_min);
  const tz = clampTz(ws.tz); const today = dayKeyAt(t, tz); const yesterday = dayKeyAt(t - 86400000, tz);
  const c = companionOf(user);
  const first = c.day !== today;
  let xpGained = 0;
  if (first) {
    c.streak = c.day === yesterday ? n0(c.streak) + 1 : 1; c.day = today;
    // نقاط الزيارة اليومية يمنحها السيرفر مرة واحدة باليوم؛ وإن كان التطبيق قد أضافها محلياً وأرسلها فالأكبر يفوز (لا تتضاعف)
    const before = companionXpOf(user);
    c.xp = Math.min(COMPANION_XP_MAX, before + COMPANION_CHECKIN_XP);
    xpGained = c.xp - before;
    save();
  }
  return { ok: true, first_today: first, streak: n0(c.streak), companion_xp: companionXpOf(user), xp_gained: xpGained };
});
POST('/users/me/state', 'user', ({ user, body }) => {
  throttle('st' + user.id, 60, 60000);
  const src = isObj(body.state) ? body.state : body;
  const patch = cleanState(src);
  if (src && src.companion_xp !== undefined) mergeCompanionXp(user, src.companion_xp);
  user.app_state = { ...(isObj(user.app_state) ? user.app_state : {}), ...patch };
  for (const k of SERVER_OWNED_STATE_KEYS) delete user.app_state[k]; // تنظيف ما خزّنته نسخ قديمة من الهاتف
  if (JSON.stringify(user.app_state).length > 120000) throw bad('حجم البيانات كبير');
  user.app_state_at = now(); const st = stateOut(user); save();
  return { ok: true, state: st, updated_at: user.app_state_at };
});

/** يتحقق من صلاحية عرض نشاط عضو (حظر/خصوصية) ويعيد {t, rel} */
function activityTarget(params, user) {
  const t = params.id === 'me' && user ? userById(user.id) : userById(params.id);
  if (!t || t.deleted) throw notFound('المستخدم غير موجود');
  const vid = user ? user.id : '';
  if (vid && vid !== t.id) {
    if (hasBlocked(t.id, vid)) throw notFound('المستخدم غير موجود');
    if (hasBlocked(vid, t.id)) throw forbidden('لقد حظرت هذا المستخدم');
  }
  const rel = relationOf(vid, t.id); const pr = privacyOf(t);
  if (pr.private_account && rel !== 'self' && rel !== 'friends') throw forbidden('هذا الحساب خاص');
  return { t, rel, ok: audienceAllows(pr.activity, rel) };
}
/** GET /users/:id/saved → الأعمال التي يتابعها/حفظها العضو */
GET('/users/:id/saved', 'optional', ({ params, user }) => {
  const { t, ok } = activityTarget(params, user);
  if (!ok) return { series: [] };
  const lib = db.libraries[t.id] || {};
  return { series: (lib.followed || []).map((x) => seriesById(String(x))).filter((x) => x && !isHidden(x.id)).map(seriesPublic) };
});
/** GET /users/:id/ratings → تقييمات العضو [{series, rating}] */
GET('/users/:id/ratings', 'optional', ({ params, user }) => {
  const { t, ok } = activityTarget(params, user);
  if (!ok) return { ratings: [] };
  const out = [];
  for (const [sid, m] of Object.entries(db.ratings || {})) {
    if (!m || m[t.id] === undefined) continue;
    const s = seriesById(sid); if (!s || isHidden(s.id)) continue;
    out.push({ series: seriesPublic(s), rating: m[t.id] });
  }
  return { ratings: out.slice(0, 200) };
});
/** GET /users/:id/comments → آخر تعليقات العضو على الأعمال */
GET('/users/:id/comments', 'optional', ({ params, user }) => {
  const { t, ok } = activityTarget(params, user);
  if (!ok) return { comments: [] };
  const out = db.comments.filter((c) => c.user_id === t.id && c.scope === 'series').sort((a, b) => b.at - a.at).slice(0, 50)
    .map((c) => { const s = seriesById(String(c.ref)); return s && !isHidden(s.id) ? { id: c.id, text: c.text, at: c.at, episode: c.ep || null, series: seriesPublic(s) } : null; })
    .filter(Boolean);
  return { comments: out };
});

/** GET /users/:id/lists → القوائم العامة لعضو (صاحب الحساب يرى كل قوائمه). تحترم الحظر وخصوصية الحساب ونطاق «النشاط» */
GET('/users/:id/lists', 'optional', ({ params, user }) => {
  const t = params.id === 'me' && user ? userById(user.id) : userById(params.id);
  if (!t || t.deleted) throw notFound('المستخدم غير موجود');
  const vid = user ? user.id : '';
  if (vid && vid !== t.id) {
    if (hasBlocked(t.id, vid)) throw notFound('المستخدم غير موجود');
    if (hasBlocked(vid, t.id)) throw forbidden('لقد حظرت هذا المستخدم');
  }
  const rel = relationOf(vid, t.id); const pr = privacyOf(t);
  if (pr.private_account && rel !== 'self' && rel !== 'friends') throw forbidden('هذا الحساب خاص');
  if (!audienceAllows(pr.activity, rel)) return { lists: [] };
  const lib = db.libraries[t.id] || {};
  const lists = (Array.isArray(lib.lists) ? lib.lists : [])
    .filter((l) => l && (l.is_public || rel === 'self'))
    .map((l) => ({
      id: l.id, name: l.name, is_public: !!l.is_public, items: l.items || [],
      series: (l.items || []).map((x) => seriesById(String(x))).filter((x) => x && !isHidden(x.id)).map(seriesPublic),
    }));
  return { lists };
});
GET('/users/:id/friends', 'optional', ({ params, user }) => peopleList(friendIds(listTarget(params.id, user).id), user));
GET('/users/:id/followers', 'optional', ({ params, user }) => peopleList(followerIds(listTarget(params.id, user).id), user));
GET('/users/:id/following', 'optional', ({ params, user }) => peopleList(followingIds(listTarget(params.id, user).id), user));
POST('/users/:id/follow', 'user', ({ user, params }) => {
  needActive({ user });
  const t = otherUser(params.id, user);
  if (!privacyOf(t).allow_follow) throw forbidden('هذا المستخدم لا يسمح بالمتابعة');
  throttle('fo' + user.id, 60, 60000);
  if (!db.follows.some((f) => f.from === user.id && f.to === t.id)) { db.follows.push({ from: user.id, to: t.id, at: now() }); save(); }
  return { ok: true, following: true, followers_count: liveCount(followerIds(t.id)) };
});
POST('/users/:id/unfollow', 'user', ({ user, params }) => {
  db.follows = db.follows.filter((f) => !(f.from === user.id && f.to === params.id)); save();
  return { ok: true, following: false, followers_count: liveCount(followerIds(params.id)) };
});

// ───────── تعديل/حذف المنشورات ─────────
/** POST /posts/:id/edit {body?, privacy?} — لصاحب المنشور فقط */
POST('/posts/:id/edit', 'user', ({ user, params, body }) => {
  needActive({ user });
  const p = findPost(params.id);
  if (p.author_id !== user.id) throw forbidden('لا يمكنك تعديل منشور غيرك');
  if (body.body !== undefined || body.text !== undefined) {
    needVoice(user);
    const t = str(body.body ?? body.text, 5000);
    if (!t && !(p.images || []).length && !p.poll) throw bad('نص المنشور فارغ');
    if (t !== p.body) { p.body = t; p.edited = true; }
  }
  if (body.privacy !== undefined) p.privacy = mergePrivacy(body.privacy, postPriv(p));
  save();
  return postPublic(p, user);
});
POST('/posts/:id/delete', 'user', ({ user, params }) => {
  const p = findPost(params.id);
  if (p.author_id !== user.id) throw forbidden('لا يمكنك حذف منشور غيرك');
  deletePostCascade(p.id); save();
  return { ok: true };
});

// ───────── تتبّع النشاط (من تطبيق المستخدم) ─────────
const seenOf = (id) => db.activity.seen[id] || null;
const isOnline = (id) => { const s = seenOf(id); return !!s && now() - s.last_seen < ONLINE_MS; };
/** POST /activity/heartbeat {platform} كل 30 ثانية والتطبيق مفتوح */
POST('/activity/heartbeat', 'user', ({ user, body }) => {
  const t = now(); const platform = str(body.platform, 20).toLowerCase() || 'unknown';
  let s = db.activity.seen[user.id];
  let persist = false;
  if (!s) { s = db.activity.seen[user.id] = { first_seen: t, last_seen: t, sessions: 1, app_seconds: 0, platform, saved: t }; persist = true; }
  else {
    const d = t - s.last_seen;
    if (d < ONLINE_MS) s.app_seconds += Math.round(d / 1000); else s.sessions += 1;
    s.last_seen = t; s.platform = platform;
    // التحديث يبقى في الذاكرة دائماً، ولا يُكتب في القاعدة إلا كل HEARTBEAT_SAVE_MS (أو مع أي حفظ آخر)
    if (!s.saved || t - s.saved > HEARTBEAT_SAVE_MS) { s.saved = t; persist = true; }
  }
  if (persist) lazySave();
  return { ok: true };
});
/** POST /activity/events {type, text, ref} */
POST('/activity/events', 'user', ({ user, body }) => {
  throttle('ev' + user.id, 60, 60000);
  const type = str(body.type, 20);
  const list = db.activity.events;
  list.push({ id: uid('ev'), user_id: user.id, at: now(), type: EVENT_TYPES.includes(type) ? type : 'other', text: str(body.text, 300), ref: str(body.ref, 100) });
  if (list.length > EVENTS_KEEP) list.splice(0, list.length - EVENTS_KEEP);
  lazySave();
  return { ok: true };
});
/** POST /watch/progress {series_id, episode_key, position_ms, duration_ms, tz_offset_min?}
 *  المصدر الوحيد لوقت المشاهدة والحلقات المكتملة والأختام والسلاسل. يردّ بالأختام الجديدة {new_stamps:[ids]}. */
POST('/watch/progress', 'user', ({ user, body }) => {
  const sid = str(body.series_id, 60);
  if (!sid) throw bad('series_id مطلوب');
  const key = toInt(body.episode_key, 0);
  throttle('wp' + user.id, 120, 60000);
  const t = now();
  const pos = Math.max(0, toInt(body.position_ms, 0)); const dur = Math.max(0, toInt(body.duration_ms, 0));
  const mine = db.watch[user.id] = db.watch[user.id] || {};
  const k = sid + ':' + key; const prev = mine[k];
  mine[k] = { series_id: sid, episode_key: key, position_ms: pos, duration_ms: dur, updated_at: t };
  const ws = wstatsOf(user);
  if (body.tz_offset_min !== undefined) ws.tz = clampTz(body.tz_offset_min);
  const tz = clampTz(ws.tz);
  const ep = (db.episodes[sid] || []).find((e) => e.season * 10000 + e.number === key); // الحلقة يجب أن تكون موجودة فعلاً على السيرفر
  // رصيد الثواني: تقدّم الموضع منذ النداء السابق، لا يتجاوز الزمن الفعلي المنقضي (×1.25 + ثانيتان) ولا الحد الأقصى.
  let credit;
  if (!prev) credit = Math.min(pos, WATCH_FIRST_CREDIT_MS);
  else {
    const delta = pos >= prev.position_ms ? pos - prev.position_ms : Math.min(pos, WATCH_FIRST_CREDIT_MS);
    credit = Math.min(delta, Math.max(0, t - (prev.updated_at || 0)) * 1.25 + 2000);
  }
  credit = Math.max(0, Math.min(credit, WATCH_MAX_CREDIT_MS));
  // سقف عام لكل المستخدم: لا يتجاوز رصيده 1.25 ثانية لكل ثانية حقيقية مهما تعدّدت الحلقات أو النداءات
  if (!ws.bank_t) { ws.bank_t = t; ws.bank = WATCH_FIRST_CREDIT_MS; }
  ws.bank = Math.min(WATCH_MAX_CREDIT_MS, (Number(ws.bank) || 0) + Math.max(0, t - ws.bank_t) * 1.25); ws.bank_t = t;
  credit = ep ? Math.min(credit, ws.bank) : 0;
  ws.bank -= credit;
  if (!isObj(ws.eps)) ws.eps = {};
  if (!isObj(ws.dsecs)) ws.dsecs = {};
  if (!isObj(ws.dchap)) ws.dchap = {};
  const day = dayKeyAt(t, tz);
  if (credit > 0) {
    ws.secs[sid] = (Number(ws.secs[sid]) || 0) + credit / 1000;
    ws.eps[k] = (Number(ws.eps[k]) || 0) + credit;
    ws.dsecs[day] = (Number(ws.dsecs[day]) || 0) + credit / 1000;
    if (new Date(t + tz * 60000).getUTCHours() < 5) ws.night_secs = n0(ws.night_secs) + credit / 1000;
  }
  let newChapter = false;
  if (ep && dur > 0 && pos >= dur * WATCH_DONE_RATIO && key > 0) {
    const refMs = ep.duration > 0 ? ep.duration * 60000 : Math.max(dur, STAMP_EP_MIN_UNKNOWN_MS);
    const watchedMs = Number(ws.eps[k]) || 0;
    const done = Array.isArray(ws.done[sid]) ? ws.done[sid] : (ws.done[sid] = []);
    if (!done.includes(key) && done.length < WATCH_DONE_KEEP && watchedMs >= refMs * STAMP_EP_MIN_RATIO) {
      done.push(key); newChapter = true; delete ws.eps[k];
      ws.dchap[day] = n0(ws.dchap[day]) + 1;
      if (ws.dchap[day] > n0(ws.best_day)) ws.best_day = ws.dchap[day];
    }
  }
  // تقليم السجلات الطويلة
  const epKeys = Object.keys(ws.eps); if (epKeys.length > 300) for (const x of epKeys.slice(0, epKeys.length - 300)) delete ws.eps[x];
  for (const m of [ws.dsecs, ws.dchap]) { const ks = Object.keys(m).sort(); if (ks.length > STAMP_DAYS_KEEP) for (const x of ks.slice(0, ks.length - STAMP_DAYS_KEEP)) delete m[x]; }
  user.watch_secs = activityTotals(user).secs; // يغذّي الأصفر (100 ساعة)
  const fresh = grantStamps(user);
  const keys = Object.keys(mine);
  if (keys.length > 3000) for (const x of keys.sort((a, b) => mine[a].updated_at - mine[b].updated_at).slice(0, keys.length - 3000)) delete mine[x];
  if (newChapter || fresh.length) save(); else lazySave(); // إكمال حلقة أو ختم جديد يُحفظ فوراً
  return { ok: true, new_stamps: fresh };
});
/** POST /activity/download {series_id, episode_key} — حلقة اكتمل تحميلها على جهاز العضو */
POST('/activity/download', 'user', ({ user, body }) => {
  throttle('dl' + user.id, 60, 60000);
  const sid = str(body.series_id, 60);
  const key = toInt(body.episode_key, 0);
  if (!sid || key <= 0) throw bad('series_id و episode_key مطلوبان');
  const list = db.activity.downloads;
  const t = now();
  const last = list.length ? list[list.length - 1] : null;
  // نفس الحلقة من نفس العضو خلال دقيقة = إعادة إرسال، لا تُسجَّل مرتين
  if (!(last && last.user_id === user.id && last.series_id === sid && last.episode_key === key && t - last.at < 60000)) {
    list.push({ user_id: user.id, series_id: sid, episode_key: key, at: t });
    if (list.length > DOWNLOADS_KEEP) list.splice(0, list.length - DOWNLOADS_KEEP);
  }
  const s = db.activity.seen[user.id]; if (s) s.last_seen = t; // التحميل يعني أنه نشط الآن
  lazySave();
  return { ok: true };
});

// ════════════════════════════════════════════════════════════════════════
//  [10] الأدمن: /admin/*  (يقابل كل شاشات لوحة الأدمن في التطبيق)
//  كلها تتطلب  Authorization: Bearer <admin token>  عدا /admin/login
// ════════════════════════════════════════════════════════════════════════
POST('/admin/login', 'none', ({ body, ip }) => {
  rateLimit(ip, 'adminlogin', 10, 15 * 60000);
  const ok = str(body.username ?? body.user, 100) === db.admin.user && checkPassword(String(body.password ?? body.pass ?? ''), db.admin.pass);
  if (!ok) throw unauthorized('اسم الأدمن أو كلمة المرور غير صحيحة');
  return { token: adminSession(), username: db.admin.user, default_password: !!db.admin.default_pass };
});

// ───────── لوحة التحكم (الإحصاءات) ─────────
/** أعداد المستخدمين للوحة التطبيق: total_users · online_now · active_24h (آخر 24 ساعة) + last_seen لكل عضو (ms) + server_now */
function userActivityStats() {
  const t = now();
  let total = 0; let online = 0; let day = 0; const last_seen = {};
  for (const u of db.users) {
    if (u.deleted) continue;
    const sn = db.activity.seen[u.id]; const ls = sn ? sn.last_seen : 0;
    last_seen[u.id] = ls;
    if (u.system) continue; // حساب الفريق ليس شخصاً
    total++;
    if (ls && t - ls < ONLINE_MS) online++;
    if (ls && t - ls <= 86400000) day++;
  }
  return { total_users: total, online_now: online, active_24h: day, last_seen, server_now: t };
}
GET('/admin/stats', 'admin', async () => {
  if (SERVERLESS && now() - lastActivityPrune > 86400000) track(pruneOldActivity({ apply: true, auto: true }));
  let eps = 0; for (const l of Object.values(db.episodes)) eps += l.length;
  return {
    series: db.series.length, episodes: eps, users: db.users.filter((u) => !u.system).length, posts: db.posts.length, comments: db.comments.length,
    news: db.news.length, groups: db.groups.length, broadcasts: db.broadcasts.length, banned: db.users.filter((u) => u.banned).length,
    uploads: (await fileNames()).length, default_password: !!db.admin.default_pass,
    reports_pending: db.reports.filter((r) => r.status === 'pending').length,
    ...userActivityStats(),
  };
});

// ───────── الأعمال ─────────
const adminSeries = (s) => ({ ...seriesPublic(s), hidden: isHidden(s.id), featured: db.settings.featured.includes(s.id), base_rating: s.rating, rating_count: db.ratings[s.id] ? Object.keys(db.ratings[s.id]).length : 0 });
GET('/admin/series', 'admin', ({ q }) => {
  const term = str(q.q, 100).toLowerCase();
  let list = db.series.filter((s) => !term || s.title.toLowerCase().includes(term));
  // ?since=<ms>: يعيد فقط الأعمال الجديدة أو التي أُضيفت لها حلقات منذ since (للتحقق الرخيص).
  const sinceMs = parseInt(q.since, 10) || 0;
  if (sinceMs) {
    list = list.filter((s) => {
      if ((s.created_at || 0) >= sinceMs) return true;
      for (const e of db.episodes[s.id] || []) if (e.added_at && e.added_at >= sinceMs) return true;
      return false;
    });
  }
  const lim = parseInt(q.limit, 10);
  if (lim > 0) list = list.slice(0, Math.min(lim, 500));
  return list.map(adminSeries);
});
GET('/admin/series/:id', 'admin', ({ params }) => {
  const s = seriesById(params.id); if (!s) throw notFound('العمل غير موجود');
  return adminSeries(s);
});
function applySeriesFlags(s, body) {
  if (body.hidden !== undefined) db.settings.hidden = bool(body.hidden) ? uniq([...db.settings.hidden, s.id]) : db.settings.hidden.filter((x) => x !== s.id);
  if (body.featured !== undefined) db.settings.featured = bool(body.featured) ? uniq([...db.settings.featured, s.id]) : db.settings.featured.filter((x) => x !== s.id);
}
POST('/admin/series', 'admin', ({ body }) => {
  const s = normSeries(body, null);
  if (seriesById(s.id)) throw conflict('المعرّف مستخدم');
  db.series.unshift(s); db.episodes[s.id] = [];
  applySeriesFlags(s, body); save();
  return adminSeries(s);
});
function updateSeries({ params, body }) {
  const s = seriesById(params.id); if (!s) throw notFound('العمل غير موجود');
  const n = normSeries(body, s);
  Object.assign(s, n, { episodes: s.episodes, seasons: s.seasons }); // العدّاد والمواسم تأتي من الحلقات
  if ((db.episodes[s.id] || []).length === 0) { s.episodes = n.episodes; s.seasons = n.seasons; }
  applySeriesFlags(s, body); save();
  return adminSeries(s);
}
PUT('/admin/series/:id', 'admin', updateSeries);
PATCH('/admin/series/:id', 'admin', updateSeries);
function deleteSeriesCascade(id) {
  const s = seriesById(id);
  if (s) { removeUpload(s.cover); for (const e of db.episodes[id] || []) removeUpload(e.thumb); }
  db.series = db.series.filter((x) => x.id !== id);
  delete db.episodes[id]; delete db.ratings[id];
  db.settings.featured = db.settings.featured.filter((x) => x !== id); db.settings.hidden = db.settings.hidden.filter((x) => x !== id);
  db.comments = db.comments.filter((c) => !(c.scope === 'series' && c.ref === id));
  db.broadcasts = db.broadcasts.filter((b) => b.series_id !== id);
  for (const lib of Object.values(db.libraries)) {
    lib.followed = (lib.followed || []).filter((x) => x !== id);
    if (lib.progress) delete lib.progress[id];
    lib.recommended = (lib.recommended || []).filter((x) => x !== id);
    for (const l of lib.lists || []) l.items = l.items.filter((x) => x !== id);
  }
}
DEL('/admin/series/:id', 'admin', ({ params }) => {
  if (!seriesById(params.id)) throw notFound('العمل غير موجود');
  deleteSeriesCascade(params.id); save();
  return { ok: true };
});
POST('/admin/series/:id/hide', 'admin', ({ params, body }) => {
  const s = seriesById(params.id); if (!s) throw notFound('العمل غير موجود');
  applySeriesFlags(s, { hidden: body.hidden === undefined ? true : body.hidden }); save();
  return adminSeries(s);
});
POST('/admin/series/:id/feature', 'admin', ({ params, body }) => {
  const s = seriesById(params.id); if (!s) throw notFound('العمل غير موجود');
  applySeriesFlags(s, { featured: body.featured === undefined ? true : body.featured }); save();
  return adminSeries(s);
});

// ───────── الحلقات ─────────
const adminEpisodes = (id) => sortEpisodes((db.episodes[id] || []).slice()).map((e) => ({ ...episodePublic(e), added_at: e.added_at }));
const needSeries = (id) => { const s = seriesById(id); if (!s) throw notFound('العمل غير موجود'); return s; };
GET('/admin/series/:id/episodes', 'admin', ({ params, q }) => {
  needSeries(params.id);
  // ?since=<ms>: يعيد فقط الحلقات المضافة منذ since (للتحقق بعد دفعة — بلا قراءة القائمة الكاملة).
  // ?limit=<n>: حد أقصى. بلا وسائط: كل حلقات المسلسل كما قبل.
  let list = adminEpisodes(params.id);
  const sinceMs = parseInt(q.since, 10) || 0;
  if (sinceMs) list = list.filter((e) => e.added_at && e.added_at >= sinceMs);
  const lim = parseInt(q.limit, 10);
  if (lim > 0) list = list.slice(0, Math.min(lim, 500));
  return list;
});
POST('/admin/series/:id/episodes', 'admin', ({ params, body }) => {
  needSeries(params.id);
  const list = db.episodes[params.id] = db.episodes[params.id] || [];
  const e = normEpisode(body, null);
  if (list.some((x) => x.season === e.season && x.number === e.number)) throw conflict('الحلقة ' + e.number + ' موجودة بالفعل في الموسم ' + e.season);
  list.push(e); sortEpisodes(list); syncSeriesFromEpisodes(params.id); save();
  return episodePublic(e);
});
/** إضافة عدة حلقات بنمط روابط: {season, from, to, title:'الحلقة {n}', player_pattern, player_patterns:{mp4plus:'https://x/{n}'}, download_patterns:{mp4plus:'https://x/{n}'}, dl_patterns:{'720p':'https://x/{n}.mp4'}, duration} */
POST('/admin/series/:id/episodes/bulk', 'admin', ({ params, body }) => {
  needSeries(params.id);
  const season = Math.max(1, toInt(body.season, 1)); const from = toInt(body.from, 1); const to = toInt(body.to, from);
  if (from < 1 || to < from || to - from > 500) throw bad('نطاق الحلقات غير صالح (حتى 500 حلقة)');
  const list = db.episodes[params.id] = db.episodes[params.id] || [];
  const dl = isObj(body.dl_patterns) ? body.dl_patterns : {};
  const pp = isObj(body.player_patterns) ? body.player_patterns : {};
  const dp = isObj(body.download_patterns) ? body.download_patterns : {};
  let added = 0;
  for (let n = from; n <= to; n++) {
    const fill = (p) => str(p, 2048).replace(/\{n\}/g, String(n));
    const e = normEpisode({
      number: n, season, title: fill(body.title || 'الحلقة {n}'), duration: toInt(body.duration, 0), date: dateLabel(now()),
      player_url: fill(body.player_pattern || body.player_url),
      player_urls: Object.fromEntries(Object.entries(pp).filter(([, p]) => str(p)).map(([id, p]) => [id, fill(p)])),
      download_urls: Object.fromEntries(Object.entries(dp).filter(([, p]) => str(p)).map(([id, p]) => [id, fill(p)])),
      sources: Object.fromEntries(Object.entries(dl).filter(([, p]) => str(p)).map(([q, p]) => [q, fill(p)])),
    }, null);
    const i = list.findIndex((x) => x.season === season && x.number === n);
    if (i >= 0) { Object.assign(e, normIntro({}, list[i])); e.doodstream_url = list[i].doodstream_url || ''; e.player_urls = { ...(list[i].player_urls || {}), ...e.player_urls }; e.download_urls = { ...(list[i].download_urls || {}), ...e.download_urls }; list.splice(i, 1); }
    list.push(e); added++;
  }
  sortEpisodes(list); syncSeriesFromEpisodes(params.id); save();
  return { ok: true, added };
});
/** استبدال كل حلقات العمل دفعة واحدة (يقابل setEpisodes في التطبيق) */
PUT('/admin/series/:id/episodes', 'admin', ({ params, body }) => {
  needSeries(params.id);
  const arr = Array.isArray(body) ? body : Array.isArray(body.episodes) ? body.episodes : null;
  if (!arr) throw bad('أرسل مصفوفة حلقات في الحقل episodes');
  const old = new Map((db.episodes[params.id] || []).map((e) => [e.season * 10000 + e.number, e]));
  const out = []; const seen = new Set();
  for (const raw of arr) {
    const e = normEpisode(isObj(raw) ? raw : {}, old.get(toInt(raw && raw.season, 1) * 10000 + toInt(raw && raw.number, 0)));
    const k = e.season * 10000 + e.number;
    if (seen.has(k)) throw conflict('حلقة مكررة: الموسم ' + e.season + ' الحلقة ' + e.number);
    seen.add(k); out.push(e);
  }
  db.episodes[params.id] = sortEpisodes(out); syncSeriesFromEpisodes(params.id); save();
  return { ok: true, count: out.length };
});
const findEp = (id, key) => (db.episodes[id] || []).find((e) => e.season * 10000 + e.number === toInt(key, -1));
GET('/admin/series/:id/episodes/:key', 'admin', ({ params }) => {
  const e = findEp(params.id, params.key); if (!e) throw notFound('الحلقة غير موجودة');
  return episodePublic(e);
});
function updateEpisode({ params, body }) {
  needSeries(params.id);
  const list = db.episodes[params.id] || []; const e = findEp(params.id, params.key);
  if (!e) throw notFound('الحلقة غير موجودة');
  const n = normEpisode(body, e);
  if (list.some((x) => x !== e && x.season === n.season && x.number === n.number)) throw conflict('الحلقة ' + n.number + ' موجودة بالفعل في الموسم ' + n.season);
  Object.assign(e, n); sortEpisodes(list); syncSeriesFromEpisodes(params.id); save();
  return episodePublic(e);
}
PUT('/admin/series/:id/episodes/:key', 'admin', updateEpisode);
PATCH('/admin/series/:id/episodes/:key', 'admin', updateEpisode);
DEL('/admin/series/:id/episodes/:key', 'admin', ({ params }) => {
  needSeries(params.id);
  const k = toInt(params.key, -1);
  const list = db.episodes[params.id] || []; const e = findEp(params.id, k);
  if (!e) throw notFound('الحلقة غير موجودة');
  removeUpload(e.thumb);
  db.episodes[params.id] = list.filter((x) => x !== e);
  db.comments = db.comments.filter((c) => !(c.scope === 'series' && c.ref === params.id && c.ep === k));
  syncSeriesFromEpisodes(params.id); save();
  return { ok: true };
});

// ───────── الشاشة الرئيسية ─────────
const adminHome = () => ({
  announcement: db.settings.announcement,
  sections: Object.fromEntries(Object.entries(HOME_SECTIONS).map(([k, label]) => [k, { label, on: db.settings.sections[k] !== false }])),
  featured: db.settings.featured.map(seriesById).filter(Boolean).map(seriesPublic),
});
GET('/admin/home', 'admin', adminHome);
PUT('/admin/home', 'admin', ({ body }) => {
  if (isObj(body.announcement)) db.settings.announcement = { on: bool(body.announcement.on), text: str(body.announcement.text, 300) };
  if (isObj(body.sections)) for (const k of Object.keys(HOME_SECTIONS)) if (body.sections[k] !== undefined) db.settings.sections[k] = bool(isObj(body.sections[k]) ? body.sections[k].on : body.sections[k]);
  if (Array.isArray(body.featured)) db.settings.featured = uniq(body.featured.map((x) => str(isObj(x) ? x.id : x, 60))).filter((id) => seriesById(id));
  save();
  return adminHome();
});
POST('/admin/home/featured/:id', 'admin', ({ params, body }) => {
  const s = needSeries(params.id);
  const f = db.settings.featured; const i = f.indexOf(s.id);
  if (body.delta !== undefined) { // تحريك للأعلى/الأسفل (delta = -1 / +1)
    const j = i + toInt(body.delta, 0);
    if (i >= 0 && j >= 0 && j < f.length) [f[i], f[j]] = [f[j], f[i]];
  } else if (i < 0) f.push(s.id);
  save();
  return adminHome();
});
DEL('/admin/home/featured/:id', 'admin', ({ params }) => {
  db.settings.featured = db.settings.featured.filter((x) => x !== params.id); save();
  return adminHome();
});

// ───────── الأخبار ─────────
function normNews(b, prev) {
  const p = prev || {};
  const title = str(b.title ?? p.title, 200); const body = str(b.body ?? b.content ?? p.body, 20000);
  if (!title) throw bad('أدخل عنوان الخبر');
  if (!body) throw bad('أدخل نص الخبر');
  return { id: p.id || uid('n'), title, body, category: str(b.category ?? p.category ?? 'أخبار', 40) || 'أخبار', image: b.image !== undefined ? safeUrl(b.image) : (p.image || ''), at: p.at || now() };
}
GET('/admin/news', 'admin', () => db.news.slice().sort((a, b) => b.at - a.at).map(newsPublic));
POST('/admin/news', 'admin', ({ body }) => { const n = normNews(body, null); db.news.unshift(n); save(); return newsPublic(n); });
function updateNews({ params, body }) {
  const i = db.news.findIndex((x) => x.id === params.id); if (i < 0) throw notFound('الخبر غير موجود');
  db.news[i] = normNews(body, db.news[i]); save();
  return newsPublic(db.news[i]);
}
PUT('/admin/news/:id', 'admin', updateNews);
PATCH('/admin/news/:id', 'admin', updateNews);
DEL('/admin/news/:id', 'admin', ({ params }) => {
  const n = db.news.find((x) => x.id === params.id); if (!n) throw notFound('الخبر غير موجود');
  removeUpload(n.image); db.news = db.news.filter((x) => x !== n); save();
  return { ok: true };
});

// ───────── المنشورات ─────────
GET('/admin/posts', 'admin', () => db.posts.slice().sort((a, b) => b.at - a.at).map((p) => ({ ...postPublic(p, null), author_banned: !postVisible(p) })));
/** منشور رسمي باسم «فريق Sedhok» (JSON أو multipart مع images[]) — أو منشور مجتمع بحساب مخصّص */
POST('/admin/posts', 'admin', ({ body, files }) => {
  const text = str(body.body ?? body.text, 5000);
  const imgs = (files.images || files['images[]'] || []).slice(0, 4).map(saveImage);
  const urlImgs = Array.isArray(body.images) ? body.images.map(safeUrl).filter(Boolean).slice(0, 4) : [];
  const poll = buildPoll(body.poll);
  if (!text && !imgs.length && !urlImgs.length && !poll) throw bad('اكتب نصاً أو أرفق صورة');
  ensureTeamUser();
  // منشور مجتمع: يُنشر باسم حساب مخصّص بدل «فريق Sedhok» (أُضيف في الدمج 2026-12-10 — كان السيرفر يتجاهل هذه الحقول)
  const community = body.community === true || body.community === 'true';
  const p = {
    id: uid('adm'),
    author_id: community && str(body.author_id, 60) ? str(body.author_id, 60) : 'u_team',
    tag: str(body.tag, 30), body: text, images: [...urlImgs, ...imgs], poll, reactions: {}, base_reactions: {}, at: now(),
    ...(community ? {
      community: true,
      author_name: str(body.author, 60) || 'مشاهد',
      author_badge: badgeKey(body.badge),
      author_avatar: safeUrl(body.author_avatar) || '',
    } : {}),
  };
  db.posts.unshift(p); save();
  return postPublic(p, null);
});
function updatePost({ params, body }) {
  const p = db.posts.find((x) => x.id === params.id); if (!p) throw notFound('المنشور غير موجود');
  if (body.body !== undefined) { const t = str(body.body, 5000); if (!t && !(p.images || []).length && !p.poll) throw bad('نص المنشور فارغ'); p.body = t; }
  if (body.tag !== undefined) p.tag = str(body.tag, 30);
  save();
  return postPublic(p, null);
}
PUT('/admin/posts/:id', 'admin', updatePost);
PATCH('/admin/posts/:id', 'admin', updatePost);
DEL('/admin/posts/:id', 'admin', ({ params }) => {
  if (!db.posts.some((x) => x.id === params.id)) throw notFound('المنشور غير موجود');
  deletePostCascade(params.id); save();
  return { ok: true };
});

// ───────── التعليقات (إشراف) ─────────
/** GET /admin/comments?series_id=&episode=&post_id=&limit=  — كل التعليقات أو بحسب العمل/الحلقة/المنشور */
GET('/admin/comments', 'admin', ({ q }) => {
  let l = db.comments;
  if (q.series_id) l = l.filter((c) => c.scope === 'series' && c.ref === q.series_id);
  if (q.episode !== undefined && q.episode !== '') { const k = toInt(q.episode, 0); l = l.filter((c) => (c.ep || 0) === k); }
  if (q.post_id) l = l.filter((c) => c.scope === 'post' && c.ref === q.post_id);
  if (q.user_id) l = l.filter((c) => c.user_id === q.user_id);
  return l.slice().sort((a, b) => b.at - a.at).slice(0, clamp(toInt(q.limit, 200), 1, 1000)).map((c) => ({
    ...commentPublic(c, null), scope: c.scope,
    target: c.scope === 'post' ? 'منشور' : ((seriesById(c.ref) || {}).title || c.ref) + (c.ep ? ' · حلقة ' + (c.ep % 10000) + ' م' + Math.floor(c.ep / 10000) : ''),
  }));
});
DEL('/admin/comments/:id', 'admin', ({ params }) => {
  const c = db.comments.find((x) => x.id === params.id); if (!c) throw notFound('التعليق غير موجود');
  const kill = new Set([c.id]);
  for (let grew = true; grew;) { grew = false; for (const x of db.comments) if (x.parent_id && kill.has(x.parent_id) && !kill.has(x.id)) { kill.add(x.id); grew = true; } }
  db.comments = db.comments.filter((x) => !kill.has(x.id)); save();
  return { ok: true, deleted: kill.size };
});

// ───────── الأعضاء والتوثيق والحظر ─────────
const adminUserView = (u) => {
  const s = seenOf(u.id);
  return {
    id: u.id, name: u.name, email: u.email || '', avatar_url: absUrl(u.avatar_url || ''), bio: u.bio || '', badge: u.badge || 'none', banned: !!u.banned, muted: !!u.muted,
    last_seen: s ? s.last_seen : 0, online: isOnline(u.id), platform: s ? s.platform : '',
    joined: u.joined || '', created_at: u.created_at || 0, has_password: !!u.pass, google: !!u.google_sub, system: !!u.system, posts: db.posts.filter((p) => p.author_id === u.id).length,
  };
};
/** GET /admin/users?q=&filter=online|today|banned|muted */
GET('/admin/users', 'admin', ({ q }) => {
  const term = str(q.q, 100).toLowerCase(); const f = str(q.filter, 20);
  const day = new Date(); day.setHours(0, 0, 0, 0);
  let l = db.users.filter((u) => !u.deleted && (!term || u.name.toLowerCase().includes(term) || (u.email || '').includes(term)));
  if (f === 'online') l = l.filter((u) => isOnline(u.id));
  else if (f === 'today') l = l.filter((u) => ((seenOf(u.id) || {}).last_seen || 0) >= day.getTime());
  else if (f === 'banned') l = l.filter((u) => u.banned);
  else if (f === 'muted') l = l.filter((u) => u.muted);
  return l.map(adminUserView);
});
GET('/admin/users/:id', 'admin', ({ params }) => adminUserDetail(adminUserOf(params.id)));
POST('/admin/users', 'admin', ({ body }) => {
  const name = str(body.name, 60); if (!name) throw bad('أدخل اسم العضو');
  const email = str(body.email, 200).toLowerCase();
  if (email && !EMAIL_RX.test(email)) throw bad('بريد غير صالح');
  if (email && db.users.some((u) => u.email === email)) throw conflict('البريد مسجّل مسبقاً');
  const pw = String(body.password || '');
  if (pw && pw.length < 8) throw bad('كلمة المرور 8 أحرف على الأقل');
  const u = { id: uid('u'), name, email, pass: pw ? hashPassword(pw) : '', avatar_url: safeUrl(body.avatar_url), bio: str(body.bio, 300), badge: BADGES.includes(badgeKey(body.badge)) ? badgeKey(body.badge) : 'none', banned: bool(body.banned), joined: 'منذ ' + new Date().getFullYear(), created_at: now(), pv: 0 };
  db.users.push(u); save();
  return adminUserView(u);
});
function updateUser({ params, body }) {
  const u = userById(params.id); if (!u || u.deleted) throw notFound('العضو غير موجود');
  if (body.name !== undefined) { const n = str(body.name, 60); if (!n) throw bad('أدخل اسم العضو'); u.name = n; }
  if (body.bio !== undefined) u.bio = str(body.bio, 300);
  if (body.avatar_url !== undefined) u.avatar_url = safeUrl(body.avatar_url);
  if (body.badge !== undefined) u.badge = badgeKey(body.badge);
  if (body.banned !== undefined) u.banned = bool(body.banned);
  if (body.muted !== undefined) u.muted = bool(body.muted);
  if (body.email !== undefined) {
    const e = str(body.email, 200).toLowerCase();
    if (e && !EMAIL_RX.test(e)) throw bad('بريد غير صالح');
    if (e && db.users.some((x) => x !== u && x.email === e)) throw conflict('البريد مسجّل مسبقاً');
    u.email = e;
  }
  if (body.password) { if (String(body.password).length < 8) throw bad('كلمة المرور 8 أحرف على الأقل'); u.pass = hashPassword(String(body.password)); u.pv = (u.pv || 0) + 1; }
  save();
  return adminUserView(u);
}
PUT('/admin/users/:id', 'admin', updateUser);
PATCH('/admin/users/:id', 'admin', updateUser);
DEL('/admin/users/:id', 'admin', ({ params }) => {
  const u = userById(params.id); if (!u || u.deleted) throw notFound('العضو غير موجود');
  if (u.system) throw forbidden('لا يمكن حذف حساب الفريق');
  for (const p of db.posts.filter((x) => x.author_id === u.id)) deletePostCascade(p.id);
  db.comments = db.comments.filter((c) => c.user_id !== u.id);
  db.users = db.users.filter((x) => x !== u); delete db.libraries[u.id];
  for (const r of Object.values(db.ratings)) delete r[u.id];
  db.chats = db.chats.filter((c) => !c.members.includes(u.id));
  purgeSocial(u.id);
  for (const g of db.groups.slice()) {
    g.members = g.members.filter((m) => m.id !== u.id); g.requests = g.requests.filter((m) => m.id !== u.id); g.mods = g.mods.filter((m) => m !== u.id);
    if (g.owner === u.id) {
      if (!g.members.length) db.groups = db.groups.filter((x) => x !== g);
      else { const s = g.members.slice().sort((a, b) => a.at - b.at); g.owner = (s.find((m) => g.mods.includes(m.id)) || s[0]).id; g.mods = g.mods.filter((m) => m !== g.owner); }
    }
  }
  save();
  return { ok: true };
});
/** يصدر رمز استعادة كلمة المرور لعضو (لإبلاغه به يدوياً لأن الخادم لا يرسل بريداً) */
POST('/admin/users/:id/reset-token', 'admin', ({ params }) => {
  const u = userById(params.id); if (!u || !u.email) throw bad('العضو بلا بريد');
  return { token: makeResetToken(u), expires_in_minutes: 60, hint: 'يستعمل العضو POST /auth/reset-password {token, password}' };
});

// ───────── الإشعارات العامة ─────────
const broadcastAdmin = (b) => ({ id: b.id, title: b.title, body: b.body, image: b.image ? absUrl(b.image) : '', series_id: b.series_id || '', heads_up: !!b.heads_up, created_at: rel(b.at), created_ts: b.at });
GET('/admin/notifications', 'admin', () => db.broadcasts.slice().reverse().map(broadcastAdmin));
GET('/admin/broadcasts', 'admin', () => db.broadcasts.slice().reverse().map(broadcastAdmin));
/** ينشر إشعاراً لكل المستخدمين (JSON أو multipart). الصورة اختيارية: ملف image/file أو رابط image. النص اختياري إن وُجد عنوان. */
// ════════════════════════════════════════════════════════════════════════
//  الإشعارات الفورية (FCM) — بلا أي اعتماد جديد (fetch + crypto المدمجان)
// ════════════════════════════════════════════════════════════════════════
// مفتاح حساب الخدمة من FIREBASE_SERVICE_ACCOUNT (JSON نصي كامل، أو base64 منه).
// إن غاب أو كان غير صالح تُعطَّل الميزة بصمت ويبقى كل شيء كما كان.
// الرسائل «بيانات فقط» (بلا حقل notification): التطبيق يعرضها محلياً بنفسه في
// كل الحالات (مفتوح/خلفية/مغلق)، فلا يظهر الإشعار مرتين أبداً.
let fcmSa = null; let fcmSaTried = false;
function fcmServiceAccount() {
  if (fcmSaTried) return fcmSa;
  fcmSaTried = true;
  try {
    let raw = String(ENV.FIREBASE_SERVICE_ACCOUNT || '').trim();
    if (!raw) return null;
    if (!raw.startsWith('{')) raw = Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(raw);
    if (sa && typeof sa.client_email === 'string' && typeof sa.private_key === 'string' && typeof sa.project_id === 'string'
      && sa.client_email && sa.private_key.indexOf('BEGIN PRIVATE KEY') !== -1 && sa.project_id) {
      fcmSa = sa;
    }
  } catch (e) { console.error('FCM: FIREBASE_SERVICE_ACCOUNT غير صالح:', String(e && e.message || e).slice(0, 200)); }
  return fcmSa;
}
const pushConfigured = () => !!fcmServiceAccount();

let fcmToken = null; let fcmTokenExp = 0;
async function fcmAccessToken() {
  const sa = fcmServiceAccount();
  if (!sa) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (fcmToken && nowSec < fcmTokenExp - 60) return fcmToken;
  const headerObj = { alg: 'RS256', typ: 'JWT' };
  if (sa.private_key_id) headerObj.kid = sa.private_key_id;
  const header = b64u(JSON.stringify(headerObj));
  const payload = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: nowSec, exp: nowSec + 3600 }));
  const unsigned = header + '.' + payload;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(unsigned), sa.private_key);
  const jwt = unsigned + '.' + b64u(sig);
  const body = 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(jwt);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('FCM token HTTP ' + r.status);
  const j = await r.json();
  if (!j.access_token) throw new Error('FCM token بلا access_token');
  fcmToken = j.access_token; fcmTokenExp = nowSec + (Number(j.expires_in) || 3600);
  return fcmToken;
}

// يرسل إشعاراً لكل الأعضاء (الموضوع all). يعيد true عند نجاح FCM، ويرمي عند الفشل.
// notificationId هو معرّف الإشعار كما يراه التطبيق ('bc_' + id) لمنع التكرار مع الفحص الدوري.
async function sendFcmBroadcast({ title, body, seriesId, notificationId }) {
  const sa = fcmServiceAccount();
  if (!sa) return false;
  const token = await fcmAccessToken();
  const r = await fetch('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(sa.project_id) + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { topic: 'all', data: { title: String(title || ''), body: String(body || ''), series_id: String(seriesId || ''), notification_id: String(notificationId || '') }, android: { priority: 'high' } } }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('FCM HTTP ' + r.status + ' ' + String(t).slice(0, 200)); }
  return true;
}

async function createBroadcast({ body, files }) {
  const title = str(body.title, 120); const text = str(body.body, 500);
  if (!title) throw bad('أدخل عنوان الإشعار');
  const sid = str(body.series_id, 60);
  if (sid && !seriesById(sid)) throw bad('العمل المرتبط غير موجود');
  const f = ((files && (files.image || files.file || files.images)) || [])[0];
  const image = f ? saveImage(f) : safeUrl(body.image);
  const headsUp = bool(body.heads_up !== undefined ? body.heads_up : body.headsUp); // إظهاره كإشعار منبثق فوق الهاتف
  // الإشعار دائماً لكل الأعضاء — لا يوجد إرسال لأشخاص محددين (يُتجاهل أي user_ids يصل في الطلب).
  const b = { id: uid('b'), title, body: text, image, series_id: sid, heads_up: headsUp, at: now() };
  db.broadcasts.push(b); save();
  // Push فوري (FCM) بعد الحفظ فقط، وللمنبثقة فقط؛ الفشل لا يفشل الطلب أبداً.
  if (headsUp) {
    try {
      await sendFcmBroadcast({ title, body: text, seriesId: sid, notificationId: 'bc_' + b.id });
    } catch (e) { console.error('FCM send failed:', String(e && e.message || e).slice(0, 300)); }
  }
  return { id: b.id, title, body: text, image: image ? absUrl(image) : '', series_id: sid, heads_up: headsUp, created_at: rel(b.at) };
}
function deleteBroadcast({ params }) {
  const b = db.broadcasts.find((x) => x.id === params.id);
  if (!b) throw notFound('الإشعار غير موجود');
  if (b.image) removeUpload(b.image);
  db.broadcasts = db.broadcasts.filter((x) => x.id !== params.id); save();
  return { ok: true };
}
POST('/admin/notifications', 'admin', createBroadcast);
POST('/admin/broadcasts', 'admin', createBroadcast);
DEL('/admin/notifications/:id', 'admin', deleteBroadcast);
GET('/admin/push/status', 'admin', () => {
  const withDev = db.users.filter((u) => !u.deleted && Array.isArray(u.devices) && u.devices.length);
  return { configured: pushConfigured(), users_with_devices: withDev.length, devices: withDev.reduce((n, u) => n + u.devices.length, 0) };
});
/** أجهزة عضو معيّن (للتحقق من أن إشعاراته ستصله): آخر 6 أحرف من كل رمز فقط */
GET('/admin/users/:id/devices', 'admin', ({ params }) => {
  const u = userById(params.id); if (!u) throw notFound('العضو غير موجود');
  return { devices: (u.devices || []).map((d) => ({ platform: d.platform, at: d.at, token_tail: String(d.token).slice(-6) })) };
});
DEL('/admin/broadcasts/:id', 'admin', deleteBroadcast);
POST('/admin/broadcasts/:id/delete', 'admin', deleteBroadcast);

// ───────── المجموعات (إشراف) ─────────
GET('/admin/groups', 'admin', () => db.groups.map((g) => ({ id: g.id, code: g.code, name: g.name, owner: g.owner, owner_name: gName(g.owner), public: g.public, frozen: !!g.frozen, mode: g.mode, members: g.members.length, requests: g.requests.length, messages: g.messages.length, created_at: g.at })));
DEL('/admin/groups/:id', 'admin', ({ params }) => {
  if (!db.groups.some((g) => g.id === params.id)) throw notFound('المجموعة غير موجودة');
  db.groups = db.groups.filter((g) => g.id !== params.id); save();
  return { ok: true };
});

// ───────── نشاط الأعضاء والإشراف المتقدم (docs/ADMIN_API.md) ─────────
function adminUserDetail(u) {
  const s = seenOf(u.id) || {}; const lib = db.libraries[u.id] || {};
  const tot = activityTotals(u);
  return {
    ...adminUserView(u), first_seen: s.first_seen || 0, sessions: s.sessions || 0, app_seconds: s.app_seconds || 0,
    chapters_read: tot.chapters, reading_seconds: tot.secs, friends: liveCount(friendIds(u.id)), followers: liveCount(followerIds(u.id)),
  };
}
const adminUserOf = (id) => { const u = userById(id); if (!u || u.deleted) throw notFound('العضو غير موجود'); return u; };
GET('/admin/users/:id/watch', 'admin', ({ params }) => {
  adminUserOf(params.id);
  return Object.values(db.watch[params.id] || {}).sort((a, b) => b.updated_at - a.updated_at);
});
/** GET /admin/users/:id/activity — آخر ظهور، الحلقات التي شاهدها (وموضع التوقف)، والحلقات التي نزّلها */
GET('/admin/users/:id/activity', 'admin', ({ params }) => {
  const u = adminUserOf(params.id);
  const s = seenOf(u.id) || {};
  const title = (sid) => (seriesById(sid) || {}).title || '';
  const watched = Object.values(db.watch[u.id] || {}).sort((a, b) => b.updated_at - a.updated_at).slice(0, 500).map((w) => ({
    series_id: w.series_id, series_title: title(w.series_id), episode_key: w.episode_key,
    position_ms: w.position_ms, duration_ms: w.duration_ms,
    finished: w.duration_ms > 0 && w.position_ms >= w.duration_ms * 0.92, at: w.updated_at,
  }));
  const downloads = db.activity.downloads.filter((d) => d.user_id === u.id).slice(-300).reverse().map((d) => ({
    series_id: d.series_id, series_title: title(d.series_id), episode_key: d.episode_key, at: d.at,
  }));
  return { last_seen: s.last_seen || 0, online: isOnline(u.id), platform: s.platform || '', watched, downloads };
});
GET('/admin/users/:id/events', 'admin', ({ params, q }) => {
  adminUserOf(params.id);
  const type = str(q.type, 20);
  return db.activity.events.filter((e) => e.user_id === params.id && (!type || e.type === type)).sort((a, b) => b.at - a.at)
    .slice(0, clamp(toInt(q.limit, 200), 1, 1000)).map((e) => ({ at: e.at, type: e.type, text: e.text, ref: e.ref }));
});
GET('/admin/activity', 'admin', ({ q }) => {
  const type = str(q.type, 20);
  return db.activity.events.filter((e) => !type || e.type === type).sort((a, b) => b.at - a.at)
    .slice(0, clamp(toInt(q.limit, 100), 1, 1000)).map((e) => ({ id: e.id, user_id: e.user_id, user_name: gName(e.user_id), at: e.at, type: e.type, text: e.text, ref: e.ref }));
});
/** POST /admin/users/:id/ban {banned} · POST /admin/users/:id/mute {muted} */
POST('/admin/users/:id/ban', 'admin', ({ params, body }) => {
  const u = adminUserOf(params.id);
  if (u.system) throw forbidden('لا يمكن حظر حساب الفريق');
  u.banned = bool(body.banned, true); save();
  return adminUserView(u);
});
POST('/admin/users/:id/mute', 'admin', ({ params, body }) => {
  const u = adminUserOf(params.id);
  if (u.system) throw forbidden('لا يمكن كتم حساب الفريق');
  u.muted = bool(body.muted, true); save();
  return adminUserView(u);
});

// المحادثات الخاصة
const chatAdminMsg = (m) => ({ id: m.id, from: m.from, text: m.text, at: m.at });
const adminChat = (id) => { const c = db.chats.find((x) => x.id === id); if (!c) throw notFound('المحادثة غير موجودة'); return c; };
GET('/admin/chats', 'admin', () => db.chats.filter((c) => c.messages.length).map((c) => ({
  id: c.id, a: c.members[0], b: c.members[1], a_name: gName(c.members[0]), b_name: gName(c.members[1]),
  count: c.messages.length, updated_at: c.messages[c.messages.length - 1].at, messages: c.messages.slice(-200).map(chatAdminMsg),
})).sort((x, y) => y.updated_at - x.updated_at));
GET('/admin/chats/:id/messages', 'admin', ({ params }) => adminChat(params.id).messages.slice(-1000).map(chatAdminMsg));
DEL('/admin/chats/:id/messages/:mid', 'admin', ({ params }) => {
  const c = adminChat(params.id);
  if (!c.messages.some((m) => m.id === params.mid)) throw notFound('الرسالة غير موجودة');
  c.messages = c.messages.filter((m) => m.id !== params.mid); save();
  return { ok: true };
});
DEL('/admin/chats/:id', 'admin', ({ params }) => {
  adminChat(params.id); db.chats = db.chats.filter((c) => c.id !== params.id); save();
  return { ok: true };
});

// المجموعات: تفاصيل وإشراف
const adminGroup = (id) => { const g = db.groups.find((x) => x.id === id); if (!g) throw notFound('المجموعة غير موجودة'); return g; };
GET('/admin/groups/:id', 'admin', ({ params }) => {
  const g = adminGroup(params.id); gTouch(g);
  return {
    id: g.id, code: g.code, name: g.name, desc: g.desc, owner: g.owner, owner_name: gName(g.owner), public: g.public, frozen: !!g.frozen, mode: g.mode, join_mode: g.mode, created_at: g.at,
    members: g.members.map((m) => ({ id: m.id, name: gName(m.id), role: gRole(g, m.id), joined_at: m.at })),
    requests: g.requests.filter((r) => userById(r.id)).map((r) => ({ id: r.id, name: gName(r.id), at: r.at })),
    messages: g.messages.slice(-1000).map((m) => ({ id: m.id, sender_id: m.s, sender: gName(m.s), text: m.t, at: m.at })),
  };
});
DEL('/admin/groups/:id/messages/:mid', 'admin', ({ params }) => {
  const g = adminGroup(params.id);
  if (!g.messages.some((m) => m.id === params.mid)) throw notFound('الرسالة غير موجودة');
  g.messages = g.messages.filter((m) => m.id !== params.mid); save();
  return { ok: true };
});
DEL('/admin/groups/:id/messages', 'admin', ({ params }) => {
  const g = adminGroup(params.id); const n = g.messages.length; g.messages = []; save();
  return { ok: true, deleted: n };
});
POST('/admin/groups/:id/members/:uid/remove', 'admin', ({ params }) => {
  const g = adminGroup(params.id);
  if (params.uid === g.owner) throw bad('لا يمكن إزالة المسؤول؛ انقل الملكية أولاً');
  g.members = g.members.filter((m) => m.id !== params.uid); g.mods = g.mods.filter((m) => m !== params.uid); save();
  return { ok: true };
});
POST('/admin/groups/:id/members/:uid/owner', 'admin', ({ params }) => {
  const g = adminGroup(params.id);
  if (!g.members.some((m) => m.id === params.uid)) throw bad('العضو ليس في المجموعة');
  g.owner = params.uid; g.mods = g.mods.filter((m) => m !== params.uid); save();
  return { ok: true, owner: g.owner };
});
POST('/admin/groups/:id/members/:uid/moderator', 'admin', ({ params, body }) => {
  const g = adminGroup(params.id);
  if (params.uid === g.owner || !g.members.some((m) => m.id === params.uid)) throw bad('عضو غير صالح');
  const on = bool(body.on ?? body.moderator, true);
  g.mods = on ? uniq([...g.mods, params.uid]) : g.mods.filter((m) => m !== params.uid); save();
  return { ok: true, role: gRole(g, params.uid) };
});
/** POST /admin/groups/:id/settings {frozen, public, join_mode} */
POST('/admin/groups/:id/settings', 'admin', ({ params, body }) => {
  const g = adminGroup(params.id);
  if (body.frozen !== undefined) g.frozen = bool(body.frozen);
  if (body.public !== undefined || body.is_public !== undefined) g.public = bool(body.public ?? body.is_public);
  const mode = body.join_mode ?? body.mode;
  if (mode !== undefined) {
    if (!JOIN_MODES.includes(mode)) throw bad('نمط انضمام غير صالح');
    g.mode = mode;
    if (mode === 'auto') { for (const r of g.requests) if (!g.members.some((m) => m.id === r.id)) g.members.push({ id: r.id, at: now() }); g.requests = []; }
    else if (mode === 'closed') g.requests = [];
  }
  save();
  return { ok: true, frozen: !!g.frozen, public: g.public, mode: g.mode, join_mode: g.mode };
});

// ───────── الإعدادات ─────────
GET('/admin/settings', 'admin', () => ({ types: db.settings.types, genres: db.settings.genres, countries: db.settings.countries, adblock: db.settings.adblock !== false, servers: db.settings.servers || [], social: socialLinks(), share: shareInfo(), qualities: QUALITY_OPTIONS, statuses: STATUS_OPTIONS, username: db.admin.user }));
PUT('/admin/settings', 'admin', ({ body }) => {
  for (const k of ['types', 'genres', 'countries']) if (body[k] !== undefined) db.settings[k] = strList(body[k]).slice(0, 500);
  if (body.adblock !== undefined) db.settings.adblock = bool(body.adblock);
  const sv = cleanServers(body.servers);
  if (sv) db.settings.servers = sv;
  if (isObj(body.social)) {
    db.settings.social = { facebook: safeUrl(body.social.facebook), telegram: safeUrl(body.social.telegram) };
  }
  if (isObj(body.share)) {
    db.settings.share = { image: safeUrl(body.share.image), link: safeUrl(body.share.link), text: str(body.share.text, 500) };
  }
  save();
  return { types: db.settings.types, genres: db.settings.genres, countries: db.settings.countries, adblock: db.settings.adblock, servers: db.settings.servers || [], social: socialLinks(), share: shareInfo() };
});
/** تغيير اسم المستخدم وكلمة مرور الأدمن */
POST('/admin/account', 'admin', ({ body }) => {
  const user = str(body.username, 60); const pw = String(body.password || '');
  if (!user) throw bad('أدخل اسم المستخدم');
  if (pw.length < 6) throw bad('كلمة المرور 6 أحرف على الأقل');
  if (body.confirm !== undefined && String(body.confirm) !== pw) throw bad('كلمتا المرور غير متطابقتين');
  db.admin = { user, pass: hashPassword(pw), default_pass: false, v: (db.admin.v || 0) + 1 }; save();
  return { ok: true, token: adminSession(), message: 'تم التحديث، استعمل البيانات الجديدة في الدخول القادم' };
});

// ───────── النسخ الاحتياطي والاستعادة والتنظيف ─────────
/** نسخة احتياطية كاملة (دون كلمات المرور ومفاتيح التوقيع). الصور تبقى في مجلد uploads */
GET('/admin/backup', 'admin', () => {
  const copy = JSON.parse(JSON.stringify(db));
  delete copy.secret; delete copy.admin; delete copy.resets;
  copy.users = copy.users.map(({ pass, ...u }) => u);
  return copy;
});
POST('/admin/restore', 'admin', async ({ body }) => {
  if (!Array.isArray(body.series)) throw bad('نسخة احتياطية غير صالحة');
  // ── حارس الاستعادة (إصلاح دائم لفقدان البيانات 2026-12-11) ──
  // استعادة نسخة أقدم كانت تستبدل قاعدة البيانات كلها بصمت (مسلسلات +
  // أعضاء + تقييمات)، ففُقدت أحدث البيانات. الآن: إن كانت النسخة تحتوي
  // مسلسلات أو أعضاء أقل من الحالية، تُرفض الاستعادة إلا بتمرير
  // force:true صراحةً، ويُعرض عدد ما سيُفقد.
  const curS = db.series.length, curU = db.users.length;
  const bakS = body.series.length, bakU = Array.isArray(body.users) ? body.users.length : 0;
  if ((bakS < curS || bakU < curU) && body.force !== true) {
    throw bad('النسخة أقدم من البيانات الحالية — ستفقد ' + (curS - bakS) + ' مسلسل و' + (curU - bakU) + ' عضو. للإصرار مرّر force:true');
  }
  // ── نسخة احتياطية تلقائية قبل الاستعادة ──
  // تُحفظ الحالة الحالية كاملةً في مجموعة backups قبل أي استبدال،
  // فتصبح أي استعادة قابلة للتراجع مهما كانت النسخة قديمة.
  try {
    const snap = { _id: 'backup-' + now(), at: now(), series: curS, users: curU, doc: cloneDoc(db) };
    if (MONGO_ON) { const c = await mongoColl('backups'); if (c) await c.insertOne(snap); }
  } catch (e) { console.error('⚠ تعذّر حفظ نسخة ما قبل الاستعادة:', String(e.message).slice(0, 200)); }
  const keep = { secret: db.secret, admin: db.admin, resets: db.resets, users: db.users };
  const next = Object.assign(emptyDb(), body, { secret: keep.secret, admin: keep.admin, resets: {} });
  next.settings = Object.assign(emptyDb().settings, body.settings || {});
  // كلمات مرور الأعضاء لا تُستعاد من النسخة: يُحتفظ بالحالية للأعضاء الموجودين
  const old = new Map(keep.users.map((u) => [u.id, u]));
  next.users = (Array.isArray(body.users) ? body.users : []).map((u) => ({ ...u, pass: (old.get(u.id) || {}).pass || '' }));
  db = next; ensureTeamUser(); save();
  return { ok: true, series: db.series.length };
});
// ───────── استعادة المحذوفات من Mongo (التومبستون) ─────────
// الحذف في Mongo هو «تومبستون» (_deleted:true) لا حذف فعلي،
// فتبقى بيانات المحذوفات في القاعدة. هذا المسار يزيل علامة الحذف
// عن كل التومبستونات في المجموعات المذكورة ويعيد تحميل الذاكرة،
// فيسترجع ما فقدته استعادة خاطئة (مسلسلات/حلقات/أعضاء/تقييمات).
POST('/admin/undelete', 'admin', async ({ body }) => {
  const colls = ['series', 'episodes', 'users', 'ratings', 'libraries', 'news', 'posts', 'comments', 'broadcasts', 'chats', 'groups', 'friendships', 'friend_requests', 'follows', 'community_lists', 'reports'];
  const out = {};
  const clock = await mongoNextClock();
  for (const coll of colls) {
    const c = await mongoColl(coll); if (!c) continue;
    const r = await c.updateMany({ _deleted: true }, { $set: { _deleted: false, _sync_ver: clock || 0 } });
    out[coll] = r.modifiedCount || 0;
  }
  // حفظ أي تغييرات معلّقة أولاً، ثم إعادة تحميل الذاكرة من Mongo لالتقاط المسترجَع
  await flushAll();
  await mongoLoadDoc();
  return { ok: true, restored: out, series: db.series.length, users: db.users.length };
});
// ───────── استعادة من Neon (قاعدة النسخ الاحتياطي) ─────────
// تقرأ وثيقة Neon الكاملة دون المساس بالذاكرة، وتقارن العددين؛
// إن كانت Neon أغنى (مسلسلات/أعضاء أكثر)، تستبدل بها بيانات Mongo
// الحالية وتحفظها. تُستخدم لاسترجاع البيانات بعد استعادة خاطئة.
// ترفض إن كانت Neon أفقر من الحالية إلا بـ force:true.
POST('/admin/restore-from-neon', 'admin', async ({ body }) => {
  const rows = await neonLoadAll();
  if (!rows || !rows.length) throw bad('Neon فارغة أو غير متاحة');
  const nd = neonDocsToDoc(rows);
  if (dualIsDocEmpty(nd)) throw bad('Neon فارغة');
  const curS = db.series.length, curU = db.users.length;
  const neoS = (nd.series || []).length, neoU = (nd.users || []).length;
  if ((neoS < curS || neoU < curU) && body.force !== true) {
    throw bad('Neon أقدم من الحالية (' + neoS + ' مسلسل / ' + neoU + ' عضو مقابل ' + curS + ' / ' + curU + ') — للإصرار مرّر force:true');
  }
  // نسخة احتياطية تلقائية قبل الاستبدال (قابلة للتراجع)
  try {
    const snap = { _id: 'backup-' + now(), at: now(), series: curS, users: curU, doc: cloneDoc(db) };
    if (MONGO_ON) { const c = await mongoColl('backups'); if (c) await c.insertOne(snap); }
  } catch (e) { console.error('⚠ تعذّر حفظ نسخة ما قبل الاستعادة من Neon:', String(e.message).slice(0, 200)); }
  const keep = { secret: db.secret, admin: db.admin };
  db = Object.assign(emptyDb(), nd, { secret: keep.secret, admin: keep.admin });
  normalizeDb(false); ensureTeamUser(); save();
  return { ok: true, restored_from: 'neon', series: db.series.length, users: db.users.length, neon_series: neoS, neon_users: neoU };
});
// ───────── بذر Mongo الأولي من وثيقة كاملة (بديل الاستيراد عبر Atlas UI) ─────────
// يختلف عن /admin/restore في نقطة حاسمة: الاستعادة تحذف secret/admin
// وكلمات مرور الأعضاء (تحتفظ بالحالية أو تفرّغها)، أما البذر فيحفظ meta
// حرفياً (secret + admin كما في الوثيقة) وكلمات مرور المستخدمين (pass hash)
// كما هي — لأن الهدف نقل قاعدة حية كاملة إلى Mongo، لا استعادة نسخة مجرّدة.
// upserts فقط: لا يحذف أي بيانات Mongo موجودة. إعادة التشغيل بنفس الوثيقة
// تعيد النتيجة نفسها (تتقدّم الساعة فقط)؛ أما كيانات كُتبت في Mongo بعد
// البذر الأول فستستبدلها إعادة البذر بمحتوى الوثيقة — أعد البذر عن قصد فقط.
async function seedMongoFromDoc(doc, files) {
  const hasDoc = !!(doc && Array.isArray(doc.series));
  const fileList = Array.isArray(files) ? files : [];
  if (!hasDoc && !fileList.length) throw bad('وثيقة غير صالحة: يلزم series أو files');
  if (hasDoc && (typeof doc.secret !== 'string' || !doc.secret)) throw bad('الوثيقة بلا secret — البذر يحتاج secret الوثيقة الحية');
  if (!MONGO_ON) throw new Error('Mongo غير مهيأة في هذا السيرفر');
  const counts = {};
  let filesSeeded = 0;
  let neonMirrored = 0;
  let neonFilesMirrored = 0;
  const clock = await mongoNextClock();
  if (!clock) throw new Error('تعذّر الوصول إلى Mongo');
  dualClock = clock;
  if (hasDoc) {
    const seed = docToMongoSeed(doc);
    const ops = [];
    for (const [coll, docs] of Object.entries(seed)) for (const d of docs) ops.push({ coll, id: String(d._id), op: 'upsert', doc: d });
    const applied = await mongoApplyOps(ops, clock);
    if (applied !== ops.length) throw new Error('بذر جزئي في Mongo: ' + applied + '/' + ops.length);
    for (const [coll, docs] of Object.entries(seed)) counts[coll] = docs.length;
    // نسخة الذاكرة = الوثيقة المزروعة (كما في mongoLoadDoc) — لكن فقط إن
    // كانت الذاكرة فارغة؛ وإلا تترك للمزامنة العادية (syncIfStale) دمج
    // البذر في الذاكرة دون أن تطمس تعديلات أحدث.
    if (dualIsDocEmpty(db)) {
      db = Object.assign(emptyDb(), cloneDoc(doc));
      normalizeDb(false);
      mongoSnapshot = cloneDoc(db);
      lastMongoClockSeen = clock;
    }
    // مرآة احتياطية إلى Neon المُقسَّمة (أفضل جهد — لا تُفشل البذر):
    // لولاها تبقى Neon فارغة حتى أول تعديل، فلا يعمل التبديل إليها.
    try { neonMirrored = await neonSaveOps(docToNeonRecords(doc)); } catch { neonMirrored = 0; }
  }
  for (const f of fileList) {
    if (!f || typeof f.name !== 'string' || !f.name || typeof f.data !== 'string' || !f.data) continue;
    let buf;
    try { buf = Buffer.from(f.data, 'base64'); } catch { continue; }
    if (!buf.length) continue;
    if (await mongoFileUpsert(f.name, buf, f.mime || '')) {
      filesSeeded++;
      // مرآة الغلاف إلى sedhok_files (كما في filePut) — ليستمر عرض
      // الأغلفة إن توقفت Mongo. أفضل جهد أيضاً.
      if (PG) {
        try {
          await pgInit();
          await pgQuery('insert into sedhok_files (name, mime, data) values ($1, $2, $3) on conflict (name) do update set data = excluded.data, mime = excluded.mime', [f.name, f.mime || '', buf.toString('base64')]);
          neonFilesMirrored++;
        } catch { /* ignore */ }
      }
    }
  }
  if (fileList.length) counts.files = (counts.files || 0) + filesSeeded;
  // تحقق بالقراءة: الأعداد الفعلية في Mongo بعد البذر.
  const totals = {};
  for (const coll of Object.keys(counts)) {
    const n = await mongoCount(coll);
    if (n !== null) totals[coll] = n;
  }
  return { ok: true, counts, totals, files: filesSeeded, neon_mirrored: neonMirrored, neon_files_mirrored: neonFilesMirrored, clock };
}
POST('/admin/seed-mongo', 'admin', async ({ body }) => seedMongoFromDoc(body, body.files));
POST('/admin/clear', 'admin', () => {
  const imgs = [...db.series.map((s) => s.cover), ...db.news.map((n) => n.image), ...db.posts.flatMap((p) => p.images || []), ...Object.values(db.episodes).flat().map((e) => e.thumb)];
  imgs.forEach(removeUpload);
  db.series = []; db.episodes = {}; db.news = []; db.posts = []; db.comments = []; db.ratings = {}; db.broadcasts = [];
  db.reports = db.reports.filter((r) => r.type !== 'post');
  db.settings.featured = []; db.settings.hidden = []; save();
  return { ok: true };
});
POST('/admin/reset-demo', 'admin', () => { seedDemo(); ensureTeamUser(); save(); return { ok: true, series: db.series.length }; });
/** حذف الصور المرفوعة التي لم يعد أي شيء يستعملها */
POST('/admin/cleanup-uploads', 'admin', async () => {
  const used = new Set();
  const add = (u) => { const m = /^\/uploads\/([\w.\-]+)$/.exec(u || ''); if (m) used.add(m[1]); };
  db.series.forEach((s) => add(s.cover)); db.news.forEach((n) => add(n.image)); db.users.forEach((u) => add(u.avatar_url));
  db.users.forEach((u) => { const e = u.extras || {}; add(e.cover_url); add(e.story_image); });
  db.posts.forEach((p) => (p.images || []).forEach(add)); db.groups.forEach((g) => add(g.photo));
  Object.values(db.episodes).flat().forEach((e) => add(e.thumb));
  let n = 0;
  for (const f of await fileNames()) if (!used.has(f)) { fileDel(f); n++; }
  return { ok: true, deleted: n };
});
// ───────── تنظيف السجلات المتراكمة (لا يمسّ أي مسلسل أو حلقة أو صورة أو عضو) ─────────
let lastActivityPrune = 0;
/** يمسح أحداث وتحميلات النشاط الأقدم من N يوماً من الذاكرة وMongo وNeon. apply=false: عدّ فقط دون حذف. */
async function pruneOldActivity(opts) {
  const o = opts || {};
  const apply = o.apply === true;
  if (o.auto) lastActivityPrune = now();
  const days = clamp(toInt(o.days, ACTIVITY_KEEP_DAYS), 3, 365);
  const cutoff = now() - days * 86400000;
  const out = { ok: true, apply, days, memory: {}, mongo: {}, neon: {} };
  const old = (e) => (e.at || 0) < cutoff;
  out.memory.events = db.activity.events.filter(old).length;
  out.memory.downloads = db.activity.downloads.filter(old).length;
  if (apply) { db.activity.events = db.activity.events.filter((e) => !old(e)); db.activity.downloads = db.activity.downloads.filter((e) => !old(e)); }
  if (MONGO_ON) {
    for (const coll of LOG_COLLS) {
      try {
        const c = await mongoColl(coll);
        if (!c) { out.mongo[coll] = 'unavailable'; continue; }
        const filter = { $or: [{ at: { $lt: cutoff } }, { _deleted: true }] };
        out.mongo[coll] = apply ? (await c.deleteMany(filter)).deletedCount : await c.countDocuments(filter);
      } catch (e) { out.mongo[coll] = 'error: ' + String(e.message).slice(0, 100); }
    }
  }
  if (NEON_ON) {
    try {
      await neonEnsureTable();
      for (const coll of LOG_COLLS) {
        const where = `kind = $1 and (v = '{"_deleted":true}' or (case when (v::json->>'at') ~ '^[0-9]+$' then (v::json->>'at')::bigint end) < $2)`;
        const q = apply
          ? 'with d as (delete from sedhok_records where ' + where + ' returning 1) select count(*)::int as n from d'
          : 'select count(*)::int as n from sedhok_records where ' + where;
        const r = await pgQuery(q, [coll, cutoff]);
        out.neon[coll] = Number((r.rows && r.rows[0] && r.rows[0].n) || 0);
      }
    } catch (e) { out.neon.error = String(e.message).slice(0, 150); }
  }
  return out;
}
/** يمسح سجلات «الحذف» (تومبستون) القديمة في Neon. لا يمسّ أبداً: series / episodes / files / users / settings / meta / merge_queue.
 *  apply=false: عدّ فقط (جرّبه أولاً). */
async function cleanupNeonTombstones(opts) {
  if (!NEON_ON) throw bad('Neon غير مضبوطة في هذا الخادم');
  const o = opts || {};
  const apply = o.apply === true;
  const days = clamp(toInt(o.days, 30), 7, 3650);
  const cutoffSec = (now() - days * 86400000) / 1000;
  await neonEnsureTable();
  const where = `v = '{"_deleted":true}' and updated_at < to_timestamp($1) and kind not in ('series','episodes','files','users','settings','meta','merge_queue')`;
  const q = apply
    ? 'with d as (delete from sedhok_records where ' + where + ' returning kind) select kind, count(*)::int as n from d group by kind'
    : 'select kind, count(*)::int as n from sedhok_records where ' + where + ' group by kind';
  const r = await pgQuery(q, [cutoffSec]);
  const by = {}; let total = 0;
  for (const row of r.rows || []) { by[row.kind] = Number(row.n); total += Number(row.n); }
  return { ok: true, apply, days, total, by_kind: by };
}
POST('/admin/prune-activity', 'admin', async ({ body }) => pruneOldActivity({ days: body.days, apply: bool(body.apply) }));
POST('/admin/cleanup-tombstones', 'admin', async ({ body }) => cleanupNeonTombstones({ days: body.days, apply: bool(body.apply) }));
/** يُشغَّل يومياً على الخادم الدائم (على Vercel يُستدعى تلقائياً مرة يومياً عند فتح لوحة الإحصاءات) */
function startMaintenance() {
  if (SERVERLESS) return;
  const run = () => pruneOldActivity({ apply: true, auto: true }).catch((e) => console.error('⚠ تنظيف السجلات فشل:', String(e.message).slice(0, 150)));
  const first = setTimeout(run, 5 * 60000); if (first.unref) first.unref();
  const iv = setInterval(run, 24 * 3600000); if (iv.unref) iv.unref();
}

/** رفع صورة (غلاف/خبر/حلقة/صورة عضو): multipart بحقل file → {url, path} */
POST('/admin/upload', 'admin', ({ files }) => {
  const f = (files.file || files.image || files.images || [])[0];
  if (!f) throw bad('أرفق ملفاً في الحقل file');
  const p = saveImage(f);
  return { path: p, url: absUrl(p) };
});

// ════════════════════════════════════════════════════════════════════════
//  [12] الإبلاغ عن المنشورات والحسابات (العقد: docs/REPORTS_API.md)
// ════════════════════════════════════════════════════════════════════════
const REPORT_REASONS = {
  abuse: 'محتوى مسيء/كراهية', spam: 'إزعاج أو إعلانات (سبام)', impersonation: 'انتحال شخصية',
  inappropriate: 'محتوى غير لائق', misinformation: 'معلومات مضللة', copyright: 'حقوق ملكية', other: 'أخرى',
};
const REPORT_STATUSES = ['pending', 'resolved', 'dismissed'];
const REPORT_TYPES = ['post', 'user'];
const REPORT_ACTIONS = ['none', 'delete_post', 'ban_user', 'mute_user'];
const MAX_REPORTS = 5000; // عند تجاوزه تُحذف أقدم البلاغات المغلقة (المعلّقة لا تُحذف)
const DUPLICATE_REPORT_MSG = 'أبلغت عنه سابقاً وهو قيد المراجعة';

const sameTarget = (a, type, targetId) => a.type === type && a.target_id === targetId;

function addReport(reporter, type, targetId, ownerId, body) {
  const reason = str(body.reason, 30);
  if (!Object.prototype.hasOwnProperty.call(REPORT_REASONS, reason)) throw bad('اختر سبب البلاغ');
  // التكرار يُفحص قبل حدّ المعدل كي لا تستهلك المحاولات المكررة حصة المستخدم
  if (db.reports.some((r) => r.reporter_id === reporter.id && r.status === 'pending' && sameTarget(r, type, targetId))) throw conflict(DUPLICATE_REPORT_MSG);
  throttle('rp' + reporter.id, 10, 3600000);
  db.reports.push({
    id: uid('rp'), type, target_id: targetId, target_owner_id: ownerId, reporter_id: reporter.id,
    reason, details: str(body.details, 500), status: 'pending', action: '', created_at: now(), handled_at: 0, handled_note: '',
  });
  for (let i = 0; db.reports.length > MAX_REPORTS && i < db.reports.length;) {
    if (db.reports[i].status !== 'pending') db.reports.splice(i, 1); else i++;
  }
  save();
  return { ok: true };
}
POST('/posts/:id/report', 'user', ({ user, params, body }) => {
  needActive({ user });
  const p = findPost(params.id, user); // من لا يحق له رؤية المنشور يحصل على 404
  if (p.author_id === user.id) throw bad('لا يمكنك الإبلاغ عن منشورك');
  return addReport(user, 'post', p.id, p.author_id, body);
});
POST('/users/:id/report', 'user', ({ user, params, body }) => {
  needActive({ user });
  const t = userById(str(params.id, 60));
  if (!t || t.deleted) throw notFound('المستخدم غير موجود');
  if (t.id === user.id) throw bad('لا يمكنك الإبلاغ عن حسابك');
  return addReport(user, 'user', t.id, t.id, body);
});

/** معاينة الهدف للأدمن. full = النص كاملاً (صفحة التفاصيل) */
function reportPreview(r, full) {
  const owner = userById(r.target_owner_id);
  const who = {
    author_id: r.target_owner_id, author_name: owner ? owner.name : 'مشاهد',
    author_banned: !!(owner && owner.banned), author_muted: !!(owner && owner.muted),
    author_system: !!(owner && (owner.system || owner.id === 'u_team')),
  };
  if (r.type === 'post') {
    const p = db.posts.find((x) => x.id === r.target_id);
    const text = p ? p.body || '' : (r.snapshot || {}).body || '';
    return {
      kind: 'post', exists: !!p, ...who, body: full || text.length <= 200 ? text : text.slice(0, 200) + '…',
      images: p ? (p.images || []).map(absUrl) : [], created_ts: p ? p.at : 0,
    };
  }
  const u = owner && !owner.deleted ? owner : null;
  return {
    kind: 'user', exists: !!u, ...who, body: u ? u.bio || '' : '',
    images: [], avatar_url: u ? absUrl(u.avatar_url || '') : '', badge: u ? effBadge(u) : 'none',
  };
}
function reportAdmin(r, full) {
  const reporter = userById(r.reporter_id);
  const { snapshot, ...base } = r;
  return {
    ...base, reason_label: REPORT_REASONS[r.reason] || r.reason,
    reporter_name: reporter ? reporter.name : 'مشاهد',
    count_on_target: db.reports.filter((x) => x.id !== r.id && sameTarget(x, r.type, r.target_id)).length,
    preview: reportPreview(r, full),
  };
}
const findReport = (id) => { const r = db.reports.find((x) => x.id === id); if (!r) throw notFound('البلاغ غير موجود'); return r; };
const needPending = (r) => { if (r.status !== 'pending') throw conflict('عولج هذا البلاغ مسبقاً'); };
function closeReport(r, status, action, note) {
  Object.assign(r, { status, action, handled_at: now(), handled_note: note });
}

GET('/admin/reports', 'admin', ({ q }) => {
  const status = str(q.status, 20); const type = str(q.type, 20);
  if (status && !REPORT_STATUSES.includes(status)) throw bad('حالة غير معروفة');
  if (type && !REPORT_TYPES.includes(type)) throw bad('نوع غير معروف');
  return db.reports.filter((r) => (!status || r.status === status) && (!type || r.type === type))
    .reverse().sort((a, b) => b.created_at - a.created_at) // reverse أولاً: عند تساوي الوقت يتقدّم الأحدث إضافة
    .slice(0, clamp(toInt(q.limit, 100), 1, 500)).map((r) => reportAdmin(r, false));
});
GET('/admin/reports/:id', 'admin', ({ params }) => {
  const r = findReport(params.id);
  const reporter = userById(r.reporter_id);
  return {
    ...reportAdmin(r, true),
    reporter: { id: r.reporter_id, name: reporter ? reporter.name : 'مشاهد', email: reporter ? reporter.email || '' : '' },
    related: db.reports.filter((x) => x.id !== r.id && sameTarget(x, r.type, r.target_id)).sort((a, b) => b.created_at - a.created_at)
      .map((x) => ({ id: x.id, reporter_name: gName(x.reporter_id), reason: x.reason, reason_label: REPORT_REASONS[x.reason] || x.reason, details: x.details, status: x.status, created_at: x.created_at })),
  };
});
/** ينفّذ الإجراء ثم يغلق كل البلاغات المعلّقة على نفس الهدف. كل التحقق يسبق أي تعديل */
POST('/admin/reports/:id/resolve', 'admin', ({ params, body }) => {
  const r = findReport(params.id);
  needPending(r);
  const action = str(body.action, 20) || 'none';
  if (!REPORT_ACTIONS.includes(action)) throw bad('إجراء غير معروف');
  let post = null; let owner = null;
  if (action === 'delete_post') {
    if (r.type !== 'post') throw bad('حذف المنشور خاص ببلاغات المنشورات');
    post = db.posts.find((x) => x.id === r.target_id);
    if (!post) throw notFound('المنشور لم يعد موجوداً');
  } else if (action === 'ban_user' || action === 'mute_user') {
    owner = userById(r.target_owner_id);
    if (!owner || owner.deleted) throw notFound('العضو غير موجود');
    if (owner.system || owner.id === 'u_team') throw forbidden(action === 'ban_user' ? 'لا يمكن حظر حساب الفريق' : 'لا يمكن كتم حساب الفريق');
  }
  const note = str(body.note, 500);
  const pending = db.reports.filter((x) => x.status === 'pending' && sameTarget(x, r.type, r.target_id));
  // الإغلاق قبل الحذف: deletePostCascade يزيل المعلّقة فقط. snapshot يحفظ نص المنشور المحذوف للسجل
  for (const x of pending) {
    closeReport(x, 'resolved', action, note);
    if (post) x.snapshot = { body: str(post.body, 5000) };
  }
  if (post) deletePostCascade(post.id);
  if (action === 'ban_user') owner.banned = true;
  if (action === 'mute_user') owner.muted = true;
  save();
  return { ok: true, action, closed: pending.length, report: reportAdmin(r, true) };
});
POST('/admin/reports/:id/dismiss', 'admin', ({ params, body }) => {
  const r = findReport(params.id);
  needPending(r);
  closeReport(r, 'dismissed', '', str(body.note, 500));
  save();
  return { ok: true, report: reportAdmin(r, true) };
});
DEL('/admin/reports/:id', 'admin', ({ params }) => {
  findReport(params.id);
  db.reports = db.reports.filter((x) => x.id !== params.id); save();
  return { ok: true };
});

// ════════════════════════════════════════════════════════════════════════
//  لوحة الأدمن (صفحة واحدة مضمّنة) — GET /admin
//  كل النصوص تُدرج عبر textContent فلا خطر XSS من بيانات المستخدمين.
// ════════════════════════════════════════════════════════════════════════
const ADMIN_HTML = String.raw`<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>لوحة Sedhok</title>
<style>
:root{--bg:#0f1117;--sf:#181b24;--sf2:#212533;--bd:#2c3142;--tx:#eef0f6;--dim:#9aa1b5;--ac:#8b7bff;--ok:#2fbf71;--er:#ef4b4b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.5 system-ui,Tahoma,sans-serif}
a{color:var(--ac)}button,input,select,textarea{font:inherit;color:inherit}
header{position:sticky;top:0;z-index:5;background:var(--sf);border-bottom:1px solid var(--bd);padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
header b{color:var(--ac);margin-inline-end:6px}
nav{display:flex;gap:4px;flex-wrap:wrap;flex:1}
nav button,.btn{background:var(--sf2);border:1px solid var(--bd);border-radius:10px;padding:6px 12px;cursor:pointer}
nav button.on,.btn.pri{background:var(--ac);border-color:var(--ac);color:#fff}
.btn.danger{border-color:var(--er);color:var(--er)}.btn.sm{padding:3px 9px;font-size:13px}
main{max-width:1000px;margin:0 auto;padding:14px}
.card{background:var(--sf);border:1px solid var(--bd);border-radius:14px;padding:14px;margin-bottom:12px}
h2{margin:6px 0 12px;font-size:19px}h3{margin:14px 0 8px;font-size:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.stat{background:var(--sf2);border-radius:12px;padding:12px;text-align:center}.stat b{display:block;font-size:24px;color:var(--ac)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.sp{flex:1}
table{width:100%;border-collapse:collapse}td,th{padding:8px 6px;border-bottom:1px solid var(--bd);text-align:start;vertical-align:middle}
th{color:var(--dim);font-weight:600;font-size:13px}
.tag{display:inline-block;background:var(--sf2);border-radius:8px;padding:1px 8px;font-size:12px;color:var(--dim);margin:1px}
.tag.ok{color:var(--ok)}.tag.er{color:var(--er)}
img.th{width:42px;height:56px;object-fit:cover;border-radius:6px;background:var(--sf2)}
label{display:block;margin:10px 0 3px;color:var(--dim);font-size:13px}
input[type=text],input[type=number],input[type=password],input[type=email],select,textarea{width:100%;background:var(--sf2);border:1px solid var(--bd);border-radius:10px;padding:8px 10px}
textarea{min-height:80px;resize:vertical}input[dir=ltr]{direction:ltr;text-align:left}
.chk{display:flex;gap:8px;align-items:center;margin:8px 0}.chk input{width:18px;height:18px}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chips label{margin:0;background:var(--sf2);border:1px solid var(--bd);border-radius:20px;padding:3px 10px;display:flex;gap:5px;align-items:center;color:var(--tx)}
.modal{position:fixed;inset:0;background:#000a;z-index:20;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:20px 10px}
.modal>div{background:var(--sf);border:1px solid var(--bd);border-radius:16px;padding:16px;width:100%;max-width:640px}
.toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:var(--sf2);border:1px solid var(--bd);padding:10px 18px;border-radius:12px;z-index:50}
.toast.er{border-color:var(--er)}.dim{color:var(--dim)}.warn{background:#3b2a12;border:1px solid #805a1c;border-radius:12px;padding:10px;margin-bottom:12px}
.imgp{display:flex;gap:10px;align-items:center}.imgp img{width:64px;height:64px;object-fit:cover;border-radius:10px;background:var(--sf2)}
</style></head><body>
<div id="app"></div>
<script>
(function(){
'use strict';
var TOKEN=null;try{TOKEN=localStorage.getItem('sedhok_admin')}catch(e){}
var S={settings:null,tab:'dash',cache:{}};
var app=document.getElementById('app');

function h(tag,attrs){
  var el=document.createElement(tag);attrs=attrs||{};
  Object.keys(attrs).forEach(function(k){
    var v=attrs[k];if(v===undefined||v===null||v===false)return;
    if(k==='on'){Object.keys(v).forEach(function(ev){el.addEventListener(ev,v[ev])});}
    else if(k==='cls')el.className=v;
    else if(k==='value')el.value=v;
    else if(k==='checked')el.checked=!!v;
    else el.setAttribute(k,v===true?'':v);
  });
  for(var i=2;i<arguments.length;i++)add(el,arguments[i]);
  return el;
}
function add(el,c){
  if(c===null||c===undefined||c===false)return;
  if(Array.isArray(c))c.forEach(function(x){add(el,x)});
  else if(c.nodeType)el.appendChild(c);
  else el.appendChild(document.createTextNode(String(c)));
}
function toast(m,er){var t=h('div',{cls:'toast'+(er?' er':'')},m);document.body.appendChild(t);setTimeout(function(){t.remove()},er?4500:2200)}

function api(method,path,body,raw){
  var opt={method:method,headers:{}};
  if(TOKEN)opt.headers.Authorization='Bearer '+TOKEN;
  if(body instanceof FormData)opt.body=body;
  else if(body!==undefined){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}
  return fetch(path,opt).then(function(r){
    return r.text().then(function(t){
      var j=null;try{j=t?JSON.parse(t):null}catch(e){}
      if(r.status===401&&TOKEN&&path.indexOf('/admin/login')<0){TOKEN=null;try{localStorage.removeItem('sedhok_admin')}catch(e){}render();throw new Error('انتهت الجلسة')}
      if(!r.ok)throw new Error((j&&(j.message||j.error))||('خطأ '+r.status));
      return j;
    });
  });
}
function guard(p,okmsg){return p.then(function(r){if(okmsg)toast(okmsg);return r}).catch(function(e){toast(e.message,true);throw e})}

function modal(title,body){
  var m=h('div',{cls:'modal'},h('div',{},h('div',{cls:'row'},h('h2',{cls:'sp'},title),h('button',{cls:'btn sm',on:{click:function(){m.remove()}}},'إغلاق')),body));
  m.close=function(){m.remove()};document.body.appendChild(m);return m;
}
function confirmAct(msg,fn){if(window.confirm(msg))fn()}

/* نموذج عام: fields = [{k,label,type,opts,ph,dir}] */
function form(fields,vals,submitLabel,onSubmit,extra){
  vals=vals||{};var inputs={};var root=h('div');
  fields.forEach(function(f){
    var v=vals[f.k],el,wrap;
    if(f.type==='check'){
      el=h('input',{type:'checkbox',checked:v});wrap=h('div',{cls:'chk'},el,h('span',{},f.label));
      inputs[f.k]={get:function(){return el.checked}};
    }else if(f.type==='textarea'){
      el=h('textarea',{value:Array.isArray(v)?v.join('\n'):(v==null?'':v),placeholder:f.ph||''});
      wrap=h('div',{},h('label',{},f.label),el);inputs[f.k]={get:function(){return el.value}};
    }else if(f.type==='select'){
      el=h('select',{});(f.opts||[]).forEach(function(o){var val=Array.isArray(o)?o[0]:o,lb=Array.isArray(o)?o[1]:o;var op=h('option',{value:val},lb);if(String(val)===String(v==null?'':v))op.selected=true;el.appendChild(op)});
      wrap=h('div',{},h('label',{},f.label),el);inputs[f.k]={get:function(){return el.value}};
    }else if(f.type==='multi'){
      var set={};(v||[]).forEach(function(x){set[x]=1});
      var boxes=[];var chips=h('div',{cls:'chips'});
      var all=(f.opts||[]).slice();(v||[]).forEach(function(x){if(all.indexOf(x)<0)all.push(x)});
      all.forEach(function(o){var cb=h('input',{type:'checkbox',checked:set[o]});boxes.push([o,cb]);chips.appendChild(h('label',{},cb,o))});
      wrap=h('div',{},h('label',{},f.label),chips);
      inputs[f.k]={get:function(){return boxes.filter(function(b){return b[1].checked}).map(function(b){return b[0]})}};
    }else if(f.type==='image'){
      var cur=v||'';var pv=h('img',{src:cur||'data:,'});var inp=h('input',{type:'file',accept:'image/*'});
      var clr=h('button',{type:'button',cls:'btn sm',on:{click:function(){cur='';pv.removeAttribute('src')}}},'إزالة');
      inp.addEventListener('change',function(){
        if(!inp.files[0])return;var fd=new FormData();fd.append('file',inp.files[0]);
        guard(api('POST','/admin/upload',fd),'تم رفع الصورة').then(function(r){cur=r.path;pv.src=r.url});
      });
      wrap=h('div',{},h('label',{},f.label),h('div',{cls:'imgp'},pv,inp,clr));inputs[f.k]={get:function(){return cur}};
    }else{
      el=h('input',{type:f.type||'text',value:v==null?'':v,placeholder:f.ph||'',dir:f.dir});
      wrap=h('div',{},h('label',{},f.label),el);
      inputs[f.k]={get:function(){return f.type==='number'?(el.value===''?'':Number(el.value)):el.value}};
    }
    root.appendChild(wrap);
  });
  var btn=h('button',{cls:'btn pri',on:{click:function(){
    var out={};Object.keys(inputs).forEach(function(k){out[k]=inputs[k].get()});
    btn.disabled=true;Promise.resolve(onSubmit(out)).catch(function(){}).then(function(){btn.disabled=false});
  }}},submitLabel||'حفظ');
  root.appendChild(h('div',{cls:'row',style:'margin-top:14px'},btn,extra||null));
  return root;
}
function table(head,rows){
  return h('table',{},h('tr',{},head.map(function(x){return h('th',{},x)})),rows.map(function(r){return h('tr',{},r.map(function(c){return h('td',{},c)}))}));
}
function act(label,fn,cls){return h('button',{cls:'btn sm '+(cls||''),on:{click:fn}},label)}
function loadSettings(){return api('GET','/admin/settings').then(function(s){S.settings=s;return s})}
function lines(t){return String(t||'').split(/\n|,|،/).map(function(x){return x.trim()}).filter(Boolean)}

/* ───────── الدخول والإطار ───────── */
var TABS=[['dash','لوحة التحكم'],['series','الأعمال'],['home','الرئيسية'],['news','الأخبار'],['posts','المنشورات'],['comments','التعليقات'],['reports','البلاغات'],['users','الأعضاء'],['notif','الإشعارات'],['groups','المجموعات'],['settings','الإعدادات']];
function render(){
  app.textContent='';
  if(!TOKEN){
    var u=h('input',{type:'text',dir:'ltr',placeholder:'اسم الأدمن'}),p=h('input',{type:'password',dir:'ltr',placeholder:'كلمة المرور'});
    var go=function(){guard(api('POST','/admin/login',{username:u.value,password:p.value})).then(function(r){TOKEN=r.token;try{localStorage.setItem('sedhok_admin',TOKEN)}catch(e){}S.warn=r.default_password;render()})};
    p.addEventListener('keydown',function(e){if(e.key==='Enter')go()});
    app.appendChild(h('main',{style:'max-width:380px;margin-top:12vh'},h('div',{cls:'card'},h('h2',{},'لوحة Sedhok — دخول الأدمن'),h('label',{},'اسم الأدمن'),u,h('label',{},'كلمة المرور'),p,h('div',{style:'margin-top:14px'},h('button',{cls:'btn pri',on:{click:go}},'دخول')))));
    return;
  }
  var nav=h('nav',{},TABS.map(function(t){return h('button',{cls:S.tab===t[0]?'on':'',on:{click:function(){S.tab=t[0];render()}}},t[1])}));
  var out=h('button',{cls:'btn sm',on:{click:function(){TOKEN=null;try{localStorage.removeItem('sedhok_admin')}catch(e){}render()}}},'خروج');
  var main=h('main',{});
  app.appendChild(h('header',{},h('b',{},'Sedhok'),nav,out));app.appendChild(main);
  loadSettings().then(function(){VIEWS[S.tab](main)}).catch(function(e){main.appendChild(h('div',{cls:'card'},e.message))});
}
function reload(){render()}

var VIEWS={
/* ───────── لوحة التحكم ───────── */
dash:function(m){
  api('GET','/admin/stats').then(function(s){
    var names={series:'عمل',episodes:'حلقة',users:'عضو',posts:'منشور',comments:'تعليق',news:'خبر',groups:'مجموعة',broadcasts:'إشعار',banned:'محظور',uploads:'صورة',reports_pending:'بلاغ معلّق'};
    if(s.default_password)m.appendChild(h('div',{cls:'warn'},'⚠ ما زالت كلمة مرور الأدمن الافتراضية (admin123). غيّرها الآن من «الإعدادات».'));
    m.appendChild(h('div',{cls:'card'},h('h2',{},'لوحة التحكم'),h('div',{cls:'grid'},Object.keys(names).map(function(k){return h('div',{cls:'stat'},h('b',{},s[k]),names[k])}))));
    m.appendChild(h('div',{cls:'card dim'},'رابط التطبيق (API_BASE_URL): ',h('b',{dir:'ltr'},location.origin)));
  });
},
/* ───────── الأعمال والحلقات ───────── */
series:function(m,q){
  var box=h('input',{type:'text',placeholder:'بحث بين الأعمال',value:q||''});
  var list=h('div');
  var head=h('div',{cls:'card'},h('div',{cls:'row'},h('h2',{cls:'sp'},'الأعمال'),h('button',{cls:'btn pri',on:{click:function(){seriesForm(null)}}},'+ إضافة عمل')),box);
  m.appendChild(head);m.appendChild(list);
  function load(){
    api('GET','/admin/series?q='+encodeURIComponent(box.value)).then(function(rows){
      list.textContent='';
      list.appendChild(h('div',{cls:'card'},table(['','العنوان','النوع','حلقات','حالة',''],rows.map(function(s){
        return [h('img',{cls:'th',src:s.cover||'data:,'}),h('b',{},s.title),s.type,String(s.episodes)+' / '+s.seasons+' م',
          [s.hidden?h('span',{cls:'tag er'},'مخفي'):null,s.featured?h('span',{cls:'tag ok'},'هيرو'):null,s.is_new?h('span',{cls:'tag'},'جديد'):null],
          h('div',{cls:'row'},act('الحلقات',function(){episodesView(s)}),act('تعديل',function(){seriesForm(s)}),
            act(s.hidden?'إظهار':'إخفاء',function(){guard(api('POST','/admin/series/'+s.id+'/hide',{hidden:!s.hidden})).then(load)}),
            act(s.featured?'إلغاء التمييز':'تمييز',function(){guard(api('POST','/admin/series/'+s.id+'/feature',{featured:!s.featured})).then(load)}),
            act('حذف',function(){confirmAct('حذف «'+s.title+'» وكل حلقاته وتعليقاته؟',function(){guard(api('DELETE','/admin/series/'+s.id),'تم الحذف').then(load)})},'danger'))];
      }))));
      if(!rows.length)list.appendChild(h('div',{cls:'card dim'},'لا توجد أعمال.'));
    });
  }
  box.addEventListener('input',function(){clearTimeout(box._t);box._t=setTimeout(load,300)});
  load();
  S.reloadSeries=load;
}
};

function seriesForm(s){
  var st=S.settings;s=s||{};
  var fields=[{k:'cover',label:'غلاف العمل',type:'image'},{k:'title',label:'عنوان العمل'},
    {k:'type',label:'النوع',type:'select',opts:st.types},{k:'status',label:'الحالة',type:'select',opts:st.statuses},
    {k:'country',label:'البلد'},{k:'year',label:'سنة العرض',type:'number'},{k:'rating',label:'التقييم (0-10)',type:'number'},{k:'views',label:'عدد المشاهدات',type:'number'},
    {k:'synopsis',label:'القصة',type:'textarea'},{k:'cast',label:'طاقم التمثيل (افصل بفاصلة)',type:'textarea'},
    {k:'genres',label:'التصنيفات',type:'multi',opts:st.genres},{k:'qualities',label:'الجودات المتاحة',type:'multi',opts:st.qualities},
    {k:'is_new',label:'عمل جديد',type:'check'},{k:'notify',label:'إرسال إشعارات عن هذا المسلسل',type:'check'},{k:'featured',label:'مميّز في الهيرو',type:'check'},{k:'hidden',label:'مخفي عن المستخدمين',type:'check'}];
  var vals=Object.assign({status:'مستمر',type:st.types[0],year:new Date().getFullYear(),is_new:false,notify:true},s);
  var mm=modal(s.id?'تعديل العمل':'إضافة عمل',form(fields,vals,'حفظ',function(v){
    v.cast=lines(v.cast);
    return guard(api(s.id?'PUT':'POST',s.id?'/admin/series/'+s.id:'/admin/series',v),'تم الحفظ').then(function(r){mm.close();if(!s.id)episodesView(r);else S.reloadSeries&&S.reloadSeries()});
  }));
}

function episodesView(s){
  var body=h('div');var mm=modal('حلقات: '+s.title,body);
  function load(){
    api('GET','/admin/series/'+s.id+'/episodes').then(function(eps){
      body.textContent='';
      body.appendChild(h('div',{cls:'row'},h('button',{cls:'btn pri',on:{click:function(){epForm(s,null,load)}}},'+ حلقة'),h('button',{cls:'btn',on:{click:function(){bulkForm(s,load)}}},'+ عدة حلقات دفعة'),h('span',{cls:'dim sp'},eps.length+' حلقة')));
      var seasons={};eps.forEach(function(e){(seasons[e.season]=seasons[e.season]||[]).push(e)});
      Object.keys(seasons).forEach(function(sn){
        body.appendChild(h('h3',{},'الموسم '+sn));
        body.appendChild(table(['#','العنوان','الجودات',''],seasons[sn].map(function(e){
          return [String(e.number),e.title+(e.is_new?' •جديد':''),e.sources.map(function(x){return x.quality}).join(' ')+(e.player_url?' ▶':''),
            h('div',{cls:'row'},act('تعديل',function(){epForm(s,e,load)}),act('حذف',function(){confirmAct('حذف الحلقة '+e.number+'؟',function(){guard(api('DELETE','/admin/series/'+s.id+'/episodes/'+e.key),'تم الحذف').then(load)})},'danger'))];
        })));
      });
      if(S.reloadSeries)S.reloadSeries();
    });
  }
  load();
}
var PLAYER_IDS=['mp4plus','anafast','streamzo','anaplayer','vidmoly','arabhd','estream','okhd','film77','cimanow','vdesk','vidspeed','vidoba','cdnplus','ok.ru','youdbox','filemoon','mixdrop','fembed','voe','streamwish','vidshare','vidbm','extreamnow','ryderjet','hgcloud','ghbrisk'];
var PLAYER_LABELS={mp4plus:'MP4Plus',anafast:'AnaFast',streamzo:'Streamzo',anaplayer:'AnaPlayer',vidmoly:'VidMoly',arabhd:'Arab HD',estream:'estream',okhd:'OKHD',film77:'Film77',cimanow:'Cima Now',vdesk:'VDesk',vidspeed:'VidSpeed',vidoba:'Vidoba',cdnplus:'CDNPlus','ok.ru':'OK.ru',youdbox:'Youdbox',filemoon:'FileMoon',mixdrop:'MixDrop',fembed:'Fembed',voe:'VOE',streamwish:'StreamWish',vidshare:'VidShare',vidbm:'VidBM',extreamnow:'ExtreamNow',ryderjet:'Ryderjet',hgcloud:'HGCloud',ghbrisk:'Ghbrisk'};
function epForm(s,e,done){
  var QS=['144p','320p','720p','1080p'];
  var fields=[{k:'thumb',label:'صورة الحلقة (اختياري)',type:'image'},{k:'season',label:'الموسم',type:'number'},{k:'number',label:'رقم الحلقة',type:'number'},
    {k:'title',label:'عنوان الحلقة'},{k:'description',label:'وصف الحلقة',type:'textarea'},{k:'duration',label:'المدة (دقائق)',type:'number'},{k:'date',label:'تاريخ العرض'},
    {k:'is_new',label:'حلقة جديدة',type:'check'},{k:'intro_start',label:'بداية المقدمة (ثانية)',type:'number'},{k:'intro_end',label:'نهاية المقدمة (ثانية)',type:'number'},{k:'player_url',label:'رابط المشغّل الخاص',dir:'ltr',ph:'https://...'},{k:'doodstream_url',label:'رابط DoodStream (السيرفر الثاني)',dir:'ltr',ph:'https://...'}];
  PLAYER_IDS.forEach(function(id){fields.push({k:'pu_'+id,label:PLAYER_LABELS[id]+' ('+id+')',dir:'ltr',ph:'https://...'})});
  PLAYER_IDS.forEach(function(id){fields.push({k:'dlp_'+id,label:'تحميل '+PLAYER_LABELS[id]+' ('+id+')',dir:'ltr',ph:'https://...'})});
  QS.forEach(function(q){fields.push({k:'dl_'+q,label:'رابط تنزيل '+q,dir:'ltr',ph:'https://...'})});
  for(var i=0;i<3;i++){fields.push({k:'sl'+i,label:'ترجمة '+(i+1)+' — رمز اللغة (ar/en/tr…)',dir:'ltr'},{k:'su'+i,label:'رابط ملف الترجمة (.srt/.vtt)',dir:'ltr'},{k:'sn'+i,label:'اسم العرض (اختياري)'})}
  var vals=Object.assign({season:1,number:1,is_new:true},e||{});
  if(e){e.sources.forEach(function(x){vals['dl_'+x.quality]=x.url});e.subtitles.forEach(function(t,i){if(i<3){vals['sl'+i]=t.lang;vals['su'+i]=t.url;vals['sn'+i]=t.label}});if(e.player_urls)Object.keys(e.player_urls).forEach(function(id){vals['pu_'+id]=e.player_urls[id]});if(e.download_urls)Object.keys(e.download_urls).forEach(function(id){vals['dlp_'+id]=e.download_urls[id]})}
  else vals.number=1;
  var mm=modal(e?'تعديل الحلقة':'حلقة جديدة',form(fields,vals,'حفظ الحلقة',function(v){
    var o={thumb:v.thumb,season:v.season,number:v.number,title:v.title,description:v.description,duration:v.duration,date:v.date,is_new:v.is_new,intro_start:v.intro_start,intro_end:v.intro_end,player_url:v.player_url,doodstream_url:v.doodstream_url,player_urls:{},download_urls:{},sources:[],subtitles:[]};
    QS.forEach(function(q){if(v['dl_'+q])o.sources.push({quality:q,url:v['dl_'+q]})});
    PLAYER_IDS.forEach(function(id){if(v['pu_'+id])o.player_urls[id]=v['pu_'+id]});
    PLAYER_IDS.forEach(function(id){if(v['dlp_'+id])o.download_urls[id]=v['dlp_'+id]});
    for(var i=0;i<3;i++)if(v['su'+i])o.subtitles.push({lang:v['sl'+i]||'ar',url:v['su'+i],label:v['sn'+i]});
    var key=e?e.key:null;
    return guard(api(e?'PUT':'POST','/admin/series/'+s.id+'/episodes'+(e?'/'+key:''),o),'تم حفظ الحلقة').then(function(){mm.close();done()});
  }));
}
function bulkForm(s,done){
  var fields=[{k:'season',label:'الموسم',type:'number'},{k:'from',label:'من',type:'number'},{k:'to',label:'إلى',type:'number'},
    {k:'title',label:'عنوان الحلقة ({n} = الرقم)'},{k:'player_pattern',label:'نمط رابط المشغّل الخاص',dir:'ltr',ph:'https://player.com/ep{n}'},
    {k:'p144',label:'نمط رابط 144p',dir:'ltr'},{k:'p320',label:'نمط رابط 320p',dir:'ltr'},{k:'p720',label:'نمط رابط 720p',dir:'ltr'},{k:'p1080',label:'نمط رابط 1080p',dir:'ltr'},{k:'duration',label:'المدة (د)',type:'number'}];
  PLAYER_IDS.forEach(function(id){fields.push({k:'pp_'+id,label:'نمط رابط '+PLAYER_LABELS[id]+' ('+id+')',dir:'ltr',ph:'https://.../{n}'})});
  PLAYER_IDS.forEach(function(id){fields.push({k:'dp_'+id,label:'نمط رابط تحميل '+PLAYER_LABELS[id]+' ('+id+')',dir:'ltr',ph:'https://.../{n}'})});
  var mm=modal('إضافة عدة حلقات',form(fields,{season:1,from:1,to:10,title:'الحلقة {n}'},'إضافة',function(v){
    var dl={};['144','320','720','1080'].forEach(function(q){if(v['p'+q])dl[q+'p']=v['p'+q]});
    var pp={};PLAYER_IDS.forEach(function(id){if(v['pp_'+id])pp[id]=v['pp_'+id]});
    var dp={};PLAYER_IDS.forEach(function(id){if(v['dp_'+id])dp[id]=v['dp_'+id]});
    return guard(api('POST','/admin/series/'+s.id+'/episodes/bulk',{season:v.season,from:v.from,to:v.to,title:v.title,player_pattern:v.player_pattern,player_patterns:pp,download_patterns:dp,dl_patterns:dl,duration:v.duration})).then(function(r){toast('تمت إضافة '+r.added+' حلقة');mm.close();done()});
  }));
}

/* ───────── بقية الأقسام ───────── */
VIEWS.home=function(m){
  api('GET','/admin/home').then(function(hm){
    var ann=form([{k:'on',label:'إظهار الإعلان',type:'check'},{k:'text',label:'نص الإعلان',type:'textarea'}],hm.announcement,'حفظ الإعلان',function(v){return guard(api('PUT','/admin/home',{announcement:v}),'تم الحفظ')});
    var secv={};Object.keys(hm.sections).forEach(function(k){secv[k]=hm.sections[k].on});
    var secf=form(Object.keys(hm.sections).map(function(k){return {k:k,label:hm.sections[k].label,type:'check'}}),secv,'حفظ الأقسام',function(v){return guard(api('PUT','/admin/home',{sections:v}),'تم الحفظ')});
    m.appendChild(h('div',{cls:'card'},h('h2',{},'الإعلان أعلى الرئيسية'),ann));
    m.appendChild(h('div',{cls:'card'},h('h2',{},'أقسام الرئيسية'),secf));
    var fl=h('div');
    function drawF(list){
      fl.textContent='';
      fl.appendChild(table(['#','العمل',''],list.map(function(s,i){return [String(i+1),s.title,h('div',{cls:'row'},
        act('▲',function(){guard(api('POST','/admin/home/featured/'+s.id,{delta:-1})).then(function(r){drawF(r.featured)})}),
        act('▼',function(){guard(api('POST','/admin/home/featured/'+s.id,{delta:1})).then(function(r){drawF(r.featured)})}),
        act('إزالة',function(){guard(api('DELETE','/admin/home/featured/'+s.id)).then(function(r){drawF(r.featured)})},'danger'))]})));
      if(!list.length)fl.appendChild(h('p',{cls:'dim'},'لا أعمال مميّزة — تظهر أول 5 أعمال تلقائياً.'));
    }
    drawF(hm.featured);
    var sel=h('select',{});api('GET','/admin/series').then(function(all){all.forEach(function(s){sel.appendChild(h('option',{value:s.id},s.title))})});
    m.appendChild(h('div',{cls:'card'},h('h2',{},'أعمال الهيرو'),fl,h('div',{cls:'row',style:'margin-top:10px'},sel,h('button',{cls:'btn pri',on:{click:function(){if(sel.value)guard(api('POST','/admin/home/featured/'+sel.value,{})).then(function(r){drawF(r.featured)})}}},'+ إضافة'))));
  });
};
VIEWS.news=function(m){
  var list=h('div');m.appendChild(h('div',{cls:'card'},h('div',{cls:'row'},h('h2',{cls:'sp'},'الأخبار'),h('button',{cls:'btn pri',on:{click:function(){newsForm(null,load)}}},'+ خبر جديد'))));m.appendChild(list);
  function load(){api('GET','/admin/news').then(function(rows){list.textContent='';list.appendChild(h('div',{cls:'card'},table(['العنوان','التصنيف','التاريخ',''],rows.map(function(n){return [n.title,n.category,n.created_at,h('div',{cls:'row'},act('تعديل',function(){newsForm(n,load)}),act('حذف',function(){confirmAct('حذف الخبر؟',function(){guard(api('DELETE','/admin/news/'+n.id),'تم الحذف').then(load)})},'danger'))]}))))})}
  load();
};
function newsForm(n,done){
  var mm=modal(n?'تعديل الخبر':'خبر جديد',form([{k:'image',label:'صورة الخبر (اختياري)',type:'image'},{k:'title',label:'العنوان'},{k:'category',label:'التصنيف',ph:'أخبار'},{k:'body',label:'نص الخبر',type:'textarea'}],n||{category:'أخبار'},'نشر',function(v){
    return guard(api(n?'PUT':'POST',n?'/admin/news/'+n.id:'/admin/news',v),'تم الحفظ').then(function(){mm.close();done()});
  }));
}
VIEWS.posts=function(m){
  var list=h('div');m.appendChild(h('div',{cls:'card'},h('div',{cls:'row'},h('h2',{cls:'sp'},'المنشورات'),h('button',{cls:'btn pri',on:{click:function(){postForm(load)}}},'+ منشور رسمي'))));m.appendChild(list);
  function load(){api('GET','/admin/posts').then(function(rows){list.textContent='';list.appendChild(h('div',{cls:'card'},table(['الكاتب','المنشور','تفاعل',''],rows.map(function(p){
    var likes=0;Object.keys(p.reactions).forEach(function(k){likes+=p.reactions[k]});
    return [[p.author,p.author_banned?h('span',{cls:'tag er'},'محظور'):null],(p.tag?'['+p.tag+'] ':'')+p.body.slice(0,120)+(p.images.length?' 🖼'+p.images.length:'')+(p.poll?' 📊':''),likes+' ❤ '+p.comments+' 💬',
      h('div',{cls:'row'},act('تعديل',function(){var mm=modal('تعديل المنشور',form([{k:'body',label:'النص',type:'textarea'},{k:'tag',label:'وسم'}],p,'حفظ',function(v){return guard(api('PUT','/admin/posts/'+p.id,v),'تم الحفظ').then(function(){mm.close();load()})}))}),
        act('حذف',function(){confirmAct('حذف المنشور؟',function(){guard(api('DELETE','/admin/posts/'+p.id),'تم الحذف').then(load)})},'danger'))];
  }))));if(!rows.length)list.appendChild(h('div',{cls:'card dim'},'لا منشورات.'))})}
  load();
};
function postForm(done){
  var mm=modal('منشور رسمي',form([{k:'body',label:'نص المنشور',type:'textarea'},{k:'tag',label:'وسم (اختياري)'},{k:'pq',label:'سؤال الاستفتاء (اختياري)'},{k:'po',label:'خيارات الاستفتاء (سطر لكل خيار، 2–5)',type:'textarea'},{k:'img',label:'صورة (اختياري)',type:'image'}],{},'نشر',function(v){
    var o={body:v.body,tag:v.tag,images:v.img?[v.img]:[]};
    if(v.pq)o.poll={question:v.pq,options:lines(v.po)};
    return guard(api('POST','/admin/posts',o),'تم النشر').then(function(){mm.close();done()});
  }));
}
VIEWS.comments=function(m){
  var sel=h('select',{});sel.appendChild(h('option',{value:''},'كل الأعمال'));
  var epbox=h('input',{type:'number',placeholder:'رقم مفتاح الحلقة (موسم×10000+رقم) — اختياري'});
  var list=h('div');
  api('GET','/admin/series').then(function(all){all.forEach(function(s){sel.appendChild(h('option',{value:s.id},s.title))})});
  m.appendChild(h('div',{cls:'card'},h('h2',{},'إدارة التعليقات'),h('div',{cls:'row'},sel,epbox,h('button',{cls:'btn pri',on:{click:load}},'عرض'))));m.appendChild(list);
  function load(){api('GET','/admin/comments?series_id='+encodeURIComponent(sel.value)+(epbox.value?'&episode='+epbox.value:'')).then(function(rows){
    list.textContent='';list.appendChild(h('div',{cls:'card'},table(['الكاتب','التعليق','الهدف',''],rows.map(function(c){return [c.author,c.text.slice(0,160),[c.target,h('div',{cls:'dim'},c.created_at+' • '+c.likes+' ❤')],act('حذف',function(){confirmAct('حذف التعليق وردوده؟',function(){guard(api('DELETE','/admin/comments/'+c.id),'تم الحذف').then(load)})},'danger')]}))));
    if(!rows.length)list.appendChild(h('div',{cls:'card dim'},'لا تعليقات.'))})}
  load();
};
var R_STATUS=[['pending','معلّقة'],['resolved','تمت معالجتها'],['dismissed','متجاهَلة']];
var R_ACTIONS={none:'بدون إجراء',delete_post:'حُذف المنشور',ban_user:'حُظر الحساب',mute_user:'كُتم الحساب'};
function reportPreviewNode(r){
  var v=r.preview;
  return h('div',{},h('b',{},(r.type==='post'?'منشور لـ ':'حساب ')+v.author_name),
    v.author_banned?h('span',{cls:'tag er'},'محظور'):null,v.author_muted?h('span',{cls:'tag'},'مكتوم'):null,
    v.exists?null:h('span',{cls:'tag er'},r.type==='post'?'المنشور محذوف':'الحساب غير موجود'),
    h('div',{cls:'dim',style:'white-space:pre-wrap'},v.body||''),
    h('div',{cls:'row'},(v.images||[]).map(function(src){return h('img',{cls:'th',src:src})})));
}
function reportView(id,done){
  guard(api('GET','/admin/reports/'+encodeURIComponent(id))).then(function(r){
    var note=h('textarea',{placeholder:'ملاحظة (اختياري)'});
    var mm;
    function run(label,path,body,method){
      confirmAct(label+'؟',function(){
        if(body)body.note=note.value;
        guard(api(method||'POST','/admin/reports/'+encodeURIComponent(r.id)+path,body),'تم').then(function(){mm.close();done()});
      });
    }
    var btns=[];
    if(r.status==='pending'){
      var v=r.preview;
      if(r.type==='post'&&v.exists)btns.push(act('حذف المنشور',function(){run('حذف المنشور','/resolve',{action:'delete_post'})},'danger'));
      if(!v.author_system){
        btns.push(act('حظر الحساب',function(){run('حظر الحساب','/resolve',{action:'ban_user'})},'danger'));
        btns.push(act('كتم الحساب',function(){run('كتم الحساب','/resolve',{action:'mute_user'})},'danger'));
      }
      btns.push(act('تمت المعالجة بدون إجراء',function(){run('إغلاق البلاغ بدون إجراء','/resolve',{action:'none'})}));
      btns.push(act('تجاهل البلاغ',function(){run('تجاهل البلاغ','/dismiss',{})}));
    }
    btns.push(act('حذف سجل البلاغ',function(){run('حذف سجل البلاغ نهائياً','',null,'DELETE')},'danger'));
    mm=modal('تفاصيل البلاغ',h('div',{},
      h('p',{},h('b',{},r.reason_label)),h('p',{style:'white-space:pre-wrap'},r.details||'بلا تفاصيل'),
      h('p',{cls:'dim'},'المبلِّغ: '+r.reporter.name+(r.reporter.email?' · '+r.reporter.email:'')+' · '+new Date(r.created_at).toLocaleString('ar')),
      h('div',{cls:'card'},reportPreviewNode(r)),
      r.related.length?h('div',{},h('h3',{},'بلاغات أخرى على نفس الهدف ('+r.related.length+')'),r.related.map(function(x){return h('div',{cls:'dim'},x.reporter_name+': '+x.reason_label+(x.details?' — '+x.details:''))})):null,
      r.status!=='pending'?h('p',{},'الإجراء: '+(r.status==='dismissed'?'تجاهل':R_ACTIONS[r.action]||r.action)+(r.handled_note?' — '+r.handled_note:'')):h('div',{},h('label',{},'ملاحظة'),note),
      h('div',{cls:'row',style:'margin-top:12px'},btns)));
  });
}
VIEWS.reports=function(m){
  var st=h('select',{},R_STATUS.map(function(o){return h('option',{value:o[0]},o[1])}));
  var ty=h('select',{},[['','الكل'],['post','منشورات'],['user','حسابات']].map(function(o){return h('option',{value:o[0]},o[1])}));
  var list=h('div');
  m.appendChild(h('div',{cls:'card'},h('h2',{},'البلاغات'),st,ty));m.appendChild(list);
  function load(){
    api('GET','/admin/reports?limit=500&status='+st.value+'&type='+ty.value).then(function(rows){
      list.textContent='';
      if(!rows.length){list.appendChild(h('div',{cls:'card dim'},'لا بلاغات.'));return}
      rows.forEach(function(r){
        list.appendChild(h('div',{cls:'card'},
          h('div',{cls:'row'},h('span',{cls:'tag'},r.type==='post'?'منشور':'حساب'),h('b',{cls:'sp'},r.reason_label),r.count_on_target?h('span',{cls:'tag er'},'+'+r.count_on_target+' بلاغات أخرى على نفس الهدف'):null),
          r.details?h('p',{style:'white-space:pre-wrap'},r.details):null,
          h('p',{cls:'dim'},'المبلِّغ: '+r.reporter_name+' · '+new Date(r.created_at).toLocaleString('ar')),
          reportPreviewNode(r),
          h('div',{style:'margin-top:8px'},act('فتح ومعالجة',function(){reportView(r.id,load)}))));
      });
    }).catch(function(e){toast(e.message,true)});
  }
  st.addEventListener('change',load);ty.addEventListener('change',load);
  load();
};
var BADGE_OPTS=[['none','بدون توثيق'],['purple','فريق Sedhok (بنفسجي)'],['blue','حساب موثّق (أزرق)'],['yellow','مترجم معتمد (أصفر)']];
VIEWS.users=function(m){
  var list=h('div');m.appendChild(h('div',{cls:'card'},h('div',{cls:'row'},h('h2',{cls:'sp'},'الأعضاء'),h('button',{cls:'btn pri',on:{click:function(){userForm(null,load)}}},'+ إضافة عضو')),h('p',{cls:'dim'},'التوثيق يظهر بجانب الاسم في المنشورات والملف الشخصي. العضو المحظور تختفي منشوراته ولا يستطيع الكتابة.')));m.appendChild(list);
  function load(){api('GET','/admin/users').then(function(rows){list.textContent='';list.appendChild(h('div',{cls:'card'},table(['الاسم','البريد','الحالة',''],rows.map(function(u){
    var bl=BADGE_OPTS.filter(function(b){return b[0]===u.badge})[0][1];
    return [u.name,h('span',{dir:'ltr'},u.email||'—'),[u.badge!=='none'?h('span',{cls:'tag ok'},bl):null,u.banned?h('span',{cls:'tag er'},'محظور'):null,u.system?h('span',{cls:'tag'},'نظام'):null],
      h('div',{cls:'row'},act('تعديل',function(){userForm(u,load)}),u.email?act('رمز استعادة',function(){guard(api('POST','/admin/users/'+u.id+'/reset-token',{})).then(function(r){modal('رمز استعادة كلمة المرور',h('div',{},h('p',{},'أعطِ هذا الرمز للعضو (صالح 60 دقيقة):'),h('input',{type:'text',dir:'ltr',value:r.token,readonly:true})))})}):null,
        u.system?null:act('حذف',function(){confirmAct('حذف العضو وكل منشوراته وتعليقاته؟',function(){guard(api('DELETE','/admin/users/'+u.id),'تم الحذف').then(load)})},'danger'))];
  }))))})}
  load();
};
function userForm(u,done){
  var mm=modal(u?'تعديل العضو':'إضافة عضو',form([{k:'name',label:'الاسم'},{k:'email',label:'البريد (اختياري)',dir:'ltr'},{k:'password',label:u?'كلمة مرور جديدة (اتركها فارغة لعدم التغيير)':'كلمة المرور (اختياري، 8+)',type:'password',dir:'ltr'},{k:'bio',label:'نبذة',type:'textarea'},{k:'badge',label:'التوثيق',type:'select',opts:BADGE_OPTS},{k:'banned',label:'حظر العضو (تختفي منشوراته)',type:'check'}],u||{badge:'none'},'حفظ',function(v){
    if(!v.password)delete v.password;
    return guard(api(u?'PUT':'POST',u?'/admin/users/'+u.id:'/admin/users',v),'تم حفظ العضو').then(function(){mm.close();done()});
  }));
}
VIEWS.notif=function(m){
  var list=h('div');
  var sel=h('select',{});sel.appendChild(h('option',{value:''},'بدون ربط'));api('GET','/admin/series').then(function(all){all.forEach(function(s){sel.appendChild(h('option',{value:s.id},s.title))})});
  var t=h('input',{type:'text',placeholder:'عنوان الإشعار'}),b=h('textarea',{placeholder:'نص الإشعار'}),hu=h('input',{type:'checkbox'});
  var ps=h('div',{cls:'dim',style:'margin-top:10px'},'الإشعارات الفورية (Push): …');
  var card=h('div',{cls:'card'},h('h2',{},'إرسال إشعار لكل المستخدمين'),h('label',{},'العنوان'),t,h('label',{},'النص'),b,h('label',{},'يفتح عملاً عند الضغط (اختياري)'),sel,h('div',{cls:'chk',style:'margin-top:12px'},hu,h('span',{},'إظهاره فوق الهاتف (إشعار منبثق)')),h('div',{style:'margin-top:12px'},h('button',{cls:'btn pri',on:{click:function(){guard(api('POST','/admin/notifications',{title:t.value,body:b.value,series_id:sel.value,heads_up:hu.checked}),'تم الإرسال').then(function(){t.value='';b.value='';hu.checked=false;load()})}}},'إرسال')),ps);
  m.appendChild(card);
  api('GET','/admin/push/status').then(function(r){ps.textContent='الإشعارات الفورية (Push): '+(r.configured?'مفعّلة ✅':'غير مهيأة — أضف FIREBASE_SERVICE_ACCOUNT في Vercel')}).catch(function(){ps.textContent='الإشعارات الفورية (Push): تعذّر الفحص'});
  m.appendChild(list);
  function load(){api('GET','/admin/notifications').then(function(rows){list.textContent='';list.appendChild(h('div',{cls:'card'},h('h3',{},'المُرسَلة ('+rows.length+')'),table(['العنوان','النص','',''],rows.map(function(n){return [n.title,n.body,[n.heads_up?h('span',{cls:'tag ok'},'منبثق'):null,h('span',{},' '+n.created_at)],act('حذف',function(){guard(api('DELETE','/admin/notifications/'+n.id)).then(load)},'danger')]}))))})}
  load();
};
VIEWS.groups=function(m){
  api('GET','/admin/groups').then(function(rows){
    m.appendChild(h('div',{cls:'card'},h('h2',{},'المجموعات ('+rows.length+')'),table(['الاسم','المسؤول','النوع','أعضاء/طلبات/رسائل',''],rows.map(function(g){return [g.name,g.owner_name,(g.public?'عامة':'خاصة')+' • '+g.mode,g.members+' / '+g.requests+' / '+g.messages,act('حذف',function(){confirmAct('حذف المجموعة؟',function(){guard(api('DELETE','/admin/groups/'+g.id),'تم الحذف').then(reload)})},'danger')]}))));
  });
};
VIEWS.settings=function(m){
  var st=S.settings;
  m.appendChild(h('div',{cls:'card'},h('h2',{},'القوائم'),form([{k:'types',label:'الأنواع (سطر لكل عنصر)',type:'textarea'},{k:'genres',label:'التصنيفات',type:'textarea'},{k:'countries',label:'البلدان',type:'textarea'},{k:'adblock',label:'تفعيل مانع الإعلانات',type:'check'}],st,'حفظ',function(v){
    return guard(api('PUT','/admin/settings',{types:lines(v.types),genres:lines(v.genres),countries:lines(v.countries),adblock:v.adblock}),'تم الحفظ');
  })));
  m.appendChild(h('div',{cls:'card'},h('h2',{},'سيرفرات التطبيق (vercel ...)'),form([{k:'servers',label:'سطر لكل سيرفر بالشكل: الاسم | الرابط  — ضع # في أول السطر لإيقافه. الأول في القائمة أولاً بعد السيرفر الأساسي.',type:'textarea',dir:'ltr'}],{servers:(st.servers||[]).map(function(x){return (x.on===false?'# ':'')+(x.label?x.label+' | ':'')+x.url}).join('\n')},'حفظ',function(v){
    var list=String(v.servers||'').split('\n').map(function(x){return x.trim()}).filter(Boolean).map(function(x){
      var on=x.charAt(0)!=='#';if(!on)x=x.replace(/^#+\s*/,'');
      var i=x.lastIndexOf('|');return i<0?{url:x.trim(),label:'',on:on}:{label:x.slice(0,i).trim(),url:x.slice(i+1).trim(),on:on};
    });
    return guard(api('PUT','/admin/settings',{servers:list}),'تم حفظ السيرفرات').then(function(r){st.servers=r.servers});
  })));
  m.appendChild(h('div',{cls:'card'},h('h2',{},'روابط التواصل (تواصل معنا)'),form([{k:'facebook',label:'رابط فيسبوك (اتركه فارغاً لإخفائه)',dir:'ltr'},{k:'telegram',label:'رابط تليجرام',dir:'ltr'}],st.social||{},'حفظ',function(v){
    return guard(api('PUT','/admin/settings',{social:{facebook:String(v.facebook||'').trim(),telegram:String(v.telegram||'').trim()}}),'تم حفظ روابط التواصل').then(function(r){st.social=r.social});
  })));
  m.appendChild(h('div',{cls:'card'},h('h2',{},'مشاركة التطبيق'),form([{k:'image',label:'رابط صورة المشاركة (اتركه فارغاً لإخفائها)',dir:'ltr'},{k:'link',label:'رابط تحميل التطبيق',dir:'ltr'},{k:'text',label:'نص المشاركة',type:'textarea'}],st.share||{},'حفظ',function(v){
    return guard(api('PUT','/admin/settings',{share:{image:String(v.image||'').trim(),link:String(v.link||'').trim(),text:String(v.text||'').trim()}}),'تم حفظ إعدادات المشاركة').then(function(r){st.share=r.share});
  })));
  m.appendChild(h('div',{cls:'card'},h('h2',{},'حساب الأدمن'),form([{k:'username',label:'اسم المستخدم',dir:'ltr'},{k:'password',label:'كلمة المرور الجديدة (6+)',type:'password',dir:'ltr'},{k:'confirm',label:'تأكيد كلمة المرور',type:'password',dir:'ltr'}],{username:st.username},'حفظ',function(v){
    return guard(api('POST','/admin/account',v),'تم تحديث حساب الأدمن').then(function(r){TOKEN=r.token;try{localStorage.setItem('sedhok_admin',TOKEN)}catch(e){}});
  })));
  var file=h('input',{type:'file',accept:'application/json'});
  m.appendChild(h('div',{cls:'card'},h('h2',{},'نسخ احتياطي وصيانة'),h('p',{cls:'dim'},'النسخة تشمل كل البيانات دون كلمات المرور؛ الصور تبقى في مجلد data/uploads على الخادم.'),
    h('div',{cls:'row'},
      h('button',{cls:'btn',on:{click:function(){api('GET','/admin/backup').then(function(j){var a=h('a',{href:URL.createObjectURL(new Blob([JSON.stringify(j,null,1)],{type:'application/json'})),download:'sedhok-backup-'+new Date().toISOString().slice(0,10)+'.json'});document.body.appendChild(a);a.click();a.remove()}).catch(function(e){toast(e.message,true)})}}},'تنزيل نسخة احتياطية'),
      h('button',{cls:'btn',on:{click:function(){guard(api('POST','/admin/cleanup-uploads',{})).then(function(r){toast('حُذفت '+r.deleted+' صورة غير مستعملة')})}}},'تنظيف الصور'),
      h('button',{cls:'btn danger',on:{click:function(){confirmAct('حذف كل الأعمال والحلقات والأخبار والمنشورات والإشعارات؟',function(){guard(api('POST','/admin/clear',{}),'تم الحذف')})}}},'حذف كل المحتوى'),
      h('button',{cls:'btn danger',on:{click:function(){confirmAct('استبدال المحتوى ببيانات تجريبية؟',function(){guard(api('POST','/admin/reset-demo',{}),'تمت إعادة البيانات التجريبية')})}}},'إعادة البيانات التجريبية'),
      h('button',{cls:'btn pri',on:{click:function(){guard(api('POST','/admin/undelete',{}),'تمت الاستعادة — أعد تحميل الصفحة لرؤية العدد الجديد')}}},'استعادة المحذوفات')),
      h('button',{cls:'btn pri',on:{click:function(){guard(api('POST','/admin/restore-from-neon',{}),'تمت الاستعادة من Neon — أعد تحميل الصفحة لرؤية العدد الجديد')}}},'استعادة من Neon')),
    h('label',{},'استعادة من ملف نسخة احتياطية'),file,
    h('div',{style:'margin-top:8px'},h('button',{cls:'btn',on:{click:function(){var f=file.files[0];if(!f)return toast('اختر ملفاً',true);var r=new FileReader();r.onload=function(){var j;try{j=JSON.parse(r.result)}catch(e){return toast('ملف غير صالح',true)}confirmAct('ستُستبدل البيانات الحالية. متابعة؟',function(){guard(api('POST','/admin/restore',j),'تمت الاستعادة')})};r.readAsText(f)}}},'استعادة'),h('button',{cls:'btn pri',on:{click:function(){var f=file.files[0];if(!f)return toast('اختر ملفاً',true);var r=new FileReader();r.onload=function(){var j;try{j=JSON.parse(r.result)}catch(e){return toast('ملف غير صالح',true)}guard(api('POST','/admin/seed-mongo',j)).then(function(r){if(r&&r.totals)toast('تم البذر: '+Object.keys(r.totals).map(function(k){return k+' '+r.totals[k]}).join('، '))})};r.readAsText(f)}}},'بذر Mongo'))));
};
render();
})();
</script></body></html>`;

// ════════════════════════════════════════════════════════════════════════
//  المعالج الرئيسي وتشغيل الخادم
// ════════════════════════════════════════════════════════════════════════
const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

// ───────── تحويل المهام الثقيلة للسيرفر الآخر مع تولّي مهامه عند تعطّله ─────────
let peerDownUntil = 0;
const markPeerDown = (why) => {
  if (peerDownUntil <= now()) console.warn('⚠ السيرفر الآخر متعطّل (' + why + '): سأتولى مهامه ' + PEER_COOLDOWN / 1000 + ' ثانية');
  peerDownUntil = now() + PEER_COOLDOWN;
};

function isHeavyRequest(req, p) {
  if ((req.headers['content-type'] || '').toLowerCase().startsWith('multipart/')) return true; // رفع ملفات
  if (p.includes('/episodes')) return true;
  return HEAVY_PREFIXES.some((x) => p === x || p.startsWith(x + '/'));
}

/** يعيد true إن أُرسل الردّ من السيرفر الآخر؛ false = عالج الطلب محلياً (لا تحويل أو السيرفر الآخر متعطّل) */
async function tryProxyToPeer(req, res, p) {
  if (!PEER_URL || SERVER_ROLE !== 'light') return false;            // التحويل من الخفيف فقط
  if (req.headers['x-sedhok-hop']) return false;                    // منع الحلقات بين السيرفرين
  if (peerDownUntil > now()) return false;                          // متعطّل: نتولى مهامه
  if (!isHeavyRequest(req, p)) return false;
  const idem = req.method === 'GET' || req.method === 'HEAD';
  let body;
  if (!idem) { req._buf = await readBody(req, MAX_UPLOAD * 6 + 1024 * 1024); body = req._buf.length ? req._buf : undefined; }
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (['host', 'connection', 'content-length', 'transfer-encoding', 'keep-alive', 'upgrade', 'expect'].includes(k)) continue;
    headers[k] = v;
  }
  headers['x-sedhok-hop'] = '1';
  headers['x-forwarded-for'] = clientIp(req);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), PEER_TIMEOUT);
  let r;
  try {
    r = await fetch(PEER_URL + req.url, { method: req.method, headers, body, signal: ac.signal, redirect: 'manual' });
  } catch (e) {
    clearTimeout(timer);
    const timedOut = e && e.name === 'AbortError';
    markPeerDown(timedOut ? 'مهلة' : 'اتصال');
    if (idem || !timedOut) return false;                            // الكتابة تُعاد محلياً فقط إن فشل الاتصال كلياً
    send(res, 504, { message: 'انتهت مهلة السيرفر، حاول مرة أخرى', error: 'peer_timeout' });
    return true;
  }
  let buf;
  try { buf = Buffer.from(await r.arrayBuffer()); } catch (e) { clearTimeout(timer); markPeerDown('قراءة'); return idem ? false : (send(res, 502, { message: 'ردّ غير مكتمل من السيرفر', error: 'peer_bad_response' }), true); }
  clearTimeout(timer);
  if (r.status >= 500 && idem) { markPeerDown('HTTP ' + r.status); return false; }   // قراءة فاشلة: نعالجها محلياً
  if (r.status >= 500) markPeerDown('HTTP ' + r.status);
  peerDownUntil = r.status < 500 ? 0 : peerDownUntil;
  const out = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': CORS_ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'X-Sedhok-Served-By': 'peer' };
  const ct = r.headers.get('content-type'); if (ct) out['Content-Type'] = ct;
  out['Content-Length'] = buf.length;
  res.writeHead(r.status, out);
  res.end(req.method === 'HEAD' ? undefined : buf);
  return true;
}

async function handle(req, res) {
  REQ_BASE = baseUrl(req);
  const u = new URL(req.url, 'http://x');
  let p = decodeURI(u.pathname).replace(/\/{2,}/g, '/');
  if (p.startsWith('/api/') || p === '/api') p = p.slice(4) || '/'; // يقبل API_BASE_URL مع /api أو بدونها
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);

  if (req.method === 'OPTIONS') return send(res, 204, undefined);

  if (req.method === 'GET' && p.startsWith('/uploads/')) return serveUpload(res, p.slice(9));

  if (req.method === 'GET' && (p === '/admin' || p === '/admin/index.html')) {
    res.writeHead(200, Object.assign({
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https: http:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
      'X-Sedhok-DB': dualMode,
    }, SECURITY_HEADERS));
    return res.end(ADMIN_HTML);
  }

  if (await tryProxyToPeer(req, res, p)) return;

  const ident = identify(req);
  let match = null; let methodMismatch = false;
  for (const r of routes) {
    const m = r.rx.exec(p);
    if (!m) continue;
    if (r.method !== req.method) { methodMismatch = true; continue; }
    match = { r, m }; break;
  }
  if (!match) return send(res, methodMismatch ? 405 : 404, { message: methodMismatch ? 'الطريقة غير مدعومة' : 'المسار غير موجود', error: methodMismatch ? 'method_not_allowed' : 'not_found' });

  const { r, m } = match;
  // مفتاح التطبيق (اختياري): يلزم توكن مستخدم/أدمن أو API_KEY لكل مسارات التطبيق
  if (API_KEY && r.auth !== 'admin' && p !== '/admin/login' && p !== '/broadcasts' && !ident.user && !ident.admin && !ident.apiKey && !['/', '/health', '/app-version'].includes(p)) {
    return send(res, 401, { message: 'مفتاح التطبيق مطلوب', error: 'api_key_required' });
  }
  if (r.auth === 'admin' && !ident.admin) return send(res, 401, { message: 'يلزم تسجيل دخول الأدمن', error: 'admin_required' });
  if (r.auth === 'user' && !ident.user) return send(res, 401, { message: 'يلزم تسجيل الدخول', error: 'unauthorized' });

  const params = {};
  r.keys.forEach((k, i) => { try { params[k] = decodeURIComponent(m[i + 1]); } catch { params[k] = m[i + 1]; } });
  const q = Object.fromEntries([...u.searchParams.entries()].reverse());
  const { body, files } = await parseRequest(req, MAX_JSON);
  const ctx = { req, res, params, q, body, files, user: ident.user, admin: ident.admin, ip: clientIp(req) };
  const out = await r.handler(ctx);
  // مسارات المحتوى العامة (بلا مستخدم): تخزين مؤقت قصير على الحافة (CDN/Vercel) يخفّف الحمل؛ تعديلات الأدمن تظهر خلال ~20 ثانية
  const extra = (req.method === 'GET' && r.auth === 'none' && !req.headers.authorization && PUBLIC_CACHEABLE.test(p))
    ? { 'Cache-Control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=60', Vary: 'Authorization' } : undefined;
  return send(res, 200, out === undefined ? { ok: true } : out, extra);
}
const PUBLIC_CACHEABLE = /^\/(home|catalog\/[^/]+|genres\/[^/]+|news|news\/[^/]+|series\/[^/]+\/related)\/?$/;

function onRequest(req, res) {
  handle(req, res).catch((e) => {
    if (res.headersSent) { try { res.end(); } catch { /* ignore */ } return; }
    if (e instanceof HttpError) return send(res, e.status, { message: e.message, error: e.status === 404 ? 'not_found' : e.status === 401 ? 'unauthorized' : 'error' });
    console.error('✖ خطأ غير متوقع على', req.method, req.url, '\n', e && e.stack ? e.stack : e);
    send(res, 500, { message: 'خطأ داخلي في الخادم', error: 'server_error' });
  });
}
const server = http.createServer(onRequest);
server.requestTimeout = 120000;
server.headersTimeout = 20000;

function banner() {
  console.log('\n  Sedhok server جاهز');
  console.log('  ─────────────────────────────────────────────');
  console.log('  API:            http://127.0.0.1:' + PORT + '   (ضعه في API_BASE_URL)');
  console.log('  لوحة الأدمن:    http://127.0.0.1:' + PORT + '/admin');
  console.log('  المستخدم:       ' + db.admin.user + (db.admin.default_pass ? '   كلمة السر: ' + (ENV.ADMIN_PASS ? '(من ADMIN_PASS)' : 'admin123  ⚠ غيّرها من الإعدادات') : ''));
  console.log('  البيانات:       ' + (MONGO_ON ? 'MongoDB Atlas (أساسية)' : (PG ? 'Neon Postgres (' + new URL(DATABASE_URL).hostname + ')' : DATA_DIR)) + (DUAL_ENABLED ? ' + Neon مُقسَّمة احتياطية (' + dualMode + ' تخدم الآن)' : ''));
  console.log('  المسارات:       ' + routes.length + ' مساراً');
  console.log('  الدور:          ' + SERVER_ROLE + (PEER_URL ? '   (السيرفر الآخر: ' + PEER_URL + ')' : '   (بدون PEER_URL: لا توزيع)'));
  if (!API_KEY) console.log('  API_KEY:        غير مضبوط (المسارات العامة مفتوحة للقراءة)');
  console.log('  Google:         يقبل ' + GOOGLE_CLIENT_IDS.length + ' معرّف(ات) عميل للتحقق من id_token');
  console.log('');
}

// ───────── التشغيل: خادم دائم (Termux/VPS) أو دالة Serverless (Vercel) ─────────
let bootP = null;
// إصلاح بطء الإقلاع البارد: بعد التحميل الكامل البيانات طازجة، فنؤجّل استطلاع meta الأول
// (رحلة شبكة زائدة في أول GET) — الطلبات غير GET ما زالت تفرض المزامنة (force) كما كانت.
const boot = () => bootP || (bootP = loadDb().then(() => { lastSync = now(); }).catch((e) => { bootP = null; throw e; }));

/** معالج Vercel: module.exports. ينتظر حفظ التعديلات في Neon قبل إنهاء الردّ كي لا تضيع عند تجميد الدالة */
async function vercelHandler(req, res) {
  try { await boot(); await syncIfStale(req.method !== 'GET'); } catch (e) {
    console.error('✖ قاعدة البيانات غير متاحة:', e.message);
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': CORS_ORIGIN, 'X-Sedhok-DB': dualMode });
    return res.end(JSON.stringify({ message: 'قاعدة البيانات غير متاحة حالياً، حاول بعد قليل', error: 'db_unavailable', db: dualMode }));
  }
  if (PG) {
    const end = res.end.bind(res);
    res.end = (...a) => { flushAll().catch(() => {}).finally(() => end(...a)); return res; };
  }
  onRequest(req, res);
}
module.exports = vercelHandler;
module.exports.default = vercelHandler;
module.exports._dual = {
  diffDocs, mongoDocsToDoc, docToMongoSeed, neonDocsToDoc, docToNeonRecords, applyMergeBack,
  stableStringify, contentHash, firebaseBridgeAction, dualStatus, dualIsDocEmpty, notificationsSince,
  mongoSaveDiff, neonSaveDiff, neonFailoverSave, neonEnterIdleFailover,
  tryMergeBack, mongoLoadDoc, neonLoadDoc, mongoEnsureSnapshot, neonEnsureSnapshot,
  mongoApplyChangesSince, neonApplyChangesSince, dualStatusVerbose,
  mongoFileUpsert, mongoFileDel, mongoFileGet,
  neonSaveOps, neonLoadAll, neonJournalAppend, neonJournalRead, mongoNextClock, seedMongoFromDoc,
  // خطافات اختبار فقط (__DUAL_TEST_MONGO / __DUAL_TEST_PG) — لا أثر لها في الإنتاج.
  __test: {
    setDb(d, clock, mode) { db = d; if (typeof clock === 'number') dualClock = clock; if (mode) dualMode = mode; },
    getDb() { return db; },
    getMode() { return dualMode; },
    getSnapshot() { return mongoSnapshot; },
    getNeonSnapshot() { return neonSnapshot; },
    clearSnapshots() { mongoSnapshot = null; neonSnapshot = null; },
    setClock(v) { dualClock = v; },
    getClock() { return dualClock; },
    saveNow() { return saveNow(); },
    syncIfStale(force) { return syncIfStale(force); },
  },
};

if (require.main === module) {
  if (SERVERLESS && !PG) console.warn('⚠ بيئة Serverless بدون DATABASE_URL: ستضيع البيانات. اضبط DATABASE_URL (Neon).');
  boot().then(() => { server.listen(PORT, HOST, banner); startMaintenance(); }).catch((e) => { console.error('✖', e.message); process.exit(1); });
} else if (!PG) {
  console.warn('⚠ يعمل كدالة Serverless بدون DATABASE_URL: البيانات مؤقتة وستضيع. اضبط DATABASE_URL (Neon).');
}
