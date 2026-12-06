// Daily Planner MCP server: lets an AI assistant read and change your planner.
//
// Runs on your computer and talks to the planner's Firebase project as you (after a one-time
// Google sign-in), so every change shows up live in the app on your phone and other devices.
//
//   node dist/server.js           run as an MCP server over stdio (what Claude starts)
//   node dist/server.js login     sign in from a terminal instead of from a chat
//   node dist/server.js logout    forget the saved sign-in
//   node dist/server.js status    show who is signed in

import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Cloud, NotSignedIn, Conflict, dataDir, readJson, writeJsonPrivate } from "./cloud.js";
import { startLogin } from "./login.js";
import * as P from "./planner.js";

const VERSION = "1.0.0";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_FILE = path.join(HERE, "login-client.js");
const HISTORY_MAX = 30;

const cloud = new Cloud();
const historyFile = path.join(dataDir(), "history.json");
let pendingLogin = null;

/* ---------- reading and writing ---------- */

const baseFrom = doc => {
  if (!doc) throw new Error("There's no planner in this Google account yet. Open the Daily Planner app, sign in with Google there once, then try again.");
  try { return P.repairBase(JSON.parse(doc.data.base)); } catch { throw new Error("The routine stored in the cloud couldn't be read."); }
};
const dayFrom = doc => {
  if (!doc || doc.data.j == null) return P.blankDay();
  try { return P.repairDay(JSON.parse(doc.data.j)); } catch { return P.blankDay(); }
};
const dayText = d => P.isEmptyDay(d) ? null : JSON.stringify(d);

async function readDays(dates) {
  const r = await cloud.read(dates);
  const base = baseFrom(r.base);
  const days = {};
  dates.forEach(k => days[k] = dayFrom(r.days[k]));
  return { base, days };
}

// Read, change, write back; retried if a device saved the same day in between.
// fn(ctx) gets ctx.st.base (the routine, changeable) and ctx.day(date). It returns the tool's result.
async function mutate(what, dates, fn) {
  for (let attempt = 0; ; attempt++) {
    const r = await cloud.read(dates);
    const st = { base: baseFrom(r.base) };
    const days = {};
    dates.forEach(k => days[k] = dayFrom(r.days[k]));
    const baseBefore = JSON.stringify(st.base);
    const beforeText = {};
    dates.forEach(k => beforeText[k] = r.days[k] ? r.days[k].data.j ?? null : null);
    const result = fn({ st, day: k => days[k] });
    const writes = [], hist = [];
    const baseAfter = JSON.stringify(st.base);
    if (baseAfter !== baseBefore) {
      writes.push({ kind: "base", base: baseAfter, prev: r.base });
      hist.push({ kind: "base", before: r.base.data.base, after: baseAfter });
    }
    for (const k of dates) {
      const after = dayText(days[k]);
      if (after === beforeText[k] || (after === null && !r.days[k])) continue;
      if (beforeText[k] !== null && after !== null && JSON.stringify(P.repairDay(JSON.parse(beforeText[k]))) === after) continue;
      writes.push({ kind: "day", date: k, j: after, prev: r.days[k] });
      hist.push({ kind: "day", date: k, before: beforeText[k], after });
    }
    if (!writes.length) return { ...result, changed: false };
    try {
      await cloud.commit(writes);
    } catch (e) {
      if (e instanceof Conflict && attempt < 3) continue;
      throw e;
    }
    const h = readJson(historyFile, []);
    h.push({ at: new Date().toISOString(), what, docs: hist });
    writeJsonPrivate(historyFile, h.slice(-HISTORY_MAX));
    return { ...result, changed: true };
  }
}

/* ---------- tool plumbing ---------- */

const ok = data => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const fail = msg => ({ content: [{ type: "text", text: msg }], isError: true });

