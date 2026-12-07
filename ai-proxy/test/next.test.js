// "What should I do?" (POST /next): the same Worker, with Claude's API faked.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { _resetKeys } from "../src/auth.js";
import { cleanInput, cleanOutput, userMessage } from "../src/next.js";

const PROJECT = "demo-planner", ORIGIN = "https://mendelhecht03.github.io";
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64 = o => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
async function token() {
  const t = Math.floor(Date.now() / 1000);
  const body = b64({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: "u1", email: "me@example.com", email_verified: true, iat: t - 10, auth_time: t - 10, exp: t + 3600 });
  const head = b64({ alg: "RS256", kid: "k1", typ: "JWT" });
  const sig = Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(head + "." + body))).toString("base64url");
  return `${head}.${body}.${sig}`;
}
let claude, sent;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.includes("securetoken@system.gserviceaccount.com")) return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "Cache-Control": "max-age=600" } });
  if (u.startsWith("https://api.anthropic.com/")) { sent = JSON.parse(init.body); return new Response(JSON.stringify(claude), { status: 200, headers: { "Content-Type": "application/json", "request-id": "req_test" } }); }
  return realFetch(url, init);
};
const answer = o => ({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(o) }], usage: { input_tokens: 500, output_tokens: 300 } });
const env = { ANTHROPIC_API_KEY: "sk-test", FIREBASE_PROJECT_ID: PROJECT };
const store = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), m }; };
const ctx = { waitUntil: p => p };
const body = { tz: "America/New_York", date: "2026-12-07", now: 600, bed: 1380, note: "tired",
  plan: [{ s: 540, e: 600, t: "Standup", c: "Work", loc: "Room 4" }, { s: 720, e: 780, t: "Lunch", c: "Meals" }],
  slots: [{ s: 600, e: 720 }, { s: 780, e: 1380 }],
  tasks: [{ id: "1", t: "Write report", len: 90, due: "2026-12-08", list: "Work", notes: "secret notes" }, { id: "2", t: "Call plumber", len: 15, due: "2026-12-01" }, { id: "3", t: "Read book", len: 60 }] };
const call = async (b = body, e = env, path = "/next") => worker.fetch(new Request("https://planner-ai.example.workers.dev" + path, {
  method: "POST", headers: { Origin: ORIGIN, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify(b) }), e, ctx);

beforeEach(() => { _resetKeys(); sent = null; claude = answer({ summary: "Report first while you're fresh.", picks: [
  { task: "1", start: "10:05", end: "11:35", why: "Due tomorrow" },
  { task: "2", start: "13:00", end: "13:15", why: "Overdue and quick" },
  { task: "2", start: "14:00", end: "14:15", why: "Again" },
  { task: "9", start: "15:00", end: "15:30", why: "Made up" },
  { task: "3", start: "12:00", end: "12:30", why: "During lunch" }] }); });

test("a signed-in request gets cleaned picks, and only the listed fields reach Claude", async () => {
  const r = await call();
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(j.picks.map(p => [p.id, p.s, p.e]), [["1", 605, 695], ["2", 780, 795]]);
  assert.equal(j.summary, "Report first while you're fresh.");
  assert.equal(sent.output_config.effort, "low");
  const prompt = sent.messages[0].content;
  assert.match(prompt, /Day: Monday 2026-12-07/);
  assert.match(prompt, /Current time: 10:00/);
  assert.match(prompt, /- 1 \| Write report \| 90 min \| due tomorrow \| Work/);
  assert.match(prompt, /- 2 \| Call plumber \| 15 min \| overdue by 6 days/);
  assert.match(prompt, /- 13:00-23:00 \(600 min\)/);
  assert.doesNotMatch(prompt, /secret notes|Room 4/);
});

test("its own daily limit, apart from routines", async () => {
  const USAGE = store(), e = { ...env, USAGE, NEXT_LIMIT: "1", DAILY_LIMIT: "1" };
  assert.equal((await call(body, e)).status, 200);
  const r = await call(body, e);
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /1 suggestions today/);
  assert.equal([...USAGE.m.keys()].filter(k => k.includes(":next:")).length, 1);
});

