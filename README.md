# Daily Planner

A one-page daily planner built on my routine. It runs entirely in the browser with no server. Signing in with Google is optional and keeps the planner the same on every device.

## What it does

- **Day ribbon**: the whole day (6 AM to 10 PM, or wider if your blocks run earlier or later) as one coloured strip that fills in as you check blocks off.
- **Any start and end time**: blocks take any times, like 7:15 to 8:40. A block that overlaps others trims or splits them, and open time shows as a gap you can fill.
- **Opens on now**: today, blocks that have ended fold into one "Earlier today" line and the current block is marked "Now". The day rolls over at midnight even if the app stays open.
- **My day vs. Routine**: change a block for one day only, or tick "Also change my routine" to change the routine every new day starts from.
- **Skip, undo, reset**: skip a block for a day, undo any change (from the toast, the ⋯ menu or Ctrl/Cmd+Z, and it survives a reload), or reset a day after confirming.
- **Lights out**: set your bedtime on the time wheel by tapping "Lights out" at the bottom of the schedule. In My day it changes just that day (or switch on "Also change my routine"); in Routine it sets the bedtime every day starts from. Open time before bed shows as a gap you can fill, and blocks that run past it get a warning. Until you pick a time it uses when the routine's last block ends.
- **Top 3**: three priorities per day, saved as you type, each optionally pinned to a block, with "carry unfinished to tomorrow" that skips items already carried.
- **Categories** are switched off for now. Saved category data is kept; set `CATS_ON` to `true` in `index.html` to bring back category colours, the picker and the "Where the hours go" panel.

## Where data lives

Everything is saved in the browser's `localStorage` under the key `daily-planner-v2`, so the planner works offline and without an account. Saves from the older half-hour version (`daily-planner-v1`) are converted automatically on first load and the old copy is left in place.

## Google sign-in and sync

Signing in with Google (the button in the header, or the ⋯ menu) keeps a copy of the routine, every day's changes, check marks and Top 3 in the signed-in account, so a phone and a laptop show the same planner. It is built on Firebase Authentication and Cloud Firestore, both on Firebase's free plan.

- **Off until configured.** While `sync-config.js` sets `window.PLANNER_FIREBASE = null`, no sign-in button appears and the Firebase code isn't even downloaded.
- **Signed out still works.** The planner keeps saving to `localStorage`, and edits are timestamped so they merge correctly later.
- **First sign-in on a device merges.** Days and routine only this device has are added to the account. Where both have a version, the most recently edited one wins; data from before sync existed counts as oldest, so the account's copy wins. The device's copy from just before the merge is kept in `localStorage` as `daily-planner-backup`.
- **Live and offline.** Changes on one device appear on the others within a second or two. Offline edits are saved locally and sent when the connection returns.
- **Conflicts.** Each day, and the routine, is synced as one piece. If two devices edit the same day while both are offline, the later edit wins for that day.
- **Private.** `firestore.rules` lets each account read and write only its own planner (`planners/{uid}` and `planners/{uid}/days/{date}`).
- **Signing out** keeps the planner on the device; it just stops syncing.

### Turning it on

1. In the [Firebase console](https://console.firebase.google.com/), create a project (Google Analytics not needed).
2. **Build > Authentication > Get started > Sign-in method > Google**: enable it, pick a support email, save.
3. **Authentication > Settings > Authorized domains > Add domain**: `mendelhecht03.github.io`.
4. **Build > Firestore Database > Create database**: any location, production mode. Then on the **Rules** tab paste `firestore.rules` and publish.
5. **Project settings > General > Your apps > Web (`</>`)**: register an app (no hosting), copy the `firebaseConfig` values into `sync-config.js`.

These config values are public identifiers, not secrets; the Firestore rules are what protect the data.

### Files

- `sync.js`: sign-in, the account menu and the sync logic. It only talks to the planner through `window.planner` (`store.onSaved`, `state()`, `replace()`).
- `sync-config.js`: the Firebase web config, or `null` to turn sync off.
- `vendor/firebase.js`: the Firebase SDK bundled locally (from `vendor/firebase-entry.js`), so the app has no CDN dependency and works offline.
- `firestore.rules`, `firebase.json`: security rules, and the settings for the local emulator.
- `tests/sync-e2e.js`: two simulated devices syncing through the Firebase emulator. Run `npx firebase-tools emulators:start --only auth,firestore --project demo-planner`, serve the folder with a `sync-config.js` that sets `useEmulator: true`, then `node tests/sync-e2e.js http://127.0.0.1:5173/`.

## Controlling it from an AI assistant

`mcp/` is an MCP server that lets Claude (or any MCP app) read and change the planner: blocks, the routine, check marks and Top 3. It signs in with the same Google account and writes to the same cloud copy, so changes show up live on every device. See [mcp/README.md](mcp/README.md) for setup.

## How the code is laid out

- `index.html`: markup only.
- `css/tokens.css`: every colour, size, radius, shadow and timing, for light and dark mode.
- `css/components.css`: shared controls built only from tokens (buttons, segmented control, fields, pickers, switch, check, tag, sheet, menu, list picker, time wheel, toast, focus ring, scrollbars).
- `css/planner.css`: the planner's own layout (header, day ribbon, schedule, panels).
- `js/core.js`: data model, formatting, dates and the `store` storage wrapper (no DOM).
- `js/ui.js`: component behaviour, with keyboard and screen-reader support: bottom sheets (a centred dialog on wide screens), action menus, a picker that replaces `<select>`, a time wheel that replaces `<input type=time>`, a confirm sheet and the toast.
- `js/app.js`: state, rendering and events. It sets `window.planner` (`store`, `state()`, `replace()`, `ui`, `closeMenu()`) for the sync layer.

There are no native dropdowns, time pickers, checkboxes or `confirm()` boxes: everything is drawn by the components above so it matches the rest of the app.

## Running it

Open `index.html` in a browser (it works from a file too; the offline cache needs a web server), or serve the folder with any static host (GitHub Pages works with no build step).

**Live at:** https://mendelhecht03.github.io/daily-planner/ (on a phone, open it and choose "Add to Home Screen").