async function needSignIn() {
  if (!pendingLogin) {
    pendingLogin = await startLogin(cloud, { clientFile: CLIENT_FILE });
    pendingLogin.done.catch(() => {}).finally(() => { pendingLogin = null; });
  }
  return fail(`You're not signed in to Daily Planner yet. A sign-in page has opened in the browser on this computer (if it didn't, open ${pendingLogin.url}). Sign in with the same Google account as the planner app, then ask again.`);
}

function tool(name, meta, handler) {
  server.registerTool(name, meta, async args => {
    try {
      return ok(await handler(args || {}));
    } catch (e) {
      if (e instanceof NotSignedIn) return needSignIn();
      return fail(e && e.message ? e.message : String(e));
    }
  });
}

const findBlock = (list, id, where) => {
  const b = list.find(x => x.id === id);
  if (!b) throw new Error(`There's no block "${id}" ${where}. Call get_day (or get_routine) to see the block ids.`);
  return b;
};
const times = (start, end, fallback) => {
  const s = start != null ? P.parseTime(start) : fallback.s;
  const e = end != null ? P.parseTime(end, { isEnd: true }) : fallback.e;
  if (!(e > s)) throw new Error(`The end time (${P.hhmm(e)}) has to be after the start time (${P.hhmm(s)}).`);
  return { s, e };
};
const dayResult = (date, st, d, extra = {}) => ({ ...extra, day: P.dayView(date, st.base, d) });

/* ---------- the server and its tools ---------- */

const server = new McpServer({ name: "daily-planner", version: VERSION }, {
  instructions: `Daily Planner: a day planner built on a repeating routine. Each day starts from the routine (a list of time blocks); a day can change, skip, add or delete blocks for that day only, tick blocks done, and has a Top 3 priorities list.
- Dates are YYYY-MM-DD or "today"/"tomorrow"/"yesterday", in the user's local time. Times are 24-hour "HH:MM" ("24:00" is midnight at the end of the day).
- Call get_day first to see block ids. Edits apply to one day unless scope is "routine" (changes every future day) or "both".
- Adding or moving a block makes room the way the app does: blocks it covers are removed, blocks it cuts into are shortened or split.
- Changes sync live to the user's phone. undo_last_change reverts the most recent change made here.`
});

const DATE = z.string().optional().describe('Day to use: YYYY-MM-DD, "today", "tomorrow" or "yesterday". Defaults to today.');
const SCOPE = z.enum(["day", "routine", "both"]).optional()
  .describe('"day" (default): only this date. "routine": the routine every day starts from (days you already changed keep their own changes). "both": this date and the routine.');
const RO = { readOnlyHint: true, openWorldHint: false };
const RW = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

tool("get_day", {
  title: "Get a day's plan",
  description: "The blocks for a day (routine plus that day's changes) in time order with ids, done/skipped flags and notes, the Top 3 priorities, progress, and for today which block is current.",
  inputSchema: { date: DATE },
  annotations: RO
}, async ({ date }) => {
  const k = P.resolveDate(date);
  const { base, days } = await readDays([k]);
  return P.dayView(k, base, days[k]);
});

tool("get_days", {
  title: "Get several days",
  description: "A short summary of each day in a date range (up to 31 days): Top 3, progress and which blocks differ from the routine. Use get_day for full detail.",
  inputSchema: { start_date: z.string().describe("First day, YYYY-MM-DD or today/tomorrow/yesterday."), end_date: z.string().describe("Last day, inclusive.") },
  annotations: RO
}, async ({ start_date, end_date }) => {
  const a = P.resolveDate(start_date), b = P.resolveDate(end_date);
  if (b < a) throw new Error("end_date is before start_date.");
  const dates = [];
  for (let k = a; k <= b; k = P.plusDays(k, 1)) { dates.push(k); if (dates.length > 31) throw new Error("Ask for 31 days or fewer at a time."); }
  const { base, days } = await readDays(dates);
  return {
    days: dates.map(k => {
      const v = P.dayView(k, base, days[k]);
      return {
        date: k, weekday: v.weekday,
        top3: v.top3.filter(p => p.text).map(p => ({ text: p.text, done: p.done })),
        progress: v.progress,
        differences_from_routine: v.blocks.filter(x => x.added_for_this_day || x.changed_for_this_day || x.skipped)
          .map(x => ({ id: x.id, name: x.name, time: x.time, ...(x.skipped ? { skipped: true } : x.added_for_this_day ? { added: true } : { changed: true }) }))
          .concat(base.filter(r => days[k].ov[r.id]?.hide && !days[k].add.some(x => x.of === r.id)).map(r => ({ id: r.id, name: r.a, time: `${P.fmt(r.s)} to ${P.fmt(r.e)}`, deleted: true })))
      };
    })
  };
});

