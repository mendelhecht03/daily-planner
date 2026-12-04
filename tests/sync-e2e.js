// Two simulated devices signing in to the same Google account through the Firebase emulator.
// See README > Google sign-in and sync > Files for how to run it.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:5173/daily-planner/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function device(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  // block google fonts so pages load fast offline-ish
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') console.log(`[${name} console]`, m.text()); });
  page.on('pageerror', e => console.log(`[${name} pageerror]`, e.message));
  await page.goto(URL);
  await page.waitForSelector('#syncIn', { timeout: 15000 });
  return { ctx, page };
}
async function setTop(page, i, text) {
  await page.fill(`#p${i}`, text); await page.press(`#p${i}`, 'Tab');
}
async function signIn(page, email) {
  await page.evaluate(e => window.plannerSync.testSignIn(e, 'Mendel Test'), email);
  await page.waitForSelector('#syncChip', { timeout: 15000 });
  await page.waitForFunction(() => window.plannerSync.status === 'synced', null, { timeout: 15000 });
}
const state = p => p.evaluate(() => window.planner.state());
(async () => {
  const browser = await chromium.launch();
  const A = await device(browser, 'A');
  await setTop(A.page, 0, 'A-only priority');
  // a routine edit on A before sign-in
  await A.page.evaluate(() => { const s = window.planner.state(); s.base[0].a = 'Routine from A'; window.planner.replace(s); });
  await signIn(A.page, 'mendel@example.com');
  await sleep(1500);
  const B = await device(browser, 'B');
  // B has its own local day: tomorrow's top 3
  await B.page.click('#next'); await setTop(B.page, 0, 'B tomorrow'); await B.page.click('#prev');
  await signIn(B.page, 'mendel@example.com');
  await sleep(2500);
  let sa = await state(A.page), sb = await state(B.page);
  const today = Object.keys(sb.days).sort();
  console.log('A days', Object.keys(sa.days), 'B days', Object.keys(sb.days));
  console.log('B base[0]', sb.base[0].a, '| B top', JSON.stringify(Object.values(sb.days).map(d => d.pri[0].t)));
  console.log('A sees B tomorrow:', JSON.stringify(Object.values(sa.days).map(d => d.pri[0].t)));
  console.log('B UI value p0:', await B.page.inputValue('#p0'));
  // live edit on B shows on A
  await setTop(B.page, 1, 'Live from B');
  await sleep(2500);
  console.log('A UI p1 after B edit:', await A.page.inputValue('#p1'));
  // the routine's bedtime syncs, and a routine edit on the other device doesn't wipe it (same cloud doc)
  await A.page.evaluate(() => { const s = window.planner.state(); s.bed = 1410; window.planner.replace(s); });
  await sleep(2500);
  console.log('B bed after A set it (want 1410):', (await state(B.page)).bed);
  await B.page.evaluate(() => { const s = window.planner.state(); s.base[0].a = 'Routine from B'; window.planner.replace(s); });
  await sleep(2500);
  sa = await state(A.page);
  console.log('A after B routine edit, base[0]/bed (want Routine from B/1410):', sa.base[0].a, '/', sa.bed);
  // offline edit on A, then reconnect
  await A.ctx.setOffline(true);
  await setTop(A.page, 2, 'Offline from A');
  await sleep(1000);
  console.log('A status offline:', await A.page.evaluate(() => window.plannerSync.status), '| B p2:', await B.page.inputValue('#p2'));
  await A.ctx.setOffline(false);
  await A.page.evaluate(() => dispatchEvent(new Event('online')));
  await sleep(6000);
  console.log('B p2 after reconnect:', await B.page.inputValue('#p2'), '| A status', await A.page.evaluate(() => window.plannerSync.status));
  // reload B: still signed in, data intact
  await B.page.reload(); await B.page.waitForSelector('#syncChip', { timeout: 15000 });
  await sleep(1500);
  console.log('B after reload p0/p1/p2:', await B.page.inputValue('#p0'), '/', await B.page.inputValue('#p1'), '/', await B.page.inputValue('#p2'));
  await B.page.click('#menu summary');
  // sign out on B
  await B.page.click('#syncOut'); await B.page.waitForSelector('#syncIn');
  console.log('B signed out, keeps data p0:', await B.page.inputValue('#p0'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
