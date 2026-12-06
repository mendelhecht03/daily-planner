// Google sign-in and cloud sync.
//
// The planner itself only knows about localStorage. This file watches every save through
// window.planner.store.onSaved and keeps a copy in Firestore for the signed-in Google account,
// so the same routine, day changes, check marks and Top 3 show on every device.
//
// How it stays simple and safe:
// - Data is split into parts: the routine ("base") and one part per day. Each part is synced
//   whole, and a newer edit to a part wins over an older one (last writer wins, per day).
// - Edits are timestamped on this device as they happen, even while signed out. Data that
//   existed before this file ever ran has no edit time, so on first sign-in the cloud copy of
//   that part wins, and anything only this device has is added to the cloud.
// - Before merging on sign-in, the local copy is saved to localStorage "daily-planner-backup".
// - Nothing is uploaded until the first answer from the server has been merged in, so a slow
//   or offline start can never overwrite the cloud with older local data.
//
// Cloud layout: planners/{uid} = {base, at, bed, bedAt, home, homeAt, cals, calsAt} (home: the commute start, {l, lp};
// cals: the calendar subscriptions, a list of {id, kind, n, col, u, g, off}; cats, catsAt: your own categories, {n, col}; tasks, tasksAt: the to-do list); planners/{uid}/days/{YYYY-MM-DD} = {j, at}.
// j, base and bed are JSON text; j is null when the day was cleared (a tombstone, so the clear syncs).
// bed is the routine's lights-out time, its own part with its own edit time; a day's own bedtime travels inside j.

const cfg = window.PLANNER_FIREBASE;
const P = window.planner;
const META = "daily-planner-sync";
const BACKUP = "daily-planner-backup";
const CAL_REDIRECT = "daily-planner-cal-redirect";

if (cfg && P && P.store) start().catch(e => console.error("Sync failed to start", e));

