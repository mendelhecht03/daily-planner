# iPhone Safari testing (on demand)

Nothing here runs by itself. Pick the fastest tier that can answer the question.

| Question | Tool | Cost |
| --- | --- | --- |
| Layout, CSS, tap handlers, JS errors at iPhone size | Playwright MCP with WebKit (`playwright-ios`) | free, seconds |
| On-screen keyboard, `visualViewport`, zoom on focus, `100dvh`, safe areas | NoMac cloud iPhone Simulator (`simulator-use`) | about $0.90 an hour, billed per minute |
| Recorded proof on a GitHub Mac | the "iPhone Safari check" workflow below | free, 10 to 20 min |

## Viewport HUD: add `?hud` to the URL

`js/hud.js` loads only when the address has `?hud` (for example `http://localhost:5173/?hud`). It pins a small box
to the top of the screen with the numbers iOS layout bugs depend on, so a screenshot shows them even where a tool
can't run JavaScript:

- `inner` (`innerWidth` x `innerHeight`) and `vv` (`visualViewport` size, `offsetTop`, `scale`)
- the real heights of `100dvh`, `100svh` and `100lvh`, and where a `position:fixed; bottom:0` element ends
- the planner's own `--kb` (keyboard height) and `kb-open`, and the safe-area insets
- the focused field and its font size

A line turns red, with a red outline on the box, when Safari has zoomed in (`scale` over 1) or the focused field is
under 16px (iOS zooms on tap). `window.__hud()` returns the same values as an object.

## Setup on Windows (once)

Needs Node.js 22 or later (`node --version`). In PowerShell:

```powershell
# Tier 1: WebKit at iPhone size, driven by Claude Code
claude mcp add playwright-ios --scope user -- npx -y @playwright/mcp@latest --browser webkit --device "iPhone 15" --isolated
# Tier 2: a real iOS Simulator in the cloud (signs in to NoMac through a browser link the first time)
claude mcp add simulator-use --scope user -- npx -y simulator-use mcp
```

The first time Claude uses `playwright-ios` it may ask to install WebKit; let it (its `browser_install` tool).
For NoMac, add credit at nomac.app/dash first ($10 minimum, about 11 hours).

## A test loop

1. Serve this folder: `npx -y http-server -p 5173 -c-1` (the `-c-1` stops caching, so each reload shows your edit).
2. Quick check: ask Claude to open `http://localhost:5173/?hud` with `playwright-ios`.
3. Keyboard check: ask Claude to start a NoMac phone, open a tunnel to port 5173, and open the address it prints
   with `?hud` in Safari. The CLI equivalents are `npx simulator-use cloud start` and
   `npx simulator-use cloud tunnel 5173` (keep that window open). No cloudflared or ngrok needed.
4. Stop the phone when done (`npx simulator-use cloud stop`); billing runs until then.

Testing the live site instead? Skip the server and the tunnel and open the GitHub Pages address with `?hud`.

---

# iPhone Safari check

`.github/workflows/ios-safari.yml` opens the planner in real iOS Safari on Apple's iPhone
Simulator (on a free GitHub macOS runner), taps through `steps.json` and saves the results.

- **Runs** on every push to a `claude/**` branch that touches the app, or by hand from
  **Actions > iPhone Safari check > Run workflow** (optionally with a URL, such as the live site).
- **Taps are real touches.** Appium's XCUITest driver (`nativeWebTap`) taps the screen where
  the element is, so `touchstart`/`pointerdown`/`touchend`/`click` fire as they would on a phone,
  and text fields bring up the on-screen keyboard. (Apple's `safaridriver` is still available with
  `DRIVER=safaridriver`, but on GitHub's runners its taps held too long and never clicked.)
- **Each step's report** lists the touch, pointer and click events it caused with timings, so a tap
  that turns into a long-press or a missing `click` shows up directly.
- **Agents without artifact downloads** can `git fetch origin ios-results/<branch>`: every run
  also pushes its results there.
- **Results** are in the run's `ios-safari-results` artifact: full-screen screenshots,
  `run.mp4` (a video of the whole run), `report.json` (per step: what's open, what has focus,
  scroll position, visual viewport height, JS errors) and `device.txt`.

## Steps

Each entry in `steps.json` can have:

| key | does |
| --- | --- |
| `tap` | CSS selector to tap (first match) |
| `type` + `text` | type into a field |
| `js` | run JavaScript; its return value goes in the report |
| `wait` | seconds to wait after the step (default 1.2) |
| `shot` | screenshot name, taken after the step |

## Limits

It's a simulator, not a phone: no real-device performance. A run takes 10 to 20 minutes, mostly
booting the simulator and installing Appium. `tests/ios/control.html` is tapped first as a control:
if its button doesn't count taps, the problem is the driver, not the app.
