// Talking to the planner's Firebase project as the signed-in Google account.
//
// The server never holds an admin key. It keeps the Firebase refresh token from a normal Google
// sign-in (see login.js), trades it for a short-lived ID token, and calls the Firestore REST API with
// that. Firestore's security rules then apply exactly as they do to the phone: this account can
// read and write planners/{its uid} and nothing else.
//
// Cloud layout (shared with the app's sync.js):
//   planners/{uid}            = { base: JSON text of the routine, at: edit time in ms }
//   planners/{uid}/days/{date} = { j: JSON text of the day, or null once cleared, at: edit time in ms }
// Every write sets a fresh "at", so devices take the change as the newest edit and show it live.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// The planner's Firebase web config. These are public identifiers, not secrets (they ship in the
// web app's sync-config.js); the Firestore rules are what keep each planner private.
export const DEFAULT_CONFIG = {
  apiKey: "AIzaSyAe0pTRA2-m9Tv2oAS1-L9SdiXh1f7kHsw",
  authDomain: "daily-planner-pufbm.firebaseapp.com",
  projectId: "daily-planner-pufbm",
  appId: "1:191945965166:web:a4e062bd03b058eb29f07f"
};

export function config(env = process.env) {
  return {
    apiKey: env.PLANNER_FIREBASE_API_KEY || DEFAULT_CONFIG.apiKey,
    authDomain: env.PLANNER_FIREBASE_AUTH_DOMAIN || DEFAULT_CONFIG.authDomain,
    projectId: env.PLANNER_FIREBASE_PROJECT_ID || DEFAULT_CONFIG.projectId,
    appId: env.PLANNER_FIREBASE_APP_ID || DEFAULT_CONFIG.appId,
    // For tests: point at the Firebase emulators instead of the real project.
    firestoreEmulator: env.FIRESTORE_EMULATOR_HOST || "",
    authEmulator: env.FIREBASE_AUTH_EMULATOR_HOST || ""
  };
}

