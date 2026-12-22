// Cloudflare Worker for maof-range: TA-35 index from Globes + expiry files stored in D1.
// Required: D1 binding named DB, secret named ADMIN_PASSWORD.
const FEED_URL = 'https://www.globes.co.il/portal/optionlist/OptionData.aspx?TypeID=15&TabID=3&ExpiryDate=&roundTheMoney=0';
const ALLOWED_ORIGIN = 'https://gadinassi.github.io';
const CACHE_MS = 5000;
const MAX_CHARS = 1000000;
const CORS = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Cache-Control': 'no-store',
};
let cache = null;

const reply = (data, status = 200) => Response.json(data, { status, headers: CORS });

async function currentIndex() {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const response = await fetch(FEED_URL, { headers: { 'User-Agent': 'TLV35/1.0 (personal use)' } });
    if (!response.ok) throw new Error(`Globes returned HTTP ${response.status}`);
    // Segments are separated by "~": 0 = header (field 1 = feed time), 1 = index (field 1 = value).
    const segments = (await response.text()).trim().split('~');
    const indexValue = Number(((segments[1] || '').split('|')[1] || '').replace(/,/g, ''));
    if (!(indexValue > 0)) throw new Error('unexpected feed format');
    const sourceTime = (segments[0].split('|')[1] || '').trim() || null;
    cache = { at: Date.now(), data: { indexValue, sourceTime } };
  }
  return cache.data;
}

async function dataFile(request, env, name) {
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, content TEXT NOT NULL, updated_at TEXT NOT NULL)'
  ).run();

  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT content FROM files WHERE name = ?').bind(name).first();
    if (!row) return reply({ error: 'not found' }, 404);
    return new Response(row.content, { headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  if (request.method === 'PUT') {
    if (!env.ADMIN_PASSWORD) return reply({ error: 'ADMIN_PASSWORD is not set' }, 500);
    // The password is sent URI-encoded, so it may contain Hebrew characters.
    const expected = `Bearer ${encodeURIComponent(env.ADMIN_PASSWORD)}`;
    if (request.headers.get('Authorization') !== expected) return reply({ error: 'wrong password' }, 401);
    const content = await request.text();
    if (!content || content.length > MAX_CHARS) return reply({ error: 'bad file size' }, 413);
    await env.DB.prepare(
      'INSERT INTO files (name, content, updated_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT(name) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at'
    ).bind(name, content, new Date().toISOString()).run();
    return reply({ ok: true });
  }

  return reply({ error: 'method not allowed' }, 405);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const path = new URL(request.url).pathname;
    try {
      const file = /^\/data\/(history|future)$/.exec(path);
      if (file) return await dataFile(request, env, file[1]);
      if (path === '/' && request.method === 'GET') return reply(await currentIndex());
      return reply({ error: 'not found' }, 404);
    } catch (error) {
      return reply({ error: error.message }, 502);
    }
  },
};
