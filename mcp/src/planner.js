// The planner's data model, for the MCP server.
//
// This mirrors the rules in the web app's js/core.js (eff, makeOps, repairDay, isEmptyDay) so a
// change made here looks exactly like the same change made by tapping in the app. It is a copy on
// purpose: the server only depends on the stored data format, not on the app's code, so the
// front end can be rewritten without touching this. If the stored format ever changes, change it here too.
//
// Stored format (all times are minutes after midnight, 0 to 1440):
//   routine ("base"): [{ id, s, e, a: name, c: category, n: note, skip?,
//              dw?: weekdays it happens on (0 Sunday to 6 Saturday; missing means every day),
//              wk?: every other week, the first day (YYYY-MM-DD) of a week it happens in }]
//   a day: { ov: { [routineBlockId]: { s?, e?, a?, c?, n?, skip?, hide? } },
//            add: [{ id, s, e, a, c, n, skip?, of?: routineBlockId }],
//            done: { [blockId]: true },
//            pri: [{ t: text, d: done, at: blockId or "" }] x3,
//            bed?: lights out just for this day, in minutes (after 1440 means after midnight) }

export const F = ["s", "e", "a", "c", "n"];
export const DEFAULT_CAT = "Buffer / Open";

export const blankPri = () => ({ t: "", d: false, at: "" });
export const blankDay = () => ({ ov: {}, add: [], done: {}, pri: [blankPri(), blankPri(), blankPri()] });

export function repairDay(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) d = blankDay();
  if (!Array.isArray(d.add)) d.add = [];
  if (!d.ov || typeof d.ov !== "object") d.ov = {};
  if (!d.done || typeof d.done !== "object") d.done = {};
  if (!Array.isArray(d.pri)) d.pri = blankDay().pri;
  while (d.pri.length < 3) d.pri.push(blankPri());
  d.pri.forEach((p, i) => {
    if (!p || typeof p !== "object") d.pri[i] = p = blankPri();
    p.t = String(p.t ?? "");
    p.at = p.at == null ? "" : String(p.at);
  });
  return d;
}

export function repairBase(base) {
  if (!Array.isArray(base)) return [];
  return base
    .filter(b => b && typeof b === "object" && b.id && Number.isFinite(b.s) && Number.isFinite(b.e))
    .map(b => ({ ...b, a: String(b.a ?? ""), c: String(b.c ?? DEFAULT_CAT), n: String(b.n ?? "") }));
}

export const isEmptyDay = d => !d || (!Number.isFinite(d.bed) && !Object.keys(d.ov || {}).length && !(d.add || []).length &&
  !Object.keys(d.done || {}).length && !(d.pri || []).some(p => p && (p.t || p.d)));

/* ---------- which days a routine block happens on (mirrors js/core.js) ---------- */
const ALLW = [0, 1, 2, 3, 4, 5, 6];
const dayNo = k => Math.round(Date.UTC(...k.split("-").map((x, i) => i === 1 ? x - 1 : +x)) / 864e5);
const daysOf = b => Array.isArray(b.dw) && b.dw.length ? b.dw : ALLW;
const weekOn = (b, k) => !b.wk || ((Math.floor((dayNo(k) - dayNo(b.wk)) / 7) % 2) + 2) % 2 === 0;
export const onDate = k => { const w = parseKey(k).getDay(); return b => daysOf(b).includes(w) && weekOn(b, k); };
// Could two routine blocks ever land on the same day? Only then does one make room for the other.
export const shareDay = (x, y) => {
  if (!daysOf(x).some(w => daysOf(y).includes(w))) return false;
  if (x.wk && y.wk && Math.abs(Math.floor((dayNo(x.wk) - dayNo(y.wk)) / 7)) % 2 === 1) return false;
  return true;
};
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const daysText = b => (b.dw ? b.dw.map(w => WD[w]).join(", ") : "every day") + (b.wk ? `, every other week (weeks starting ${b.wk}, then every 2 weeks)` : "");

