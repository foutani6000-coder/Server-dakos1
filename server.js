// Slarcoin · Orbit — خادم الإنتاج: Node.js 22.12+ و MongoDB على Railway
//
// الإعداد:  npm install mongodb  ثم  npm run build  ثم  node server.js
// المتغيرات المطلوبة: BOT_TOKEN, MONGO_URL
// الاختيارية: TELEGRAM_APP_URL (الافتراضي https://t.me/Slarcoin_bot), MONGO_DB, TELEGRAM_CHANNEL, SITE_URL, PORT, HOST, RATE_LIMIT, STATIC_DIR
// MongoDB يجب أن يعمل كـ replica set (المعاملات مطلوبة).
//
// كل مسار معرّف بشكل مستقل في جدول «المسارات» أسفل الملف.
//
// طلبات POST: جسم JSON يحوي initData وحقول المسار، مثل:
//   POST /api/tap        { "initData": "...", "rev": 3, "id": 10 }
// مسارات اللاعب (عدا sync و presence) تتطلب rev، و version اختياري.
// مسارات الإدارة للمالك فقط.

import { createHash, timingSafeEqual, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { createReadStream, existsSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { createGzip } from 'node:zlib'
import { MongoClient, ObjectId } from 'mongodb'

const ROOT = fileURLToPath(new URL('.', import.meta.url))
const ENV_FILE = join(ROOT, '.env')
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)
// رابط البوت: منه يُبنى رابط الدعوة  <الرابط>?startapp=ref_<معرف تيليجرام>
process.env.TELEGRAM_APP_URL ||= 'https://t.me/Slarcoin_bot'

// منطق الـ API كله (التحقق من تيليجرام، اللعبة، الإحالات، الإدارة) من ملفات المشروع
const { handle, COMMIT, control, settings, OWNER, K, gameFor, fields } = await import('./logic.js')

const PORT = Number(process.env.PORT || 3000)
const HOST = process.env.HOST || '0.0.0.0'
const DIST = resolve(ROOT, process.env.STATIC_DIR || 'dist')

// أقصى حجم للطلب بالبايت. الحد الدقيق (600000 حرف، و50000 لغير نشر البطاقات)
// يطبّقه handle نفسه؛ هذا فقط يمنع استنزاف الذاكرة.
const MAX_BODY = 600000 * 3

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.txt', '.svg'])

// نفس ترويسات netlify.toml
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

function send(res, status, body, headers = {}) {
  const data = Buffer.from(body)
  res.writeHead(status, { ...SECURITY, ...headers, 'Content-Length': data.length })
  res.end(res.req.method === 'HEAD' ? undefined : data)
}
const json = (res, status, payload, headers = {}) =>
  send(res, status, JSON.stringify(payload), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store',
    ...headers,
  })

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    // نستمر بالقراءة دون تخزين حتى يصل رد 413 إلى العميل
    if (size <= MAX_BODY) chunks.push(chunk)
  }
  return size > MAX_BODY ? null : Buffer.concat(chunks).toString('utf8')
}

// ─── السجلات ─────────────────────────────────────────────────────────────────
// سطر JSON لكل حدث (يظهر منظماً في Railway). لا نسجّل initData ولا أجسام الطلبات.
function log(level, message, fields = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...fields })
  if (level === 'error') console.error(line)
  else console.log(line)
}

// ─── MongoDB ─────────────────────────────────────────────────────────────────
// منطق المشروع مكتوب على أوامر Redis. هذه الطبقة تنفّذ الأوامر التي يستخدمها فقط
// فوق أربع مجموعات:
//   kv     قيم مفردة: الحسابات، الإعدادات، آخر صفحة، لغز اليوم
//   hashes حقول: أسماء الأصدقاء، الإحصاءات، إثباتات المهام
//   zsets  قوائم مرتبة: الأعضاء، المتصلون، المتصدرون، المحظورون
//   lists  السجلات: الأحداث وسجل الإدارة
let mongo, db

const pairID = (a, b) => a + '\u0000' + b
const alive = () => ({ $or: [{ exp: null }, { exp: { $gt: new Date() } }] })
const expiry = (seconds) => new Date(Date.now() + Number(seconds) * 1000)

async function connectMongo(url) {
  mongo = new MongoClient(url, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
    writeConcern: { w: 'majority' },
  })
  await mongo.connect()
  db = mongo.db(process.env.MONGO_DB || 'slarcoin')
  const hello = await db.admin().command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid')
    throw new Error('MongoDB ليس replica set، والمعاملات لن تعمل')
  await Promise.all([
    db.collection('kv').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
    db.collection('hashes').createIndex({ k: 1 }),
    db.collection('zsets').createIndex({ k: 1, s: 1, m: 1 }),
    db.collection('zsets').createIndex({ k: 1, exp: 1 }),
    db.collection('zsets').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
    db.collection('lists').createIndex({ k: 1, _id: -1 }),
  ])
}

