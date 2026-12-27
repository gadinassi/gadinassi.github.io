// Cloudflare Worker for maof-range: TA-35 index and option paper numbers from Globes, expiry files and daily statistics in D1.
// Required: D1 binding named DB, secret named ALLOWED_EMAIL (the only Google account that may write),
// Cron Trigger "0 16,17 * * MON-FRI" (UTC) for the end-of-day statistics.
const FEED_URL = 'https://www.globes.co.il/portal/optionlist/OptionData.aspx?TypeID=15&TabID=3&ExpiryDate=&roundTheMoney=0';
const ALLOWED_ORIGIN = 'https://gadinassi.github.io';
const CACHE_MS = 5000;
const MAX_CHARS = 1000000;
const GOOGLE_CLIENT_ID = '464962729599-mcm63o78cafttd0tiaclibffujqti2t5.apps.googleusercontent.com';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const CORS = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Cache-Control': 'no-store',
};
let cache = null;

const reply = (data, status = 200) => Response.json(data, { status, headers: CORS });

// One option per segment from index 3: field 1 = paper number, field 2 = symbol (T35-P003610M612).
// Returns { "P612:3610": "86956935" } for the monthly series only.
function parsePapers(segments) {
  const papers = {};
  for (const raw of segments.slice(3)) {
    const fields = raw.split('|');
    const match = /^T35-([CP])(\d{4,6})M(\d{3})$/.exec((fields[2] || '').trim());
    const number = (fields[1] || '').trim();
    if (match && /^\d{6,9}$/.test(number)) papers[`${match[1]}${match[3]}:${Number(match[2])}`] = number;
  }
  return papers;
}

async function currentIndex() {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const response = await fetch(FEED_URL, { headers: { 'User-Agent': 'TLV35/1.0 (personal use)' } });
    if (!response.ok) throw new Error(`Globes returned HTTP ${response.status}`);
    // Segments are separated by "~": 0 = header (field 1 = feed time), 1 = index (field 1 = value).
    const segments = (await response.text()).trim().split('~');
    const indexValue = Number(((segments[1] || '').split('|')[1] || '').replace(/,/g, ''));
    if (!(indexValue > 0)) throw new Error('unexpected feed format');
    const sourceTime = (segments[0].split('|')[1] || '').trim() || null;
    cache = { at: Date.now(), data: { indexValue, sourceTime }, papers: parsePapers(segments) };
  }
  return cache.data;
}

async function createTables(env) {
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, content TEXT NOT NULL, updated_at TEXT NOT NULL)'
  ).run();
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS daily_stats (day TEXT PRIMARY KEY, index_value REAL NOT NULL, ' +
    'expiry_day TEXT, expiry_value REAL, distance_points REAL, distance_pct REAL, saved_at TEXT NOT NULL)'
  ).run();
}

function decodePart(part) {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}
const decodeJson = part => JSON.parse(new TextDecoder().decode(decodePart(part)));

// Verifies a Google ID token (RS256 signature, issuer, audience, expiry) and returns its claims, or null.
async function verifyGoogleToken(token) {
  try {
    const [head, body, signature] = token.split('.');
    const header = decodeJson(head);
    if (header.alg !== 'RS256') return null;
    const certs = await (await fetch(GOOGLE_CERTS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } })).json();
    const jwk = certs.keys.find(k => k.kid === header.kid);
    if (!jwk) return null;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    const signed = new TextEncoder().encode(`${head}.${body}`);
    if (!(await crypto.subtle.verify(algorithm, key, decodePart(signature), signed))) return null;
    const claims = decodeJson(body);
    const issuerOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    if (!issuerOk || claims.aud !== GOOGLE_CLIENT_ID || !(claims.exp * 1000 > Date.now())) return null;
    return claims;
  } catch {
    return null;
  }
}

// Returns a Response when the request is not authorized, otherwise null.
async function denied(request, env) {
  if (!env.ALLOWED_EMAIL) return reply({ error: 'ALLOWED_EMAIL is not set' }, 500);
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const claims = await verifyGoogleToken(token);
  if (!claims) return reply({ error: 'sign in required' }, 401);
  const allowed = env.ALLOWED_EMAIL.trim().toLowerCase();
  if (claims.email_verified !== true || String(claims.email).toLowerCase() !== allowed) {
    return reply({ error: 'account not allowed' }, 403);
  }
  return null;
}

