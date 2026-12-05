// Checks a Firebase ID token (the planner's Google sign-in) without any Firebase server SDK:
// the token is a JWT signed by Google with RS256, and Google publishes the public keys.
// https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let keys = null, keysUntil = 0; // kept for the life of the Worker instance, as long as Google says

async function publicKeys(fetchFn) {
  if (keys && Date.now() < keysUntil) return keys;
  const r = await fetchFn(JWKS_URL);
  if (!r.ok) throw new Error(`Couldn't load Google's sign-in keys (${r.status}).`);
  const j = await r.json();
  const maxAge = Number((/max-age=(\d+)/.exec(r.headers.get("Cache-Control") || "") || [])[1]) || 3600;
  keys = new Map();
  for (const k of j.keys || []) {
    keys.set(k.kid, await crypto.subtle.importKey("jwk", k, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
  }
  keysUntil = Date.now() + maxAge * 1000;
  return keys;
}

const b64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), c => c.charCodeAt(0));
const json = s => JSON.parse(new TextDecoder().decode(b64url(s)));

// Resolves to the token's claims ({sub, email, ...}) or throws an Error with a reason.
export async function verifyFirebaseToken(token, projectId, { fetchFn = fetch, now = Date.now() } = {}) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new Error("Not a sign-in token.");
  let head, claims;
  try { head = json(parts[0]); claims = json(parts[1]); } catch (e) { throw new Error("Not a sign-in token."); }
  if (head.alg !== "RS256" || !head.kid) throw new Error("Unexpected token type.");
  const key = (await publicKeys(fetchFn)).get(head.kid);
  if (!key) throw new Error("Token signed with an unknown key.");
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!ok) throw new Error("Token signature doesn't match.");
  const t = Math.floor(now / 1000);
  if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) throw new Error("Token is for a different app.");
  if (!(claims.exp > t) || !(claims.iat <= t + 300) || !(claims.auth_time <= t + 300)) throw new Error("Token expired.");
  if (!claims.sub) throw new Error("Token has no user.");
  return claims;
}

// For tests: forget the cached keys.
export const _resetKeys = () => { keys = null; keysUntil = 0; };