// أوامر Redis ← عمليات Mongo. opts يحمل session داخل المعاملات.
const COMMANDS = {
  async GET(opts, key) {
    const doc = await db.collection('kv').findOne({ _id: key, ...alive() }, opts)
    return doc ? doc.v : null
  },
  async MGET(opts, ...keys) {
    const docs = await db
      .collection('kv')
      .find({ _id: { $in: keys }, ...alive() }, opts)
      .toArray()
    const found = new Map(docs.map((d) => [d._id, d.v]))
    return keys.map((k) => found.get(k) ?? null)
  },
  async SET(opts, key, value, ...flags) {
    const kv = db.collection('kv')
    const at = flags.indexOf('EX')
    const doc = { v: String(value), ...(at >= 0 ? { exp: expiry(flags[at + 1]) } : {}) }
    if (!flags.includes('NX')) {
      await kv.replaceOne({ _id: key }, doc, { ...opts, upsert: true })
      return 'OK'
    }
    await kv.deleteOne({ _id: key, exp: { $lte: new Date() } }, opts)
    try {
      await kv.insertOne({ _id: key, ...doc }, opts)
      return 'OK'
    } catch (error) {
      if (error.code === 11000) return null
      throw error
    }
  },
  async DEL(opts, key) {
    return (await db.collection('kv').deleteOne({ _id: key }, opts)).deletedCount
  },
  async EXISTS(opts, key) {
    return (await COMMANDS.GET(opts, key)) === null ? 0 : 1
  },
  // المؤشر هنا عدد المفاتيح المقروءة، و "0" تعني انتهاء المسح
  async SCAN(opts, cursor, _match, pattern, _count, count) {
    const prefix = pattern.replace(/\*$/, '')
    const docs = await db
      .collection('kv')
      .find({ _id: { $gte: prefix, $lt: prefix + '\uffff' } }, opts)
      .sort({ _id: 1 })
      .skip(Number(cursor))
      .limit(Number(count))
      .toArray()
    const next = docs.length < Number(count) ? '0' : String(Number(cursor) + docs.length)
    return [next, docs.map((d) => d._id)]
  },

  async HSET(opts, key, field, value) {
    await db
      .collection('hashes')
      .updateOne(
        { _id: pairID(key, field) },
        { $set: { k: key, f: field, v: String(value) } },
        { ...opts, upsert: true },
      )
    return 1
  },
  async HINCRBY(opts, key, field, amount) {
    const hashes = db.collection('hashes'),
      _id = pairID(key, field)
    const old = await hashes.findOne({ _id }, opts)
    const value = Number(old?.v || 0) + Number(amount)
    // تُستدعى فقط داخل معاملة COMMIT، فالقراءة ثم الكتابة آمنة
    await hashes.updateOne(
      { _id },
      { $set: { k: key, f: field, v: String(value) } },
      { ...opts, upsert: true },
    )
    return value
  },
  async HGET(opts, key, field) {
    const doc = await db.collection('hashes').findOne({ _id: pairID(key, field) }, opts)
    return doc ? doc.v : null
  },
  async HMGET(opts, key, ...fields) {
    const docs = await db
      .collection('hashes')
      .find({ _id: { $in: fields.map((f) => pairID(key, f)) } }, opts)
      .toArray()
    const found = new Map(docs.map((d) => [d.f, d.v]))
    return fields.map((f) => found.get(String(f)) ?? null)
  },
  async HEXISTS(opts, key, field) {
    return (await COMMANDS.HGET(opts, key, field)) === null ? 0 : 1
  },
  async HDEL(opts, key, field) {
    return (await db.collection('hashes').deleteOne({ _id: pairID(key, field) }, opts)).deletedCount
  },

  async ZADD(opts, key, ...args) {
    const onlyNew = args[0] === 'NX'
    const [score, member] = onlyNew ? args.slice(1) : args
    const values = { k: key, m: String(member), s: Number(score) }
    await db
      .collection('zsets')
      .updateOne(
        { _id: pairID(key, member) },
        onlyNew ? { $setOnInsert: values } : { $set: values },
        { ...opts, upsert: true },
      )
    return 1
  },
  async ZREM(opts, key, member) {
    return (await db.collection('zsets').deleteOne({ _id: pairID(key, member) }, opts)).deletedCount
  },
  async ZCARD(opts, key) {
    return db.collection('zsets').countDocuments({ k: key }, opts)
  },
  async ZCOUNT(opts, key, min, max) {
    const s = { $gte: Number(min), ...(max === '+inf' ? {} : { $lte: Number(max) }) }
    return db.collection('zsets').countDocuments({ k: key, s }, opts)
  },
  async ZSCORE(opts, key, member) {
    const doc = await db.collection('zsets').findOne({ _id: pairID(key, member) }, opts)
    return doc ? String(doc.s) : null
  },
  async ZRANGE(opts, key, start, stop, flag) {
    return range(opts, key, start, stop, flag, 1)
  },
  async ZREVRANGE(opts, key, start, stop, flag) {
    return range(opts, key, start, stop, flag, -1)
  },
  // يُضبط الانتهاء للأعضاء الجدد فقط حتى لا نحدّث المجموعة كلها في كل طلب
  async EXPIRE(opts, key, seconds) {
    await db
      .collection('zsets')
      .updateMany({ k: key, exp: null }, { $set: { exp: expiry(seconds) } }, opts)
    return 1
  },

  async LPUSH(opts, key, value) {
    await db.collection('lists').insertOne({ _id: new ObjectId(), k: key, v: String(value) }, opts)
    return 1
  },
  async LTRIM(opts, key, _start, stop) {
    const lists = db.collection('lists')
    const [first] = await lists
      .find({ k: key }, opts)
      .sort({ _id: -1 })
      .skip(Number(stop) + 1)
      .limit(1)
      .toArray()
    if (first) await lists.deleteMany({ k: key, _id: { $lte: first._id } }, opts)
    return 'OK'
  },
  async LRANGE(opts, key, start, stop) {
    const docs = await db
      .collection('lists')
      .find({ k: key }, opts)
      .sort({ _id: -1 })
      .skip(Number(start))
      .limit(Number(stop) - Number(start) + 1)
      .toArray()
    return docs.map((d) => d.v)
  },
  async LLEN(opts, key) {
    return db.collection('lists').countDocuments({ k: key }, opts)
  },
}

async function range(opts, key, start, stop, flag, direction) {
  const docs = await db
    .collection('zsets')
    .find({ k: key }, opts)
    .sort({ s: direction, m: direction })
    .skip(Number(start))
    .limit(Number(stop) - Number(start) + 1)
    .toArray()
  return flag === 'WITHSCORES' ? docs.flatMap((d) => [d.m, String(d.s)]) : docs.map((d) => d.m)
}

// ─── المعاملات (بديل سكربتات Lua الثلاثة) ────────────────────────────────────
// كل دالة تقابل سكربتاً في المشروع بنفس ترتيب KEYS و ARGV (الفهرسة هنا من 0).
// عند تعارض طلبين على نفس الوثيقة يعيد Mongo المعاملة، فيقرأ الثاني القيمة الجديدة.