tool("get_routine", {
  title: "Get the routine",
  description: "The routine: the blocks every new day starts from, with ids. A block that only happens on some days has a days field (e.g. \"Mon, Wed\"); get_day already leaves out blocks that don't happen that date.",
  inputSchema: {},
  annotations: RO
}, async () => {
  const { base } = await readDays([]);
  return { routine: P.eff(base, null, false).map(b => P.blockView(b)) };
});

tool("add_block", {
  title: "Add a block",
  description: "Add a time block to a day (default), to the routine, or both. Overlapped blocks are trimmed, split or removed to make room, as in the app.",
  inputSchema: {
    date: DATE, scope: SCOPE,
    start: z.string().describe('Start time, "HH:MM" 24-hour.'),
    end: z.string().describe('End time, "HH:MM" 24-hour; "24:00" for midnight.'),
    name: z.string().min(1).max(200).describe("What the block is, e.g. \"Dentist\"."),
    note: z.string().max(1000).optional().describe("Optional note shown under the name.")
  },
  annotations: RW
}, async ({ date, scope = "day", start, end, name, note }) => {
  const k = P.resolveDate(date);
  const { s, e } = times(start, end, {});
  const v = { s, e, a: name.trim(), c: P.DEFAULT_CAT, n: (note || "").trim() };
  return mutate(`Added "${v.a}" ${P.fmt(s)} to ${P.fmt(e)} (${scope === "day" ? k : scope})`, [k], ({ st, day }) => {
    const d = day(k);
    let id;
    if (scope === "routine") { const o = P.makeOps(st, d, false); o.carve(s, e, null); id = o.add(v); }
    else if (scope === "day") { const o = P.makeOps(st, d, true, P.onDate(k)); o.carve(s, e, null); id = o.add(v); }
    else { const ob = P.makeOps(st, d, false); ob.carve(s, e, null); id = ob.add(v); P.makeOps(st, d, true, P.onDate(k)).carve(s, e, id); }
    P.tidyPins(st.base, d, P.onDate(k));
    return dayResult(k, st, d, { block_id: id });
  });
});