// Where the sign-in is kept: %APPDATA%\daily-planner-mcp on Windows, ~/.config/daily-planner-mcp elsewhere.
export function dataDir(env = process.env) {
  if (env.PLANNER_MCP_HOME) return env.PLANNER_MCP_HOME;
  if (process.platform === "win32" && env.APPDATA) return path.join(env.APPDATA, "daily-planner-mcp");
  return path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "daily-planner-mcp");
}

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
export function writeJsonPrivate(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export class NotSignedIn extends Error {}
export class Conflict extends Error {}

export class Cloud {
  constructor(cfg = config(), dir = dataDir()) {
    this.cfg = cfg;
    this.credFile = path.join(dir, "credentials.json");
    this.token = null; // { idToken, uid, exp }
  }

  get creds() { return readJson(this.credFile, null); }
  saveCreds(c) { writeJsonPrivate(this.credFile, { ...c, projectId: this.cfg.projectId, savedAt: new Date().toISOString() }); this.token = null; }
  signOut() { try { fs.unlinkSync(this.credFile); } catch {} this.token = null; }

  get docsRoot() {
    const host = this.cfg.firestoreEmulator ? `http://${this.cfg.firestoreEmulator}` : "https://firestore.googleapis.com";
    return `${host}/v1/projects/${this.cfg.projectId}/databases/(default)/documents`;
  }

  async idToken() {
    if (this.token && this.token.exp > Date.now() + 60_000) return this.token;
    const c = this.creds;
    if (!c || !c.refreshToken || (c.projectId && c.projectId !== this.cfg.projectId)) throw new NotSignedIn("Not signed in to the planner yet.");
    const base = this.cfg.authEmulator ? `http://${this.cfg.authEmulator}/securetoken.googleapis.com` : "https://securetoken.googleapis.com";
    const res = await fetch(`${base}/v1/token?key=${encodeURIComponent(this.cfg.apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: c.refreshToken })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.message || res.statusText;
      if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test(msg)) {
        this.signOut();
        throw new NotSignedIn(`The saved sign-in no longer works (${msg}). Sign in again.`);
      }
      throw new Error(`Couldn't refresh the sign-in: ${msg}`);
    }
    if (body.refresh_token && body.refresh_token !== c.refreshToken) this.saveCreds({ ...c, refreshToken: body.refresh_token });
    this.token = { idToken: body.id_token, uid: body.user_id, exp: Date.now() + Number(body.expires_in || 3600) * 1000 };
    return this.token;
  }

  async request(method, url, body) {
    const { idToken } = await this.idToken();
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const out = await res.json().catch(() => ({}));
    if (res.ok) return out;
    if (res.status === 404) return null;
    const status = out?.error?.status || "";
    if (status === "FAILED_PRECONDITION" || status === "ABORTED") throw new Conflict(out.error.message);
    if (res.status === 401) { this.token = null; throw new NotSignedIn("The planner refused the sign-in. Sign in again."); }
    if (res.status === 403) throw new Error("Firestore refused access (permission denied). Check firestore.rules and that you signed in with the same Google account as the app.");
    throw new Error(`Firestore error ${res.status}: ${out?.error?.message || res.statusText}`);
  }

  async uid() { return (await this.idToken()).uid; }

  // Reads the routine doc and some day docs in one round trip.
  // Returns { base: { data, updateTime } | null, days: { [date]: { data, updateTime } | null } }
  async read(dates = []) {
    const uid = await this.uid();
    const root = `projects/${this.cfg.projectId}/databases/(default)/documents`;
    const names = [`${root}/planners/${uid}`, ...dates.map(k => `${root}/planners/${uid}/days/${k}`)];
    const res = await this.request("POST", `${this.docsRoot}:batchGet`, { documents: names });
    const out = { base: null, days: {} };
    dates.forEach(k => out.days[k] = null);
    for (const r of res || []) {
      if (!r.found) continue;
      const doc = { data: decode(r.found.fields || {}), updateTime: r.found.updateTime };
      const n = r.found.name;
      if (n === names[0]) out.base = doc;
      else out.days[n.slice(n.lastIndexOf("/") + 1)] = doc;
    }
    return out;
  }

  // Writes all at once, failing with Conflict if a doc changed since it was read.
  // writes: [{ kind: "base", base: text, prev } | { kind: "day", date, j: text|null, prev }], prev = the doc as read (or null)
  async commit(writes) {
    const uid = await this.uid();
    const root = `projects/${this.cfg.projectId}/databases/(default)/documents`;
    const at = Date.now();
    const body = {
      writes: writes.map(w => {
        const name = w.kind === "base" ? `${root}/planners/${uid}` : `${root}/planners/${uid}/days/${w.date}`;
        const fields = w.kind === "base" ? { base: str(w.base), at: int(at) } : { j: w.j === null ? { nullValue: null } : str(w.j), at: int(at) };
        // The routine doc also holds the app's bedtime (bed, bedAt); only touch the fields written here.
        return { update: { name, fields }, ...(w.kind === "base" ? { updateMask: { fieldPaths: ["base", "at"] } } : {}), currentDocument: w.prev ? { updateTime: w.prev.updateTime } : { exists: false } };
      })
    };
    await this.request("POST", `${this.docsRoot}:commit`, body);
    return at;
  }
}

const str = s => ({ stringValue: String(s) });
const int = n => ({ integerValue: String(Math.round(n)) });

function decode(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if ("stringValue" in v) out[k] = v.stringValue;
    else if ("integerValue" in v) out[k] = Number(v.integerValue);
    else if ("doubleValue" in v) out[k] = Number(v.doubleValue);
    else if ("nullValue" in v) out[k] = null;
    else if ("booleanValue" in v) out[k] = v.booleanValue;
  }
  return out;
}
