/* UI components shared by the whole app: icons, sheets (bottom sheet on phones, dialog on wide screens),
   action menus, pickers that replace <select>, a time wheel that replaces <input type=time>, confirm, toast.
   Each one is keyboard and screen-reader friendly: real buttons, dialog focus trapping, roles and arrow keys. */
(function(){
"use strict";
const DP=window.DP=window.DP||{};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

/* ---------- icons (24px grid, 1.75 stroke) ---------- */
const P={
  side:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>',
  chevL:'<path d="M15 18l-6-6 6-6"/>',chevR:'<path d="M9 6l6 6-6 6"/>',chevD:'<path d="M6 9l6 6 6-6"/>',chevU:'<path d="M6 15l6-6 6 6"/>',now:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  more:'<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',grip:'<circle cx="9" cy="6" r="1.3" fill="currentColor"/><circle cx="15" cy="6" r="1.3" fill="currentColor"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="15" cy="12" r="1.3" fill="currentColor"/><circle cx="9" cy="18" r="1.3" fill="currentColor"/><circle cx="15" cy="18" r="1.3" fill="currentColor"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',todo:'<path d="M11 6.5h9M11 12h9M11 17.5h9"/><path d="M4 6.5l1.5 1.5L8 5.5M4 12l1.5 1.5L8 11M4 17.5l1.5 1.5L8 16.5"/>',
  pin:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/>',
  edit:'<path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  skip:'<path d="M5 5l9 7-9 7V5z"/><path d="M18 5v14"/>',
  arrowR:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  reset:'<path d="M3 12a9 9 0 109-9 9.3 9.3 0 00-6.4 2.6L3 8"/><path d="M3 3v5h5"/>',
  done:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-4.8"/>',
  moon:'<path d="M19.5 14.2A8 8 0 019.8 4.5a8 8 0 109.7 9.7z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  // travel modes and place search (shapes after Lucide, ISC licence)
  walk:'<circle cx="13" cy="4" r="1.6"/><path d="M7 21l3-7.5M14.5 21l-1-4.5-3-3 1.2-5L9 9.5l-2 3"/><path d="M11.7 8.5l2.3 2.5 3 1"/>',
  bike:'<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  car:'<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 002 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  transit:'<path d="M8 3.1V7a4 4 0 008 0V3.1"/><path d="M9 15l-1-1M15 15l1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0116 0v4c0 2.8-2.2 5-5 5z"/><path d="M8 19l-2 3M16 19l2 3"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  tag:'<path d="M3.5 12.1V4.5a1 1 0 011-1h7.6a1 1 0 01.7.3l7.7 7.7a1 1 0 010 1.4l-7.6 7.6a1 1 0 01-1.4 0l-7.7-7.7a1 1 0 01-.3-.7z"/><circle cx="8" cy="8" r="1.4"/>',
  route:'<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H17a3.5 3.5 0 000-7H7a3.5 3.5 0 010-7h8.5"/>',
  home:'<path d="M4 10.5L12 4l8 6.5V19a1 1 0 01-1 1h-4.5v-5.5h-5V20H5a1 1 0 01-1-1z"/>',
  // calendars and suggestions
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  link:'<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  download:'<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/>',
  copy:'<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 00-2.5-2.5H6A2.5 2.5 0 003.5 6v7A2.5 2.5 0 006 15.5h2.5"/>',
  plug:'<path d="M9 3.5V8M15 3.5V8"/><path d="M6.5 8h11v3a5.5 5.5 0 01-11 0z"/><path d="M12 16.5v4"/>',
  upload:'<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="M4 4l16 16M10 5.7A9.7 9.7 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-2.6 3.4M6.6 6.7C3.9 8.4 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 004.4-1.1"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
  dot:'<circle cx="12" cy="12" r="5" fill="currentColor"/>',
  spark:'<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  google:'<path d="M20.5 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h4.8a4.1 4.1 0 01-1.8 2.7v2.2h2.9c1.7-1.6 2.6-3.9 2.6-6.6z"/><path d="M12 21c2.4 0 4.5-.8 5.9-2.2L15 16.6c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H4v2.3A9 9 0 0012 21z"/><path d="M7 13.8a5.4 5.4 0 010-3.5V8H4a9 9 0 000 8.1z"/><path d="M12 6.5c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 004 8l3 2.3c.7-2.1 2.7-3.8 5-3.8z"/>',
};
const icon=(n,cls="")=>`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[n]||""}</svg>`;

/* ---------- input modality ---------- */
// Focus rings are for the keyboard. Safari never focuses a tapped button, so when a sheet moves focus in for you
// it shows the ring as if you'd tabbed there. Track how you last interacted and only allow rings after a key.
const root=document.documentElement;
addEventListener("keydown",ev=>{if(!ev.metaKey&&!ev.ctrlKey&&!ev.altKey&&ev.key!=="Shift")root.classList.add("is-kbd")},true);
addEventListener("pointerdown",()=>root.classList.remove("is-kbd"),true);
// iOS only shows :active (press feedback) on pages that listen for touches.
addEventListener("touchstart",()=>{},{passive:true});

/* ---------- sheet ---------- */
const wide=()=>matchMedia("(min-width:640px)").matches;
const fine=()=>matchMedia("(pointer:fine)").matches;
const slow=()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--m-slow"))||0;
// Open a <dialog class="sheet">. opts.anchor {x,y} shows it as a small popover at the pointer (mouse only, wide screens).
// iOS doesn't shrink the page for the on-screen keyboard; it covers the bottom of it. Track the visible
// area so a bottom sheet sits on top of the keyboard instead of behind it, and never taller than what's visible.
const vv=window.visualViewport;
// Where the bottom of a position:fixed element really is. On iOS 26 innerHeight shrinks with the keyboard while
// fixed elements still reach the old bottom, so innerHeight under-measured the keyboard by ~40px and the sheet's
// Add button ended up under the bar above the keyboard, where a tap only closes the keyboard.
let probe=null;
const fixedBottom=()=>{if(!probe){probe=document.createElement("div");probe.setAttribute("aria-hidden","true");
    probe.style.cssText="position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none";document.body.appendChild(probe)}
  return probe.getBoundingClientRect().bottom};
function syncVV(){if(!vv)return;
  const kb=Math.max(0,Math.round(fixedBottom()-(vv.height+vv.offsetTop)));
  root.style.setProperty("--kb",kb+"px");root.style.setProperty("--vvh",Math.round(vv.height)+"px");
  root.classList.toggle("kb-open",kb>80);
  // Keep the field being typed in above the keyboard by scrolling the sheet itself. (scrollIntoView also
  // scrolled the page behind it, which iOS lets slide up by the keyboard's height, dragging the sheet down.)
  const a=document.activeElement,d=a&&a.closest&&a.closest("dialog[open]");
  if(kb>80&&d&&a.matches("input,textarea")){const r=a.getBoundingClientRect(),bot=vv.offsetTop+vv.height-12,top=vv.offsetTop+12;
    if(r.bottom>bot)d.scrollTop+=r.bottom-bot;else if(r.top<top)d.scrollTop-=top-r.top}
}
// With a sheet open the page is pinned (see lockPage), yet iOS still scrolls the window when the keyboard comes
// up, which moved the sheet off the visible area. Put it back, then re-measure.
function unscroll(){if(lockY!==null&&scrollY!==0){scrollTo(0,0);syncVV()}}
if(vv){vv.addEventListener("resize",()=>{unscroll();syncVV()});vv.addEventListener("scroll",()=>{unscroll();syncVV()})}
addEventListener("scroll",unscroll,{passive:true});
// iOS Safari ignores overflow:hidden on the page, so with a sheet open a swipe (or the keyboard) still scrolled
// and bounced the planner behind it, dragging the sheet along. Pin the page in place while any sheet is open.
let lockY=null;
function lockPage(){if(lockY!==null)return;lockY=scrollY;const b=document.body.style;
  b.position="fixed";b.top=-lockY+"px";b.left=b.right="0";b.width="100%"}
function unlockPage(){if(lockY===null||document.querySelector("dialog[open]"))return;const y=lockY;lockY=null;
  const b=document.body.style;b.position=b.top=b.left=b.right=b.width="";scrollTo(0,y)}
// Swipe a bottom sheet down to close it, as the grab handle promises. A swipe that can't scroll anything inside
// the sheet is swallowed so it never reaches the page.
function canScroll(el,stop,dy){for(;el&&el!==stop.parentNode;el=el.parentElement){
    if(el.scrollHeight>el.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(el).overflowY)&&(dy>0?el.scrollTop>0:el.scrollTop+el.clientHeight<el.scrollHeight-1))return true}
  return false}
function wireSwipe(dlg){let y0=0,t0=0,dy=0,drag=false,from=null;
  dlg.addEventListener("touchstart",ev=>{if(ev.touches.length!==1)return;y0=ev.touches[0].clientY;t0=ev.timeStamp;dy=0;drag=false;from=ev.target},{passive:true});
  dlg.addEventListener("touchmove",ev=>{if(ev.touches.length!==1||dlg.classList.contains("is-closing"))return;
    dy=ev.touches[0].clientY-y0;
    const sheet=!wide()&&!dlg.classList.contains("is-anchored");
    if(!drag&&sheet&&dy>8&&from!==dlg&&!canScroll(from,dlg,dy)){drag=true;y0+=dy;dy=0;dlg.style.transition="none"}
    if(drag){ev.preventDefault();dlg.style.transform=`translateY(${Math.max(0,dy)}px)`;return}
    if(from===dlg||!canScroll(from,dlg,dy))ev.preventDefault();
  },{passive:false});
  const end=ev=>{if(!drag)return;drag=false;const v=dy/Math.max(1,ev.timeStamp-t0);
    dlg.style.transition="";
    if(dy>Math.min(140,dlg.offsetHeight*.3)||(dy>40&&v>.5)){document.activeElement&&document.activeElement.blur&&document.activeElement.blur();closeSheet(dlg)}
    requestAnimationFrame(()=>{dlg.style.transform=""})};
  dlg.addEventListener("touchend",end);dlg.addEventListener("touchcancel",end);
}
function openSheet(dlg,opts={}){
  syncVV();
  dlg._back=opts.back||document.activeElement;
  dlg.classList.remove("is-closing");
  const anchored=!!(opts.anchor&&wide()&&fine());
  dlg.classList.toggle("is-anchored",anchored);
  if(!dlg._wired){dlg._wired=true;wireSwipe(dlg);
    // A tap on the scrim lands on the <dialog> itself, outside the panel. Only close when the press also started
    // there: lifting the finger from the press-and-hold that opened a sheet (or ending a drag) must not close it.
    dlg.addEventListener("pointerdown",ev=>{dlg._downScrim=ev.target===dlg});
    dlg.addEventListener("click",ev=>{if(ev.target===dlg&&dlg._downScrim)closeSheet(dlg);dlg._downScrim=false});
    dlg.addEventListener("cancel",ev=>{ev.preventDefault();closeSheet(dlg)});
    dlg.addEventListener("close",()=>{dlg.classList.remove("is-closing","is-anchored");dlg.style.left=dlg.style.top=dlg.style.transform=dlg.style.transition="";unlockPage();
      const b=dlg._back;if(b&&b.isConnected&&!dlg._noReturn)b.focus({preventScroll:true});dlg._noReturn=false;
      dlg.dispatchEvent(new CustomEvent("sheetclosed"))});
  }
  lockPage();dlg.showModal();
  if(anchored){const w=dlg.offsetWidth,h=dlg.offsetHeight;
    dlg.style.left=Math.max(8,Math.min(opts.anchor.right?opts.anchor.x-w:opts.anchor.x,innerWidth-w-8))+"px";dlg.style.top=Math.max(8,Math.min(opts.anchor.y,innerHeight-h-8))+"px"}
  const f=opts.focus?dlg.querySelector(opts.focus):null;
  // on phones, don't pop the keyboard just because a sheet opened; focus the panel instead
  (f||dlg.querySelector("[data-autofocus]")||dlg.querySelector(".sheet__in")).focus({preventScroll:true});
}
function closeSheet(dlg,{noReturn=false}={}){
  if(!dlg.open||dlg.classList.contains("is-closing"))return;
  dlg._noReturn=noReturn;dlg.classList.add("is-closing");
  const t=slow();if(!t){dlg.close();return}
  let done=false;const fin=()=>{if(done)return;done=true;dlg.close()};
  dlg.addEventListener("transitionend",ev=>{if(ev.target===dlg)fin()},{once:true});setTimeout(fin,t+60);
}
// A throwaway sheet for menus, pickers and confirms; removed from the page once closed.
function tempSheet(label,html){
  const d=document.createElement("dialog");d.className="sheet";d.setAttribute("aria-label",label);
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div>${html}</div>`;
  document.body.appendChild(d);d.addEventListener("sheetclosed",()=>d.remove());return d;
}
const roving=(box,sel)=>box.addEventListener("keydown",ev=>{
  const it=[...box.querySelectorAll(sel)].filter(b=>!b.disabled),i=it.indexOf(document.activeElement);if(!it.length)return;
  let j=null;if(ev.key==="ArrowDown")j=(i+1)%it.length;else if(ev.key==="ArrowUp")j=(i-1+it.length)%it.length;else if(ev.key==="Home")j=0;else if(ev.key==="End")j=it.length-1;
  if(j!=null){ev.preventDefault();it[j].focus()}});

/* ---------- action menu ---------- */
// items: [{label, icon, danger, disabled, run}] or "sep"
function menu({title,items,anchor,back}){
  const d=tempSheet(title||"Actions",`${title?`<div class="menu__hd">${esc(title)}</div>`:""}<div class="menu" role="menu" aria-label="${esc(title||"Actions")}">${
    items.map((it,i)=>it==="sep"?`<div class="menu__sep" role="separator"></div>`:`<button type="button" class="menu__item${it.danger?" menu__item--danger":""}" role="menuitem" data-i="${i}"${it.disabled?" disabled":""}>${it.icon?icon(it.icon):""}<span>${esc(it.label)}</span></button>`).join("")
  }</div><button type="button" class="btn btn--block menu__x" data-cancel>Cancel</button>`);
  const m=d.querySelector(".menu");roving(m,".menu__item");
  d.addEventListener("click",ev=>{
    if(ev.target.closest("[data-cancel]")){closeSheet(d);return}
    const b=ev.target.closest(".menu__item");if(!b)return;const it=items[+b.dataset.i];
    closeSheet(d,{noReturn:!!it.noReturn});it.run&&it.run();
  });
  openSheet(d,{anchor,back,focus:".menu__item:not(:disabled)"});
  return d;
}

/* ---------- confirm ---------- */
function confirmSheet({title,body,ok="OK",danger=false,back}){
  return new Promise(res=>{
    let v=false;
    const d=tempSheet(title,`<div class="sheet__hd"><div><h2 class="sheet__title">${esc(title)}</h2>${body?`<p class="sheet__sub" style="font-size:var(--t-md);margin-top:var(--s-2)">${esc(body)}</p>`:""}</div></div>
      <div class="sheet__ft"><button type="button" class="btn grow" data-no>Cancel</button><button type="button" class="btn btn--primary grow${danger?" btn--danger-fill":""}" data-ok>${esc(ok)}</button></div>`);
    d.setAttribute("role","alertdialog");
    if(danger)d.querySelector("[data-ok]").style.cssText="background:var(--c-danger);border-color:var(--c-danger);color:#fff";
    d.addEventListener("click",ev=>{if(ev.target.closest("[data-ok]")){v=true;closeSheet(d)}else if(ev.target.closest("[data-no]"))closeSheet(d)});
    d.addEventListener("sheetclosed",()=>res(v));
    openSheet(d,{back,focus:"[data-no]"});
  });
}

/* ---------- picker (replaces <select>) ---------- */
// options: [{value,label,sub,dot}] (dot: a colour swatch before the label) -> resolves with the chosen value, or undefined if dismissed
function pick({title,options,value,back}){
  return new Promise(res=>{
    let out;
    const d=tempSheet(title,`<div class="sheet__hd"><h2 class="sheet__title">${esc(title)}</h2></div>
      <div class="lb" role="listbox" aria-label="${esc(title)}">${options.map((o,i)=>`<div class="lb__opt" role="option" tabindex="-1" data-i="${i}" aria-selected="${o.value===value}"><span${o.dot?' class="lb__dot"':""}>${o.dot?`<i class="dot" style="background:${o.dot}" aria-hidden="true"></i>`:""}<span>${esc(o.label)}${o.sub?`<small>${esc(o.sub)}</small>`:""}</span></span>${icon(o.icon||"check",o.icon?"i--"+o.icon:"")}</div>`).join("")}</div>`);
    const lb=d.querySelector(".lb"),opts=[...lb.children];
    let at=Math.max(0,options.findIndex(o=>o.value===value));
    const move=j=>{at=(j+opts.length)%opts.length;opts.forEach((o,k)=>o.tabIndex=k===at?0:-1);opts[at].focus();opts[at].scrollIntoView({block:"nearest"})};
    opts.forEach((o,k)=>o.tabIndex=k===at?0:-1);
    const choose=i=>{out=options[i].value;opts.forEach((o,k)=>o.setAttribute("aria-selected",k===i));setTimeout(()=>closeSheet(d),90)};
    lb.addEventListener("click",ev=>{const o=ev.target.closest(".lb__opt");if(o)choose(+o.dataset.i)});
    lb.addEventListener("keydown",ev=>{
      if(ev.key==="ArrowDown"){ev.preventDefault();move(at+1)}else if(ev.key==="ArrowUp"){ev.preventDefault();move(at-1)}
      else if(ev.key==="Home"){ev.preventDefault();move(0)}else if(ev.key==="End"){ev.preventDefault();move(opts.length-1)}
      else if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();choose(at)}});
    d.addEventListener("sheetclosed",()=>res(out));
    openSheet(d,{back,focus:`.lb__opt[data-i="${at}"]`});
    opts[at].scrollIntoView({block:"center"});
  });
}

/* ---------- ask for a line of text ---------- */
// Resolves with the trimmed text, or undefined if dismissed. check(text) can return an error message to show.
function ask({title,label,value="",ok="Save",placeholder="",max=40,check,back}){
  return new Promise(res=>{
    let out;
    const d=tempSheet(title,`<form class="ask" novalidate><div class="sheet__hd"><h2 class="sheet__title">${esc(title)}</h2></div>
      <label class="field"><span class="field__label">${esc(label)}</span><input class="input" type="text" maxlength="${max}" autocomplete="off" enterkeyhint="done" placeholder="${esc(placeholder)}" value="${esc(value)}"></label>
      <p class="ed__err" role="alert"></p>
      <div class="sheet__ft"><button type="button" class="btn grow" data-no>Cancel</button><button type="submit" class="btn btn--primary grow">${esc(ok)}</button></div></form>`);
    const f=d.querySelector("form"),inp=f.querySelector("input"),er=f.querySelector(".ed__err");
    f.addEventListener("submit",ev=>{ev.preventDefault();const v=inp.value.trim();
      const m=!v?"Type a name first.":check&&check(v);
      if(m){er.textContent=m;inp.setAttribute("aria-invalid","true");inp.focus();return}
      out=v;closeSheet(d)});
    inp.addEventListener("input",()=>{er.textContent="";inp.removeAttribute("aria-invalid")});
    f.querySelector("[data-no]").addEventListener("click",()=>closeSheet(d));
    d.addEventListener("sheetclosed",()=>res(out));
    openSheet(d,{back,focus:"input"});
  });
}

/* ---------- time wheel (replaces <input type=time>) ---------- */
// value: minutes since midnight. Resolves with minutes, or undefined if dismissed. Minutes step by 5.
// With toggle:{label,on}, a switch sits under the wheel and it resolves with {m,on} instead.
const REP=7;
function time({title,sub,value,back,toggle}){
  return new Promise(res=>{
    let out;
    const v=((Math.round(value/5)*5)%1440+1440)%1440;
    const cols=[
      {name:"Hour",items:[12,1,2,3,4,5,6,7,8,9,10,11].map(h=>({v:h%12,t:String(h)})),i:Math.floor(v/60)%12},
      {name:"Minute",items:Array.from({length:12},(_,k)=>({v:k*5,t:String(k*5).padStart(2,"0")})),i:(v%60)/5},
      {name:"AM or PM",items:[{v:0,t:"AM"},{v:1,t:"PM"}],i:v>=720?1:0},
    ];
    const d=tempSheet(title,`<div class="sheet__hd"><div><h2 class="sheet__title">${esc(title)}</h2><div class="sheet__sub" data-live aria-live="polite"></div></div></div>
      <div class="wheel">${cols.map((c,ci)=>`<div class="wheel__col" role="spinbutton" tabindex="0" aria-label="${c.name}" data-c="${ci}">${Array.from({length:ci<2?REP:1},(_,r)=>c.items.map((it,k)=>`<div class="wheel__opt" data-k="${k}" data-p="${r*c.items.length+k}" aria-hidden="true">${it.t}</div>`).join("")).join("")}</div>`).join("")}<div class="wheel__sep" aria-hidden="true">:</div></div>
      ${toggle?`<label class="switch wheel__tg"><span>${esc(toggle.label)}</span><input type="checkbox" role="switch" data-tg${toggle.on?" checked":""}></label>`:""}
      <div class="sheet__ft"><button type="button" class="btn grow" data-no>Cancel</button><button type="button" class="btn btn--primary grow" data-ok>Done</button></div>`);
    const els=[...d.querySelectorAll(".wheel__col")],row=()=>els[0].querySelector(".wheel__opt").offsetHeight||44;
    const cur=()=>cols[0].items[cols[0].i].v*60+cols[1].items[cols[1].i].v+cols[2].i*720;
    const fmt=m=>{let h=Math.floor(m/60)%24,ap=h<12?"AM":"PM";h=h%12||12;return `${h}:${String(m%60).padStart(2,"0")} ${ap}`};
    // Hours and minutes loop, like the iPhone's own wheel: each is drawn REP times over and, once it comes to rest,
    // quietly moved back to the middle copy, so it never runs out in either direction. AM/PM doesn't loop.
    const loop=ci=>ci<2,n=ci=>cols[ci].items.length,mid=ci=>loop(ci)?Math.floor(REP/2)*n(ci):0;
    const posOf=ci=>Math.round(els[ci].scrollTop/row());
    const kOf=(ci,p)=>loop(ci)?((p%n(ci))+n(ci))%n(ci):Math.max(0,Math.min(n(ci)-1,p));
    const paint=()=>{els.forEach((el,ci)=>{const c=cols[ci];[...el.children].forEach(o=>o.classList.toggle("is-on",+o.dataset.k===c.i));
      el.setAttribute("aria-valuenow",c.i);el.setAttribute("aria-valuemin",0);el.setAttribute("aria-valuemax",c.items.length-1);el.setAttribute("aria-valuetext",c.items[c.i].t)});
      d.querySelector("[data-live]").textContent=(sub?sub+" · ":"")+fmt(cur())};
    // k: the value's index; p (optional): which drawn row to roll to. Without p a looping wheel takes the shortest way round.
    const set=(ci,k,smooth,p)=>{const c=cols[ci],N=n(ci);
      if(loop(ci)){k=((k%N)+N)%N;if(p===undefined){if(!smooth)p=mid(ci)+k;else{const at=posOf(ci);let dd=k-kOf(ci,at);if(dd>N/2)dd-=N;if(dd<-N/2)dd+=N;p=at+dd}}}
      else{k=Math.max(0,Math.min(N-1,k));p=k}
      c.i=k;els[ci].scrollTo({top:p*row(),behavior:smooth&&slow()?"smooth":"auto"});paint()};
    const recentre=ci=>{if(!loop(ci))return;const p=posOf(ci),N=n(ci);if(p<N||p>=(REP-1)*N)els[ci].scrollTop=(mid(ci)+kOf(ci,p))*row()};
    els.forEach((el,ci)=>{let t=0,held=false;
      // Settle on the nearest row once scrolling stops, but never while a finger is still on the wheel:
      // pulling it out from under the finger is what makes a wheel feel like it's fighting you.
      const settle=()=>{clearTimeout(t);t=setTimeout(()=>{if(held)return;const p=posOf(ci);
        if(Math.abs(el.scrollTop-p*row())>1){el.scrollTo({top:p*row(),behavior:"smooth"});settle();return}recentre(ci)},140)};
      el.addEventListener("touchstart",()=>{held=true;clearTimeout(t)},{passive:true});
      el.addEventListener("touchend",()=>{held=false;settle()},{passive:true});
      el.addEventListener("touchcancel",()=>{held=false;settle()},{passive:true});
      el.addEventListener("scroll",()=>{const k=kOf(ci,posOf(ci));if(k!==cols[ci].i){cols[ci].i=k;paint()}
        if(!held)settle()},{passive:true});
      el.addEventListener("click",ev=>{const o=ev.target.closest(".wheel__opt");if(o)set(ci,+o.dataset.k,true,+o.dataset.p)});
      el.addEventListener("keydown",ev=>{const c=cols[ci],n=c.items.length,map={ArrowDown:1,ArrowUp:-1,PageDown:3,PageUp:-3};
        if(ev.key in map){ev.preventDefault();set(ci,ci<2?(c.i+map[ev.key]+n)%n:c.i+Math.sign(map[ev.key]),true)}
        else if(ev.key==="Home"){ev.preventDefault();set(ci,0,true)}else if(ev.key==="End"){ev.preventDefault();set(ci,n-1,true)}
        else if(ev.key==="Enter"){ev.preventDefault();out=cur();closeSheet(d)}
        else if(ci===2&&/^[ap]$/i.test(ev.key)){set(2,/a/i.test(ev.key)?0:1,true)}
        else if(/^\d$/.test(ev.key)&&ci<2){const k=c.items.findIndex(it=>it.t===ev.key||it.t==="0"+ev.key||it.t.startsWith(ev.key));if(k>=0)set(ci,k,true)}});
    });
    d.addEventListener("click",ev=>{if(ev.target.closest("[data-ok]")){out=cur();closeSheet(d)}else if(ev.target.closest("[data-no]"))closeSheet(d)});
    d.addEventListener("sheetclosed",()=>res(toggle&&out!==undefined?{m:out,on:d.querySelector("[data-tg]").checked}:out));
    openSheet(d,{back,focus:".wheel__col"});
    els.forEach((el,ci)=>set(ci,cols[ci].i,false));
  });
}

/* ---------- toast ---------- */
let tt=0;
function toast(msg,{undo=null,ms}={}){
  const t=document.getElementById("toast"),b=t.querySelector(".toast__b");
  t.querySelector(".toast__t").textContent=msg;b.hidden=!undo;b.onclick=undo?()=>{hideToast();undo()}:null;
  t.classList.add("is-on");clearTimeout(tt);tt=setTimeout(hideToast,ms||(undo?8000:2600));
}
function hideToast(){document.getElementById("toast").classList.remove("is-on")}

DP.ui={icon,sheet:tempSheet,openSheet,closeSheet,menu,confirm:confirmSheet,pick,ask,time,toast,hideToast,roving};
})();