// The blocks a day actually shows: the routine with the day's changes laid over it, plus blocks added just for that day.
// on, if given, picks the routine blocks that happen that day (onDate).
export function eff(base, d, withDay, on) {
  const out = [];
  if (on) base = base.filter(on);
  base.forEach(b => {
    const o = withDay && d.ov[b.id];
    if (!o) { out.push({ ...b, kind: "base" }); return; }
    if (o.hide) return;
    const x = { ...b, ...o, kind: "base", was: b };
    x.ed = F.some(f => f in o && o[f] !== b[f]);
    out.push(x);
  });
  if (withDay) (d.add || []).forEach(b => {
    const w = b.of && base.find(x => x.id === b.of);
    out.push({ ...b, kind: "add", ed: true, added: !w, was: w || undefined });
  });
  return out.filter(b => b.e > b.s).sort((x, y) => x.s - y.s || x.e - y.e);
}

// Ids with a random tail, so they never clash with ids a device mints at the same time.
export const newId = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// The same edit operations the app uses, aimed at one day's changes (inDay) or at the routine.
// st = { base: [...] }, d = a repaired day.
export function makeOps(st, d, inDay, on) {
  const list = () => eff(st.base, d, inDay, inDay ? on : null);
  const baseOf = id => st.base.find(b => b.id === id);
  function update(id, f) {
    if (!inDay) { Object.assign(baseOf(id), f); const b = baseOf(id); if (!b.skip) delete b.skip; return; }
    const a = d.add.find(b => b.id === id);
    if (a) { Object.assign(a, f); if (!a.skip) delete a.skip; return; }
    const b = baseOf(id), o = { ...(d.ov[id] || {}), ...f };
    delete o.hide;
    F.forEach(k => { if (k in o && o[k] === b[k]) delete o[k]; });
    if (!o.skip) delete o.skip;
    if (Object.keys(o).length) d.ov[id] = o; else delete d.ov[id];
  }
  function remove(id) {
    if (!inDay) { st.base = st.base.filter(b => b.id !== id); return; }
    if (d.add.some(b => b.id === id)) d.add = d.add.filter(b => b.id !== id); else d.ov[id] = { hide: true };
    delete d.done[id];
  }
  function add(f) {
    const b = { id: newId(), s: f.s, e: f.e, a: f.a, c: f.c, n: f.n || "" };
    if (f.skip) b.skip = true;
    if (inDay && f.of) b.of = f.of;
    if (!inDay && Array.isArray(f.dw) && f.dw.length && f.dw.length < 7) b.dw = [...f.dw];
    if (!inDay && f.wk) b.wk = f.wk;
    (inDay ? d.add : st.base).push(b);
    return b.id;
  }
  // Make room for s..e: blocks it fully covers go, blocks it cuts into are shortened, a block it lands inside is split in two.
  // In the routine, like gives the days the new time is for ({ dw, wk }; none means every day): blocks on other days stay.
  function carve(s, e, keep, like) {
    list().forEach(y => {
      if (y.id === keep || y.s >= e || y.e <= s) return;
      if (!inDay && !shareDay(y, like || {})) return;
      if (y.s >= s && y.e <= e) remove(y.id);
      else if (y.s < s && y.e > e) {
        update(y.id, { e: s });
        const nb = add({ ...y, s: e, of: y.kind === "base" ? y.id : y.of });
        if (inDay && d.done[y.id]) d.done[nb] = true;
      } else if (y.s < s) update(y.id, { e: s });
      else update(y.id, { s: e });
    });
  }
  return { update, remove, add, carve, list, baseOf };
}

// Drop Top 3 pins whose block no longer exists on that day.
export function tidyPins(base, d, on) {
  const ids = new Set(eff(base, d, true, on).filter(b => !b.skip).map(b => b.id));
  d.pri.forEach(p => { if (p.at && !ids.has(p.at)) p.at = ""; });
}

// Minutes each block really owns: where blocks overlap, the later-starting one takes the shared time.
export function own(bs) {
  const m = {};
  bs.forEach(b => m[b.id] = 0);
  const live = bs.filter(b => !b.skip);
  if (!live.length) return m;
  const lo = Math.min(...live.map(b => b.s)), hi = Math.max(...live.map(b => b.e));
  for (let t = lo; t < hi; t++) {
    let w = null;
    for (const b of live) if (b.s <= t && b.e > t && (!w || b.s >= w.s)) w = b;
    if (w) m[w.id]++;
  }
  return m;
}

/* ---------- times and dates ---------- */

