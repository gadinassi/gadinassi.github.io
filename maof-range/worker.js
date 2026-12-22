// Cloudflare Worker: returns the current TA-35 index from the Globes feed, for maof-range.
const FEED_URL = 'https://www.globes.co.il/portal/optionlist/OptionData.aspx?TypeID=15&TabID=3&ExpiryDate=&roundTheMoney=0';
const ALLOWED_ORIGIN = 'https://gadinassi.github.io';
const CACHE_MS = 5000;
let cache = null;

export default {
  async fetch(request) {
    const headers = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Cache-Control': 'no-store',
    };
    if (request.method !== 'GET') return new Response(null, { status: 405, headers });
    try {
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
      return Response.json(cache.data, { headers });
    } catch (error) {
      return Response.json({ error: error.message }, { status: 502, headers });
    }
  },
};