// Saves one row per trading day. Days without trading are skipped.
async function saveDailyStats(env, now = new Date()) {
  await createTables(env);
  cache = null;
  const { indexValue, sourceTime } = await currentIndex();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now); // YYYY-MM-DD
  const todayInFeed = `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  if (sourceTime && /^\d\d\/\d\d/.test(sourceTime) && !sourceTime.startsWith(todayInFeed)) {
    return { saved: false, reason: 'no trading today' };
  }
  const previous = await env.DB.prepare('SELECT index_value FROM daily_stats WHERE day < ? ORDER BY day DESC LIMIT 1')
    .bind(day).first();
  if (previous && previous.index_value === indexValue) return { saved: false, reason: 'index unchanged (holiday)' };

  const row = await env.DB.prepare("SELECT content FROM files WHERE name = 'last'").first();
  const expiry = row ? JSON.parse(row.content) : null;
  const usable = expiry && expiry.day < day ? expiry : null;
  const points = usable ? Math.round((indexValue - usable.value) * 100) / 100 : null;
  const pct = usable ? Math.round((indexValue / usable.value - 1) * 10000) / 100 : null;
  await env.DB.prepare(
    'INSERT OR REPLACE INTO daily_stats (day, index_value, expiry_day, expiry_value, distance_points, distance_pct, saved_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(day, indexValue, usable?.day ?? null, usable?.value ?? null, points, pct, now.toISOString()).run();
  return { saved: true, day, indexValue };
}

async function stats(request, env) {
  if (request.method === 'GET') {
    await createTables(env);
    const { results } = await env.DB.prepare('SELECT * FROM daily_stats ORDER BY day DESC LIMIT 2000').all();
    return reply(results);
  }
  if (request.method === 'POST') return (await denied(request, env)) ?? reply(await saveDailyStats(env));
  return reply({ error: 'method not allowed' }, 405);
}

// Private trade ledger. Reading and writing both require the allowed Google account.
const SYMBOL = /^[CP]\d{6}M\d{3}-35\u05ea$/;
function validTrade(t) {
  return t && typeof t.id === 'string' && t.id.length > 0 && t.id.length <= 120 &&
    typeof t.time === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(t.time) &&
    SYMBOL.test(t.symbol) && (t.side === 'buy' || t.side === 'sell') && Number.isInteger(t.qty) && t.qty > 0 && t.qty <= 100 &&
    Number.isInteger(t.collateral) && t.collateral % 1000 === 0 && Math.abs(t.collateral) <= 1000 * t.qty &&
    (t.source === 'sent' || t.source === 'confirmed');
}

async function trades(request, env) {
  const refused = await denied(request, env);
  if (refused) return refused;
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS trades (id TEXT PRIMARY KEY, time TEXT NOT NULL, symbol TEXT NOT NULL, side TEXT NOT NULL, ' +
    'qty INTEGER NOT NULL, collateral INTEGER NOT NULL, source TEXT NOT NULL, saved_at TEXT NOT NULL)'
  ).run();
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, time, symbol, side, qty, collateral, source FROM trades ORDER BY time DESC, id LIMIT 5000').all();
    return reply(results);
  }
  if (request.method === 'POST') {
    const text = await request.text();
    let list = null;
    try { if (text.length <= MAX_CHARS) list = JSON.parse(text).trades; } catch { /* bad JSON */ }
    if (!Array.isArray(list) || list.length > 500 || !list.every(validTrade)) return reply({ error: 'bad trades' }, 400);
    // The id is the idempotency key: sending the same action again changes nothing.
    for (const t of list) {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO trades (id, time, symbol, side, qty, collateral, source, saved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(t.id, t.time, t.symbol, t.side, t.qty, t.collateral, t.source, new Date().toISOString()).run();
    }
    return reply({ saved: list.map(t => t.id) });
  }
  return reply({ error: 'method not allowed' }, 405);
}

async function dataFile(request, env, name) {
  await createTables(env);

  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT content FROM files WHERE name = ?').bind(name).first();
    if (!row) return reply({ error: 'not found' }, 404);
    return new Response(row.content, { headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  if (request.method === 'PUT') {
    const refused = await denied(request, env);
    if (refused) return refused;
    const content = await request.text();
    if (!content || content.length > MAX_CHARS) return reply({ error: 'bad file size' }, 413);
    await env.DB.prepare(
      'INSERT INTO files (name, content, updated_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT(name) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at'
    ).bind(name, content, new Date().toISOString()).run();
    // A newer expiry corrects the distance of the days saved after it.
    if (name === 'last') {
      const { day, value } = JSON.parse(content);
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || !(value > 0)) return reply({ error: 'bad expiry' }, 400);
      await env.DB.prepare(
        'UPDATE daily_stats SET expiry_day = ?1, expiry_value = ?2, distance_points = ROUND(index_value - ?2, 2), ' +
        'distance_pct = ROUND((index_value / ?2 - 1) * 100, 2) WHERE day > ?1'
      ).bind(day, value).run();
    }
    return reply({ ok: true });
  }

  return reply({ error: 'method not allowed' }, 405);
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(saveDailyStats(env));
  },

  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const path = new URL(request.url).pathname;
    try {
      const file = /^\/data\/(history|future|last|settings)$/.exec(path);
      if (file) return await dataFile(request, env, file[1]);
      if (path === '/stats') return await stats(request, env);
      if (path === '/trades') return await trades(request, env);
      if (path === '/' && request.method === 'GET') return reply(await currentIndex());
      if (path === '/papers' && request.method === 'GET') {
        await currentIndex();
        return reply({ papers: cache.papers });
      }
      return reply({ error: 'not found' }, 404);
    } catch (error) {
      return reply({ error: error.message }, 502);
    }
  },
};
