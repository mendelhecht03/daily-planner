# Daily Planner MCP server

Lets an AI assistant (Claude Desktop, Claude Code, or any app that supports MCP) read and change your Daily Planner. Changes go into the same cloud copy the app syncs with, so they show up on your phone within a second or two, and anything you change in the app is what the assistant sees next.

It runs on your computer. Nothing extra is hosted and nothing needs billing: it uses the planner's existing Firebase project on the free plan.

## What the assistant can do

| Tool | What it does |
| --- | --- |
| `get_day` | A day's blocks in order (with ids), check marks, skipped blocks, notes, Top 3, progress, and for today the current and next block |
| `get_days` | A summary of up to 31 days: Top 3, progress, and what differs from the routine |
| `get_routine` | The routine every new day starts from |
| `add_block` | Add a block to one day, the routine, or both. Overlapping blocks are trimmed, split or removed, just like in the app |
| `update_block` | Rename, retime or change the note of a block, for one day, the routine, or both |
| `delete_block` | Remove a block from one day or the routine |
| `set_block_done` | Check a block off or uncheck it |
| `skip_block` | Skip or unskip a block for one day |
| `revert_block` | Put a block back the way the routine has it |
| `set_priority` | Set a Top 3 slot's text, done state, and the block it's planned for |
| `carry_unfinished` | Copy unfinished Top 3 to the next day ("Carry unfinished to tomorrow") |
| `reset_day` | Clear a day's changes, check marks and Top 3 |
| `undo_last_change` | Undo the last change the assistant made (keeps the last 30). It won't undo over something you changed in the app since, unless asked to |
| `planner_account` | Which Google account it's using; sign in again or sign out |

Dates are `YYYY-MM-DD`, `today`, `tomorrow` or `yesterday`, in your computer's time zone. Times are 24-hour `HH:MM`.

## Set it up on Windows

You need the Daily Planner app signed in with Google at least once (that's what creates the cloud copy).

### Claude Desktop (easiest)

1. Get `daily-planner.mcpb`: download it from the latest **Build MCP server** run under the repo's **Actions** tab (it's in the run's *Artifacts*, inside a zip), or build it yourself (see below).
2. Double-click `daily-planner.mcpb`, or in Claude Desktop open **Settings > Extensions**, choose **Advanced settings > Install Extension…** and pick the file. Click **Install**.
3. In a new chat, ask "What's on my planner today?". The first time, a browser tab opens on `localhost`: click **Sign in with Google** and pick the account you use in the planner. Then ask again.

Claude Desktop includes Node.js for extensions, so you don't need to install anything else.

### Claude Code, or Claude Desktop without the extension

Install [Node.js](https://nodejs.org/) 18 or newer, then in PowerShell:

```powershell
git clone https://github.com/mendelhecht03/daily-planner.git
cd daily-planner\mcp
npm install
npm run build
npm run login        # opens the browser for the one-time Google sign-in
```

Claude Code:

```powershell
claude mcp add daily-planner --scope user -- node "$PWD\dist\server.js"
```

Claude Desktop by hand: open **Settings > Developer > Edit Config** and add this to `claude_desktop_config.json` (use your own path, with doubled backslashes), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "daily-planner": {
      "command": "node",
      "args": ["C:\\Users\\you\\daily-planner\\mcp\\dist\\server.js"]
    }
  }
}
```

Any other MCP app: run `node dist/server.js` as a stdio server.

### Building the `.mcpb` yourself

```powershell
cd daily-planner\mcp
npm install
npm run pack         # writes daily-planner.mcpb
```

## How sign-in and security work

- The sign-in page is served by the server itself on `http://localhost` and uses the planner's own Firebase project, exactly like signing in on the app. No Google Cloud setup, OAuth client, or service-account key is needed.
- What's kept is a Firebase session for your account (a refresh token), saved in `%APPDATA%\daily-planner-mcp\credentials.json`, readable only by your Windows user. It is not your Google password and it can't reach Gmail, Drive or anything else in your Google account.
- Every request is checked by `firestore.rules`, so the server can read and write **only your planner** (`planners/{your uid}`), the same as your phone. There's no admin key that could reach other data.
- To disconnect: ask the assistant to sign out of the planner, run `node dist/server.js logout`, or delete that file. Removing the extension from Claude Desktop stops it entirely.
- `history.json` in the same folder holds the before and after of the last 30 changes, for `undo_last_change`.

## How it fits with the app

The server talks to Firestore, not to the app's code, so the front end can be rewritten (for example in Svelte) without changing it, as long as the stored format stays the same:

- `planners/{uid}`: `{ base: JSON text of the routine, at: edit time in ms }`
- `planners/{uid}/days/{YYYY-MM-DD}`: `{ j: JSON text of the day or null, at: edit time in ms }`

`src/planner.js` is a copy of the app's editing rules from `js/core.js` (how blocks overlay the routine and how overlaps are carved), so an assistant's change looks exactly like the same change made by tapping. If the stored format changes, update `src/planner.js` too.

Each write sets a fresh `at`, so the app treats it as the newest edit (the app syncs each day and the routine as a whole, latest edit wins). Writes only go through if the day hasn't changed since it was read; if your phone saved the same day a moment earlier, the server re-reads and applies its change on top.

## Files

- `src/server.js`: the MCP tools and the command line (`login`, `logout`, `status`)
- `src/planner.js`: the data model and the views the assistant gets
- `src/cloud.js`: token refresh and the Firestore REST calls
- `src/login.js`, `src/login-client.js`: the local sign-in page
- `bundle/manifest.json`: the Claude Desktop extension manifest
- `build.mjs`: bundles everything into `dist/server.js` (no `node_modules` needed at run time)
- `test/model.test.js`: unit tests (`npm test`)
- `test/e2e.mjs`: the real app and this server together on the Firebase emulator (`npm run test:e2e`, setup steps at the top of the file)

## Troubleshooting

- **"There's no planner in this Google account yet"**: open the app, sign in with Google there once, then try again. Make sure you signed in to both with the same account (`planner_account` shows which).
- **The sign-in tab didn't open**: the error message includes a `http://localhost:…` link; open it yourself. Or run `npm run login` in the `mcp` folder.
- **"unauthorized-domain" on the sign-in page**: in the Firebase console, add `localhost` under Authentication > Settings > Authorized domains (it's there by default).
- **Changes don't appear on the phone**: the app must be signed in, and online. Pull it to the front; it syncs within a couple of seconds.
- **Claude on the web or phone**: those need a server on the internet (a "remote connector"). This one runs on your computer, so it works in Claude Desktop and Claude Code while that computer is on.
