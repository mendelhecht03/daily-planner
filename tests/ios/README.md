# iPhone Safari check

`.github/workflows/ios-safari.yml` opens the planner in real iOS Safari on Apple's iPhone
Simulator (on a free GitHub macOS runner), taps through `steps.json` and saves the results.

- **Runs** on every push to a `claude/**` branch that touches the app, or by hand from
  **Actions > iPhone Safari check > Run workflow** (optionally with a URL, such as the live site,
  and a steps file: `tests/ios/todo-steps.json` walks through the to-do drawer).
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
| `include` | a step that is replaced by another steps file's steps (`steps.json` ends with `todo-steps.json`) |

## Limits

It's a simulator, not a phone: no real-device performance. A run takes 10 to 20 minutes, mostly
booting the simulator and installing Appium. `tests/ios/control.html` is tapped first as a control:
if its button doesn't count taps, the problem is the driver, not the app.
