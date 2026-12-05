// "Build my routine" for the Daily Planner: a Cloudflare Worker that holds the Claude API key, so the key
// never ships in the static site. The planner sends a summary of the person's calendar (event titles,
// weekdays and usual times, nothing else) and gets back a proposed routine to review.
//
// Who can use it: only the planner's own site, only people signed in to the planner (it checks their
// Firebase sign-in token), optionally only the addresses in ALLOWED_EMAILS, and at most DAILY_LIMIT
// times a day each when the USAGE KV namespace is bound. It stores nothing else and logs no calendar data.
//
// Setup: see "Build my routine with AI" in README.md.
import Anthropic from "@anthropic-ai/sdk";
import { verifyFirebaseToken } from "./auth.js";
import { SYSTEM, SCHEMA, cleanInput, userMessage, cleanOutput } from "./routine.js";

const MAX_BODY = 64 * 1024;

export default {
  async fetch(req, env, ctx) {
    const allowed = String(env.ALLOWED_ORIGINS || "https://mendelhecht03.github.io").split(",").map(s => s.trim()).filter(Boolean);
    const origin = req.headers.get("Origin") || "";
    const ok = allowed.includes(origin);
    const cors = { "Access-Control-Allow-Origin": ok ? origin : allowed[0], "Vary": "Origin" };
    const send = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
    const fail = (status, error) => send(status, { error });

    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" } });
    if (req.method === "GET" && new URL(req.url).pathname === "/health") return send(200, { ok: true, key: !!env.ANTHROPIC_API_KEY, project: !!env.FIREBASE_PROJECT_ID });
    if (req.method !== "POST") return fail(405, "Only POST is allowed.");
    if (!ok) return fail(403, "This only works for the planner.");
    if (!env.ANTHROPIC_API_KEY || !env.FIREBASE_PROJECT_ID) return fail(503, "The AI helper isn't set up yet (missing ANTHROPIC_API_KEY or FIREBASE_PROJECT_ID).");

    // Who's asking
    let user;
    try { user = await verifyFirebaseToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.FIREBASE_PROJECT_ID); }
    catch (e) { return fail(401, "Sign in to the planner to use this."); }
    const emails = String(env.ALLOWED_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    if (emails.length && !(user.email_verified && emails.includes(String(user.email || "").toLowerCase()))) return fail(403, "This planner's AI helper is private.");

    // How often
    const limit = Number(env.DAILY_LIMIT) || 5;
    const slot = `${user.sub}:${new Date().toISOString().slice(0, 10)}`;
    let used = 0;
    if (env.USAGE) {
      used = Number(await env.USAGE.get(slot)) || 0;
      if (used >= limit) return fail(429, `That's ${limit} routines today, the daily limit. Try again tomorrow.`);
    }

    // What they sent
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail(413, "That calendar summary is too large.");
    let input;
    try { input = cleanInput(JSON.parse(raw)); } catch (e) { return fail(400, e.message || "Send the calendar summary as JSON."); }

    // Ask Claude
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, authToken: null, maxRetries: 1, timeout: 120e3 });
    let msg;
    try {
      msg = await client.beta.messages.create({
        model: env.MODEL || "claude-opus-5-5",
        max_tokens: 16000,
        system: SYSTEM,
        messages: [{ role: "user", content: userMessage(input) }],
        output_config: { effort: env.EFFORT || "medium", format: { type: "json_schema", schema: SCHEMA } },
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
      return fail(502, "Claude couldn't build a routine just now. Try again.");
    }
    if (msg.stop_reason === "refusal") return fail(422, "Claude declined to build a routine from this calendar.");
    if (msg.stop_reason === "max_tokens") return fail(502, "Claude's answer was cut off. Try again.");
    const text = msg.content.filter(b => b.type === "text").map(b => b.text).join("");

    let out;
    try { out = cleanOutput(JSON.parse(text), input.cats); }
    catch (e) { console.error("Unusable answer", e.message); return fail(502, "Claude's answer couldn't be used. Try again."); }

    if (env.USAGE) ctx.waitUntil(env.USAGE.put(slot, String(used + 1), { expirationTtl: 2 * 86400 }));
    console.log(JSON.stringify({ model: msg.model, in: msg.usage.input_tokens, out: msg.usage.output_tokens, blocks: out.blocks.length }));
    return send(200, { ...out, model: msg.model, left: env.USAGE ? limit - used - 1 : null });
  }
};
