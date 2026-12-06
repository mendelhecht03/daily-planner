// Runs the Worker in Node with Google's keys and Claude's API faked, so no account or key is needed.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { _resetKeys } from "../src/auth.js";
import { cleanInput, cleanOutput, userMessage } from "../src/routine.js";

const PROJECT = "demo-planner", ORIGIN = "https://mendelhecht03.github.io";
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64 = o => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
async function token(over = {}) {
  const t = Math.floor(Date.now() / 1000);
  const body = b64({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: "u1", email: "me@example.com", email_verified: true, iat: t - 10, auth_time: t - 10, exp: t + 3600, ...over });
  const head = b64({ alg: "RS256", kid: "k1", typ: "JWT" });
  const sig = Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(head + "." + body))).toString("base64url");
  return `${head}.${body}.${sig}`;
}

let claude, sent;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.includes("securetoken@system.gserviceaccount.com")) return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "Cache-Control": "max-age=600" } });
  if (u.startsWith("https://api.anthropic.com/")) {
    sent = { url: u, headers: new Headers(init.headers instanceof Headers ? init.headers : Object.entries(init.headers || {})), body: JSON.parse(init.body) };
    return new Response(JSON.stringify(claude), { status: claude.status || 200, headers: { "Content-Type": "application/json", "request-id": "req_test" } });
  }
  return realFetch(url, init);
};
const answer = o => ({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(o) }], usage: { input_tokens: 900, output_tokens: 700 } });
const env = { ANTHROPIC_API_KEY: "sk-test", FIREBASE_PROJECT_ID: PROJECT };
const store = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), m }; };
const ctx = { waitUntil: p => p };
const body = { tz: "America/New_York", weeks: 4, cats: ["Work", "Study", "Deep Work", "Buffer / Open"], note: "Gym Mon/Wed/Fri", bed: null,
  events: [{ t: "Team standup", cal: "Work", n: 18, w: 4, days: [1, 2, 3, 4, 5], s: 570, e: 585, loc: "Secret office", desc: "secret notes" }] };
const call = async (over = {}, e = env) => worker.fetch(new Request("https://planner-ai.example.workers.dev/", {
  method: "POST", headers: { Origin: ORIGIN, Authorization: "Bearer " + (over.tok ?? await token()), "Content-Type": "application/json" }, body: JSON.stringify(over.body ?? body) }), e, ctx);

beforeEach(() => { _resetKeys(); sent = null; claude = answer({ summary: "Standups every weekday.", bedtime: "23:00", newCategories: ["Fitness"],
  blocks: [{ start: "07:00", end: "07:45", title: "Morning routine", category: "buffer / open", note: "", fromCalendar: false, why: "Start the day" },
    { start: "09:30", end: "09:45", title: "Team standup", category: "Work", note: "", fromCalendar: true, why: "Mon to Fri at 9:30 in Work" },
    { start: "09:40", end: "12:00", title: "Deep work", category: "Deep Work", note: "", fromCalendar: false, why: "Focus" },
    { start: "18:00", end: "19:00", title: "Gym", category: "Fitness", note: "", fromCalendar: false, why: "From your note" },
    { start: "20:00", end: "19:00", title: "Backwards", category: "Work", note: "", fromCalendar: false, why: "" }] }); });

test("a signed-in request gets a cleaned routine, and only the summary fields reach Claude", async () => {
  const r = await call();
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.ok(sent.headers.get("x-api-key") === "sk-test" || sent.headers.get("authorization") === "Bearer sk-test");
  assert.match(sent.headers.get("anthropic-beta"), /server-side-fallback-2026-07-01/);
  assert.equal(sent.body.model, "claude-opus-5-5");
  assert.equal(sent.body.fallbacks, "default");
  assert.equal(sent.body.output_config.format.type, "json_schema");
  assert.equal(sent.body.output_config.effort, "medium");
  const prompt = JSON.stringify(sent.body.messages);
  assert.match(prompt, /Team standup \| Work \| 18x \| Mon Tue Wed Thu Fri \| 4 wk \| 09:30-09:45/);
  assert.doesNotMatch(prompt, /Secret office|secret notes/);
  assert.deepEqual(j.blocks.map(b => [b.s, b.e, b.a, b.c]), [[420, 465, "Morning routine", "Buffer / Open"], [570, 585, "Team standup", "Work"], [585, 720, "Deep work", "Deep Work"], [1080, 1140, "Gym", "Fitness"]]);
  assert.deepEqual(j.newCats, ["Fitness"]);
  assert.equal(j.bed, 1380);
});

test("no sign-in, a forged token, another project or another site is turned away", async () => {
  assert.equal((await call({ tok: "nope" })).status, 401);
  const t = await token(); const forged = t.slice(0, t.lastIndexOf(".") + 1) + "AAAA";
  assert.equal((await call({ tok: forged })).status, 401);
  assert.equal((await call({ tok: await token({ aud: "other" }) })).status, 401);
  assert.equal((await call({ tok: await token({ exp: 1 }) })).status, 401);
  const r = await worker.fetch(new Request("https://x/", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" }), env, ctx);
  assert.equal(r.status, 403);
  assert.equal(sent, null);
});

test("ALLOWED_EMAILS and the daily limit", async () => {
  assert.equal((await call({}, { ...env, ALLOWED_EMAILS: "someone@else.com" })).status, 403);
  assert.equal((await call({}, { ...env, ALLOWED_EMAILS: "ME@example.com" })).status, 200);
  const USAGE = store(), e = { ...env, USAGE, DAILY_LIMIT: "2" };
  assert.equal((await call({}, e)).status, 200);
  assert.equal((await call({}, e)).status, 200);
  const r = await call({}, e);
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /daily limit/);
});

test("refusals and bad answers become plain messages", async () => {
  claude = { ...answer({}), stop_reason: "refusal", content: [] };
  assert.equal((await call()).status, 422);
  claude = { ...answer({}), content: [{ type: "text", text: "not json" }] };
  assert.equal((await call()).status, 502);
  claude = { status: 401, type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } };
  const r = await call();
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /API key/);
});

test("input is capped and cleaned", () => {
  const x = cleanInput({ tz: "X", events: [...Array(300)].map((_, i) => ({ t: "e" + i, days: [1, 9, "x"], s: 60, e: 120 })), note: "n".repeat(900) });
  assert.equal(x.groups.length, 150);
  assert.deepEqual(x.groups[0].days, [1]);
  assert.equal(x.note.length, 500);
  assert.match(userMessage(x), /Existing categories: \(none\)/);
  assert.throws(() => cleanOutput({ blocks: [] }, []));
  assert.equal(cleanOutput({ blocks: [{ start: "23:00", end: "00:00", title: "Late", category: "?", note: "", why: "" }], bedtime: "00:30" }, []).bed, 1470);
});
