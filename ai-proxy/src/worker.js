// The Daily Planner's AI helper: a Cloudflare Worker that holds the Claude API key, so the key never ships in
// the static site. Two jobs:
//   POST /       "Build my routine": a summary of the person's calendar (event titles, weekdays and usual
//                times, nothing else) in, a proposed routine to review out.
//   POST /next   "What should I do?": one day's blocks and open time plus the open to-dos (titles, lengths,
//                due dates) in, up to 3 to-dos (6 when planning tomorrow) with times to put them in out.
//
// Who can use it: only the planner's own site, only people signed in to the planner (it checks their
// Firebase sign-in token), optionally only the addresses in ALLOWED_EMAILS, and at most DAILY_LIMIT
// times a day each when the USAGE KV namespace is bound (DAILY_LIMIT for routines, NEXT_LIMIT for "What should I do?"). It stores nothing else and logs no calendar data.
//
// Setup: see "Build my routine with AI" in README.md.
import Anthropic from "@anthropic-ai/sdk";
import { verifyFirebaseToken } from "./auth.js";
import * as routine from "./routine.js";
import * as next from "./next.js";

const MAX_BODY = 64 * 1024;

// What differs between the two jobs.
const JOBS = {
  routine: { mod: routine, key: "", limit: env => Number(env.DAILY_LIMIT) || 5, effort: env => env.EFFORT || "medium", maxTokens: 16000,
    what: "routines", tooBig: "That calendar summary is too large.", bad: "Send the calendar summary as JSON.",
    failed: "Claude couldn't build a routine just now. Try again.", declined: "Claude declined to build a routine from this calendar.",
    ok: out => out.blocks.length, clean: (o, input) => routine.cleanOutput(o, input.cats) },
  next: { mod: next, key: ":next", limit: env => Number(env.NEXT_LIMIT) || 20, effort: env => env.NEXT_EFFORT || "low", maxTokens: 8000,
    what: "suggestions", tooBig: "That list of to-dos is too large.", bad: "Send the day and the to-dos as JSON.",
    failed: "Claude couldn't suggest anything just now. Try again.", declined: "Claude declined to suggest from this list.",
    ok: out => out.picks.length, clean: (o, input) => next.cleanOutput(o, input) }
};

export default {
  async fetch(req, env, ctx) {
    const allowed = String(env.ALLOWED_ORIGINS || "https://mendelhecht03.github.io").split(",").map(s => s.trim()).filter(Boolean);
    const origin = req.headers.get("Origin") || "";
    const ok = allowed.includes(origin);
    const cors = { "Access-Control-Allow-Origin": ok ? origin : allowed[0], "Vary": "Origin" };
    const send = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
    const fail = (status, error) => send(status, { error });

    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" } });
    const path = new URL(req.url).pathname.replace(/\/+$/, "") || "/";
    if (req.method === "GET" && path === "/health") return send(200, { ok: true, key: !!env.ANTHROPIC_API_KEY, project: !!env.FIREBASE_PROJECT_ID });
    if (req.method !== "POST") return fail(405, "Only POST is allowed.");
    if (!ok) return fail(403, "This only works for the planner.");
    const job = path === "/" || path === "/routine" ? JOBS.routine : path === "/next" ? JOBS.next : null;
    if (!job) return fail(404, "Nothing here.");
    if (!env.ANTHROPIC_API_KEY || !env.FIREBASE_PROJECT_ID) return fail(503, "The AI helper isn't set up yet (missing ANTHROPIC_API_KEY or FIREBASE_PROJECT_ID).");

    // Who's asking
    let user;
    try { user = await verifyFirebaseToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.FIREBASE_PROJECT_ID); }
    catch (e) { return fail(401, "Sign in to the planner to use this."); }
    const emails = String(env.ALLOWED_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    if (emails.length && !(user.email_verified && emails.includes(String(user.email || "").toLowerCase()))) return fail(403, "This planner's AI helper is private.");

    // How often
    const limit = job.limit(env);
    const slot = `${user.sub}${job.key}:${new Date().toISOString().slice(0, 10)}`;
    let used = 0;
    if (env.USAGE) {
      used = Number(await env.USAGE.get(slot)) || 0;
      if (used >= limit) return fail(429, `That's ${limit} ${job.what} today, the daily limit. Try again tomorrow.`);
    }

    // What they sent
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail(413, job.tooBig);
    let input;
    try { input = job.mod.cleanInput(JSON.parse(raw)); } catch (e) { return fail(400, e.message || job.bad); }

    // Ask Claude
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, authToken: null, maxRetries: 1, timeout: 120e3 });
    let msg;
    try {
      msg = await client.beta.messages.create({
        model: env.MODEL || "claude-opus-5-5",
        max_tokens: job.maxTokens,
        system: job.mod.SYSTEM,
        messages: [{ role: "user", content: job.mod.userMessage(input) }],
        output_config: { effort: job.effort(env), format: { type: "json_schema", schema: job.mod.SCHEMA } },
        // If a safety check declines the request, the API retries it on a fallback model in the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default"
      });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return fail(429, "Claude is busy right now. Try again in a minute.");
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fail(503, "The AI helper's API key was refused. Check ANTHROPIC_API_KEY.");
      if (e instanceof Anthropic.BadRequestError && /credit|billing/i.test(e.message)) return fail(503, "The AI helper's Claude account is out of credit.");
      if (e instanceof Anthropic.APIConnectionError) return fail(502, "Couldn't reach Claude. Try again.");
      console.error("Claude request failed", e && e.status, e && e.message);
      return fail(502, job.failed);
    }
    if (msg.stop_reason === "refusal") return fail(422, job.declined);
    if (msg.stop_reason === "max_tokens") return fail(502, "Claude's answer was cut off. Try again.");
    const text = msg.content.filter(b => b.type === "text").map(b => b.text).join("");

    let out;
    try { out = job.clean(JSON.parse(text), input); }
    catch (e) { console.error("Unusable answer", e.message); return fail(502, "Claude's answer couldn't be used. Try again."); }

    if (env.USAGE) ctx.waitUntil(env.USAGE.put(slot, String(used + 1), { expirationTtl: 2 * 86400 }));
    console.log(JSON.stringify({ model: msg.model, in: msg.usage.input_tokens, out: msg.usage.output_tokens, job: path, n: job.ok(out) }));
    return send(200, { ...out, model: msg.model, left: env.USAGE ? limit - used - 1 : null });
  }
};
