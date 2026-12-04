// Runs in the browser page that login.js opens. Signs in with Google through the planner's own
// Firebase project, then hands the session to the local MCP server on this computer.
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signInWithCredential, connectAuthEmulator } from "firebase/auth";

const cfg = JSON.parse(document.getElementById("cfg").textContent);
const $ = id => document.getElementById(id);
const auth = getAuth(initializeApp(cfg.firebase));
if (cfg.authEmulator) connectAuthEmulator(auth, `http://${cfg.authEmulator}`, { disableWarnings: true });

function show(msg, kind = "") { const s = $("status"); s.textContent = msg; s.className = kind; }

async function finish(user) {
  show("Signed in. Connecting your planner…");
  const res = await fetch(`/done?nonce=${encodeURIComponent(cfg.nonce)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: user.refreshToken, uid: user.uid, email: user.email || "", name: user.displayName || "" })
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) { show(out.error || "Something went wrong. Close this tab and try again.", "err"); return; }
  $("go").hidden = true;
  show(`Done. Your AI assistant can now use the planner of ${user.email}. You can close this tab.`, "ok");
}

async function signIn() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  try {
    finish((await signInWithPopup(auth, p)).user);
  } catch (e) {
    if (e.code === "auth/popup-blocked") return signInWithRedirect(auth, p);
    if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return show("");
    show(e.code === "auth/unauthorized-domain"
      ? "Google sign-in isn't allowed on localhost for this Firebase project. In the Firebase console, add localhost under Authentication > Settings > Authorized domains."
      : `Sign-in didn't work (${e.code || e.message}).`, "err");
  }
}

getRedirectResult(auth).then(r => r && finish(r.user)).catch(e => show(`Sign-in didn't work (${e.code || e.message}).`, "err"));
$("go").onclick = signIn;
$("go").disabled = false;
// Automated tests against the emulator can't use Google's popup.
if (cfg.authEmulator) window.testSignIn = async email =>
  finish((await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name: "Test" })))).user);