tool("update_block", {
  title: "Change a block",
  description: "Rename, retime or change the note of a block. Scope \"day\" (default) changes it for that date only; \"routine\" changes the routine block; \"both\" changes both. Only the fields you pass change.",
  inputSchema: {
    date: DATE, scope: SCOPE,
    block_id: z.string().describe("The block's id from get_day or get_routine."),
    start: z.string().optional(), end: z.string().optional(),
    name: z.string().min(1).max(200).optional(), note: z.string().max(1000).optional().describe('New note; "" clears it.')
  },
  annotations: RW
}, async ({ date, scope = "day", block_id, start, end, name, note }) => {
  const k = P.resolveDate(date);
  return mutate(`Changed block ${block_id} (${scope === "day" ? k : scope})`, [k], ({ st, day }) => {
    const d = day(k);
    const cur = findBlock(P.eff(st.base, d, scope !== "routine", scope !== "routine" ? P.onDate(k) : null), block_id, scope === "routine" ? "in the routine" : `on ${k}`);
    const { s, e } = times(start, end, cur);
    const v = { s, e, a: name != null ? name.trim() : cur.a, c: cur.c, n: note != null ? note.trim() : cur.n || "" };
    if (scope === "routine") { const o = P.makeOps(st, d, false); o.carve(s, e, block_id, o.baseOf(block_id)); o.update(block_id, v); }
    else if (scope === "day") { const o = P.makeOps(st, d, true, P.onDate(k)); o.carve(s, e, block_id); o.update(block_id, v); }
    else {
      // Same as the app's "Also change my routine".
      const ob = P.makeOps(st, d, false), isBase = !!ob.baseOf(block_id);
      ob.carve(s, e, isBase ? block_id : null, isBase ? ob.baseOf(block_id) : null);
      let keep = block_id;
      if (isBase) { ob.update(block_id, v); delete d.ov[block_id]; }
      else {
        keep = ob.add(v);
        d.add = d.add.filter(b => b.id !== block_id);
        if (d.done[block_id]) { d.done[keep] = true; delete d.done[block_id]; }
        d.pri.forEach(p => { if (p.at === block_id) p.at = keep; });
      }
      P.makeOps(st, d, true, P.onDate(k)).carve(s, e, keep);
    }
    P.tidyPins(st.base, d, P.onDate(k));
    return dayResult(k, st, d);
  });
});

tool("delete_block", {
  title: "Delete a block",
  description: "Remove a block from one day (default) or from the routine (scope \"routine\"). Reversible with undo_last_change.",
  inputSchema: { date: DATE, scope: z.enum(["day", "routine"]).optional(), block_id: z.string() },
  annotations: { ...RW, destructiveHint: true }
}, async ({ date, scope = "day", block_id }) => {
  const k = P.resolveDate(date);
  return mutate(`Deleted block ${block_id} (${scope === "day" ? k : "routine"})`, [k], ({ st, day }) => {
    const d = day(k), inDay = scope === "day";
    const b = findBlock(P.eff(st.base, d, inDay, inDay ? P.onDate(k) : null), block_id, inDay ? `on ${k}` : "in the routine");
    P.makeOps(st, d, inDay, P.onDate(k)).remove(block_id);
    P.tidyPins(st.base, d, P.onDate(k));
    return dayResult(k, st, d, { deleted: b.a });
  });
});

tool("set_block_done", {
  title: "Check a block off",
  description: "Mark a block done (or not done) on a day.",
  inputSchema: { date: DATE, block_id: z.string(), done: z.boolean().optional().describe("true (default) to check it off, false to uncheck.") },
  annotations: { ...RW, idempotentHint: true }
}, async ({ date, block_id, done = true }) => {
  const k = P.resolveDate(date);
  return mutate(`${done ? "Checked off" : "Unchecked"} ${block_id} on ${k}`, [k], ({ st, day }) => {
    const d = day(k);
    const b = findBlock(P.eff(st.base, d, true, P.onDate(k)), block_id, `on ${k}`);
    if (b.skip && done) throw new Error(`"${b.a}" is skipped on ${k}. Unskip it first.`);
    if (done) d.done[block_id] = true; else delete d.done[block_id];
    return dayResult(k, st, d);
  });
});

tool("skip_block", {
  title: "Skip a block",
  description: "Skip a block for one day (it stays in the routine), or unskip it.",
  inputSchema: { date: DATE, block_id: z.string(), skipped: z.boolean().optional().describe("true (default) to skip, false to unskip.") },
  annotations: { ...RW, idempotentHint: true }
}, async ({ date, block_id, skipped = true }) => {
  const k = P.resolveDate(date);
  return mutate(`${skipped ? "Skipped" : "Unskipped"} ${block_id} on ${k}`, [k], ({ st, day }) => {
    const d = day(k);
    findBlock(P.eff(st.base, d, true, P.onDate(k)), block_id, `on ${k}`);
    P.makeOps(st, d, true, P.onDate(k)).update(block_id, { skip: skipped });
    if (skipped) delete d.done[block_id];
    P.tidyPins(st.base, d, P.onDate(k));
    return dayResult(k, st, d);
  });
});

