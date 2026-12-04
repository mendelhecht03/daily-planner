// Builds dist/server.js (the MCP server, one file, no node_modules needed) and dist/login-client.js
// (the browser half of sign-in), then lays out bundle/ for `mcpb pack`.
import { build } from "esbuild";
import fs from "node:fs";

await build({
  entryPoints: ["src/server.js"], outfile: "dist/server.js", bundle: true, platform: "node", format: "esm", target: "node18", minify: true,
  banner: { js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: "eof"
});
await build({ entryPoints: ["src/login-client.js"], outfile: "dist/login-client.js", bundle: true, platform: "browser", format: "esm", target: "es2022", minify: true, legalComments: "eof" });

fs.rmSync("bundle/server", { recursive: true, force: true });
fs.mkdirSync("bundle/server", { recursive: true });
for (const f of ["server.js", "login-client.js"]) fs.copyFileSync(`dist/${f}`, `bundle/server/${f}`);
fs.copyFileSync("../icons/icon-512.png", "bundle/icon.png");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const man = JSON.parse(fs.readFileSync("bundle/manifest.json", "utf8"));
if (man.version !== pkg.version) { man.version = pkg.version; fs.writeFileSync("bundle/manifest.json", JSON.stringify(man, null, 2) + "\n"); }
console.log("Built dist/ and bundle/");
