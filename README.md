# Daily Planner

**A planner that starts from your routine, not a blank page.** Your usual day is already laid out each morning; you only change what's different today. It works on a phone and a laptop, offline, with no account needed.

**[Open the live app](https://mendelhecht03.github.io/daily-planner/)** · **[Read the case study](https://mendelhecht03.github.io/daily-planner/about/)** · On a phone, choose "Add to Home Screen" to install it.

![The planner on a laptop at 10:40 AM: a hills landscape behind the header, the day ribbon with a now marker, the current block, and the To-do sidebar](about/media/hero-desktop-light.webp)

## Highlights

| | |
|---|---|
| <img src="about/media/quick-add.gif" width="260" alt="Quick add on a phone: type a title, tap the time and category words, Add"> | **Add things like writing a sentence.** On a phone, + opens *"Gym at 10:30 AM for 1 hour, Health & Routine."* Every underlined word is a control. On a laptop, Ctrl/Cmd+K understands "Call the bank 15m" and finds the first open time. |
| <img src="about/media/phone-my-day.webp" width="260" alt="Phone view of My day"> | **My day vs. Routine.** The routine is the template every day starts from. Change a block for today only, or make it permanent with one switch. Finished blocks fold away, and the current one says how long is left. Everything can be undone, even after a reload. |

**A sky that follows the clock.** An optional landscape behind the header goes from dawn to midday, sunset and a starry night. It's one SVG drawn from colour keyframes, with no images.

![Time-lapse of the header scene from 5:30 AM to 10:45 PM](about/media/scene-timelapse.gif)

**See the week at once.** In Routine, drag across the days to compare them side by side. Blocks that are the same on neighbouring days merge into one wide card.

![Routine, Monday to Friday side by side](about/media/routine-week-desktop.webp)

**Also inside:** to-dos you drag onto open time · commutes that work out their own length from Google Maps · Google Calendar, .ics links and Google Tasks · "Build my routine" and "What should I do?" with Claude · sync across devices with Firebase · an MCP server so Claude Desktop can edit your day · light and dark mode · installable PWA.

**Built with** plain HTML, CSS and JavaScript (no framework, no build step), a service worker for offline use, Firebase for optional sync, and a Cloudflare Worker for the Claude API. It's deployed to GitHub Pages on every push.

**Status:** in active development. Merging soon: a first-run tour with a "Sample routine" label (replay it with [`?tour`](https://mendelhecht03.github.io/daily-planner/?tour)) and a "Plan tomorrow" evening check-in. Next up is phone polish. See [what's next](https://mendelhecht03.github.io/daily-planner/about/#next).

---

## Feature reference

A one-page daily planner built on my routine. It runs entirely in the browser with no server. Signing in with Google is optional and keeps the planner the same on every device.

### What it does

- **Day ribbon**: the whole day (6 AM to 10 PM, or wider if your blocks run earlier or later) as one coloured strip that fills in as you check blocks off.
- **Any start and end time**: blocks take any times, like 7:15 to 8:40. A block that overlaps others trims or splits them, and open time shows as a gap you can fill.
- **Opens on now**: today, blocks that have ended fold into one "Earlier today" line and the current block is marked "Now". The day rolls over at midnight even if the app stays open.
- **My day vs. Routine**: change a block for one day only, or tick "Also change my routine" to change the routine every new day starts from.
- **Blocks on some days only**: in Routine, tap a block and pick the days it happens on under "Repeats on" (or Every day, Weekdays, Weekends), and switch on "Every other week" for things that skip a week. The day strip at the top of Routine shows what each weekday starts from. The week starts, and the weekend falls, wherever your browser's region says they do.
- **Several routine days at once**: in Routine the title is the day picker. Click it and drag across days (or pick Weekdays, Weekends or Every day) to see them side by side: the day bar splits into a thin lane per day, and the schedule becomes a column per day on one time scale. A block that's the same on neighbouring days is one wide card across them; blocks that overlap on a day sit side by side in its column. The arrows beside the title move the picked days along the week. On phones the row of days under the header works the same way (drag across it).
- **Skip, undo, reset**: skip a block for a day, undo any change (from the toast, the ⋯ menu or Ctrl/Cmd+Z, and it survives a reload), or reset a day after confirming.
- **Lights out**: set your bedtime on the time wheel by tapping "Lights out" at the bottom of the schedule. In My day it changes just that day (or switch on "Also change my routine"); in Routine it sets the bedtime every day starts from. Open time before bed shows as a gap you can fill, and blocks that run past it get a warning. Until you pick a time it uses when the routine's last block ends.
- **Desktop**: with a mouse, the page is scaled to 80% so it isn't oversized at normal zoom, and To-do is a sidebar that runs the full height of the window on its right edge. The sidebar button in its header (or **T**) minimizes it to a slim full-height rail that shows how many are open, so the day takes the full width; click the rail (or press T, or N to type a to-do) to open it again. The choice is remembered on that device. Type a to-do with how long it takes ("Call the dentist 45m"): Enter adds it, Shift+Enter puts it in the next free time. Click a to-do, then click open time (or a block, to take its time) to put it there, or press Enter for the next free time; it grows into its place. Ctrl/Cmd+K opens a bar that adds a to-do and offers the open times it fits. N jumps to the to-do box, B adds a block, Esc puts a picked to-do back. There are no floating buttons on desktop: New block is in the header.
- **Light or dark**: the sun/moon button in the header switches between light and dark mode and remembers the choice on that device. Until you tap it, the planner follows the system setting; switching back to whatever the system uses hands control back to the system.
- **Categories**: every block has a category, which sets its colour on the ribbon and in the schedule. Pick one in the block editor or straight from the Add button's menu, and see the split in the "Where this day's hours go" panel. Add your own (or remove them) from **Categories** in the ⋯ menu; removing one moves its blocks to Buffer / Open, and Undo brings it back. To hide categories altogether, set `CATS_ON` to `false` in `js/core.js`: saved category data is kept.

## Where data lives

Everything is saved in the browser's `localStorage` under the key `daily-planner-v2`, so the planner works offline and without an account. Saves from the older half-hour version (`daily-planner-v1`) are converted automatically on first load and the old copy is left in place.

## Google sign-in and sync

Signing in with Google (the button in the header, or the ⋯ menu) keeps a copy of the routine, every day's changes, and check marks in the signed-in account, so a phone and a laptop show the same planner. It is built on Firebase Authentication and Cloud Firestore, both on Firebase's free plan.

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

## Commute times

A **Commute** is its own kind of block, in its own colour. Tap **Add a block**, switch **Block** to **Commute**, and pick where you're going: the planner works out the travel time and sets the block's length to it.

- **Going to**: search Google Maps places; places you've used before are one tap away. The name fills in as "Commute to Office" unless you type your own.
- **Starting from**: **Home** by default (set once from the ⋯ menu, or the first time you need it), **Current location** (asks the phone where it is, each time you look), or any other place.
- **Getting there**: Walk, Bike, Drive or Transit. The editor shows the time and when you'll arrive ("24 min by transit · arrive 7:54 AM") and moves Until to match, unless you set Until yourself.
- **In the schedule**: under the commute, "Home to Office · 24 min". If the trip now takes longer than the block (traffic, a slower mode), it says by how much in the warning colour.
- **Leave reminder**: within 30 minutes of a commute, the line under the ribbon says "Leave at 7:30 AM for Office".
- A block named like a commute (such as "Commute / Morning Prep") also offers the Block/Commute switch when you edit it, so an existing one can be turned into a real commute. Other blocks' editors don't change.
- Driving uses Google's traffic prediction for the time you leave; transit uses the timetable. For a day in the past, the same weekday and hour next week stands in.
- The home address syncs with the rest of the planner. Travel times are cached on each device (30 days, per hour for driving and transit).

### Plan a trip

Tap **Add a block**, then **Trip** (My day only). Pick where you're going and how long you'll stay, and the planner works out the travel there and back and finds a time in the day that fits all of it.

- **Leaving from / Coming back to**: Home unless you change them. Change either for one trip, or switch on **Use these places for every trip** to make them your defaults. The travel mode and stay length you used last are remembered too.
- **When**: up to three times to leave, each with when you'd be back. Times in open time (gaps and Buffer / Open blocks) come first; otherwise a time can take time from routine blocks, and it says which. Calendar events, blocks you added for that day and other commutes are never moved. **Another time…** lets you pick the leave time yourself.
- **Add trip** puts three blocks in the day: a commute there, the visit (in Personal & Rest), and a commute back, making room the same way the editor does. Undo takes all three back out.
- Travel times are looked up for the start of the day's open window; once added, each commute block shows the live time for its own hour and warns if it no longer fits.

It uses Google's Routes API and Places API (New), called straight from the browser. It's off until `maps-config.js` has a key; while it's `null` nothing changes and no request is made.

### Turning it on (about 10 minutes)

Google requires a billing account even for free usage, but each API has a free monthly allowance (10,000 place searches; 10,000 travel times, or 5,000 for driving with traffic) and the daily caps below keep usage under it, so the bill stays at $0. A separate Cloud project keeps the Firebase project on its free Spark plan.

1. Open the [Google Cloud console](https://console.cloud.google.com/), click the project picker at the top, **New project**, name it `planner-maps`, **Create**, and select it.
2. **Billing**: link a billing account (create one if asked; it needs a card).
3. **APIs & Services > Library**: search for and **Enable** both **Routes API** and **Places API (New)**.
4. **APIs & Services > Credentials > Create credentials > API key**. Open the new key and set:
   - **Application restrictions > Websites**: add `https://mendelhecht03.github.io/*`
   - **API restrictions > Restrict key**: tick **Routes API** and **Places API (New)**. Save.
5. **Cap the daily usage** (APIs & Services > Enabled APIs > pick the API > **Quotas & System Limits**, edit the per-day request quota):
   - Routes API: **160 per day** (5,000 free driving-with-traffic requests / 31)
   - Places API (New), autocomplete: **300 per day**
6. Optional: **Billing > Budgets & alerts**: a $1 budget emails you if anything is ever charged.
7. Paste the key into `maps-config.js`: `window.PLANNER_MAPS = { key: "AIza..." };` and push.

The key is public, like the Firebase config: anyone can read it from the site. The website restriction stops other sites from using it in a browser, the API restriction limits it to these two APIs, and the daily caps limit what anyone could run up even by faking the site's address.

## Calendars

The calendar button in the header opens **Calendars**, where you can add:

- **A calendar link** (`.ics` or `webcal://`): a work calendar, a class timetable, a team's fixtures, holidays. It refreshes by itself every 30 minutes while the planner is open.
- **An .ics file**: imported once. Its events stay on the device you imported it on (the calendar's name and colour sync; other devices offer to import the file there too).
- **Google Calendar**: connects with the same Google account you sign in with and adds the calendars you have switched on in Google Calendar.

In **My day**, events show between your blocks with a dotted bar in the calendar's colour, as a thin band along the bottom of the ribbon, and all-day events as chips above the schedule. Tap **+** on an event to put it into your day as a block (it makes room the same way the editor does, and Undo puts things back), or tap the event to open the editor filled in and change it first. An added event shows "From calendar".

**Ideas for your open time** suggests things to slot in, each with a time that fits:

- calendar events that fit in open time,
- things you've added yourself on at least 2 of the last 28 days, near the time you usually do them.

Blocks named like spare time ("Buffer", "Open", "Free") count as open for ideas. Tap × to hide an idea for that day.

### Calendar links and the proxy

A web page can only read a calendar link if the calendar's server allows it, and Google, Outlook and iCloud don't. Those links need a small proxy. Without one, the planner says so and suggests importing the file instead.

The proxy is `calendar-proxy/worker.js`, a Cloudflare Worker on the free plan (100,000 requests a day). It only answers this site, only fetches with GET and only passes back real calendar files. Your calendar links go through it, so use your own rather than a public CORS proxy: private ("secret address") links would otherwise go to a stranger's server.

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com) (free).
2. **Workers & Pages > Create > Create Worker**, name it `planner-calendars`, **Deploy**.
3. **Edit code**, replace everything with `calendar-proxy/worker.js`, **Deploy**.
4. Put its address in `calendar-config.js`: `window.PLANNER_CAL = { proxy: "https://planner-calendars.YOUR-NAME.workers.dev/" };` and push.

### Turning on Google Calendar (about 5 minutes)

It uses the Firebase project's Google sign-in with read-only calendar access (`calendar.readonly`).

1. In the [Google Cloud console](https://console.cloud.google.com/), pick the Firebase project (`daily-planner-pufbm`).
2. **APIs & Services > Library**: search for **Google Calendar API** and **Enable** it.
3. **APIs & Services > OAuth consent screen** (Google Auth Platform): under **Data access**, add the scope `.../auth/calendar.readonly`. Under **Audience**, leave it in **Testing** and add your Google address as a test user.

While the app is in Testing, Google shows an "unverified app" screen the first time you connect; that's expected for a personal app (verification is only needed to open it to the public). Google gives the planner an access token that lasts an hour. Events fetched in that hour stay on the device; after it, the calendar says "reconnect Google to refresh" and one tap (a pop-up) refreshes it. Calendar access is never stored in the cloud.

## Build my routine with AI

New here? **Build my routine** (a card at the top of a fresh planner, the ⋯ menu, or the Calendars sheet) has Claude, Anthropic's AI, read your calendars and suggest a routine. You see every block before anything changes: tap one to leave it out, **Try again** for another suggestion, or **Use N blocks** to make it your routine (Undo puts the old one back). It can also add up to 3 new categories and set Lights out.

- **What gets sent**: only events that repeat in the last 4 weeks or next 2, grouped by title on your device: each group's title, calendar name, weekdays, how often and its usual time, plus your optional note ("up at 7, gym Mon Wed Fri") and your category names. Locations, descriptions, guests and one-off events never leave the device. The sheet shows the exact list under **What gets sent**, and you can switch calendars off.
- **Where it goes**: to the planner's own server, `ai-proxy/`, a Cloudflare Worker that holds the Claude API key and calls Claude. It checks you're signed in to the planner, stores nothing and doesn't log calendar data. By default Anthropic doesn't train its models on API traffic.
- **Off until configured**: while `ai-config.js` sets `url: null`, nothing about it shows.

### Turning it on (about 15 minutes, all from a phone)

GitHub deploys the server for you (`.github/workflows/ai-proxy.yml`), so you only make two accounts and paste three values into GitHub. Sign-in (Firebase) must already be on, because only signed-in people can use it.

1. **Claude API key.** Go to [platform.claude.com](https://platform.claude.com) and sign up. Under **Billing**, add a card and buy a little credit ($5 is plenty). Under **Limits**, set a monthly spend limit (like $5). Then go to **API keys > Create key**, name it `planner-ai`, and copy it.
2. **Cloudflare.** Sign up at [dash.cloudflare.com](https://dash.cloudflare.com) (free). Open **Workers & Pages** once, so it gives you a `workers.dev` subdomain, and copy the **Account ID** shown there. Then go to **My Profile > API Tokens > Create Token**, use the **Edit Cloudflare Workers** template, pick your account, and copy the token.
3. **GitHub.** In this repo, go to **Settings > Secrets and variables > Actions > New repository secret** and add `ANTHROPIC_API_KEY`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Optionally, add `AI_ALLOWED_EMAILS` (your Google address) so only you can use it.
4. **Deploy.** Go to **Actions > AI helper (deploy)**, open the latest run, and tap **Re-run all jobs**. It tests the Worker, deploys it, sets its secrets, creates the storage for the daily limit, checks that the server works, and writes its address into `ai-config.js`, which switches the feature on.

Deploying from a computer instead: in `ai-proxy/`, run `npm install`, `npx wrangler login`, `npx wrangler secret put ANTHROPIC_API_KEY` and `npx wrangler deploy`. Then put the printed address in `ai-config.js`.

Settings live in `ai-proxy/wrangler.toml`: `MODEL`, `EFFORT` and `DAILY_LIMIT` (5 a day per person).

Check it with `https://planner-ai.YOUR-NAME.workers.dev/health`, which should say `"key":true`.

**Cost**: it uses Claude Opus 5.5 (`claude-opus-5-5`, $4 per million tokens in and $20 out). One suggestion sends about 1,000 to 3,000 tokens and gets back a few thousand (including Claude's thinking), so roughly 5 to 15 cents each. For cheaper runs set `MODEL = "claude-sonnet-5-5"` (about half) or `"claude-haiku-5-5"` (a fraction of a cent, plainer suggestions) in `wrangler.toml`.

**Tests**: `cd ai-proxy && npm test` runs the Worker with Google's sign-in keys and Claude's API faked (no key needed): sign-in checks, the daily limits, that only the summary fields reach Claude, and the clean-up of Claude's answer (for What should I do?, that picks stay inside the open time).

## To-do and task apps

The **To-do** panel is a full-height sidebar on the right edge of the window on a computer, and can be minimized to a slim rail (it stays in view while you scroll the day) and lists things to do some time, from the planner's own list and from any task app you connect.

- **Drag a to-do onto the day** to give it a time. Over open time (or a Buffer, Open or Free block) it keeps to that time, shortened if the time is shorter; over another block it says which block it cuts into before you let go. Undo puts things back.
- **Dropping onto another to-do moves that one later** instead of cutting it: it goes to the next free time after the one you dropped (around your other blocks), and if nothing is free before lights out it goes back to the list without a time. The card says "moves … later" while you drag, and the message after says what moved, with Undo. Routine blocks and calendar events are never moved, only trimmed as before. Hold **Shift** while dropping to cut it instead.
- **Next free time**: on a computer, point at a to-do (or tab to it) and press **X** to put it in the first open time that fits its whole length, from now on today. If nothing is long enough, the list of open times comes up instead. On a phone, the clock's list starts with the first free time.
- **On a phone** the panel is a drawer: tap **To-do** (bottom left, beside Add) to pull it up over the bottom of the day. Drag a to-do by its handle and the drawer sinks out of the way while you drop it onto the day; close it with the grab bar or a swipe down.
- **Or tap its clock** for a list of open times that fit (also from the keyboard).
- Each to-do has a length (30 min to start; tap it to change). Once it has a time it shows "Today · 10:30 AM", and ticking either the to-do or its block ticks both. Dragging it again moves it.
- **Places and travel**: tap a to-do's pin to say where it's done (a Google place, like a gym or a shop). Slotting it in then counts the trip: the clock and X only offer open time that fits the way there, the to-do and the way back (from and to Home, by the travel mode Trips use), and it goes in with a Commute block either side. Moving it moves the commutes too. Travel times come from Google and are cached on the device. Without a home address it goes in without travel and says so.
- **What should I do?** (under the add box, once the AI helper is on and you're signed in) has Claude pick up to 3 of your open to-dos for the open time left in the day you're looking at, with a time for each and a one-line reason. It weighs due dates (overdue first), how long each takes against the gaps you have (estimating from the title when you haven't set a length), travel to and from to-dos that have a place (and to ones that obviously mean going out), the time of day, and an optional note like "low energy" or "only 30 minutes". Untick any you don't want and **Add N to my day** puts them in, like a drag would (one Undo takes them all back). It sends your open to-dos without a time (title, length, due date, list), the day's blocks (title, category, time) and its open time, nothing else. 20 a day per person (`NEXT_LIMIT` in `ai-proxy/wrangler.toml`), counted apart from Build my routine; at low effort each costs about a cent or two on Opus.
- **Task apps**: the link button on the panel connects one. Its open tasks show in the panel with their due dates, ticking one off ticks it off in the app, and new to-dos typed into the panel go to the app. The tasks themselves stay in the app; the planner keeps only their length and when they're planned (that part syncs). Without a task app, the planner's own list is used.

### Turning on Google Tasks (about 2 minutes)

Uses the same Google sign-in as Google Calendar, with access to Google Tasks (`auth/tasks`).

1. [Enable the Google Tasks API](https://console.cloud.google.com/apis/library/tasks.googleapis.com?project=daily-planner-pufbm) for the Firebase project and click **Enable**.
2. [Data access](https://console.cloud.google.com/auth/scopes?project=daily-planner-pufbm): **Add or remove scopes**, tick (or paste) `https://www.googleapis.com/auth/tasks`, **Update**, **Save**.

Then tap the link button on the To-do panel and **Connect Google Tasks**. As with Calendar, Google's token lasts an hour; after that the tasks you already have keep showing and one tap reconnects.

### Adding another task app

`js/tasks.js` keeps a list of sources. Another app (Todoist, Microsoft To Do, TickTick...) is one more object with `fetch`, `setDone`, `connect` and optionally `create`, registered with `DP.tasks.add()`; the panel needs no changes. The comment at the top of the file describes the shape.

## Controlling it from an AI assistant

`mcp/` is an MCP server that lets Claude (or any MCP app) read and change the planner: blocks, the routine, check marks and Top 3. It signs in with the same Google account and writes to the same cloud copy, so changes show up live on every device. See [mcp/README.md](mcp/README.md) for setup.

## How the code is laid out

- `index.html`: markup only.
- `css/tokens.css`: every colour, size, radius, shadow and timing, for light and dark mode.
- `css/components.css`: shared controls built only from tokens (buttons, segmented control, fields, pickers, switch, check, tag, sheet, menu, list picker, time wheel, toast, focus ring, scrollbars).
- `css/planner.css`: the planner's own layout (header, day ribbon, schedule, panels).
- `js/core.js`: data model, formatting, dates and the `store` storage wrapper (no DOM).
- `js/calendar.js`: calendars: reading .ics links and files (with `vendor/ical.js`, Mozilla's ical.js, MPL-2.0), Google Calendar, the device cache of events, and the Calendars sheet. `calendar-config.js` holds the proxy address.
- `js/ai.js`: Build my routine with AI: the calendar summary, the sheet and the review. `ai-config.js` holds the Worker's address; `ai-proxy/` is the Worker.
- `js/trip.js`: Plan a trip: the slot finder (`DP.trip.plan`) and the trip sheet.
- `js/tasks.js`: task apps for the To-do panel (Google Tasks, and the plug-in point for others).
- `js/commute.js`: places and travel times (Google Places search, Routes travel time, the device cache, and the legs of a day). `maps-config.js` holds the key.
- `js/ui.js`: component behaviour, with keyboard and screen-reader support: bottom sheets (a centred dialog on wide screens), action menus, a picker that replaces `<select>`, a time wheel that replaces `<input type=time>`, a confirm sheet and the toast.
- `js/app.js`: state, rendering and events. It sets `window.planner` (`store`, `state()`, `replace()`, `ui`, `closeMenu()`) for the sync layer.

There are no native dropdowns, time pickers, checkboxes or `confirm()` boxes: everything is drawn by the components above so it matches the rest of the app.

## Running it

Open `index.html` in a browser (it works from a file too; the offline cache needs a web server), or serve the folder with any static host (GitHub Pages works with no build step).

**Live at:** https://mendelhecht03.github.io/daily-planner/ (on a phone, open it and choose "Add to Home Screen").