tool("revert_block", {
  title: "Put a block back to the routine",
  description: "Undo a day's changes to a routine block (time, name, skip or delete) so it matches the routine again on that day.",
  inputSchema: { date: DATE, block_id: z.string().describe("The routine block's id (get_routine).") },
  annotations: RW
}, async ({ date, block_id }) => {
  const k = P.resolveDate(date);
  return mutate(`Put ${block_id} back to the routine on ${k}`, [k], ({ st, day }) => {
    const d = day(k), o = P.makeOps(st, d, true, P.onDate(k)), b = o.baseOf(block_id);
    if (!b) throw new Error(`"${block_id}" isn't a routine block. Call get_routine for routine ids.`);
    delete d.ov[block_id];
    o.carve(b.s, b.e, block_id);
    P.tidyPins(st.base, d, P.onDate(k));
    return dayResult(k, st, d);
  });
});

tool("set_priority", {
  title: "Set a Top 3 priority",
  description: "Set one of a day's Top 3 priorities (slot 1, 2 or 3): its text, whether it's done, and optionally the block it's planned for. Only the fields you pass change; text \"\" clears the slot.",
  inputSchema: {
    date: DATE,
    slot: z.number().int().min(1).max(3),
    text: z.string().max(300).optional(),
    done: z.boolean().optional(),
    block_id: z.string().optional().describe('Block to do it in (from get_day), or "" for no time.')
  },
  annotations: { ...RW, idempotentHint: true }
}, async ({ date, slot, text, done, block_id }) => {
  const k = P.resolveDate(date);
  return mutate(`Set Top 3 #${slot} on ${k}`, [k], ({ st, day }) => {
    const d = day(k), p = d.pri[slot - 1];
    if (text != null) { p.t = text; if (!text.trim()) { p.d = false; p.at = ""; } }
    if (done != null) p.d = done;
    if (block_id != null) {
      if (block_id) { const b = findBlock(P.eff(st.base, d, true, P.onDate(k)), block_id, `on ${k}`); if (b.skip) throw new Error(`"${b.a}" is skipped that day.`); }
      p.at = block_id;
    }
    return dayResult(k, st, d);
  });
});

tool("carry_unfinished", {
  title: "Carry unfinished Top 3 forward",
  description: "Copy a day's unfinished Top 3 priorities into the next day's empty slots, skipping any already there (the app's \"Carry unfinished to tomorrow\").",
  inputSchema: { date: DATE },
  annotations: RW
}, async ({ date }) => {
  const k = P.resolveDate(date), nk = P.plusDays(k, 1);
  return mutate(`Carried unfinished Top 3 from ${k} to ${nk}`, [k, nk], ({ st, day }) => {
    const d = day(k), n = day(nk), norm = s => s.trim().toLowerCase();
    const have = new Set(n.pri.filter(q => q.t.trim()).map(q => norm(q.t)));
    const todo = d.pri.filter(p => p.t.trim() && !p.d && !have.has(norm(p.t)));
    const moved = [], didnt_fit = [];
    todo.forEach(p => { const slot = n.pri.find(q => !q.t.trim()); if (slot) { slot.t = p.t; slot.d = false; slot.at = ""; moved.push(p.t); } else didnt_fit.push(p.t); });
    return { moved, didnt_fit, next_day: P.dayView(nk, st.base, n) };
  });
});

tool("reset_day", {
  title: "Reset a day",
  description: "Clear all of a day's changes, check marks and Top 3 so it matches the routine. Reversible with undo_last_change.",
  inputSchema: { date: DATE },
  annotations: { ...RW, destructiveHint: true, idempotentHint: true }
}, async ({ date }) => {
  const k = P.resolveDate(date);
  return mutate(`Reset ${k}`, [k], ({ st, day }) => {
    const d = day(k);
    Object.assign(d, P.blankDay());
    return dayResult(k, st, d);
  });
});

