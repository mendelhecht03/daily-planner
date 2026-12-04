// End to end: the real planner app and this MCP server, both on the Firebase emulator.
//
//   1. npx firebase-tools emulators:start --only auth,firestore --project demo-planner   (from the repo root)
//   2. Serve the repo root on http://127.0.0.1:5173/ with a sync-config.js that sets
//      { apiKey: "fake-key", authDomain: "demo-planner.firebaseapp.com", projectId: "demo-planner", appId: "1:1:web:1", useEmulator: true }
//   3. npm run build && npm run test:e2e [app url]
//
// Checks sign-in through the login page, that changes made by tools show up live in the open app,
// that changes made in the app are seen by the tools, undo, and that another account can't read the planner.
import { createRequire } from "node:module";
// Playwright is not a dependency of the server; use the copy installed with your test tools.
const { chromium } = createRequire(import.meta.url)("playwright");
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { Cloud, config } from "../src/cloud.js";
import { startLogin } from "../src/login.js";

const APP = process.argv[2] || "http://127.0.0.1:5173/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const home = fs.mkdtempSync(path.join(os.tmpdir(), "planner-mcp-"));
const env = { ...process.env, PLANNER_MCP_HOME: home, PLANNER_FIREBASE_PROJECT_ID: "demo-planner", PLANNER_FIREBASE_API_KEY: "fake-key",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" };
const cfg = config(env);
const today = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)(new Date());
let pass = 0;
const step = (name, cond, extra = "") => { assert.ok(cond, name + " " + extra); pass++; console.log("ok -", name); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
const app = await ctx.newPage();
app.on("pageerror", e => console.log("[app pageerror]", e.message));
await app.goto(APP);
await app.waitForSelector("#syncIn", { timeout: 15000 });
await app.evaluate(() => window.plannerSync.testSignIn("mendel@example.com", "Mendel Test"));
await app.waitForFunction(() => window.plannerSync.status === "synced", null, { timeout: 15000 });
await sleep(1500);

// --- MCP server, not signed in yet: a tool call should start the sign-in page
const client = new Client({ name: "e2e", version: "1" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.resolve("dist/server.js")], env, stderr: "inherit" }));
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content[0].text;
  if (r.isError) return { error: text };
  return JSON.parse(text);
};
const tools = (await client.listTools()).tools.map(t => t.name);
step("lists 14 tools", tools.length === 14, tools.join(","));
const first = await call("get_day");
step("asks to sign in when signed out", /sign-in page has opened/.test(first.error || ""), first.error);
const url = /open (http:\/\/localhost:\d+\/)/.exec(first.error)[1];

// --- the login page, signing in as the same Google account
const lp = await ctx.newPage();
lp.on("pageerror", e => console.log("[login pageerror]", e.message));
await lp.goto(url);
await lp.waitForFunction(() => typeof window.testSignIn === "function", null, { timeout: 15000 });
await lp.evaluate(() => window.testSignIn("mendel@example.com"));
await lp.waitForSelector("#status.ok", { timeout: 15000 });
step("login page saves the sign-in", fs.existsSync(path.join(home, "credentials.json")));
const acct = await call("planner_account");
step("signed in as the app's account", acct.email === "mendel@example.com", JSON.stringify(acct));

// --- read
const day = await call("get_day", { date: "today" });
step("get_day reads the routine", day.blocks.length > 10 && day.blocks[0].name === "Morning Routine & Hydration", day.blocks[0]?.name);

// --- write from the agent, see it live in the app
const added = await call("add_block", { start: "10:00", end: "10:45", name: "Dentist", note: "Bring forms" });
step("add_block works", added.changed && added.day.blocks.some(b => b.name === "Dentist" && b.start === "10:00"));
await app.waitForFunction(() => [...document.querySelectorAll(".bl")].some(e => e.textContent.includes("Dentist")), null, { timeout: 8000 });
step("app shows the new block live", true);
const r1 = await call("set_priority", { slot: 1, text: "Finish the MCP server", block_id: added.block_id });
step("set_priority works", r1.day.top3[0].text === "Finish the MCP server" && r1.day.top3[0].block.name === "Dentist");
await app.waitForFunction(() => document.getElementById("p0").value === "Finish the MCP server", null, { timeout: 8000 });
step("app shows the Top 3 live", true);
const firstId = day.blocks[0].id;
await call("set_block_done", { block_id: firstId });
await app.waitForFunction(id => window.planner.state().days[Object.keys(window.planner.state().days).sort().pop()]?.done?.[id], firstId, { timeout: 8000 });
step("app shows the check mark live", true);

// --- the routine
const rt = await call("update_block", { scope: "routine", block_id: firstId, name: "Morning routine (agent)" });
step("routine change", rt.changed);
await app.waitForFunction(() => window.planner.state().base[0].a === "Morning routine (agent)", null, { timeout: 8000 });
step("app shows the routine change live", true);

// --- write in the app, read with the tool
await app.fill("#p1", "Typed on the phone"); await app.press("#p1", "Tab");
await sleep(2500);
const seen = await call("get_day");
step("tools see edits made in the app", seen.top3[1].text === "Typed on the phone", JSON.stringify(seen.top3));

// --- carry, skip, undo
await call("carry_unfinished");
const tmr = await call("get_day", { date: "tomorrow" });
step("carry_unfinished copies to tomorrow", tmr.top3.map(p => p.text).includes("Finish the MCP server"));
const undo1 = await call("undo_last_change");
step("undo reverts the carry", /Carried/.test(undo1.undone) && !(await call("get_day", { date: "tomorrow" })).top3.some(p => p.text));
const undo2 = await call("undo_last_change");
step("undo reverts the routine change", /Changed block/.test(undo2.undone || ""), JSON.stringify(undo2));
await app.waitForFunction(() => window.planner.state().base[0].a === "Morning Routine & Hydration", null, { timeout: 8000 });
step("app shows the undo live", true);
const undo3 = await call("undo_last_change");
step("undo refuses when the app changed the day since", /changed again/.test(undo3.error || ""), JSON.stringify(undo3));
const sk = await call("skip_block", { block_id: added.block_id });
step("skip clears the pin", sk.day.top3[0].block === undefined && sk.day.blocks.find(b => b.id === added.block_id).skipped);
const bad = await call("add_block", { start: "11:00", end: "10:00", name: "x" });
step("bad times are refused", /after the start/.test(bad.error || ""));
const reset = await call("reset_day", { date: "tomorrow" });
step("reset of an empty day changes nothing", reset.changed === false);

// --- someone else can't read this planner
const otherHome = fs.mkdtempSync(path.join(os.tmpdir(), "planner-other-"));
const other = new Cloud(cfg, otherHome);
const l2 = await startLogin(other, { clientFile: path.resolve("dist/login-client.js"), open: false });
await lp.goto(l2.url);
await lp.waitForFunction(() => typeof window.testSignIn === "function");
await lp.evaluate(() => window.testSignIn("someone-else@example.com"));
await l2.done;
const mendelUid = JSON.parse(fs.readFileSync(path.join(home, "credentials.json"), "utf8")).uid;
let denied = false;
try { await other.request("GET", `${other.docsRoot}/planners/${mendelUid}`); } catch (e) { denied = /permission denied/.test(e.message); }
step("another account is refused by the Firestore rules", denied);

const st = await app.evaluate(() => window.planner.state());
console.log("\napp state for today:", JSON.stringify(st.days[today]).slice(0, 300));
console.log(`\n${pass} checks passed`);
await client.close();
await browser.close();
process.exit(0);