// COMMIT في play.js: حفظ اللاعب، التسجيل، الإحالة، إثبات المهمة، المتصدرون
async function commitPlayer(c, K, A) {
  const stored = await c('GET', K[0])
  if ((stored ?? '') !== A[0] || ((await c('GET', K[5])) ?? '') !== A[9]) return 0
  const ref = A[3]
  const joining = A[15] === '1' // المدعو دخل التطبيق الآن
  if (joining) {
    if (!(await c('EXISTS', K[1])) || (await c('ZSCORE', K[7], ref)) !== null) return -1
  }
  if (A[10] !== '' && (await c('HEXISTS', K[8], A[10]))) return 0
  await c('SET', K[0], A[1])
  if (ref !== '') {
    await c('ZADD', K[2], A[4], A[2])
    await c('HSET', K[3], A[2], A[5])
    if (joining) {
      await c('HSET', K[6], A[2], A[8])
      await c('HINCRBY', K[4], 'flatDelta', Number(A[8]) - 5000)
    }
    if (A[6] === '1') await c('HINCRBY', K[4], 'active', 1)
    if (Number(A[7]) > 0) await c('HINCRBY', K[4], 'shares', A[7])
  }
  if (A[10] !== '') {
    await c('HSET', K[8], A[10], A[11])
    await c('ZADD', K[9], A[12], A[10])
  }
  await c('ZADD', K[10], A[13], A[2])
  await c('ZADD', K[11], A[14], A[2])
  return 1
}

// ACCOUNT_WRITE في control.js: تعديل الإدارة للاعب ومراجعة المهام
async function writeAccount(c, K, A) {
  if (((await c('GET', K[0])) ?? '') !== A[0]) return 0
  if (A[6] !== '' && ((await c('HGET', K[3], A[6])) ?? '') !== A[7]) return 0
  await c('SET', K[0], A[1])
  await c('ZADD', K[5], A[8], A[4])
  if (A[5] === 'ban') await c('ZADD', K[2], A[3], A[4])
  if (A[5] === 'unban') await c('ZREM', K[2], A[4])
  if (A[6] !== '') {
    await c('HDEL', K[3], A[6])
    await c('ZREM', K[4], A[6])
  }
  await c('LPUSH', K[1], A[2])
  await c('LTRIM', K[1], 0, 4999)
  return 1
}

// POLICY_WRITE في control.js: حفظ إعدادات اللعبة
async function writePolicy(c, K, A) {
  if (((await c('GET', K[0])) ?? '') !== A[0]) return 0
  await c('SET', K[0], A[1])
  await c('LPUSH', K[1], A[2])
  await c('LTRIM', K[1], 0, 4999)
  return 1
}

async function transaction(script, count, ...rest) {
  // نميّز السكربت: COMMIT بالمقارنة المباشرة، والآخران بعدد المفاتيح
  const run = script === COMMIT ? commitPlayer : count === 6 ? writeAccount : count === 2 ? writePolicy : null
  if (!run) throw new Error('unknown script')
  const keys = rest.slice(0, count),
    args = rest.slice(count).map(String)
  const session = mongo.startSession()
  try {
    return await session.withTransaction(
      () => run((name, ...a) => COMMANDS[name]({ session }, ...a), keys, args),
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    )
  } catch (error) {
    // تسجيلان متزامنان لنفس المفتاح: يُعامل كتعارض
    if (error.code === 11000) return 0
    throw error
  } finally {
    await session.endSession()
  }
}

// نفس واجهة pipeline: مصفوفة أوامر تُنفّذ بالترتيب وترجع مصفوفة نتائج
async function store(commands) {
  const results = []
  try {
    for (const [name, ...args] of commands) {
      if (name === 'EVAL') results.push(await transaction(...args))
      else if (Object.hasOwn(COMMANDS, name)) results.push(await COMMANDS[name]({}, ...args))
      else throw new Error('unsupported command ' + name)
    }
  } catch (error) {
    log('error', 'database', { error: error.message })
    throw error
  }
  return results
}

// ─── تحديد معدل الطلبات ──────────────────────────────────────────────────────
// في الذاكرة ولكل نسخة خادم. الحد واسع لأن مستخدمي الهاتف قد يتشاركون IP.
const LIMIT = Number(process.env.RATE_LIMIT || 600)
const WINDOW = 60000
const hits = new Map()

function clientIP(req) {
  // Railway يمرّر عنوان العميل في X-Real-IP
  return String(req.headers['x-real-ip'] || req.socket.remoteAddress || '')
}
function limited(req) {
  const now = Date.now(),
    ip = clientIP(req)
  let entry = hits.get(ip)
  if (!entry || entry.reset <= now) hits.set(ip, (entry = { count: 0, reset: now + WINDOW }))
  return ++entry.count > LIMIT
}
setInterval(() => {
  const now = Date.now()
  for (const [ip, entry] of hits) if (entry.reset <= now) hits.delete(ip)
}, WINDOW).unref()

// ─── فحص الصحة ───────────────────────────────────────────────────────────────
const live = (req, res) => json(res, 200, { status: 'ok', uptime: Math.round(process.uptime()) })
async function ready(req, res) {
  try {
    await db.command({ ping: 1 }, { timeoutMS: 3000 })
    json(res, 200, { status: 'ok', database: 'up' })
  } catch (error) {
    log('error', 'health', { error: error.message })
    json(res, 503, { status: 'error', database: 'down' })
  }
}

