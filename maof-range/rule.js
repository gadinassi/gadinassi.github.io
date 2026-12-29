/* כלל הכניסה לפי סיכוי: כרטיסי ההמלצה, הסליידרים, הגרף והטבלה.
   החישוב זהה לזה של הפאנל (maof-exec). ההגדרות נשמרות בדפדפן בלבד, במפתח maofRule,
   והסקריפט של maof-exec (אם מותקן) מעביר אותן לפאנל ובחזרה. שום דבר לא נשלח לשרת. */
(function () {
  "use strict";
  const DEFAULTS = { prob_max: 20, profit_at_max: 100, profit_min: 15, band_low_top: 5, band_mid_top: 15, band_low: true, band_mid: true, profit_after_fees: false };
  const DISTANCE = 150;  // ברירת המחדל של "נקודות מעבר להמלצה" בפאנל
  const SLIDERS = [
    ["prob_max", "סיכוי מקסימלי לכניסה", "%", 1, 50, 1, "כניסה רק כשסיכוי המימוש הנמכר עד הערך הזה. זו גם נקודת הייחוס של הרווח הנדרש. הקטנה מחמירה. הגדלה לא פותחת כניסות מעל הטווחים המותרים."],
    ["profit_at_max", "רווח נדרש בסיכוי המקסימלי", "₪", 0, 500, 5, "הרווח הנדרש לחוזה (מחיר המכירה פחות הקנייה) כשהסיכוי שווה למקסימלי. בין 0% למקסימלי הדרישה עולה בקו ישר. הגדלה: פחות כניסות ורווח גבוה יותר."],
    ["profit_min", "רווח מינימום", "₪", 0, 100, 1, "הרווח הנדרש לחוזה בסיכוי קרוב ל-0. הגדלה מחמירה בעיקר במימושים הרחוקים. אם הוא גבוה מהרווח בסיכוי המקסימלי, הוא נדרש בכל סיכוי."],
  ];
  const BAND_NAME = { low: "נמוך", mid: "בינוני-נמוך", high: "מעל בינוני-נמוך" };
  const riskBand = (p, s) => p * 100 < s.band_low_top ? "low" : p * 100 <= s.band_mid_top + 1e-9 ? "mid" : "high";
  const requiredProfit = (p, s) => Math.max(fromPanel("maofFloor"), s.profit_min + Math.max(0, s.profit_at_max - s.profit_min) * Math.min(p * 100 / s.prob_max, 1) + extra());
  const fromPanel = key => Math.max(0, Number(document.documentElement.dataset[key]) || 0);
  // תוספת לרווח הנדרש שנקבעה בפאנל. מגיעה מהסקריפט, ובלעדיו 0.
  const extra = () => fromPanel("maofExtra");
  // מרחק מינימלי מהמדד באחוזים, אם הופעל בפאנל.
  const nearIndex = (k, sign, index) => (k - index) * sign / index * 100 < fromPanel("maofIndexPct") - 1e-9;
  /* {need} כשמותרת כניסה, אחרת {why}. */
  function verdict(p, s) {
    if (p * 100 > s.prob_max + 1e-9) return { why: "אין כניסה: מעל " + s.prob_max + "%" };
    const band = riskBand(p, s);
    if (band === "high") return { why: "אין כניסה: מעל " + s.band_mid_top + "%" };
    if (!s["band_" + band]) return { why: "אין כניסה: " + BAND_NAME[band] + " לא מסומן" };
    return { need: Math.ceil(requiredProfit(p, s) - 1e-9) };
  }

  function stored() {
    try { return JSON.parse(localStorage.getItem("maofRule")) || {}; } catch (e) { return {}; }
  }
  const effective = o => {
    const s = { ...DEFAULTS };
    for (const [k, v] of Object.entries(DEFAULTS)) if (typeof o[k] === typeof v && (typeof v === "boolean" || (Number.isFinite(o[k]) && o[k] >= 0))) s[k] = o[k];
    // picks: כמה מרווחים. only: הבחירה היחידה של גרסה קודמת.
    s.picks = Array.isArray(o.picks) ? o.picks : o.only ? [o.only] : [];
    return s;
  };
  let draft = {}, lastRaw = null, saving = false;  // draft: שינויים שעוד לא נשמרו
  const rule = () => effective({ ...stored(), ...draft });
  const MAX_PICKS = 20;  // כמו בפאנל
  const dirty = () => {
    const a = effective(stored()), b = rule();
    return Object.keys(b).some(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  };

  const el = id => document.getElementById(id);
  const root = document.documentElement;
  const distance = () => Number(root.dataset.maofDistance || DISTANCE);
  const versionParts = v => String(v).split(".").map(Number).concat(0);
  const olderThan = minor => root.dataset.maofExec && (([a, b]) => a < 1 || (a === 1 && b < minor))(versionParts(root.dataset.maofExec));

  el("ruleSliders").innerHTML = SLIDERS.map(([k, label, unit, min, max, step, help]) => `<div class="item">
    <label for="r_${k}">${label}: <b id="rv_${k}"></b></label>
    <input type="range" id="r_${k}" data-rule="${k}" min="${min}" max="${max}" step="${step}">
    <button type="button" class="help" data-rhelp="${k}" aria-label="הסבר: ${label}" aria-expanded="false">ⓘ</button><div class="helptext" role="tooltip" hidden>${help}<br><b>ברירת מחדל: ${DEFAULTS[k]} ${unit}</b></div>
  </div>`).join("");

  /* המימושים משני צדי המדד, מהמדד והלאה, עד שהסיכוי זניח. */
  function sideRows(m, sign, index, rec) {
    const rows = [];
    let k = (sign > 0 ? Math.floor(index / 10) + 1 : Math.ceil(index / 10) - 1) * 10;
    for (let i = 0; i < 250 && k > 0; i++, k += sign * 10) {
      const p = m.prob(k);
      if (p < 0.005 && (!rec || (k - rec.level) * sign > distance() + 50)) break;
      rows.push({ k, p, nearIndex: nearIndex(k, sign, index), near: (!!rec && (k - rec.level) * sign < distance()) || nearIndex(k, sign, index) });
    }
    return rows;
  }

  function cards(expiry, m, recs, s, index, sides) {
    el("recCards").innerHTML = [["CALL", "C", 1, recs[1], sides.call], ["PUT", "P", -1, recs[0], sides.put]].map(([type, cp, sign, rec, rows]) => {
      if (!rec) return `<div class="card"><b>${type}</b><p>אין אזור ירוק בהגדרות האלה.</p></div>`;
      const v = verdict(rec.p, s), from = rows.find(r => !r.near && !verdict(r.p, s).why);
      return `<div class="card" data-side="${cp}"><div class="muted">${type} – המלצה ${sign > 0 ? "בעלייה" : "בירידה"}</div>
        <div class="strike num">${fmt(rec.level)}</div>
        <p>${num(sgn(rec.d, 1))} מהמדד (${num(fmt(Math.round(Math.abs(rec.level - index))))} נק') · סיכוי לפקוע ${sign > 0 ? "מעל" : "מתחת"}: <b>${pct(rec.p)}</b></p>
        <p>זו נקודת ייחוס. הפאנל נכנס רק ${fmt(distance())} נק' ומעלה מעבר לה${fromPanel("maofIndexPct") ? `, ולפחות ${fromPanel("maofIndexPct")}% מהמדד` : ""}.</p>
        <p class="entry">${from ? `כניסה ${sign > 0 ? "מ-" : "עד "}<b>${num(fmt(from.k))}</b>: סיכוי ${pct(from.p)}, רווח נדרש <b class="good">${fmt(verdict(from.p, s).need)} ₪</b>` : '<span class="bad">אין כרגע כניסה לפי הכלל.</span>'}</p>
        <p class="muted">לפי הסיכוי בלבד, במימוש ההמלצה עצמו: ${v.why || "רווח נדרש " + fmt(v.need) + " ₪"}</p>
        ${paperRows(cp, expiry, rec.level)}</div>`;
    }).join("");
  }

  function chart(sides, recs, s, index, ymax, chosen) {
    const box = el("ruleChart"), W = Math.max(300, box.clientWidth || 900), M = { l: 46, r: 10 };
    const top = { y: 24, h: 220 }, bottom = { y: 290, h: 110 }, H = 430;
    const all = [...sides.put, ...sides.call].filter(r => r.p <= ymax).sort((a, b) => a.k - b.k);
    if (all.length < 2) { box.innerHTML = '<div class="muted">אין מספיק מימושים לגרף.</div>'; return; }
    const lo = all[0].k, hi = all[all.length - 1].k, x = k => M.l + (k - lo) / (hi - lo) * (W - M.l - M.r);
    const y = p => top.y + top.h * (1 - p / ymax);
    const needs = all.map(r => verdict(r.p, s).need).filter(v => v !== undefined);
    const nmax = Math.max(...needs, s.profit_at_max + extra(), s.profit_min + extra(), fromPanel("maofFloor"), 1) * 1.15, yn = v => bottom.y + bottom.h * (1 - v / nmax);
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
    g += text(M.l + 6, y(s.prob_max / 100) - 5, "מקסימום " + s.prob_max + "%", "end");
    for (const v of [0, Math.round(nmax / 2), Math.round(nmax)]) g += line(M.l, yn(v), W - M.r, yn(v), "var(--line)") + text(M.l - 6, yn(v) + 4, fmt(v), "end");
    for (const side of [sides.put, sides.call]) {
      const sorted = side.filter(r => r.p <= ymax).sort((a, b) => a.k - b.k);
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
      g += text(Math.min(Math.max(x(r.level), M.l + 50), W - M.r - 50), top.y + top.h + 16, "המלצה " + fmt(r.level));
    });
    const ticks = W < 600 ? 2 : 6;
    for (let i = 0; i <= ticks; i++) {
      const k = Math.round((lo + (hi - lo) * i / ticks) / 10) * 10;
      g += text(Math.min(Math.max(x(k), M.l + 14), W - M.r - 18), H - 8, fmt(k));
    }
    for (const pick of chosen) {
      const mine = sides[pick.cp === "C" ? "call" : "put"].find(r => r.k === pick.strike && r.p <= ymax);
      if (mine) g += `<circle data-only="1" cx="${x(mine.k)}" cy="${y(mine.p)}" r="6" fill="var(--s1)" stroke="var(--card)" stroke-width="2"/>`;
    }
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
    const all = el("ruleShowAll").checked;
    const picked = k => chosen.some(p => p.cp === cp && p.strike === k);
    const shown = rows.filter(r => {
      const mine = picked(r.k);
      return all || mine || rec?.level === r.k || (!r.near && !verdict(r.p, s).why);
    });
    el(id).innerHTML = `<table><thead><tr><th>${name}</th><th>מרחק</th><th>סיכוי</th><th>רווח נדרש</th></tr></thead><tbody>` +
      shown.map(r => {
        const v = verdict(r.p, s), band = riskBand(r.p, s), isRec = rec && rec.level === r.k, isOnly = picked(r.k);
        return `<tr data-k="${r.k}" class="${isRec ? "rec" : ""}${isOnly ? " only" : ""}${r.near && !isOnly && !isRec ? " near" : ""}"><td><label class="pick"><input type="checkbox" data-only="${cp}:${r.k}"${isOnly ? " checked" : ""}${r.near && !isOnly ? " disabled" : ""} aria-label="בחר את ${name} ${r.k}"> ${num(fmt(r.k))}</label>${isRec ? "<small>המלצה</small>" : r.near ? `<small>${r.nearIndex ? "קרוב למדד" : "קרוב להמלצה"}</small>` : ""}</td><td>${num(fmt(Math.round(r.k - index)))}<small>${num(sgn(r.k / index - 1, 1))}</small></td><td class="${band === "high" ? "" : band === "low" ? "lo" : "mid"}">${pct(r.p)}<small>${BAND_NAME[band]}</small></td><td>${v.why ? '<span class="muted">' + v.why + "</span>" : "<b>" + fmt(v.need) + " ₪</b>"}</td></tr>`;
      }).join("") + "</tbody></table>" + (shown.some(r => !r.near && !verdict(r.p, s).why) ? "" : `<p class="warn">אין מימוש ${name} שעומד בכלל. בדוק את הטווחים המותרים ואת הסיכוי המקסימלי.</p>`);
  }

  function controls() {
    const s = rule();
    for (const [k, , unit, , max] of SLIDERS) {
      const input = el("r_" + k);
      input.max = Math.max(max, s[k]);
      input.value = s[k];
      el("rv_" + k).textContent = fmt(s[k]) + " " + unit;
    }
    el("r_band_low").checked = s.band_low;
    el("r_band_mid").checked = s.band_mid;
    el("lbl_low").textContent = "נמוך (מתחת ל-" + s.band_low_top + "%)";
    el("lbl_mid").textContent = "בינוני-נמוך (עד " + s.band_mid_top + "%)";
    const notes = [];
    if (!s.band_low && !s.band_mid) notes.push("שני הטווחים לא מסומנים, ולכן אין אף כניסה.");
    if (s.prob_max > s.band_mid_top) notes.push("מעל " + s.band_mid_top + "% אין כניסה גם אם הסיכוי המקסימלי גבוה יותר.");
    notes.push("הרווח הנדרש הוא " + (s.profit_after_fees ? "אחרי" : "לפני") + " עמלות" + (extra() ? ", כולל תוספת של " + fmt(extra()) + " ₪ שנקבעה בפאנל" : "") + (fromPanel("maofFloor") ? ", ולא פחות מ-" + fmt(fromPanel("maofFloor")) + " ₪." : "."));
    if (olderThan(10) && s.picks.length) notes.push("⚠ הסקריפט המותקן ישן ולא מכיר בחירה מרובה: הפאנל לא מוגבל לנבחרים. עדכן ל-1.10.0.");
    if (olderThan(5)) notes.push("הסקריפט המותקן ישן: סימון הטווחים יעבור לפאנל רק אחרי עדכון ל-1.5.0.");
    if (root.dataset.maofExec && !olderThan(14)) notes.unshift("ספי הכלל משתנים רק בהגדרות הפאנל ב-Spark. כאן הסליידרים לניסוי, ו\"שמור\" מעביר לפאנל רק את בחירת המרווחים.");
    el("ruleNote").textContent = notes.join(" ");
    const changed = dirty();
    el("ruleSave").disabled = !changed;
    el("ruleSave").parentElement.classList.toggle("dirty", changed);
    el("ruleUndo").hidden = !changed;
    if (changed) el("ruleState").textContent = "יש שינויים שלא נשמרו";
    else if (el("ruleState").textContent === "יש שינויים שלא נשמרו") el("ruleState").textContent = "";
  }

  window.ruleRender = function () {
    controls();
    if (!series.length || cur() <= 0) return;
    const expiry = nextExpiry();
    const s = rule(), m = model(daysTo(expiry)), index = cur(), recs = recommend(m);
    const ymax = Math.min(0.5, Math.ceil(Math.max(25, s.prob_max + 5, s.band_mid_top + 5) / 5) * 0.05);
    const sides = { put: sideRows(m, -1, index, recs[0]), call: sideRows(m, 1, index, recs[1]) };
    const chosen = s.picks.filter(p => p.month === monthKey(expiry)), elsewhere = s.picks.length - chosen.length;
    el("ruleAll").hidden = !s.picks.length;
    // כל מרווח נבחר עם סטטוס משלו: מה שאפשר לבדוק בדף. ציטוטים, תקציב ובטחונות נבדקים רק בפאנל.
    let bad = false;
    const lines = chosen.map(p => {
      const call = p.cp === "C", rec = recs[call ? 1 : 0], v = verdict(m.prob(p.strike), s);
      const name = (call ? "CALL " : "PUT ") + fmt(p.strike) + " (הגנה " + fmt(p.strike + (call ? 10 : -10)) + ")";
      let status;
      if (rec && (p.strike - rec.level) * (call ? 1 : -1) < distance()) status = "⛔ קרוב מדי להמלצה " + fmt(rec.level) + " (נדרשות " + fmt(distance()) + " נקודות מעבר לה), ולכן אין כניסה בו.";
      else if (!rec) status = "⛔ אין המלצה לבדיקת המרחק.";
      else if (v.why) status = "⛔ " + v.why + ".";
      else status = "עומד במרחק ובסיכוי. רווח נדרש " + fmt(v.need) + " ₪.";
      bad = bad || status.startsWith("⛔");
      return `<li data-picked="${p.cp}:${p.strike}"><b>${num(name)}</b>: ${status} <button type="button" data-unpick="${p.cp}:${p.strike}">הסר</button></li>`;
    });
    const other = elsewhere ? `<div class="muted">${elsewhere} בחירות שמורות לפקיעה אחרת, ולא חלות כאן.</div>` : "";
    const html = (chosen.length ? `<div>נבחרו ${chosen.length} מרווחים. הפאנל ייכנס רק בהם, ואם אחד חסום לא ייכנס באף אחד.</div><ul>${lines.join("")}</ul>`
      + '<div class="muted">ציטוט, זיכוי, תקציב, בטחונות ומגבלות כמות נבדקים בפאנל ב-Spark.</div>' : "<div>כל המימושים (אפשר לסמן כמה מרווחים בטבלה).</div>") + other;
    if (el("rulePicked").innerHTML !== html) el("rulePicked").innerHTML = html;
    el("rulePicked").className = bad ? "bad" : "";
    el("ruleTitle").textContent = "כלל כניסה – פקיעה " + dstr(expiry);
    cards(expiry, m, recs, s, index, sides);
    chart(sides, recs, s, index, ymax, chosen);
    // הגלילה של הטבלאות נשמרת בין רינדורים.
    for (const [id, name, side, rec, cp] of [["ruleCall", "CALL", sides.call, recs[1], "C"], ["rulePut", "PUT", sides.put, recs[0], "P"]]) {
      const top = el(id).scrollTop;
      table(id, name, side, rec, s, index, cp, chosen);
      el(id).scrollTop = top;
    }
  };

  let frame = 0;
  const redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(window.ruleRender); };
  const change = changes => { Object.assign(draft, changes); saving = false; el("ruleState").textContent = ""; redraw(); };
  el("ruleSliders").addEventListener("input", e => {
    if (e.target.dataset.rule) change({ [e.target.dataset.rule]: Number(e.target.value) });
  });
  el("rule").addEventListener("change", e => {
    if (e.target.dataset.band) change({ [e.target.dataset.band]: e.target.checked });
  });
  el("ruleTable").addEventListener("change", e => {
    if (e.target.id === "ruleShowAll") return redraw();
    if (e.target.dataset.only) togglePick(e.target.dataset.only, e.target.checked);
  });
  function togglePick(chosen, on) {
    const [cp, text] = chosen.split(":"), strike = Number(text), month = monthKey(nextExpiry());
    const rest = rule().picks.filter(p => !(p.cp === cp && p.strike === strike && p.month === month));
    if (on && rest.length >= MAX_PICKS) { el("ruleState").textContent = "אפשר לבחור עד " + MAX_PICKS + " מרווחים"; return redraw(); }
    change({ picks: on ? [...rest, { cp, strike, month }] : rest });
  }
  el("rulePicked").addEventListener("click", e => { if (e.target.dataset.unpick) togglePick(e.target.dataset.unpick, false); });
  el("ruleAll").onclick = () => change({ picks: [] });
  el("ruleUndo").onclick = () => { draft = {}; el("ruleState").textContent = ""; window.ruleRender(); };
  el("ruleSave").onclick = () => {
    const savedAt = Date.now(), next = { ...stored(), ...draft, savedAt };
    for (const k of Object.keys(DEFAULTS)) next[k] = effective(next)[k];
    next.picks = effective(next).picks;
    delete next.only;
    try { localStorage.setItem("maofRule", JSON.stringify(next)); } catch (e) { el("ruleState").textContent = "לא ניתן לשמור בדפדפן הזה"; return; }
    draft = {};
    window.ruleRender();
    saving = true;
    el("ruleState").textContent = "שומר…";
    let tries = 0;
    const wait = setInterval(() => {
      const ok = root.dataset.maofRuleAt === String(savedAt);
      if (!ok && ++tries < 12) return;
      clearInterval(wait);
      if (!saving) return;
      el("ruleState").textContent = !ok ? "נשמר בדפדפן הזה. הפאנל לא מחובר כאן." : olderThan(14) ? "נשמר, גם לפאנל ב-Spark." : "הבחירה עברה לפאנל. הספים נשארים כמו בפאנל.";
    }, 250);
  };
  el("ruleSliders").addEventListener("click", e => {
    const button = e.target.closest("[data-rhelp]");
    for (const b of el("ruleSliders").querySelectorAll("[data-rhelp]")) {
      const open = b === button && b.nextElementSibling.hidden;
      b.nextElementSibling.hidden = !open;
      b.setAttribute("aria-expanded", String(open));
    }
  });
  // שינוי שהגיע מהפאנל (דרך הסקריפט) או מלשונית אחרת. שינויים שלא נשמרו לא נדרסים.
  const shared = () => localStorage.getItem("maofRule") + root.dataset.maofDistance + "|" + root.dataset.maofExtra + "|" + root.dataset.maofFloor + "|" + root.dataset.maofIndexPct + "|" + root.dataset.maofExec;
  lastRaw = shared();
  setInterval(() => {
    const raw = shared();
    if (raw === lastRaw) return;
    lastRaw = raw;
    window.ruleRender();
  }, 1000);
  addEventListener("resize", () => setTimeout(window.ruleRender, 200));
  window.ruleRender();
})();
