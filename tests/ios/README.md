# iPhone Safari check

`.github/workflows/ios-safari.yml` opens the planner in real iOS Safari on Apple's iPhone
Simulator (on a free GitHub macOS runner), taps through `steps.json` and saves the results.

- **Runs** on every push to a `claude/**` branch that touches the app, or by hand from
  **Actions > iPhone Safari check > Run workflow** (optionally with a URL, such as the live site).
- **Taps are real touches.** Apple's `safaridriver` turns each click into a single-finger touch,
  so `touchstart`/`pointerdown`/`click` fire as they would on a phone.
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

It's a simulator, not a phone: no real-device performance. `safaridriver` hides the
on-screen keyboard, so bugs that depend on the keyboard covering the page need Appium instead.
Multi-finger gestures (pinch) aren't supported.
