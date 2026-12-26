/* כלל הכניסה לפי סיכוי: גרף, טבלה וסליידרים.
   החישוב זהה לזה של הפאנל (maof-exec). ההגדרות נשמרות בדפדפן בלבד, במפתח maofRule,
   והסקריפט של maof-exec (אם מותקן) מעביר אותן לפאנל ובחזרה. שום דבר לא נשלח לשרת. */
(function () {
  "use strict";
  const DEFAULTS = { prob_max: 20, profit_at_max: 100, profit_min: 15, band_low_top: 5, band_mid_top: 15, band_low: true, band_mid: true, profit_after_fees: false };
  const SLIDERS = [
    ["prob_max", "סיכוי מקסימלי לכניסה", "%", 1, 50, 1, "כניסה רק כשסיכוי המימוש הנמכר עד הערך הזה. זו גם נקודת הייחוס של הרווח הנדרש: הזזה ימינה או שמאלה משנה את שיפוע הקו. הגדלה מתירה סיכוי גבוה יותר (בתוך הטווחים המופעלים) ומקטינה את הרווח הנדרש בכל סיכוי. הקטנה מחמירה."],
    ["profit_at_max", "רווח נדרש בסיכוי המקסימלי", "₪", 0, 500, 5, "הרווח הנדרש לחוזה (מחיר המכירה פחות הקנייה) כשהסיכוי שווה למקסימלי. בין 0% למקסימלי הדרישה עולה בקו ישר. הגדלה: פחות כניסות ורווח גבוה יותר. הקטנה: יותר כניסות."],
    ["profit_min", "רווח מינימום", "₪", 0, 100, 1, "הרווח הנדרש לחוזה בסיכוי קרוב ל-0, תחילת הקו. הגדלה מחמירה בעיקר במימושים הרחוקים. הקטנה מתירה כניסה ברווח קטן יותר. אם הוא גבוה מהרווח בסיכוי המקסימלי, הוא נדרש בכל סיכוי."],
  ];
  const BAND_NAME = { low: "נמוך", mid: "בינוני-נמוך", high: "מעל בינוני-נמוך" };
  const riskBand = (p, s) => p * 100 < s.band_low_top ? "low" : p * 100 <= s.band_mid_top + 1e-9 ? "mid" : "high";
  const requiredProfit = (p, s) => s.profit_min + Math.max(0, s.profit_at_max - s.profit_min) * Math.min(p * 100 / s.prob_max, 1);
  /* {need} כשמותרת כניסה, אחרת {why}. */
  function verdict(p, s) {
    if (p * 100 > s.prob_max + 1e-9) return { why: "אין כניסה (מעל " + s.prob_max + "%)" };
    const band = riskBand(p, s);
    if (band === "high" || !s["band_" + band]) return { why: "אין כניסה (טווח כבוי)" };
    return { need: Math.ceil(requiredProfit(p, s) - 1e-9) };
  }

  function stored() {
    try { return JSON.parse(localStorage.getItem("maofRule")) || {}; } catch (e) { return {}; }
  }
  const effective = o => {
    const s = { ...DEFAULTS };
    for (const [k, v] of Object.entries(DEFAULTS)) if (typeof o[k] === typeof v && (typeof v === "boolean" || (Number.isFinite(o[k]) && o[k] >= 0))) s[k] = o[k];
    return s;
  };
  let draft = {}, lastRaw = null;  // draft: ערכי סליידרים שעוד לא נשמרו
  const rule = () => effective({ ...stored(), ...draft });
  /* המרווח היחיד שנבחר: {cp, strike (המימוש הנמכר), month}, או null. */
  const picked = () => stored().only || null;

  const el = id => document.getElementById(id);
  const section = document.createElement("section");
  section.id = "ruleBox";
  section.innerHTML = `<style>
    .rsl{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:8px 0}
    .rsl .item{position:relative}.rsl label{font-size:13px}.rsl input[type=range]{width:100%;padding:0}
    .rsl .helptext{position:absolute;z-index:5;top:100%;right:0;left:0}
    .rsl .help:hover+.helptext[hidden]{display:block}
    .rtables{display:flex;flex-wrap:wrap;gap:12px}.rtables>div{flex:1;min-width:300px;max-height:430px;overflow:auto}
    .rtables th,.rtables td{padding:4px 3px;font-size:12px;white-space:normal}.rtables th{position:sticky;top:0;background:var(--card)}.rtables tr.rec td{font-weight:700;border-block:2px solid var(--ink)}.rtables tr.only td{outline:2px solid var(--s1);outline-offset:-2px}.rtables label.pick{flex-direction:row;justify-content:center;align-items:center;font-size:12px;color:var(--ink);cursor:pointer}
    #ruleChart{position:relative;direction:ltr;min-height:420px}#ruleChart svg{display:block;width:100%;height:auto}
    #ruleChart text{fill:var(--ink2);font-size:12px}
  </style>
  <h2 id="ruleTitle">כלל כניסה לפי סיכוי</h2>
  <div class="rsl">${SLIDERS.map(([k, label, unit, min, max, step, help]) => `<div class="item">
    <label for="r_${k}">${label}: <b id="rv_${k}"></b></label>
    <input type="range" id="r_${k}" data-rule="${k}" min="${min}" max="${max}" step="${step}">
    <button type="button" class="help" data-rhelp="${k}" aria-label="הסבר: ${label}" aria-expanded="false">ⓘ</button><div class="helptext" role="tooltip" hidden>${help}<br><b>ברירת מחדל: ${DEFAULTS[k]} ${unit}</b></div>
  </div>`).join("")}</div>
  <div class="row"><button type="button" id="ruleSave">שמור לדף ולפאנל</button><span id="ruleState" class="muted" aria-live="polite"></span></div>
  <div class="muted" id="ruleNote"></div>
  <div class="row"><span id="rulePicked"></span><button type="button" id="ruleAll" hidden>בטל בחירה (כל המימושים)</button></div>
  <div id="ruleChart"></div>
  <div class="rtables"><div id="ruleCall"></div><div id="rulePut"></div></div>`;
  const app = el("app");
  app.insertBefore(section, app.children[1] || null);

  const todayPlus = () => expiryList().find(d => d > todayUTC());
  /* המימושים משני צדי המדד, מהמדד והלאה, עד שהסיכוי זניח. */
  function sideRows(m, sign, index, rec, ymax) {
    const rows = [];
    let k = (sign > 0 ? Math.floor(index / 10) + 1 : Math.ceil(index / 10) - 1) * 10;
    for (let i = 0; i < 250 && k > 0; i++, k += sign * 10) {
      const p = m.prob(k);
      if (p < 0.005 && (!rec || (k - rec.level) * sign > 200)) break;
      if (p <= ymax) rows.push({ k, p });
    }
    return rows;
  }

  function chart(sides, recs, s, index, ymax, chosen) {
    const box = el("ruleChart"), W = Math.max(320, box.clientWidth || 1000), M = { l: 52, r: 16 };
    const top = { y: 24, h: 220 }, bottom = { y: 290, h: 110 }, H = 430;
    const all = [...sides.put, ...sides.call].sort((a, b) => a.k - b.k);
    if (all.length < 2) { box.innerHTML = '<div class="muted">אין מספיק מימושים לגרף.</div>'; return; }
    const lo = all[0].k, hi = all[all.length - 1].k, x = k => M.l + (k - lo) / (hi - lo) * (W - M.l - M.r);
    const y = p => top.y + top.h * (1 - p / ymax);
    const needs = all.map(r => verdict(r.p, s).need).filter(v => v !== undefined);
    const nmax = Math.max(...needs, s.profit_at_max, s.profit_min, 1) * 1.15, yn = v => bottom.y + bottom.h * (1 - v / nmax);
    let g = "";
    const rect = (y0, y1, color, label) => {
      g += `<rect x="${M.l}" y="${y1}" width="${W - M.l - M.r}" height="${Math.max(y0 - y1, 0)}" fill="${color}" opacity=".18"/>`;
      g += text(x(index) - 6, y1 + 13, label, "start");  // ליד המדד, שם אין קווים
    };
    const low = Math.min(s.band_low_top / 100, ymax), mid = Math.min(s.band_mid_top / 100, ymax);
    rect(y(0), y(low), "#46a758", "נמוך");
    rect(y(low), y(mid), "#f5d90a", "בינוני-נמוך");
    for (let p = 0; p <= ymax + 1e-9; p += 0.05) g += line(M.l, y(p), W - M.r, y(p), "var(--line)") + text(M.l - 6, y(p) + 4, Math.round(p * 100) + "%", "end");
    g += line(M.l, y(s.prob_max / 100), W - M.r, y(s.prob_max / 100), "var(--ink)", 'stroke-dasharray="6 4" data-max="1"');
    g += text(x(index) + 6, y(s.prob_max / 100) - 5, "מקסימום " + s.prob_max + "%", "end");
    for (const v of [0, Math.round(nmax / 2), Math.round(nmax)]) g += line(M.l, yn(v), W - M.r, yn(v), "var(--line)") + text(M.l - 6, yn(v) + 4, fmt(v) + " ₪", "end");
    for (const side of [sides.put, sides.call]) {
      const sorted = [...side].sort((a, b) => a.k - b.k);
      g += `<polyline fill="none" stroke="var(--s1)" stroke-width="2" points="${sorted.map(r => x(r.k).toFixed(1) + "," + y(r.p).toFixed(1)).join(" ")}"/>`;
      let run = [];
      const flush = () => { if (run.length) g += `<polyline data-need="1" fill="none" stroke="var(--s2)" stroke-width="2" points="${(run.length === 1 ? [run[0], run[0]] : run).join(" ")}"/>`; run = []; };
      for (const r of sorted) { const v = verdict(r.p, s).need; if (v === undefined) flush(); else run.push(x(r.k).toFixed(1) + "," + yn(v).toFixed(1)); }
      flush();
    }
    g += line(x(index), top.y, x(index), bottom.y + bottom.h, "var(--ink2)") + text(x(index), top.y - 8, "מדד " + fmt(Math.round(index)));
    recs.forEach((r, i) => {
      if (!r || r.level < lo || r.level > hi) return;
      g += line(x(r.level), top.y, x(r.level), bottom.y + bottom.h, "var(--ink)", 'stroke-dasharray="2 3"');
      g += text(Math.min(Math.max(x(r.level), M.l + 50), W - M.r - 56), top.y + top.h + 16, "המלצה " + (i ? "CALL " : "PUT ") + fmt(r.level));
    });
    for (let i = 0; i <= (W < 600 ? 2 : 6); i++) {
      const k = Math.round((lo + (hi - lo) * i / (W < 600 ? 2 : 6)) / 10) * 10;
      g += text(Math.min(Math.max(x(k), M.l + 14), W - M.r - 16), H - 8, fmt(k));
    }
    const mine = chosen && sides[chosen.cp === "C" ? "call" : "put"].find(r => r.k === chosen.strike);
    if (mine) g += `<circle data-only="1" cx="${x(mine.k)}" cy="${y(mine.p)}" r="6" fill="var(--s1)" stroke="var(--card)" stroke-width="2"/>`;
    g += text(M.l + 4, bottom.y - 10, "רווח נדרש לחוזה (₪)", "end") + text(M.l + 4, top.y - 8, "סיכוי", "end");
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="סיכוי ורווח נדרש לפי מחיר מימוש">${g}<line class="cross" y1="${top.y}" y2="${bottom.y + bottom.h}" stroke="var(--ink2)" stroke-dasharray="3 3" visibility="hidden"/></svg><div class="tip"></div>`;
    const svg = box.querySelector("svg"), tip = box.querySelector(".tip"), cross = box.querySelector(".cross");
    svg.onpointermove = svg.onpointerdown = e => {
      const b = svg.getBoundingClientRect(), vx = (e.clientX - b.left) / b.width * W;
      const r = all.reduce((a, c) => Math.abs(x(c.k) - vx) < Math.abs(x(a.k) - vx) ? c : a), v = verdict(r.p, s);
      cross.setAttribute("x1", x(r.k)); cross.setAttribute("x2", x(r.k)); cross.setAttribute("visibility", "visible");
      tip.innerHTML = (r.k > index ? "CALL " : "PUT ") + num(fmt(r.k)) + "<br>סיכוי " + pct(r.p) + " · " + BAND_NAME[riskBand(r.p, s)] + "<br>" + (v.why || "רווח נדרש " + fmt(v.need) + " ₪");
      tip.style.display = "block";
      const px = x(r.k) / W * b.width;
      tip.style.left = Math.max(0, Math.min(px > b.width / 2 ? px - tip.offsetWidth - 10 : px + 10, b.width - tip.offsetWidth)) + "px";
    };
    svg.onpointerleave = () => { tip.style.display = "none"; cross.setAttribute("visibility", "hidden"); };
  }

  function table(id, name, rows, rec, s, index, cp, chosen) {
    el(id).innerHTML = `<table><thead><tr><th>${name}: מימוש</th><th>מרחק מהמדד</th><th>סיכוי</th><th>טווח סיכון</th><th>רווח מינימלי נדרש</th></tr></thead><tbody>` +
      rows.map(r => {
        const v = verdict(r.p, s), band = riskBand(r.p, s), isRec = rec && rec.level === r.k, isOnly = chosen?.cp === cp && chosen.strike === r.k;
        return `<tr data-k="${r.k}" class="${isRec ? "rec" : ""}${isOnly ? " only" : ""}"><td><label class="pick"><input type="radio" name="ruleOnly" data-only="${cp}:${r.k}"${isOnly ? " checked" : ""} aria-label="בחר רק את ${name} ${r.k}"> ${num(fmt(r.k))}</label>${isRec ? " · המלצה" : ""}</td><td>${num(fmt(Math.round(r.k - index)))} (${num(sgn(r.k / index - 1, 1))})</td><td>${pct(r.p)}</td><td class="${band === "high" ? "" : band === "low" ? "lo" : "mid"}">${BAND_NAME[band]}</td><td>${v.why ? '<span class="muted">' + v.why + "</span>" : "<b>" + fmt(v.need) + " ₪</b>"}</td></tr>`;
      }).join("") + "</tbody></table>";
  }

  function controls() {
    const s = rule();
    for (const [k, , unit, , max] of SLIDERS) {
      const input = el("r_" + k);
      input.max = Math.max(max, s[k]);
      input.value = s[k];
      el("rv_" + k).textContent = fmt(s[k]) + " " + unit;
    }
    el("ruleNote").textContent = "טווחים: נמוך מתחת ל-" + s.band_low_top + "% (" + (s.band_low ? "מופעל" : "כבוי") + "), בינוני-נמוך עד " + s.band_mid_top + "% (" +
      (s.band_mid ? "מופעל" : "כבוי") + "). הרווח " + (s.profit_after_fees ? "אחרי" : "לפני") + " עמלות. את אלה משנים בפאנל. הפאנל דורש גם מרחק מההמלצה (ברירת מחדל 150 נק').";
  }

  window.ruleRender = function () {
    controls();
    if (!series.length || cur() <= 0) return;
    const expiry = todayPlus();
    if (!expiry) return;
    const s = rule(), m = model(Math.max(tradingDays(expiry), 1)), index = cur(), recs = recommend(m);
    const ymax = Math.min(0.5, Math.ceil(Math.max(25, s.prob_max + 5, s.band_mid_top + 5) / 5) * 0.05);
    const sides = { put: sideRows(m, -1, index, recs[0], ymax), call: sideRows(m, 1, index, recs[1], ymax) };
    const month = monthKey(expiry), chosen = picked()?.month === month ? picked() : null;
    el("ruleAll").hidden = !picked();
    el("rulePicked").textContent = chosen ? "נבחר מרווח אחד: " + (chosen.cp === "C" ? "CALL " : "PUT ") + fmt(chosen.strike) + " (הגנה " + fmt(chosen.strike + (chosen.cp === "C" ? 10 : -10)) + "). הפאנל יציע כניסה רק בו."
      : picked() ? "יש בחירה שמורה לפקיעה " + picked().month + ", והיא לא חלה כאן." : "כל המימושים. לבחירת מרווח אחד סמן את העיגול ליד המימוש בטבלה.";
    el("ruleTitle").textContent = "כלל כניסה לפי סיכוי – פקיעה חודשית " + dstr(expiry);
    chart(sides, recs, s, index, ymax, chosen);
    // הגלילה של הטבלאות נשמרת בין רינדורים.
    for (const [id, name, side, rec, cp] of [["ruleCall", "CALL", sides.call, recs[1], "C"], ["rulePut", "PUT", sides.put, recs[0], "P"]]) {
      const top = el(id).scrollTop;
      table(id, name, side, rec, s, index, cp, chosen);
      el(id).scrollTop = top;
    }
  };

  let frame = 0;
  section.addEventListener("input", e => {
    const key = e.target.dataset.rule;
    if (!key) return;
    draft[key] = Number(e.target.value);
    el("ruleState").textContent = "יש שינויים שלא נשמרו";
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(window.ruleRender);
  });
  /* הבחירה נשמרת מיד, בלי לשמור את הסליידרים שעוד לא נשמרו. */
  function pick(only) {
    try { localStorage.setItem("maofRule", JSON.stringify({ ...stored(), only, savedAt: Date.now() })); } catch (e) { el("ruleState").textContent = "לא ניתן לשמור בדפדפן הזה"; return; }
    lastRaw = localStorage.getItem("maofRule");
    el("ruleState").textContent = document.documentElement.dataset.maofExec ? "הבחירה נשמרה ועוברת לפאנל." : "הבחירה נשמרה בדפדפן הזה. הסקריפט של maof-exec לא זוהה בדף.";
    window.ruleRender();
  }
  section.addEventListener("change", e => {
    if (!e.target.dataset.only) return;
    const [cp, strike] = e.target.dataset.only.split(":");
    pick({ cp, strike: Number(strike), month: monthKey(todayPlus()) });
  });
  el("ruleAll").onclick = () => pick(null);
  el("ruleSave").onclick = () => {
    const savedAt = Date.now(), next = { ...stored(), ...draft, savedAt };
    for (const [k] of SLIDERS) next[k] = effective(next)[k];
    try { localStorage.setItem("maofRule", JSON.stringify(next)); } catch (e) { el("ruleState").textContent = "לא ניתן לשמור בדפדפן הזה"; return; }
    draft = {};
    lastRaw = localStorage.getItem("maofRule");
    el("ruleState").textContent = "שומר…";
    let tries = 0;
    const wait = setInterval(() => {
      const ok = document.documentElement.dataset.maofRuleAt === String(savedAt);
      if (!ok && ++tries < 12) return;
      clearInterval(wait);
      el("ruleState").textContent = ok ? "נשמר. הפאנל ב-Spark משתמש בערכים האלה." :
        "נשמר בדפדפן הזה בלבד. הסקריפט של maof-exec (1.3.0 ומעלה) לא זוהה בדף, ולכן הפאנל עוד לא קיבל.";
    }, 250);
  };
  section.addEventListener("click", e => {
    const button = e.target.closest("[data-rhelp]");
    for (const b of section.querySelectorAll("[data-rhelp]")) {
      const open = b === button && b.nextElementSibling.hidden;
      b.nextElementSibling.hidden = !open;
      b.setAttribute("aria-expanded", String(open));
    }
  });
  // שינוי שהגיע מהפאנל (דרך הסקריפט) או מלשונית אחרת. שינויים שלא נשמרו לא נדרסים.
  setInterval(() => {
    const raw = localStorage.getItem("maofRule");
    if (raw === lastRaw) return;
    lastRaw = raw;
    window.ruleRender();
  }, 1000);
  addEventListener("resize", () => setTimeout(window.ruleRender, 200));
  window.ruleRender();
})();
