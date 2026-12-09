# Daily Planner MCP server

Lets an AI assistant (any app that supports MCP: Claude, Cursor, VS Code, Codex and others) read and change your Daily Planner. Changes go into the same cloud copy the app syncs with, so they show up on your phone within a second or two, and anything you change in the app is what the assistant sees next.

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

## Set it up

You need the Daily Planner app signed in with Google at least once (that's what creates the cloud copy). In the app, **⋯ > Connect an AI assistant** shows the steps below, with copy buttons. It's one setup for every app.

Both downloads come from the newest [release](https://github.com/mendelhecht03/daily-planner/releases/latest), which `.github/workflows/mcp.yml` publishes whenever `mcp/` changes on main.

### Any MCP app (Claude, Cursor, VS Code, Windsurf, Codex, …)

1. Install [Node.js](https://nodejs.org/) 18 or newer.
2. Add the server to your app's MCP settings. Most apps take this shape (VS Code calls the top key `servers`; in Claude Desktop it goes in **Settings > Developer > Edit Config**):

   ```json
   {
     "mcpServers": {
       "daily-planner": {
         "command": "npx",
         "args": ["-y", "https://github.com/mendelhecht03/daily-planner/releases/latest/download/daily-planner-mcp.tgz"]
       }
     }
   }
   ```

   Apps that take a command line instead, for example Claude Code:

   ```
   claude mcp add daily-planner --scope user -- npx -y https://github.com/mendelhecht03/daily-planner/releases/latest/download/daily-planner-mcp.tgz
   ```

3. Ask "What's on my planner today?". The first time, a browser tab opens on `localhost`: click **Sign in with Google** and pick the account you use in the planner. Then ask again. (Or sign in ahead of time with `npx -y <that url> login`.)

On Windows, if your app can't start `npx`, use `"command": "cmd"` and `"args": ["/c", "npx", "-y", "<that url>"]`. `npx` keeps a cached copy. If a newer release doesn't show up, delete the `_npx` folder inside your npm cache (`npm config get cache` shows where).

### Optional: Claude Desktop extension

The release also has a one-click extension, if you'd rather not install Node.js:

1. Download [`daily-planner.mcpb`](https://github.com/mendelhecht03/daily-planner/releases/latest/download/daily-planner.mcpb).
2. Double-click it, or in Claude Desktop open **Settings > Extensions**, choose **Advanced settings > Install Extension…** and pick the file. Click **Install**.
3. In a new chat, ask "What's on my planner today?" and sign in as above.

Claude Desktop includes Node.js for extensions, so you don't need to install anything else.

### From a clone

```powershell
git clone https://github.com/mendelhecht03/daily-planner.git
cd daily-planner\mcp
npm install
npm run build
npm run login        # opens the browser for the one-time Google sign-in
```

Then point your app at `node <path>\mcp\dist\server.js` (a stdio server), for example `claude mcp add daily-planner --scope user -- node "$PWD\dist\server.js"`.

### Building the `.mcpb` yourself

```powershell
cd daily-planner\mcp
npm install
npm run pack         # writes daily-planner.mcpb
npm pack             # writes daily-planner-mcp-<version>.tgz, the npx package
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
- **Web or phone chat apps** (Claude or ChatGPT on the web, mobile apps): those need a server on the internet (a "remote connector"). This one runs on your computer, so it works in desktop and terminal apps while that computer is on.
