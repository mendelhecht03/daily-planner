# Daily Planner

A one-page daily planner built on my routine. It runs entirely in the browser with no server and no account.

## What it does

- **Day ribbon**: the whole day (6 AM to 10 PM, or wider if your blocks run earlier or later) as one coloured strip that fills in as you check blocks off.
- **Any start and end time**: blocks take any times, like 7:15 to 8:40. A block that overlaps others trims or splits them, and open time shows as a gap you can fill.
- **Opens on now**: today, blocks that have ended fold into one "Earlier today" line and the current block is marked "Now". The day rolls over at midnight even if the app stays open.
- **My day vs. Routine**: change a block for one day only, or tick "Also change my routine" to change the routine every new day starts from.
- **Skip, undo, reset**: skip a block for a day, undo any change (from the toast, the ⋯ menu or Ctrl/Cmd+Z, and it survives a reload), or reset a day after confirming.
- **Top 3**: three priorities per day, saved as you type, each optionally pinned to a block, with "carry unfinished to tomorrow" that skips items already carried.
- **Categories** are switched off for now. Saved category data is kept; set `CATS_ON` to `true` in `index.html` to bring back category colours, the picker and the "Where the hours go" panel.

## Where data lives

Everything is saved in the browser's `localStorage` under the key `daily-planner-v2`. Saves from the older half-hour version (`daily-planner-v1`) are converted automatically on first load and the old copy is left in place. Data stays on the device and browser you use, so a phone and a laptop each keep their own copy. Clearing site data resets the planner to the default routine.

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