// ─── تنفيذ طلبات الـ API ─────────────────────────────────────────────────────
async function readJson(req, res) {
  const body = await readBody(req)
  if (body === null) json(res, 413, { error: 'invalid' })
  return body
}
async function forward(res, method, body) {
  const response = await handle({ method, text: async () => body }, process.env, store)
  send(res, response.status, Buffer.from(await response.arrayBuffer()), Object.fromEntries(response.headers))
}
// يبني action من الحقول المسموحة لهذا المسار فقط، والقيم الثابتة لا يمكن تغييرها
function action(fixed, fields = []) {
  return async (req, res) => {
    const text = await readJson(req, res)
    if (text === null) return
    let input
    try {
      input = JSON.parse(text)
    } catch {
      return json(res, 400, { error: 'invalid' })
    }
    if (!input || typeof input !== 'object') return json(res, 400, { error: 'invalid' })
    const picked = Object.fromEntries(fields.filter((f) => Object.hasOwn(input, f)).map((f) => [f, input[f]]))
    const { initData, rev, version } = input
    await forward(res, 'POST', JSON.stringify({ initData, rev, version, action: { ...picked, ...fixed } }))
  }
}
const player = (type, fields) => action({ type }, fields)
const admin = (op, fields) => action({ type: 'admin', op }, fields)
const mutate = (kind, fields = []) =>
  action({ type: 'admin', op: 'mutate', kind }, ['uid', 'rev', 'reason', ...fields])
const review = (kind) => action({ type: 'admin', op: 'review', kind }, ['uid', 'id', 'token', 'reason'])

// ─── /tonconnect-manifest.json ───────────────────────────────────────────────
function originOf(req) {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin
  // خلف Nginx أو أي وسيط HTTPS يجب تمرير X-Forwarded-Proto و Host
  const proto = String(req.headers['x-forwarded-proto'] || 'http')
    .split(',')[0]
    .trim()
  return new URL((proto === 'https' ? 'https' : 'http') + '://' + req.headers.host).origin
}
function manifest(req, res) {
  let origin
  try {
    origin = originOf(req)
  } catch {
    return json(res, 400, { error: 'invalid' })
  }
  json(
    res,
    200,
    { url: origin, name: 'Slarcoin', iconUrl: origin + '/icon-180.png' },
    { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' },
  )
}

// ─── الملفات الثابتة ─────────────────────────────────────────────────────────
const notFound = (res) => send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' })

async function serveFile(req, res, pathname) {
  let file, info
  try {
    const relative = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html'
    // منع الملفات المخفية وملفات خادم Cloudflare
    if (relative.includes('\0') || relative.split(/[/\\]/).some((p) => p.startsWith('.') || p.startsWith('_')))
      return notFound(res)
    const base = await realpath(DIST)
    file = await realpath(join(base, relative))
    if (!file.startsWith(base + sep)) return notFound(res)
    if (pathname.startsWith('/assets/') && !file.startsWith(join(base, 'assets') + sep)) return notFound(res)
    info = await stat(file)
    if (!info.isFile()) return notFound(res)
  } catch {
    return notFound(res)
  }
  const ext = extname(file).toLowerCase()
  const modified = info.mtime.toUTCString()
  const headers = {
    ...SECURITY,
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': pathname.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=0, must-revalidate',
    'Last-Modified': modified,
  }
  if (pathname === '/icon-180.png') headers['Access-Control-Allow-Origin'] = '*'
  if (req.headers['if-modified-since'] === modified) {
    res.writeHead(304, headers)
    return res.end()
  }
  const gzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  if (COMPRESSIBLE.has(ext)) headers.Vary = 'Accept-Encoding'
  if (gzip) headers['Content-Encoding'] = 'gzip'
  else headers['Content-Length'] = info.size
  res.writeHead(200, headers)
  if (req.method === 'HEAD') return res.end()
  const done = () => {}
  if (gzip) pipeline(createReadStream(file), createGzip(), res, done)
  else pipeline(createReadStream(file), res, done)
}

// ─── المسارات ────────────────────────────────────────────────────────────────
const file = (path) => (req, res) => serveFile(req, res, path)
const asset = (req, res) => serveFile(req, res, req.url.split('?')[0])

const POST = {
  // ── اللاعب: الجلسة ──
  '/api/sync': player('sync'), // تحميل الحساب، وينشئه أول مرة
  '/api/presence': player('presence', ['view']), // آخر ظهور والصفحة الحالية
  '/api/onboard': player('onboard'), // أخذ مكافأة الدخول
  '/api/enter': player('enter'), // دخول التطبيق بعد التحقق، وهنا تُحتسب الإحالة

  // ── اللاعب: الجمع والهدايا ──
  '/api/tap': player('tap', ['id']), // id = عدد النقرات 1..40
  '/api/day': player('day'), // هدية الحضور
  '/api/box': player('box'), // صندوق الحظ
  '/api/wheel': player('wheel'), // عجلة الحظ

  // ── اللاعب: البطاقات والتعزيزات ──
  '/api/card': player('card', ['id']),
  '/api/combo': player('combo'),
  '/api/puzzle': player('puzzle', ['day', 'id']),
  '/api/boost': player('boost', ['id']),
  '/api/refill': player('refill'),
  '/api/turbo': player('turbo'),

  // ── اللاعب: المهام والدعوات ──
  '/api/social': player('social', ['id', 'link', 'consent']),
  '/api/channel': player('channel'),
  '/api/task': player('task', ['id']),
  '/api/pass': player('pass', ['id']),
  '/api/team': player('team', ['id']),
  '/api/share': player('share'),

  // ── اللاعب: لعبة السقوط ──
  '/api/play/start': player('play'),
  '/api/play/finish': player('finish', ['id']),

  // ── الإدارة: عرض ──
  '/api/admin/dashboard': admin('dashboard'),
  '/api/admin/users': admin('users', ['q', 'filter', 'offset']),
  '/api/admin/record': admin('record', ['uid']),
  '/api/admin/queue': admin('queue', ['offset']),
  '/api/admin/history': admin('history', ['offset']),
  '/api/admin/feed': admin('feed', ['offset']),

  // ── الإدارة: الإعدادات والنشر ──
  '/api/admin/save': admin('save', ['v', 'policy']),
  '/api/admin/index': admin('index', ['cursor']),
  '/api/admin/cards/preview': admin('cardPost'),
  '/api/admin/cards/publish': admin('publishCards', ['day', 'channel', 'amount', 'cards', 'photo']),

  // ── الإدارة: مراجعة المهام ──
  '/api/admin/review/accept': review('accept'),
  '/api/admin/review/reject': review('reject'),

  // ── الإدارة: تعديل لاعب ──
  '/api/admin/user/ban': mutate('ban'),
  '/api/admin/user/unban': mutate('unban'),
  '/api/admin/user/credit': mutate('credit', ['n']),
  '/api/admin/user/debit': mutate('debit', ['n']),
  '/api/admin/user/tickets/add': mutate('addTickets', ['n']),
  '/api/admin/user/tickets/remove': mutate('removeTickets', ['n']),
  '/api/admin/user/energy': mutate('energy', ['n']),
  '/api/admin/user/level': mutate('level', ['index', 'n']),
  '/api/admin/user/boost': mutate('boost', ['index', 'n']),
  '/api/admin/user/reset-timers': mutate('resetTimers'),
}

const GET = {
  '/': file('/index.html'),
  '/index.html': file('/index.html'),
  '/tonconnect-manifest.json': manifest,
  '/icon-180.png': file('/icon-180.png'),
  '/icon-512.png': file('/icon-512.png'),
  '/story.jpg': file('/story.jpg'),
  '/health': ready,
  '/health/live': live,
  '/health/ready': ready,
}

// ─── لوحة الأدمن على الويب ───────────────────────────────────────────────────
// رابط سري بدل تسجيل الدخول: /admin/<المفتاح>. يُطبع في سجلات Railway عند التشغيل.
const adminKey = () =>
  process.env.ADMIN_WEB_KEY || createHash('sha256').update('admin-web:' + process.env.BOT_TOKEN).digest('hex').slice(0, 32)
const isKey = (value) => {
  const a = Buffer.from(String(value || '')), b = Buffer.from(adminKey())
  return a.length === b.length && timingSafeEqual(a, b)
}

async function adminWeb(req, res) {
  if (!isKey(req.headers['x-admin-key'])) return json(res, 401, { error: 'auth' })
  const text = await readJson(req, res)
  if (text === null) return
  let a
  try {
    a = JSON.parse(text)
  } catch {
    return json(res, 400, { error: 'invalid' })
  }
  if (!a || typeof a.op !== 'string') return json(res, 400, { error: 'invalid' })
  if (text.length > (a.op === 'publishCards' ? 600000 : 50000)) return json(res, 413, { error: 'invalid' })
  if (a.op === 'meta') {
    const [raw] = await store([['GET', K('control')]])
    return json(res, 200, {
      items: gameFor(settings(raw)).items.map((i) => i.id),
      rules: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f[1]])),
    })
  }
  // نفس دالة أدمن تيليجرام، بهوية المالك
  const now = Date.now()
  const response = await control(store, { user: { id: Number(OWNER) } }, { ...a, type: 'admin' }, now, now, process.env)
  send(res, response.status, Buffer.from(await response.arrayBuffer()), Object.fromEntries(response.headers))
}