tool("undo_last_change", {
  title: "Undo the last change",
  description: "Revert the most recent change made through this connector (not changes made in the app). Refuses if that day or the routine was changed again since, unless force is true.",
  inputSchema: { force: z.boolean().optional() },
  annotations: { ...RW, destructiveHint: true }
}, async ({ force = false }) => {
  const h = readJson(historyFile, []);
  const last = h[h.length - 1];
  if (!last) throw new Error("There's nothing to undo from this connector.");
  const dates = last.docs.filter(x => x.kind === "day").map(x => x.date);
  for (let attempt = 0; ; attempt++) {
    const r = await cloud.read(dates);
    const now = x => x.kind === "base" ? r.base?.data.base ?? null : r.days[x.date]?.data.j ?? null;
    const moved = last.docs.filter(x => now(x) !== x.after);
    if (moved.length && !force) throw new Error(`Since "${last.what}", ${moved.map(x => x.kind === "base" ? "the routine" : x.date).join(" and ")} changed again (probably in the app). Undoing would lose that. Pass force: true to undo anyway.`);
    const writes = last.docs.map(x => x.kind === "base"
      ? { kind: "base", base: x.before, prev: r.base }
      : { kind: "day", date: x.date, j: x.before, prev: r.days[x.date] });
    try { await cloud.commit(writes); } catch (e) { if (e instanceof Conflict && attempt < 3) continue; throw e; }
    h.pop();
    writeJsonPrivate(historyFile, h);
    return { undone: last.what, made_at: last.at, remaining_undo_steps: h.length };
  }
});

tool("planner_account", {
  title: "Planner sign-in",
  description: "Which Google account the planner connector is signed in as. Pass action \"sign_in\" to open the sign-in page (e.g. to switch accounts) or \"sign_out\" to forget the sign-in.",
  inputSchema: { action: z.enum(["status", "sign_in", "sign_out"]).optional() },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
}, async ({ action = "status" }) => {
  if (action === "sign_out") { cloud.signOut(); return { signed_in: false }; }
  if (action === "sign_in") {
    cloud.signOut();
    if (pendingLogin) pendingLogin.close();
    pendingLogin = await startLogin(cloud, { clientFile: CLIENT_FILE });
    pendingLogin.done.catch(() => {}).finally(() => { pendingLogin = null; });
    return { signed_in: false, sign_in_page: pendingLogin.url, next: "Sign in in the browser window that opened, then ask again." };
  }
  const c = cloud.creds;
  if (!c) throw new NotSignedIn("Not signed in.");
  await cloud.idToken();
  return { signed_in: true, email: c.email, name: c.name, project: cloud.cfg.projectId };
});

/* ---------- command line ---------- */

const cmd = process.argv[2];
if (cmd === "login") {
  const l = await startLogin(cloud, { clientFile: CLIENT_FILE });
  console.log(`Opening ${l.url} in your browser. Sign in with the Google account you use in Daily Planner.`);
  try { const u = await l.done; console.log(`Signed in as ${u.email}. Saved to ${cloud.credFile}.`); process.exit(0); }
  catch (e) { console.error(e.message); process.exit(1); }
} else if (cmd === "logout") {
  cloud.signOut(); console.log("Signed out."); process.exit(0);
} else if (cmd === "status") {
  const c = cloud.creds;
  if (!c) { console.log("Not signed in. Run: node dist/server.js login"); process.exit(1); }
  try { await cloud.idToken(); console.log(`Signed in as ${c.email} (project ${cloud.cfg.projectId}).`); process.exit(0); }
  catch (e) { console.error(e.message); process.exit(1); }
} else {
  await server.connect(new StdioServerTransport());
}
