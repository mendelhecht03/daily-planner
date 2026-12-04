# Daily Planner

A one-page daily planner built on my routine. It runs entirely in the browser with no server and no account.

## What it does

- **Day ribbon**: the whole day (6 AM to 10 PM, or wider if your blocks run earlier or later) as one coloured strip that fills in as you check blocks off.
- **Any start and end time**: blocks take any times, like 7:15 to 8:40. A block that overlaps others trims or splits them, and open time shows as a gap you can fill.
- **Today vs. Default day**: change a block for today only, or change the routine every new day starts from.
- **Skip, undo, reset**: skip a block for today, undo any change, or reset a day back to the default.
- **Top 3**: three priorities per day, each optionally pinned to a time block, with "carry unfinished to tomorrow".
- **Where the hours go**: hours per category, compared with the default day.

## Where data lives

Everything is saved in the browser's `localStorage` under the key `daily-planner-v2`. Saves from the older half-hour version (`daily-planner-v1`) are converted automatically on first load and the old copy is left in place. Data stays on the device and browser you use, so a phone and a laptop each keep their own copy. Clearing site data resets the planner to the default routine.

## Running it

Open `index.html` in a browser, or serve the folder with any static host (GitHub Pages works with no build step).

**Live at:** https://mendelhecht03.github.io/daily-planner/ (on a phone, open it and choose "Add to Home Screen").
