// One-time sign-in: serves a small page on http://localhost, opens it in the browser, and waits for
// the page to hand back the Firebase session after a normal "Sign in with Google".
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { NotSignedIn } from "./cloud.js";

const page = (cfg, nonce) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connect your AI assistant to Daily Planner</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:12vh auto;padding:0 20px;color:#1d1d1f}
@media(prefers-color-scheme:dark){body{background:#111;color:#eee}}
h1{font-size:1.5rem;margin:0 0 .5rem}p{margin:.5rem 0 1.25rem;opacity:.8}
button{font:inherit;font-weight:600;padding:.7rem 1.2rem;border-radius:99px;border:1px solid #8884;background:#fff;color:#1d1d1f;cursor:pointer}
#status{margin-top:1.25rem}.ok{color:#1f7a4d}.err{color:#c62f4f}</style></head><body>
<h1>Connect your AI assistant</h1>
<p>Sign in with the same Google account you use in Daily Planner. Your assistant will be able to read and change that planner, and nothing else in your Google account.</p>
<button id="go" disabled>Sign in with Google</button><div id="status" role="status"></div>
<script type="application/json" id="cfg">${JSON.stringify({ firebase: { apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId }, authEmulator: cfg.authEmulator, nonce }).replace(/</g, "\\u003c")}</script>
<script type="module" src="/login-client.js"></script></body></html>`;

export function openBrowser(url) {
  const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url.replace(/&/g, "^&")]]
    : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try { spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: true }).on("error", () => {}).unref(); } catch {}
}

// Starts the sign-in page. Resolves { url, done } right away; done settles when sign-in finishes or times out.
export async function startLogin(cloud, { clientFile, open = true, timeoutMs = 10 * 60_000, port = 0 } = {}) {
  const nonce = crypto.randomBytes(16).toString("hex");
  const client = fs.readFileSync(clientFile, "utf8");
  let settle;
  const done = new Promise((res, rej) => settle = { res, rej });
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://localhost");
    const send = (code, type, body) => { res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
    if (req.method === "GET" && u.pathname === "/") return send(200, "text/html; charset=utf-8", page(cloud.cfg, nonce));
    if (req.method === "GET" && u.pathname === "/login-client.js") return send(200, "text/javascript; charset=utf-8", client);
    if (req.method === "POST" && u.pathname === "/done") {
      const okNonce = u.searchParams.get("nonce") || "";
      if (okNonce.length !== nonce.length || !crypto.timingSafeEqual(Buffer.from(okNonce), Buffer.from(nonce))) return send(403, "application/json", JSON.stringify({ error: "This sign-in page is out of date. Ask your assistant to sign in again." }));
      let body = "";
      req.on("data", c => { body += c; if (body.length > 64_000) req.destroy(); });
      req.on("end", async () => {
        try {
          const b = JSON.parse(body);
          if (!b.refreshToken || !b.uid) throw new Error("The page didn't send a sign-in.");
          cloud.saveCreds({ refreshToken: b.refreshToken, uid: b.uid, email: b.email, name: b.name });
          const tok = await cloud.idToken(); // proves the session works before calling it done
          if (tok.uid !== b.uid) throw new NotSignedIn("The sign-in didn't match. Try again.");
          send(200, "application/json", JSON.stringify({ ok: true }));
          settle.res({ email: b.email, uid: b.uid });
          setTimeout(() => server.close(), 500);
        } catch (e) {
          cloud.signOut();
          send(400, "application/json", JSON.stringify({ error: e.message }));
        }
      });
      return;
    }
    send(404, "text/plain", "Not found");
  });
  await new Promise((res, rej) => server.once("error", rej).listen(port, "127.0.0.1", res));
  const url = `http://localhost:${server.address().port}/`;
  const timer = setTimeout(() => { server.close(); settle.rej(new Error("Sign-in timed out.")); }, timeoutMs);
  timer.unref();
  done.finally(() => clearTimeout(timer)).catch(() => {});
  if (open) openBrowser(url);
  return { url, done, close: () => server.close() };
}
