'use strict';

const MULTIPLIER = 50; // ש"ח לנקודת מדד
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const COLUMNS = [
  { key: 'delta', label: 'דלתא' },
  { key: 'openInterest', label: 'פוזיציות פתוחות' },
  { key: 'volume', label: 'מחזור' },
  { key: 'bid', label: 'ביקוש' },
  { key: 'ask', label: 'היצע' },
  { key: 'last', label: 'מחיר (₪)' },
];

const $ = (id) => document.getElementById(id);
let data = null;
let selected = null;
let centered = null;

const fmt = (n) => (n === null || n === undefined ? '—' : n.toLocaleString('he-IL', { maximumFractionDigits: 2 }));
const fmtDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const monthLabel = (month) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function todayInIsrael() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
}

function activeOptions() {
  const today = todayInIsrael();
  return (data.options || []).filter((o) => (o.expiry ? o.expiry >= today : o.month >= today.slice(0, 7)));
}

// שער עתידי משתמע מפריטי put-call, בסטרייק שבו ההפרש בין CALL ל-PUT הקטן ביותר
function impliedForward(rows) {
  let best = null;
  for (const [strike, pair] of rows) {
    const c = pair.call && pair.call.last;
    const p = pair.put && pair.put.last;
    if (c === null || c === undefined || p === null || p === undefined) continue;
    const diff = Math.abs(c - p);
    if (!best || diff < best.diff) best = { diff, value: strike + (c - p) / MULTIPLIER };
  }
  return best ? best.value : null;
}

function addStat(box, label, value) {
  const stat = el('div', undefined, 'stat');
  stat.append(el('span', label), el('strong', value));
  box.append(stat);
}

function render() {
  const options = activeOptions();
  if (!options.length) {
    showEmpty(data.options && data.options.length ? 'כל האופציות בקובץ הנתונים כבר פקעו. יש להריץ את העדכון.' : null);
    return;
  }
  $('empty').hidden = true;

  const months = [...new Set(options.map((o) => o.month))].sort();
  if (!months.includes(selected)) selected = months[0];

  $('tabs').replaceChildren(...months.map((month) => {
    const button = el('button', monthLabel(month));
    button.type = 'button';
    button.setAttribute('aria-pressed', String(month === selected));
    button.addEventListener('click', () => { selected = month; render(); });
    return button;
  }));

  const inMonth = options.filter((o) => o.month === selected);
  const rows = new Map();
  for (const o of inMonth) {
    if (!rows.has(o.strike)) rows.set(o.strike, {});
    rows.get(o.strike)[o.type] = o;
  }
  const strikes = [...rows.keys()].sort((a, b) => a - b);

  const forward = impliedForward(rows);
  const reference = data.indexValue ?? forward;
  const atm = reference === null ? null
    : strikes.reduce((a, b) => (Math.abs(b - reference) < Math.abs(a - reference) ? b : a));

  const summary = $('summary');
  summary.replaceChildren();
  if (data.indexValue !== null && data.indexValue !== undefined) addStat(summary, 'מדד ת"א-35', fmt(data.indexValue));
  if (forward !== null) addStat(summary, 'שער עתידי משתמע (מחושב)', fmt(Math.round(forward)));
  const expiry = inMonth.find((o) => o.expiry)?.expiry;
  if (expiry) {
    const days = Math.round((Date.parse(expiry) - Date.parse(todayInIsrael())) / 86400000);
    addStat(summary, 'תאריך פקיעה', fmtDate(expiry));
    addStat(summary, 'ימים לפקיעה', String(days));
  }
  addStat(summary, 'עדכון אחרון', data.fetchedAt
    ? new Date(data.fetchedAt).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })
    : '—');
  if (data.tradeDate) addStat(summary, 'יום מסחר', fmtDate(data.tradeDate));
  summary.hidden = false;

  // מציגים רק עמודות שיש להן נתונים
  const columns = COLUMNS.filter((c) => inMonth.some((o) => o[c.key] !== null && o[c.key] !== undefined));
  const putColumns = [...columns].reverse();

  const groups = el('tr');
  const titles = el('tr');
  if (columns.length) {
    const callHead = el('th', 'CALL');
    callHead.colSpan = columns.length;
    const putHead = el('th', 'PUT');
    putHead.colSpan = columns.length;
    groups.append(callHead, el('th', ''), putHead);
  }
  columns.forEach((c) => titles.append(el('th', c.label)));
  titles.append(el('th', 'מחיר מימוש', 'strike'));
  putColumns.forEach((c) => titles.append(el('th', c.label)));
  $('chain').tHead.replaceChildren(groups, titles);

  $('chain').tBodies[0].replaceChildren(...strikes.map((strike) => {
    const tr = el('tr', undefined, strike === atm ? 'atm' : '');
    const pair = rows.get(strike);
    columns.forEach((c) => tr.append(el('td', fmt(pair.call?.[c.key]), 'call')));
    tr.append(el('td', fmt(strike), 'strike'));
    putColumns.forEach((c) => tr.append(el('td', fmt(pair.put?.[c.key]), 'put')));
    return tr;
  }));
  $('tableWrap').hidden = false;
  // במסך צר: ממרכזים את עמודת מחיר המימוש בפעם הראשונה שמוצג חודש
  if (centered !== selected) {
    centered = selected;
    const wrap = $('tableWrap').getBoundingClientRect();
    const cell = $('chain').querySelector('th.strike').getBoundingClientRect();
    $('tableWrap').scrollBy({ left: cell.left + cell.width / 2 - (wrap.left + wrap.width / 2) });
  }
}

function showEmpty(reason) {
  $('summary').hidden = true;
  $('tableWrap').hidden = true;
  $('tabs').replaceChildren();
  if (reason) $('emptyReason').textContent = reason;
  $('empty').hidden = false;
}

function demoData() {
  const options = [];
  const now = new Date();
  const base = 4250;
  for (let i = 1; i <= 3; i += 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i + 1, 0));
    const month = d.toISOString().slice(0, 7);
    for (let strike = base - 100; strike <= base + 100; strike += 10) {
      for (const type of ['call', 'put']) {
        const intrinsic = Math.max(0, type === 'call' ? base - strike : strike - base);
        const timeValue = 40 * Math.sqrt(i) * Math.exp(-Math.abs(strike - base) / 90);
        const last = Math.round((intrinsic + timeValue) * MULTIPLIER);
        options.push({ type, strike, month, expiry: null, last, bid: last - 40, ask: last + 40, volume: Math.round(timeValue * 6) });
      }
    }
  }
  return { fetchedAt: null, indexValue: base, options };
}

$('demoBtn').addEventListener('click', () => {
  data = demoData();
  selected = null;
  $('demoBanner').hidden = false;
  render();
});

async function load() {
  if (!$('demoBanner').hidden) return;
  try {
    const response = await fetch(`data/options.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(String(response.status));
    const fresh = await response.json();
    if (!$('demoBanner').hidden) return;
    data = fresh;
    render();
  } catch (error) {
    if (!data) showEmpty('לא ניתן לטעון את קובץ הנתונים. נסו לרענן את הדף.');
  }
}

load();
setInterval(load, 5 * 60 * 1000);