const ADMIN_PAGE = String.raw`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>لوحة إدارة Slarcoin</title>
<style>:root{color-scheme:light dark}body{font:15px system-ui;margin:0 auto;max-width:900px;padding:12px}
nav{display:flex;flex-wrap:wrap;gap:6px}button,input,select,textarea{font:inherit;padding:7px;margin:3px;border:1px solid #8886;border-radius:8px}
button{cursor:pointer}button.on{background:#6b3fd4;color:#fff}fieldset{border:1px solid #8886;border-radius:8px;margin:6px 0;min-width:0}
.card{border:1px solid #8886;border-radius:10px;padding:8px;margin:8px 0;overflow-x:auto}label{display:block}textarea{width:95%;min-height:70px}
#msg{position:sticky;top:0;background:Canvas;padding:6px;font-weight:bold}canvas{max-width:100%}b.k{color:#8b63e8;margin-left:6px}</style>
<h2>لوحة إدارة Slarcoin</h2><nav id="nav"></nav><div id="msg" role="status"></div><main id="main"></main>
<script>
var KEY=location.pathname.split('/')[2],$=function(i){return document.getElementById(i)};
function h(t,p){var e=document.createElement(t);Object.assign(e,p||{});for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c!=null)e.append(c)}return e}
function say(t){$('msg').textContent=t}
function ask(t){return new Promise(function(done){var box=h('div');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.style.cssText='position:fixed;inset:0;z-index:99;background:#000a;display:flex;align-items:center;justify-content:center;padding:16px';
var end=function(v){box.remove();done(v)},yes=h('button',{type:'button',id:'modal-ok',textContent:'تأكيد',className:'on',onclick:function(){end(true)}}),no=h('button',{type:'button',id:'modal-cancel',textContent:'إلغاء',onclick:function(){end(false)}});
var inner=h('div',{className:'card'},h('p',{textContent:t}),yes,no);inner.style.cssText='background:Canvas;color:CanvasText;max-width:360px;width:100%';box.append(inner);document.body.append(box)})}
function btn(t,f){return h('button',{type:'button',textContent:t,onclick:async function(){this.disabled=true;try{await f()}catch(e){say('خطأ: '+e.message)}this.disabled=false}})}
async function api(body){say('جارٍ التنفيذ…');var r=await fetch('/api/admin/web',{method:'POST',headers:{'Content-Type':'application/json','x-admin-key':KEY},body:JSON.stringify(body)});var d=await r.json();if(!r.ok)throw Error(r.status+' '+JSON.stringify(d));say('تم');return d}
var L={users:'المستخدمون',online:'المتصلون',banned:'المحظورون',pending:'بانتظار المراجعة',days:'النشطون آخر 7 أيام',feed:'النشاط',players:'اللاعبون',balance:'الرصيد',earned:'المكتسب',tickets:'التذاكر',total:'الإجمالي',policy:'الإعدادات',channel:'القناة',events:'الأحداث',refs:'المدعوون',ref:'دعاه',banReason:'سبب الحظر',published:'المنشور'};
function view(v){if(v===null||typeof v!=='object')return h('span',{textContent:String(v)});var d=h('div');Object.keys(v).forEach(function(k){var x=v[k],n=L[k]||k;d.append(x&&typeof x==='object'?h('details',{open:!Array.isArray(v)&&k!=='policy'&&k!=='s'},h('summary',{textContent:n}),view(x)):h('div',null,h('b',{className:'k',textContent:n}),view(x)))});return d}
function field(label,el){return h('label',null,label+' ',el)}
function card(x){return h('div',{className:'card'},view(x))}
function open(){tab('record');$('uid').value=arguments[0];return loadRecord()}

function list(op,extra,render){return function(m){var off=0,q=h('input',{placeholder:'معرف أو اسم مستخدم'}),f=h('select'),box=h('div');
[['','الأحدث نشاطًا'],['new','الجدد'],['leaders','المتصدرون'],['today','نشطو اليوم'],['banned','المحظورون']].forEach(function(o){f.append(h('option',{value:o[0],textContent:o[1]}))});
var load=async function(){var b={op:op,offset:off};if(extra){b.q=q.value;b.filter=f.value}var d=await api(b);var rows=d.players||d.reviews||d.log;box.replaceChildren(h('p',{textContent:'الإجمالي: '+d.total+' — من '+(off+1)}));rows.forEach(function(x){box.append(render(x,load))});if(!rows.length)box.append('لا نتائج');next.hidden=off+20>=d.total;prev.hidden=!off};
var prev=btn('السابق',function(){off=Math.max(0,off-20);return load()}),next=btn('التالي',function(){off+=20;return load()});
if(extra)m.append(q,f,btn('بحث',function(){off=0;return load()}));else m.append(btn('تحديث',load));m.append(box,prev,next);load().catch(function(e){say(e.message)})}}

function userRow(x){var c=card(x);c.prepend(btn('فتح السجل',function(){return open(x.uid)}));return c}
function reviewRow(x,reload){var c=card(x),why=h('input',{placeholder:'السبب (إلزامي، 3 أحرف)'}),id=x.quest.id,uid=String(x.uid);
var act=function(k){return async function(){if(!await ask((k==='accept'?'قبول':'رفض')+' مهمة المستخدم '+uid+'؟'))return;await api({op:'review',kind:k,uid:uid,id:id,token:x.token,reason:why.value});await reload();say('تم')}};
c.append(why,btn('قبول',act('accept')),btn('رفض',act('reject')),btn('فتح السجل',function(){return open(uid)}));return c}

var rbox;
async function loadRecord(){var uid=$('uid').value.trim(),d=await api({op:'record',uid:uid});
var why=h('input',{placeholder:'السبب (إلزامي)'}),n=h('input',{type:'number',min:0,placeholder:'القيمة n'}),idx=h('input',{type:'number',min:0,max:47,placeholder:'index: البطاقة 0-47 / التعزيز 0-3'}),out=h('div');
var ops=[['ban','حظر'],['unban','رفع الحظر'],['credit','إضافة رصيد',1],['debit','خصم رصيد',1],['addTickets','إضافة تذاكر',1],['removeTickets','سحب تذاكر',1],['energy','ضبط الطاقة',1],['level','ضبط مستوى بطاقة',2],['boost','ضبط تعزيز',2],['resetTimers','تصفير المؤقتات']];
var tools=h('div',{className:'card'},why,n,idx);ops.forEach(function(o){tools.append(btn(o[1],async function(){var b={op:'mutate',kind:o[0],uid:uid,rev:d.s.rev,reason:why.value};if(o[2]){if(n.value==='')throw Error('أدخل القيمة n');b.n=Number(n.value)}if(o[2]===2){if(idx.value==='')throw Error('أدخل index');b.index=Number(idx.value)}
if(!await ask(o[1]+' للمستخدم '+uid+(o[2]?' بالقيمة '+n.value:'')+'؟'))return;var r=await api(b);await loadRecord();say('نجحت العملية: '+JSON.stringify(r))}))});
out.append(tools);(d.s.pending||[]).length&&out.append(h('p',null,'لديه مهام معلقة: ',btn('قائمة المراجعة',function(){tab('queue')})));out.append(card(d));rbox.replaceChildren(out)}

function editor(o,k){var v=o[k];if(v&&typeof v==='object'){var fs=h('fieldset',null,h('legend',{textContent:k}));var draw=function(){while(fs.children.length>1)fs.lastChild.remove();Object.keys(o[k]).forEach(function(c){var row=h('div',null,editor(o[k],c));if(Array.isArray(o[k]))row.append(btn('نسخ',function(){o[k].splice(+c+1,0,structuredClone(o[k][c]));draw()}),btn('حذف',function(){o[k].splice(+c,1);draw()}));fs.append(row)})};draw();return fs}
var e=h('input');if(typeof v==='boolean'){e.type='checkbox';e.checked=v;e.onchange=function(){o[k]=e.checked}}else if(typeof v==='number'){e.type='number';e.step='any';e.value=v;e.oninput=function(){o[k]=Number(e.value)}}else if(typeof v==='string'){e=h('textarea',{value:v,rows:1});e.style.minHeight='34px';e.oninput=function(){o[k]=e.value}}else{e.value=JSON.stringify(v);e.onchange=function(){o[k]=JSON.parse(e.value)}}return field(k,e)}

var tabs={
dashboard:['الإحصائيات',function(m){var box=h('div'),load=async function(){box.replaceChildren(view(await api({op:'dashboard'})))};m.append(btn('تحديث',load),box);load().catch(function(e){say(e.message)})}],
users:['المستخدمون',list('users',true,userRow)],
record:['سجل مستخدم وتعديله',function(m){rbox=h('div');m.append(h('input',{id:'uid',placeholder:'uid'}),btn('عرض السجل',loadRecord),rbox)}],
queue:['مراجعة المهام',list('queue',false,reviewRow)],
history:['سجل الأدمن',list('history',false,card)],
feed:['النشاط',list('feed',false,card)],
save:['الإعدادات',function(m){var box=h('div');var load=async function(){var p=(await api({op:'dashboard'})).policy;p.rules=Object.assign({},(await api({op:'meta'})).rules,p.rules);var raw=h('textarea',{dir:'ltr',rows:20});var form=h('div');Object.keys(p).forEach(function(k){if(k!=='v')form.append(editor(p,k))});
var send=async function(x){if(!await ask('حفظ الإعدادات؟'))return;await api({op:'save',v:p.v,policy:x});await load();say('حُفظت الإعدادات')};
box.replaceChildren(h('p',{textContent:'الإصدار v: '+p.v}),form,btn('حفظ',function(){return send(p)}),h('details',null,h('summary',{textContent:'تحرير JSON الكامل (لإضافة حقول وعناصر)'}),raw,btn('تحميل القيم الحالية',function(){raw.value=JSON.stringify(p,null,2)}),btn('حفظ JSON',function(){return send(JSON.parse(raw.value))})))};m.append(btn('إعادة تحميل',load),box);load().catch(function(e){say(e.message)})}],
index:['الفهرسة',function(m){var c=h('input',{value:'0'}),box=h('div');m.append(field('cursor',c),btn('فهرسة دفعة',async function(){var d=await api({op:'index',cursor:c.value});c.value=d.cursor;box.replaceChildren(card(d))}),btn('فهرسة الكل',async function(){var t=0,d;do{d=await api({op:'index',cursor:c.value});c.value=d.cursor;t+=d.found}while(d.cursor!=='0');box.textContent='فُهرس: '+t}),box)}],
cards:['لغز البطاقات',function(m){var info=h('div'),f={},sel=[0,1,2].map(function(){return h('select')}),cv=h('canvas',{width:900,height:460}),photo='';
['day','channel','amount'].forEach(function(k){f[k]=h('input');m.append(field(k,f[k]))});
var items=[];var draw=async function(){var g=cv.getContext('2d');g.fillStyle='#1b0f3b';g.fillRect(0,0,900,460);for(var i=0;i<3;i++){var img=new Image();img.src='/admin/art/'+items[sel[i].value]+'.webp';await img.decode();g.drawImage(img,20+i*295,80,270,320);g.fillStyle='#fff';g.font='bold 44px system-ui';g.fillText(String(i+1),145+i*295,55)}photo=cv.toDataURL('image/jpeg',.85).split(',')[1]};
sel.forEach(function(x,i){x.onchange=draw;m.append(field('البطاقة '+(i+1),x))});
var file=h('input',{type:'file',accept:'image/*',onchange:async function(){var b=await createImageBitmap(file.files[0]),r=Math.min(1,1200/b.width);cv.width=b.width*r;cv.height=b.height*r;cv.getContext('2d').drawImage(b,0,0,cv.width,cv.height);photo=cv.toDataURL('image/jpeg',.82).split(',')[1]}});
var preview=async function(){items=(await api({op:'meta'})).items;var d=await api({op:'cardPost'});f.day.value=Math.floor(d.now/86400000);f.channel.value=d.channel;f.amount.value=d.policy.rules&&d.policy.rules.puzzle!=null?d.policy.rules.puzzle:15000;sel.forEach(function(x,i){x.replaceChildren.apply(x,items.map(function(id,n){return h('option',{value:n,textContent:n+' · '+id})}));x.value=d.published&&d.published.cards?d.published.cards[i]:i});cv.width=900;cv.height=460;await draw();info.replaceChildren(card({published:d.published,posting:d.posting,channel:d.channel}))};
m.append(field('photo (اختياري بدل الصورة المولدة)',file),cv,h('br'),btn('معاينة',preview),btn('نشر في القناة',async function(){if(!photo)throw Error('اعمل معاينة أولًا');if(!await ask('نشر المنشور في القناة؟'))return;var r=await api({op:'publishCards',day:Number(f.day.value),channel:f.channel.value,amount:Number(f.amount.value),cards:sel.map(function(x){return Number(x.value)}),photo:photo});info.replaceChildren(card(r))}),info);preview().catch(function(e){say(e.message)})}]};
function tab(k){say('');$('main').replaceChildren();tabs[k][1]($('main'));[].forEach.call($('nav').children,function(b){b.className=b.id===k?'on':''})}
Object.keys(tabs).forEach(function(k){$('nav').append(h('button',{id:k,textContent:tabs[k][0],onclick:function(){tab(k)}}))});tab('dashboard');
</script></html>`