test("no to-dos, or an unknown path, is turned away before Claude", async () => {
  assert.equal((await call({ ...body, tasks: [] })).status, 400);
  assert.equal((await call(body, env, "/other")).status, 404);
  assert.equal(sent, null);
});

test("picks stay inside the open time and can be none", () => {
  const x = cleanInput(body);
  assert.equal(x.tasks[0].due, "2026-12-08");
  assert.equal(x.tasks[2].due, "");
  // runs past the end of its open stretch: cut at the stretch's end
  assert.deepEqual(cleanOutput({ summary: "", picks: [{ task: "1", start: "11:00", end: "12:30", why: "" }] }, x).picks.map(p => [p.s, p.e]), [[660, 720]]);
  // starts in a block, not open time: dropped
  assert.equal(cleanOutput({ summary: "", picks: [{ task: "1", start: "09:30", end: "10:00", why: "" }] }, x).picks.length, 0);
  assert.deepEqual(cleanOutput({ summary: "Nothing fits.", picks: [] }, x), { summary: "Nothing fits.", picks: [] });
  assert.match(userMessage(cleanInput({ ...body, now: null })), /not today/);
});

test("a to-do with a place keeps its travel inside the open time", () => {
  const x = cleanInput({ ...body, tasks: [{ id: "1", t: "Gym", len: 60, pl: "City Gym", go: 20, back: 25, mode: "drive" }, { id: "2", t: "Email Sam", len: 30, est: true }] });
  assert.match(userMessage(x), /- 1 \| Gym \| 60 min \| no due date \| - \| at City Gym, 20 min drive there and 25 min back/);
  assert.match(userMessage(x), /- 2 \| Email Sam \| estimate \(default 30 min\)/);
  const pick = (start, end) => cleanOutput({ summary: "", picks: [{ task: "1", start, end, why: "" }] }, x).picks.map(p => [p.s, p.e]);
  // open 10:00-12:00: leaving at 10:00 for an 10:20 start is fine, back by 11:45
  assert.deepEqual(pick("10:20", "11:20"), [[620, 680]]);
  // starting at 10:05 would mean leaving at 9:45, in the standup: dropped
  assert.deepEqual(pick("10:05", "11:05"), []);
  // runs long: cut so the drive home still ends by 12:00
  assert.deepEqual(pick("10:30", "11:50"), [[630, 695]]);
  // an estimated to-do may run longer than its default
  assert.deepEqual(cleanOutput({ summary: "", picks: [{ task: "2", start: "13:00", end: "13:10", why: "" }] }, x).picks.map(p => [p.s, p.e]), [[780, 790]]);
});

test("planning tomorrow: up to 6 picks, and carried-over to-dos are marked", () => {
  const tasks = Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), t: "Task " + (i + 1), len: 15, carry: i === 0 }));
  const picks = tasks.map((t, i) => ({ task: t.id, start: `${13 + Math.floor(i / 2)}:${i % 2 ? "30" : "00"}`, end: `${13 + Math.floor(i / 2)}:${i % 2 ? "45" : "15"}`, why: "" }));
  // by default still at most 3
  assert.equal(cleanOutput({ summary: "", picks }, cleanInput({ ...body, tasks })).picks.length, 3);
  const x = cleanInput({ ...body, now: null, max: 6, tasks });
  assert.equal(x.max, 6);
  assert.equal(cleanOutput({ summary: "", picks }, x).picks.length, 6);
  // asking for more than 6 is capped
  assert.equal(cleanInput({ ...body, max: 40, tasks }).max, 6);
  const m = userMessage(x);
  assert.match(m, /Pick at most 6 to-dos/);
  assert.match(m, /- 1 \| Task 1 .*\| yes, do this day$/m);
  assert.match(m, /- 2 \| Task 2 .*\| no$/m);
});