export const hhmm = m => m === 1440 ? "24:00" : `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const fmt = m => { let h = Math.floor(m / 60) % 24; const mm = m % 60, ap = h < 12 ? "AM" : "PM"; h = h % 12 || 12; return `${h}:${String(mm).padStart(2, "0")} ${ap}`; };
export const fh = m => m % 60 === 0 ? `${m / 60} h` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;

// Accepts "07:15", "7:15", "19:30", "7:15 PM", "7pm", "24:00", "noon", "midnight". Returns minutes or throws.
export function parseTime(v, { isEnd = false } = {}) {
  const raw = String(v ?? "").trim().toLowerCase();
  if (raw === "noon") return 720;
  if (raw === "midnight") return isEnd ? 1440 : 0;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?$/.exec(raw);
  if (!m) throw new Error(`"${v}" isn't a time. Use 24-hour "HH:MM" like "07:15" or "19:30".`);
  let h = +m[1];
  const min = m[2] ? +m[2] : 0, ap = m[3] && m[3][0];
  if (min > 59) throw new Error(`"${v}" has more than 59 minutes.`);
  if (ap) { if (h < 1 || h > 12) throw new Error(`"${v}" isn't a valid 12-hour time.`); h = h % 12 + (ap === "p" ? 12 : 0); }
  if (h === 24 && min === 0) return 1440;
  if (h > 23) throw new Error(`"${v}" is past 24:00.`);
  const t = h * 60 + min;
  return isEnd && t === 0 ? 1440 : t;
}

export const dateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const plusDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };

// "today", "tomorrow", "yesterday", or YYYY-MM-DD. Uses this computer's local date, like the app does.
export function resolveDate(v, now = new Date()) {
  const s = String(v ?? "today").trim().toLowerCase();
  const today = dateKey(now);
  if (s === "" || s === "today") return today;
  if (s === "tomorrow") return plusDays(today, 1);
  if (s === "yesterday") return plusDays(today, -1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const k = dateKey(parseKey(s));
    if (k !== s) throw new Error(`${v} isn't a real date.`);
    return s;
  }
  throw new Error(`"${v}" isn't a date. Use YYYY-MM-DD, "today", "tomorrow" or "yesterday".`);
}

export const weekday = k => parseKey(k).toLocaleDateString("en-US", { weekday: "long" });

/* ---------- views for the agent ---------- */

export function blockView(b, d) {
  const v = { id: b.id, start: hhmm(b.s), end: hhmm(b.e), time: `${fmt(b.s)} to ${fmt(b.e)}`, name: b.a };
  if (b.n) v.note = b.n;
  if (d) v.done = !!d.done[b.id];
  if (b.skip) v.skipped = true;
  if (!d && (b.dw || b.wk)) v.days = daysText(b);
  if (d && b.added) v.added_for_this_day = true;
  else if (d && b.ed) v.changed_for_this_day = true;
  if (d && b.was && !b.skip && (b.was.a !== b.a || b.was.s !== b.s || b.was.e !== b.e))
    v.usually = { name: b.was.a, start: hhmm(b.was.s), end: hhmm(b.was.e) };
  return v;
}

export function dayView(date, base, d, now = new Date()) {
  const bs = eff(base, d, true, onDate(date));
  const mins = own(bs), live = bs.filter(b => !b.skip), doneB = live.filter(b => d.done[b.id]);
  const tm = live.reduce((a, b) => a + mins[b.id], 0), dm = doneB.reduce((a, b) => a + mins[b.id], 0);
  const out = {
    date, weekday: weekday(date),
    blocks: bs.map(b => {
      const v = blockView(b, d);
      const over = bs.filter(x => x !== b && x.s < b.e && x.e > b.s && !x.skip && !b.skip);
      if (over.length) v.overlaps = over.map(x => x.id);
      return v;
    }),
    top3: d.pri.map((p, i) => {
      const v = { slot: i + 1, text: p.t, done: !!p.d };
      const b = p.at && bs.find(x => x.id === p.at);
      if (b) v.block = { id: b.id, name: b.a, time: `${fmt(b.s)} to ${fmt(b.e)}` };
      return v;
    }),
    progress: { percent_done: tm ? Math.round(dm / tm * 100) : 0, done: fh(dm), planned: fh(tm), blocks_done: doneB.length, blocks: live.length, skipped: bs.length - live.length }
  };
  if (date === dateKey(now)) {
    const nm = now.getHours() * 60 + now.getMinutes();
    const cur = live.filter(b => b.s <= nm && b.e > nm).sort((x, y) => y.s - x.s)[0];
    const next = live.find(b => b.s > nm);
    out.now = { time: fmt(nm), current_block: cur ? cur.id : null, next_block: next ? next.id : null };
  }
  return out;
}
