// Calendar proxy for the Daily Planner: a Cloudflare Worker (free plan) that fetches a calendar file (.ics)
// for the planner, because most calendar servers don't let web pages read them directly.
//
// It only answers the planner's own site, only fetches with GET, and only passes back real calendar files,
// so it can't be used as a general-purpose proxy. Calendar links can be private (a "secret address"), so
// it stores nothing and logs nothing beyond what Cloudflare keeps for any request.
//
// Setup: see "Calendars" in README.md. Change ALLOWED_ORIGINS if the planner moves.
const ALLOWED_ORIGINS = ["https://mendelhecht03.github.io"];
const MAX_BYTES = 8 * 1024 * 1024;

export default {
  async fetch(req) {
    const origin = req.headers.get("Origin") || "";
    const ok = ALLOWED_ORIGINS.includes(origin);
    const cors = { "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0], "Vary": "Origin" };
    const say = (status, text) => new Response(text, { status, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } });

    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
    if (req.method !== "GET") return say(405, "Only GET is allowed.");
    if (!ok) return say(403, "This proxy only works for the planner.");

    let target;
    try { target = new URL((new URL(req.url).searchParams.get("url") || "").replace(/^webcals?:/i, "https:")); }
    catch (e) { return say(400, "Give a calendar link as ?url=."); }
    if (target.protocol !== "https:" && target.protocol !== "http:") return say(400, "Only http and https links.");

    let r;
    try {
      r = await fetch(target.toString(), { headers: { "Accept": "text/calendar, */*;q=0.5", "User-Agent": "DailyPlanner-CalendarProxy/1" }, redirect: "follow", cf: { cacheTtl: 300 } });
    } catch (e) { return say(502, "Couldn't reach the calendar's server."); }
    if (!r.ok) return say(r.status === 404 || r.status === 410 ? r.status : 502, `The calendar's server answered ${r.status}.`);
    if (Number(r.headers.get("Content-Length") || 0) > MAX_BYTES) return say(413, "That calendar is too large.");
    const text = await r.text();
    if (text.length > MAX_BYTES) return say(413, "That calendar is too large.");
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) return say(403, "That link isn't a calendar.");
    return new Response(text, { headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" } });
  }
};