async function start() {
  const fb = await import("./vendor/firebase.js");
  const app = fb.initializeApp(cfg);
  const auth = fb.getAuth(app);
  const db = fb.getFirestore(app);
  if (cfg.useEmulator) {
    const host = cfg.emulatorHost || "127.0.0.1";
    fb.connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    fb.connectFirestoreEmulator(db, host, 8080);
  }

  const stateKey = P.store.keys.state;
  let meta = readMeta();
  let user = null, unsubs = [], ready = { base: false, days: false };
  let busy = false, timer = null, retry = 0, status = "off", lastErr = "";

  // ---- local change tracking -------------------------------------------------------------

  function partsOf(st) {
    const out = { base: JSON.stringify(st.base || []), bed: JSON.stringify(Number.isFinite(st.bed) ? st.bed : null),
      home: JSON.stringify(st.home && st.home.lp ? st.home : null),
      cals: JSON.stringify(Array.isArray(st.cals) && st.cals.length ? st.cals : null),
      cats: JSON.stringify(Array.isArray(st.cats) && st.cats.length ? st.cats : null),
      tasks: JSON.stringify(Array.isArray(st.tasks) && st.tasks.length ? st.tasks : null) };
    for (const k in st.days || {}) out["d:" + k] = JSON.stringify(st.days[k]);
    return out;
  }
  function readMeta() {
    try {
      const m = JSON.parse(localStorage.getItem(META));
      if (m && typeof m === "object" && m.p && typeof m.p === "object") return m;
    } catch (e) {}
    return null;
  }
  function writeMeta() { try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) {} }

  // Note what changed since the last look. at = 0 means "existed before tracking began".
  function track(at) {
    const cur = partsOf(P.state());
    for (const n in cur) {
      const m = meta.p[n];
      // A part this device has never tracked that is still unset (bedtime before anyone picked one) counts
      // as oldest, so it can't overwrite a bedtime another device already set.
      if (!m || m.j !== cur[n]) meta.p[n] = { j: cur[n], at: !m && cur[n] === "null" ? 0 : at, dirty: true };
    }
    for (const n in meta.p) {
      if (n.startsWith("d:") && !(n in cur) && meta.p[n].j !== null) meta.p[n] = { j: null, at, dirty: true };
    }
    writeMeta();
  }

  if (!meta) { meta = { uid: null, p: {} }; track(0); }
  else track(Date.now()); // catches edits made while this file wasn't loaded

  P.store.onSaved(k => { if (k === stateKey) { track(Date.now()); schedule(); } });

  // ---- applying the cloud copy -----------------------------------------------------------

  // Returns true if the local copy changed.
  function take(n, j, at) {
    at = Number(at) || 0;
    if (j !== null && typeof j !== "string") return false;
    const m = meta.p[n];
    if (m && m.j === j) { if (at >= m.at) { m.dirty = false; m.at = at; } return false; }
    if (m && m.at > at) return false; // ours is newer; it goes up on the next flush
    meta.p[n] = { j, at, dirty: false };
    return true;
  }

  function applyToPlanner() {
    const st = JSON.parse(JSON.stringify(P.state()));
    let ok = true;
    try { st.base = JSON.parse(meta.p.base.j); } catch (e) { ok = false; }
    if (!Array.isArray(st.base)) ok = false;
    try { const b = meta.p.bed ? JSON.parse(meta.p.bed.j) : null; if (Number.isFinite(b)) st.bed = b; else delete st.bed; } catch (e) {}
    try { const h = meta.p.home ? JSON.parse(meta.p.home.j) : null; if (h && h.lp) st.home = h; else delete st.home; } catch (e) {}
    try { const c = meta.p.cals ? JSON.parse(meta.p.cals.j) : null; if (Array.isArray(c) && c.length) st.cals = c; else delete st.cals; } catch (e) {}
    try { const c = meta.p.cats ? JSON.parse(meta.p.cats.j) : null; if (Array.isArray(c) && c.length) st.cats = c; else delete st.cats; } catch (e) {}
    try { const t = meta.p.tasks ? JSON.parse(meta.p.tasks.j) : null; if (Array.isArray(t) && t.length) st.tasks = t; else delete st.tasks; } catch (e) {}
    st.days = {};
    for (const n in meta.p) {
      if (!n.startsWith("d:") || meta.p[n].j === null) continue;
      try { st.days[n.slice(2)] = JSON.parse(meta.p[n].j); } catch (e) {}
    }
    writeMeta();
    if (ok) P.replace(st);
    // replace() saves, which runs track(); anything load() repaired is then sent back up.
  }

  function onBase(snap) {
    if (!snap.metadata.hasPendingWrites && snap.exists()) {
      const d = snap.data();
      const a = take("base", d.base, d.at), b = typeof d.bed === "string" && take("bed", d.bed, d.bedAt);
      const h = typeof d.home === "string" && take("home", d.home, d.homeAt);
      const c = typeof d.cals === "string" && take("cals", d.cals, d.calsAt);
      const g = typeof d.cats === "string" && take("cats", d.cats, d.catsAt);
      const k = typeof d.tasks === "string" && take("tasks", d.tasks, d.tasksAt);
      if (a || b || h || c || g || k) applyToPlanner(); else writeMeta();
    }
    if (!snap.metadata.fromCache) markReady("base");
  }
  function onDays(snap) {
    let changed = false;
    snap.docs.forEach(doc => {
      if (doc.metadata.hasPendingWrites) return;
      const d = doc.data();
      if (take("d:" + doc.id, d.j ?? null, d.at)) changed = true;
    });
    if (changed) applyToPlanner(); else writeMeta();
    if (!snap.metadata.fromCache) markReady("days");
  }
  function markReady(k) {
    if (ready[k]) return;
    ready[k] = true;
    if (ready.base && ready.days) { setStatus("synced"); flush(); }
  }

  // ---- uploading ------------------------------------------------------------------------

  function schedule(ms = 800) {
    clearTimeout(timer);
    if (user) timer = setTimeout(flush, ms);
  }

  async function flush() {
    clearTimeout(timer);
    if (!user || !ready.base || !ready.days || busy) return;
    const items = Object.entries(meta.p).filter(([, m]) => m.dirty).map(([n, m]) => [n, m.j, m.at]);
    if (!items.length) { setStatus(navigator.onLine === false ? "offline" : "synced"); return; }
    busy = true;
    setStatus(navigator.onLine === false ? "offline" : "saving");
    const uid = user.uid;
    try {
      for (let i = 0; i < items.length; i += 400) {
        const batch = fb.writeBatch(db);
        items.slice(i, i + 400).forEach(([n, j, at]) => {
          // merge, so the routine and its bedtime (two fields of one doc) never overwrite each other
          if (n === "base") batch.set(fb.doc(db, "planners", uid), { base: j, at }, { merge: true });
          else if (n === "bed") batch.set(fb.doc(db, "planners", uid), { bed: j, bedAt: at }, { merge: true });
          else if (n === "home") batch.set(fb.doc(db, "planners", uid), { home: j, homeAt: at }, { merge: true });
          else if (n === "cals") batch.set(fb.doc(db, "planners", uid), { cals: j, calsAt: at }, { merge: true });
          else if (n === "cats") batch.set(fb.doc(db, "planners", uid), { cats: j, catsAt: at }, { merge: true });
          else if (n === "tasks") batch.set(fb.doc(db, "planners", uid), { tasks: j, tasksAt: at }, { merge: true });
          else batch.set(fb.doc(db, "planners", uid, "days", n.slice(2)), { j, at });
        });
        await batch.commit();
      }
      if (user && user.uid === uid) {
        items.forEach(([n, j, at]) => { const m = meta.p[n]; if (m && m.j === j && m.at === at) m.dirty = false; });
        writeMeta();
      }
      retry = 0;
      setStatus("synced");
    } catch (e) {
      console.error("Sync upload failed", e);
      lastErr = e && e.code === "permission-denied" ? "The cloud copy refused this save. Check the Firestore rules." : "Couldn't save to the cloud. Retrying.";
      setStatus("error");
      retry = Math.min(retry + 1, 6);
      busy = false;
      schedule(2000 * 2 ** retry);
      return;
    }
    busy = false;
    if (Object.values(meta.p).some(m => m.dirty)) schedule(300);
  }

  // ---- account --------------------------------------------------------------------------

  function connect(u) {
    unsubs.forEach(f => f()); unsubs = [];
    ready = { base: false, days: false };
    user = u;
    if (!u) { setStatus("off"); return; }
    if (meta.uid !== u.uid) {
      // A new sign-in on this device: keep a copy of what's here, then offer all of it to the cloud.
      try { localStorage.setItem(BACKUP, JSON.stringify({ at: new Date().toISOString(), state: P.state() })); } catch (e) {}
      for (const n in meta.p) { const m = meta.p[n]; if (m.j === null) delete meta.p[n]; else m.dirty = true; }
      meta.uid = u.uid;
      writeMeta();
    }
    setStatus("connecting");
    const opts = { includeMetadataChanges: true };
    const fail = e => { console.error("Sync listen failed", e); lastErr = e && e.code === "permission-denied" ? "The cloud copy is locked. Check the Firestore rules." : "Couldn't reach the cloud copy."; setStatus("error"); };
    unsubs.push(fb.onSnapshot(fb.doc(db, "planners", u.uid), opts, onBase, fail));
    unsubs.push(fb.onSnapshot(fb.collection(db, "planners", u.uid, "days"), opts, onDays, fail));
  }

  async function signIn() {
    const provider = new fb.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    lastErr = "";
    try {
      await fb.signInWithPopup(auth, provider);
    } catch (e) {
      const c = e && e.code;
      if (c === "auth/popup-blocked" || c === "auth/operation-not-supported-in-this-environment") {
        try { await fb.signInWithRedirect(auth, provider); return; } catch (e2) { e = e2; }
      }
      if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return;
      lastErr = c === "auth/unauthorized-domain"
        ? "Sign-in isn't allowed on this web address yet. Add it under Authentication > Settings > Authorized domains."
        : c === "auth/network-request-failed" ? "You're offline. Try signing in again once you're connected."
        : "Sign-in didn't work. Please try again.";
      console.error("Sign-in failed", e);
      render();
      openMenu();
    }
  }

  // A Google access token that can read calendars, for js/calendar.js. Signed in: asks the same Google account
  // for calendar access (a pop-up), without switching the planner's account. Signed out: signs in with it too.
  // tag names who asked ("tasks" for js/tasks.js); it comes back on the event after a redirect, so the right part picks it up.
  async function calendarToken(scope, tag) {
    const provider = new fb.GoogleAuthProvider();
    provider.addScope(scope);
    const u = auth.currentUser;
    provider.setCustomParameters(u ? { login_hint: u.email || "" } : { prompt: "select_account" });
    // Where a pop-up can't open, go to Google's page and come back instead. The page reloads; the token is
    // picked up from getRedirectResult below and handed to the calendars.
    const redirect = () => {
      try { sessionStorage.setItem(CAL_REDIRECT, tag || "1"); } catch (e) {}
      return u ? fb.reauthenticateWithRedirect(u, provider) : fb.signInWithRedirect(auth, provider);
    };
    let r;
    try {
      r = u ? await fb.reauthenticateWithPopup(u, provider) : await fb.signInWithPopup(auth, provider);
    } catch (e) {
      const c = e && e.code;
      if (c === "auth/popup-blocked" || c === "auth/operation-not-supported-in-this-environment" || c === "auth/web-storage-unsupported") { await redirect(); return null; }
      throw e;
    }
    const c = fb.GoogleAuthProvider.credentialFromResult(r);
    return c && c.accessToken;
  }

  async function signOutNow() {
    await flush();
    try { localStorage.removeItem("daily-planner-gcal-token"); localStorage.removeItem("daily-planner-gtasks-token"); } catch (e) {}
    meta.uid = null; writeMeta();
    await fb.signOut(auth);
  }

  fb.getRedirectResult(auth).then(r => {
    let cal = null;
    try { cal = sessionStorage.getItem(CAL_REDIRECT); sessionStorage.removeItem(CAL_REDIRECT); } catch (e) {}
    if (!cal) return;
    const tag = cal === "1" ? undefined : cal;
    const c = r && fb.GoogleAuthProvider.credentialFromResult(r);
    dispatchEvent(new CustomEvent("planner-calendar-token", { detail: c && c.accessToken ? { token: c.accessToken, tag } : { tag, error: tag === "tasks" ? "Google didn't share your tasks. Try again and allow access to Google Tasks." : "Google didn't share your calendars. Try again and allow calendar access." } }));
  }).catch(e => {
    let cal = null;
    try { cal = sessionStorage.getItem(CAL_REDIRECT); sessionStorage.removeItem(CAL_REDIRECT); } catch (x) {}
    console.error("Redirect sign-in failed", e);
    if (cal) { dispatchEvent(new CustomEvent("planner-calendar-token", { detail: { error: e, code: e && e.code, tag: cal === "1" ? undefined : cal } })); return; }
    lastErr = "Sign-in didn't work. Please try again."; render();
  });
  // On iPhone the Home Screen app has its own storage, apart from Safari's: the first time it opens signed out,
  // say so once, since a plan made in Safari won't be there until you sign in.
  let noted = false;
  fb.onAuthStateChanged(auth, u => { connect(u); render();
    if (noted) return; noted = true;
    const installed = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    let seen = "1"; try { seen = localStorage.getItem("planner-standalone-note"); } catch (e) {}
    if (!u && installed && !seen) {
      try { localStorage.setItem("planner-standalone-note", "1"); } catch (e) {}
      setTimeout(() => window.planner && window.planner.ui.toast("This Home Screen app keeps its own copy of your planner. Sign in from the ⋯ menu to bring over what you planned in Safari.", { ms: 10000 }), 1200);
    }
  });

  addEventListener("online", () => { if (user) schedule(0); render(); });
  addEventListener("offline", () => { if (user) setStatus("offline"); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  addEventListener("pagehide", () => flush());

  // ---- interface ------------------------------------------------------------------------

  const css = document.createElement("style");
  css.textContent = `
/* Signed in, the avatar sits at the right end of the header and opens the menu (the ⋯ button steps aside). */
.acct{display:inline-flex;align-items:center;gap:calc(8*var(--u,1px));min-height:calc(40*var(--u,1px));padding:0 calc(12*var(--u,1px)) 0 calc(4*var(--u,1px));border:0;background:none;color:var(--c-ink);border-radius:calc(99*var(--u,1px));font-size:calc(15*var(--u,1px));font-weight:500;cursor:pointer}
@media(hover:hover){.acct:hover{background:var(--c-surface)}}
.acct.out{padding:0 calc(14*var(--u,1px))}
.acct .av{width:calc(32*var(--u,1px));height:calc(32*var(--u,1px));border-radius:50%;display:grid;place-items:center;background:var(--c-brand-soft);color:var(--c-brand);font-size:calc(15*var(--u,1px));font-weight:600;position:relative}
.acct .sd{position:absolute;right:-1px;bottom:-1px;width:calc(10*var(--u,1px));height:calc(10*var(--u,1px));border-radius:50%;border:2px solid var(--c-bg);background:var(--c-ink-3)}
.acct .sd.synced{background:var(--c-accent)}.acct .sd.saving,.acct .sd.connecting{background:#e59a0b}.acct .sd.error{background:#c62f4f}
.acct .gl{width:calc(18*var(--u,1px));height:calc(18*var(--u,1px));flex:none}
.hd__acts:has(#syncChip) #menuB{display:none}
#acctSlot{border-top:1px solid var(--c-line);margin-top:calc(4*var(--u,1px));padding-top:calc(6*var(--u,1px));display:grid;gap:2px}
#acctSlot .who{padding:calc(6*var(--u,1px)) calc(14*var(--u,1px)) 2px;font-size:calc(14*var(--u,1px));line-height:1.35}
#acctSlot .who b{display:block;font-weight:600}
#acctSlot .who span{color:var(--c-ink-2);font-size:calc(13*var(--u,1px));word-break:break-all}
#acctSlot .st{padding:0 calc(14*var(--u,1px)) calc(6*var(--u,1px));font-size:calc(13*var(--u,1px));color:var(--c-ink-2)}
#acctSlot .st.error{color:#c62f4f}
@media(max-width:600px){.acct .nm,.acct.out span{display:none}.acct{padding:0 4px}.acct.out{padding:0;width:44px;justify-content:center}}`;
  // The older header has no room for the chip on the narrowest phones; sign-in stays in the ⋯ menu there.
  if (!document.getElementById("menuB")) css.textContent += "@media(max-width:420px){#syncSlot{display:none}}";
  document.head.appendChild(css);

  const G = `<svg class="gl" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const words = {
    off: "", connecting: "Connecting…", saving: "Saving to your account…",
    synced: "Synced. Your planner is the same on every device you sign in on.",
    offline: "Offline. Changes are saved on this device and sync when you reconnect.",
    error: ""
  };
  const $ = id => document.getElementById(id);
  // The ⋯ menu is a <details> in older layouts and a <dialog> sheet (opened by #menuB) in newer ones.
  const isSheet = () => { const m = $("menu"); return !!(m && m.tagName === "DIALOG"); };
  function openMenu() { const m = $("menu"); if (!m || m.open) return; if (isSheet()) { const b = $("menuB"); if (b) b.click(); } else m.open = true; }
  function closeMenu() { const m = $("menu"); if (!m || !m.open) return; if (P.closeMenu) P.closeMenu(); else if (isSheet()) m.close(); else m.open = false; }

  function setStatus(s) { status = s; if (s !== "error") lastErr = ""; render(); }

  function render() {
    const slot = $("syncSlot"), acct = $("acctSlot");
    if (!slot || !acct) return;
    if (!user) {
      slot.innerHTML = `<button type="button" class="acct out" id="syncIn" aria-label="Sign in with Google" title="Sign in with Google to sync your devices">${G}<span>Sign in</span></button>`;
      acct.innerHTML = `<button type="button" class="menu__item" role="menuitem" id="syncIn2">Sign in with Google</button><div class="st${lastErr ? " error" : ""}">${esc(lastErr || "Sign in to keep your planner in sync across your devices.")}</div>`;
      wire();
      return;
    }
    const name = user.displayName || user.email || "Signed in";
    const shown = navigator.onLine === false && status !== "error" ? "offline" : status;
    const msg = shown === "error" ? lastErr : words[shown];
    slot.innerHTML = `<button type="button" class="acct" id="syncChip" title="${esc(name)}" aria-label="Account: ${esc(name)}. ${esc(msg)}"><span class="av">${esc(name.trim()[0] || "?").toUpperCase()}<i class="sd ${shown}"></i></span><span class="nm">${esc(name.split(" ")[0])}</span></button>`;
    acct.innerHTML = `<div class="who"><b>${esc(user.displayName || "Signed in")}</b><span>${esc(user.email || "")}</span></div><div class="st ${shown}" role="status">${esc(msg)}</div><button type="button" class="menu__item" role="menuitem" id="syncOut">Sign out</button>`;
    wire();
  }

  // Listeners sit on the buttons themselves and stop the click there, so the page's own
  // "click outside closes the menu" handler doesn't undo the chip's toggle.
  function wire() {
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = ev => { ev.stopPropagation(); fn(); }; };
    const close = closeMenu;
    on("syncChip", () => { const m = $("menu"); if (m && m.open) closeMenu(); else openMenu(); });
    on("syncIn", () => { close(); signIn(); });
    on("syncIn2", () => { close(); signIn(); });
    on("syncOut", () => { close(); signOutNow(); });
  }

  render();
  // idToken: a short-lived proof of who's signed in, for the planner's own servers (the AI routine builder checks it).
  const idToken = () => auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null);
  window.plannerSync = { get status() { return status; }, get user() { return user; }, flush, signIn, signOut: signOutNow, calendarToken, idToken };
  // Automated tests against the local emulator can't open Google's sign-in popup, so they sign in with a fake Google token.
  if (cfg.useEmulator) window.plannerSync.testSignIn = (email, name) =>
    fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name })));
}