function adminRoute(req, res, pathname) {
  const art = pathname.match(/^\/admin\/art\/(\w+)\.webp$/)
  if (art) {
    const path = join(ROOT, 'src/cards', art[1] + '.webp')
    if (!existsSync(path)) return send(res, 404, 'not found')
    res.writeHead(200, { ...SECURITY, 'Content-Type': 'image/webp' })
    return pipeline(createReadStream(path), res, () => {})
  }
  const ok = isKey(pathname.split('/')[2])
  const page = ok ? ADMIN_PAGE : '<meta charset="utf-8"><p dir="rtl">افتح رابط الإدارة الخاص الظاهر في سجلات Railway.</p>'
  send(res, ok || pathname === '/admin' ? 200 : 404, page, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'private, no-store',
  })
}

// ─── ترجمة عناوين المهام تلقائياً حسب لغة التطبيق ───────────────────────────
const LANGS = { ar: 'ar', en: 'en', es: 'es', fr: 'fr', hi: 'hi', ru: 'ru', zh: 'zh-CN' }

async function translateTitle(req, res) {
  const text = await readJson(req, res)
  if (text === null) return
  let input
  try {
    input = JSON.parse(text)
  } catch {
    return json(res, 400, { error: 'invalid' })
  }
  const lang = Object.hasOwn(LANGS, input?.lang) ? LANGS[input.lang] : null
  const [raw] = await store([['GET', K('control')]])
  // تُترجم عناوين المهام المحفوظة فقط، وليس أي نص يرسله العميل
  const title = settings(raw).quests.find((q) => q.id === input?.id)?.title
  if (!lang || !title) return json(res, 404, { error: 'missing' })
  const key = K('tr:' + lang + ':' + createHash('sha1').update(title).digest('hex'))
  const [cached] = await store([['GET', key]])
  if (cached) return json(res, 200, { title: cached })
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=' + lang
  const response = await fetch(url + '&q=' + encodeURIComponent(title), { signal: AbortSignal.timeout(5000) })
  if (!response.ok) return json(res, 502, { error: 'translate' })
  const out = (await response.json())[0].map((part) => part[0]).join('')
  await store([['SET', key, out, 'EX', 2592000]])
  json(res, 200, { title: out })
}

