/* Connect an AI assistant: how to hook up the planner's MCP server (mcp/) to an AI app on your computer.

   The server works with any app that speaks MCP. It signs in with the same Google account as this app and edits
   the planner's cloud copy, so it's only offered when sign-in is set up (sync-config.js), and changes show up here
   live. Both downloads come from the newest GitHub Release, which .github/workflows/mcp.yml publishes from main.

   Exposed as DP.agent. */
(function(){
"use strict";
const DP=window.DP;
const {esc,ui}=DP;
const {icon}=ui;
const REPO="https://github.com/mendelhecht03/daily-planner";
const REL=REPO+"/releases/latest/download/";
const TGZ=REL+"daily-planner-mcp.tgz",MCPB=REL+"daily-planner.mcpb",GUIDE=REPO+"/blob/main/mcp/README.md";
const CMD=`npx -y ${TGZ}`;
const JSON_=`{\n  "mcpServers": {\n    "daily-planner": {\n      "command": "npx",\n      "args": ["-y", "${TGZ}"]\n    }\n  }\n}`;
const ASK="What's on my planner today?";
let tab="any";

const on=()=>!!window.PLANNER_FIREBASE;
const signedIn=()=>!!(window.plannerSync&&window.plannerSync.user);

function open(back){
  if(!on())return;
  const d=document.createElement("dialog");d.className="sheet ai agent";d.setAttribute("aria-labelledby","agH");
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div><div class="ai__body"></div></div>`;
  document.body.appendChild(d);
  const body=d.querySelector(".ai__body");
  const copy=(id,text)=>`<div class="agent__code"><pre id="${id}">${esc(text)}</pre><button type="button" class="btn btn--sm" data-copy="${id}" aria-label="Copy">${icon("copy")}<span>Copy</span></button></div>`;
  const step=(n,html)=>`<li><span class="agent__n" aria-hidden="true">${n}</span><div>${html}</div></li>`;

  function paint(){
    const any=tab==="any";
    body.innerHTML=`<div class="sheet__hd"><div><h2 class="sheet__title" id="agH">${icon("plug")}Connect an AI assistant</h2>
        <div class="sheet__sub">Let an AI app on your computer see and change your planner, using MCP, the open standard most AI apps support. Its changes show up here within seconds.</div></div>
        <button type="button" class="btn btn--icon btn--ghost sheet__x" data-close aria-label="Close">${icon("x")}</button></div>`+
      (signedIn()?"":`<div class="ai__empty"><p>Your assistant signs in with the same Google account as the planner, so sign in here first.</p>
        <button type="button" class="btn btn--primary" data-a="signin">${icon("google")}<span>Sign in with Google</span></button></div>`)+
      `<div class="seg agent__seg" role="group" aria-label="Your AI app"><button type="button" data-tab="any" aria-pressed="${any}">Any MCP app</button><button type="button" data-tab="claude" aria-pressed="${!any}">Claude Desktop</button></div>`+
      (any?`<ol class="agent__steps">
          ${step(1,`<p>Install <a href="https://nodejs.org/" target="_blank" rel="noopener">Node.js</a> 18 or newer, if you don't have it.</p>`)}
          ${step(2,`<p>Add this server in your app's MCP settings. It works in Cursor, VS Code, Windsurf, Claude Code, Codex and other MCP apps.</p>${copy("agJ",JSON_)}
            <p class="agent__alt">If your app asks for a command instead:</p>${copy("agC",CMD)}`)}
          ${step(3,`<p>Ask it “${ASK}” The first time, a browser tab opens so you can sign in with Google.</p>`)}
        </ol>`
      :`<ol class="agent__steps">
          ${step(1,`<p>Download the planner extension.</p><a class="btn agent__dl" href="${MCPB}" download>${icon("download")}<span>daily-planner.mcpb</span></a>`)}
          ${step(2,`<p>Open the file and click <b>Install</b> in Claude Desktop. Node.js comes with it.</p>`)}
          ${step(3,`<p>Ask Claude “${ASK}” The first time, a browser tab opens so you can sign in with Google.</p>`)}
        </ol>`)+
      `<p class="agent__note">It runs on your computer, so it works in desktop and terminal apps, not web or phone chat apps. It can reach only your planner, nothing else in your Google account. <a href="${GUIDE}" target="_blank" rel="noopener">Setup guide</a></p>`;
  }

  d.addEventListener("click",async ev=>{
    if(ev.target.closest("[data-close]")){ui.closeSheet(d);return}
    const t=ev.target.closest("[data-tab]");
    if(t){tab=t.dataset.tab;paint();const b=d.querySelector(`[data-tab="${tab}"]`);if(b)b.focus({preventScroll:true});return}
    const c=ev.target.closest("[data-copy]");
    if(c){const text=c.dataset.copy==="agJ"?JSON_:CMD;
      try{await navigator.clipboard.writeText(text);ui.toast("Copied")}
      catch(e){const r=document.createRange();r.selectNodeContents(d.querySelector("#"+c.dataset.copy));const s=getSelection();s.removeAllRanges();s.addRange(r)}
      return}
    if(ev.target.closest('[data-a="signin"]')){try{await window.plannerSync.signIn()}catch(e){}
      let k=0;const wait=()=>{if(signedIn()||k++>40){if(d.open)paint()}else setTimeout(wait,250)};wait()}
  });
  d.addEventListener("sheetclosed",()=>d.remove());
  paint();
  ui.openSheet(d,{back});
}

DP.agent={open,get on(){return on()}};
})();