// ─── الموجّه ─────────────────────────────────────────────────────────────────
export async function router(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-admin-key')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  const started = Date.now(),
    id = randomUUID(),
    pathname = req.url.split('?')[0]
  res.setHeader('X-Request-Id', id)
  res.on('finish', () => {
    // نسجّل طلبات الـ API والأخطاء فقط لتبقى السجلات مفيدة
    if (pathname.startsWith('/api/') || res.statusCode >= 500)
      log('info', 'request', {
        id,
        method: req.method,
        path: pathname,
        status: res.statusCode,
        ms: Date.now() - started,
      })
  })
  try {
    const method = req.method === 'HEAD' ? 'GET' : req.method
    if (pathname.startsWith('/api/')) {
      if (limited(req)) return json(res, 429, { error: 'slow' }, { 'Retry-After': '60' })
    }
    if (pathname === '/api/admin/web' && req.method === 'POST') return await adminWeb(req, res)
    if (pathname === '/api/translate' && req.method === 'POST') return await translateTitle(req, res)
    if (Object.hasOwn(POST, pathname)) {
      if (req.method !== 'POST') return json(res, 405, { error: 'method' }, { Allow: 'POST' })
      return await POST[pathname](req, res)
    }
    if (method === 'GET' && /^\/admin(\/|$)/.test(pathname)) return adminRoute(req, res, pathname)
    const get = Object.hasOwn(GET, pathname) ? GET[pathname] : pathname.startsWith('/assets/') ? asset : null
    if (!get) return notFound(res)
    if (method !== 'GET') return json(res, 405, { error: 'method' }, { Allow: 'GET, HEAD' })
    return await get(req, res)
  } catch (error) {
    log('error', 'request failed', { id, error: error.message })
    if (!res.headersSent) json(res, 503, { error: 'unavailable' })
    else res.destroy()
  }
}

// ─── رسالة الترحيب عند /start (long polling) ─────────────────────────────────
const WEBAPP_URL = process.env.WEBAPP_URL || 'https://slarcoin.pages.dev/'
const CHANNEL_URL = 'https://t.me/slarcoin'
const WELCOME = `🚀 <b>Welcome to Slarcoin!</b>

Your journey into orbit starts here. Slarcoin is a Telegram mini app where you play, collect and grow your coins every day.

🎮 Play games
🃏 Collect cards and solve the daily card puzzle
✅ Complete tasks
👥 Invite friends

🎁 Your first-visit reward is waiting. Open the app and join the mission!`

async function bot(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  })
  const data = await res.json()
  if (!data.ok) throw new Error(`${method}: ${data.description}`)
  return data.result
}

async function welcomeLoop() {
  let offset = 0
  for (;;) {
    try {
      const updates = await bot('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] })
      for (const { update_id, message } of updates) {
        offset = update_id + 1
        if (message?.chat.type !== 'private' || !/^\/start(\s|$)/.test(message.text || '')) continue
        // رابط الإحالة ?start=ref_ يصل هنا، فنمرره للتطبيق عبر startapp حتى تُحتسب الدعوة
        const ref = message.text.split(/\s+/)[1]
        const open = /^ref_[1-9][0-9]{0,15}$/.test(ref || '')
          ? { url: `${process.env.TELEGRAM_APP_URL}?startapp=${ref}` }
          : { web_app: { url: WEBAPP_URL } }
        await bot('sendMessage', {
          chat_id: message.chat.id,
          text: WELCOME,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🚀 Open Slarcoin', ...open }],
              [{ text: '📢 Join our Channel', url: CHANNEL_URL }],
            ],
          },
        }).catch((error) => log('error', 'welcome failed', { error: error.message }))
      }
    } catch (error) {
      log('error', 'bot polling failed', { error: error.message })
      await new Promise((done) => setTimeout(done, 5000))
    }
  }
}

// ─── التشغيل والإيقاف ────────────────────────────────────────────────────────
async function start() {
  const missing = ['BOT_TOKEN', 'MONGO_URL'].filter((name) => !process.env[name])
  if (missing.length) throw new Error('متغيرات ناقصة: ' + missing.join(', '))
  if (!/^https:\/\/t\.me\/[A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)?$/.test(process.env.TELEGRAM_APP_URL))
    throw new Error('TELEGRAM_APP_URL غير صالح، مثال: https://t.me/YourBot/app')
  await connectMongo(process.env.MONGO_URL)
  log('info', 'database connected')

  const server = createServer(router)
  server.requestTimeout = 30000
  server.headersTimeout = 15000
  server.listen(PORT, HOST, () => log('info', 'listening', { host: HOST, port: PORT }))
  welcomeLoop()
  console.log('Admin panel path: /admin/' + adminKey())

  let stopping = false
  const stop = (signal) => {
    if (stopping) return
    stopping = true
    log('info', 'shutting down', { signal })
    setTimeout(() => process.exit(1), 10000).unref()
    server.close(async () => {
      await mongo.close()
      process.exit(0)
    })
    server.closeIdleConnections()
  }
  process.on('SIGINT', () => stop('SIGINT'))
  process.on('SIGTERM', () => stop('SIGTERM'))
}

process.on('unhandledRejection', (error) => {
  log('error', 'unhandled rejection', { error: String(error?.message || error) })
  process.exit(1)
})

start().catch((error) => {
  log('error', 'startup failed', { error: error.message })
  process.exit(1)
})
