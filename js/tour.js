/* First-run welcome: a short tour of the planner, and the "Sample routine" label on the starter day.

   - Someone opening the planner for the first time (nothing saved on this device yet) gets a four-step tour:
     the day bar, My day vs Routine, a block, and how to add things. Each step spotlights the real control.
     It ends on "Make it yours": start fresh, keep the sample, or build a routine from a calendar with Claude.
   - Skip (or Esc) ends it at any point. It comes back only from ⋯ > Show me around, or with ?tour in the URL
     (handy for a demo link).
   - While the routine is still the untouched starter routine, a "Sample routine" chip sits beside the day's
     name. Tapping it opens "Make it yours" on its own. Keeping the sample (st.mine) or changing it removes it.

   Loaded before js/app.js on purpose: whether this device had saved data is read before app.js saves anything.
   It only talks to the planner through window.planner (state, edit, ai), like sync.js. */
(function(){
"use strict";
const DP=window.DP,{esc}=DP,DONE="planner-tour";
const fresh=!DP.store.get(DP.store.keys.state)&&!DP.store.get(DP.store.keys.legacy);
const forced=/[?&]tour\b/.test(location.search);
const $=id=>document.getElementById(id);
const desk=()=>matchMedia("(min-width:861px) and (pointer:fine)").matches;
const reduced=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
// Only something on screen can be pointed at: a block folded into "Earlier today" has no size.
const vis=n=>{if(!n)return null;const r=n.getBoundingClientRect();return r.width>0&&r.height>0?n:null};
const ICON='<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>';

/* ---------- is the routine still the sample? ---------- */
const sig=bs=>JSON.stringify((bs||[]).map(b=>[b.s,b.e,b.a,b.c,b.n||"",b.k||"",b.dw||"",b.wk||""]));
let SEED=null;
const isSample=st=>{if(!st||st.mine)return false;SEED=SEED||sig(DP.seed().base);return sig(st.base)===SEED};

/* ---------- steps ---------- */
// Each step: what it points at (on phones and on desktop) and two sentences at most.
const steps=()=>{const d=desk();return [
  {at:()=>vis($("ribBox")),k:"Your day at a glance",
    t:"Each colour is a block in your day, by category. The line is now, and blocks fill in as you tick them off. For a landscape behind it, pick a Scene in the ⋯ menu."},
  {at:()=>vis(document.querySelector(".hd__bar .seg")),k:"My day and Routine",
    t:"Routine is the default day every new day starts from. My day is today's copy, so you can change today without touching the routine."},
  // the block that's on now; else the next one; after the last block (late evening) the "Earlier today" line holding them
  {at:()=>vis(document.querySelector("#list .bl.is-now"))||[...document.querySelectorAll("#list .bl")].find(vis)||vis(document.querySelector("#list .fold")),k:"Change any block",
    t:d?"Click a block to change its time, category or place. Right-click for Skip or Delete, or drag its edge to resize."
      :"Tap a block to change its time, category or place. Swipe it left to skip it, or press and hold for more.",
    tf:"Blocks that are over fold up here: open it to see them. Tap any block to change its time, category or place for just this day."},
  d?{at:()=>vis($("pK")),k:"To-dos find their time",
    t:"Type a to-do here, then drag it onto open time in your day. New block (B) and Ctrl K add things from anywhere.",side:"left"}
   :{at:()=>vis($("addB")),k:"Add anything with +",
    t:"Add a block, or a to-do to fit in later. Give a block a place and the planner adds the travel time around it."}
]};

/* ---------- the overlay ---------- */
let el=null,i=0,list=[],back=null;
function build(){
  el=document.createElement("div");el.className="tour";
  el.innerHTML=`<div class="tour__scrim"></div><div class="tour__spot" aria-hidden="true"></div>
    <div class="tour__card" role="dialog" aria-modal="true" aria-labelledby="tourH" aria-describedby="tourT" tabindex="-1">
      <div class="tour__k" id="tourN"></div><h2 class="tour__h" id="tourH"></h2><p class="tour__t" id="tourT"></p>
      <div class="tour__ft" id="tourF"></div></div>`;
  document.body.append(el);document.documentElement.classList.add("is-touring");
  el.addEventListener("click",onClick);
  // the page stays put underneath: no finger or wheel scrolling (on iPhone that also keeps Safari's toolbar still)
  const stop=ev=>ev.preventDefault();el.addEventListener("touchmove",stop,{passive:false});el.addEventListener("wheel",stop,{passive:false});document.addEventListener("keydown",onKey,true);
  addEventListener("resize",place);addEventListener("scroll",place,{passive:true});
}
function close(done=true){
  if(!el)return;if(done)try{localStorage.setItem(DONE,"1")}catch(e){}
  document.removeEventListener("keydown",onKey,true);removeEventListener("resize",place);removeEventListener("scroll",place);
  const n=el;el=null;n.classList.add("is-out");document.documentElement.classList.remove("is-touring");
  setTimeout(()=>n.remove(),reduced()?0:200);
  if(back&&back.isConnected)back.focus({preventScroll:true});back=null;paintChip();
}
function onKey(ev){
  if(!el)return;
  if(ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();close()}
  else if(ev.key==="ArrowRight"&&i<list.length){ev.preventDefault();show(i+1)}
  else if(ev.key==="ArrowLeft"&&i>0){ev.preventDefault();show(i-1)}
  else if(ev.key==="Tab"){ // keep focus in the card
    const f=[...el.querySelectorAll(".tour__card button")];if(!f.length)return;
    const a=f.indexOf(document.activeElement);
    if(ev.shiftKey&&a<=0){ev.preventDefault();f[f.length-1].focus()}else if(!ev.shiftKey&&a===f.length-1){ev.preventDefault();f[0].focus()}}
}
function onClick(ev){
  const b=ev.target.closest("[data-go]");if(!b)return;const g=b.dataset.go;
  if(g==="next")show(i+1);else if(g==="back")show(i-1);else if(g==="skip"||g==="x")close();
  else if(g==="fresh")startFresh();else if(g==="keep")keep();else if(g==="ai"){close();window.planner.ai(back||$("menuB"))}
}

// steps 0..n-1 point at something; step n is "Make it yours"
function show(n){
  i=n;const last=i>=list.length,card=el.querySelector(".tour__card"),st=window.planner.state();
  el.classList.toggle("is-end",last);
  $("tourN").textContent=last?(list.length?"All set":"Sample routine"):`Welcome · ${i+1} of ${list.length}`;
  if(last){
    const smp=isSample(st);if(list.length)scrollTo({top:0,behavior:"instant"}); // the whole sample day behind the card
    $("tourH").textContent=smp?"Make it yours":"You're all set";
    $("tourT").textContent=smp?"The day you've been looking at is a sample routine. Clear it and build your own, or keep it and change what you like."
      :"Add your first blocks with +. You can see this tour again from the ⋯ menu.";
    $("tourF").innerHTML=smp?`<div class="tour__acts">
        <button type="button" class="btn btn--primary" data-go="fresh">Start fresh</button>
        <button type="button" class="btn" data-go="keep">Keep the sample</button>
        ${window.planner.aiOn?`<button type="button" class="btn btn--ghost tour__ai" data-go="ai">${DP.ui.icon("spark")}<span>Build from my calendar</span></button>`:""}
      </div><p class="tour__fine">See this again any time from ⋯ › Show me around.</p>`
      :`<div class="tour__acts"><button type="button" class="btn btn--primary" data-go="x">Done</button></div>`;
  }else{
    const s=list[i],tg=s.at();$("tourH").textContent=s.k;$("tourT").textContent=tg&&s.tf&&tg.classList.contains("fold")?s.tf:s.t;
    $("tourF").innerHTML=`<div class="tour__dots" aria-hidden="true">${list.map((_,j)=>`<i class="${j===i?"on":""}"></i>`).join("")}</div>
      <div class="tour__nav">${i?`<button type="button" class="btn btn--ghost" data-go="back">Back</button>`:`<button type="button" class="btn btn--ghost" data-go="skip">Skip</button>`}<button type="button" class="btn btn--primary" data-go="next">Next</button></div>`;
    const t=tg;
    if(t){const r=t.getBoundingClientRect(),fixed=getComputedStyle(t).position==="fixed";
      if(!fixed){ // bring it into view, clear of the card
        const want=desk()?Math.max(96,(innerHeight-r.height)/2-80):Math.max(72,Math.min(innerHeight*.18,innerHeight-r.height-320));
        if(r.top<want-4||r.bottom>innerHeight-(desk()?40:300))scrollTo({top:Math.max(0,scrollY+r.top-want),behavior:"instant"})}}
  }
  place();
  const f=el.querySelector('[data-go="next"],[data-go="fresh"],[data-go="x"]');(f||card).focus({preventScroll:true});
}
// Put the spotlight on the step's target and the card where it doesn't cover it.
function place(){
  if(!el)return;const spot=el.querySelector(".tour__spot"),card=el.querySelector(".tour__card");
  const s=list[i],t=s&&s.at();
  card.style.left=card.style.top=card.style.bottom=card.style.right="";card.classList.remove("is-top");
  if(!t){spot.style.opacity=0;return}
  const r=t.getBoundingClientRect(),pad=desk()?8:6,round=t.id==="addB"?"999px":"";
  Object.assign(spot.style,{opacity:1,left:r.left-pad+"px",top:r.top-pad+"px",width:r.width+pad*2+"px",height:r.height+pad*2+"px",borderRadius:round});
  const cw=card.offsetWidth,ch=card.offsetHeight,m=16;
  if(desk()){
    let x,y;
    if(s.side==="left"){x=r.left-cw-24;y=Math.min(Math.max(m,r.top+80),innerHeight-ch-m)}
    else{x=Math.min(Math.max(m,r.left),innerWidth-cw-m);y=r.bottom+20;if(y+ch>innerHeight-m)y=Math.max(m,r.top-ch-20)}
    card.style.left=x+"px";card.style.top=y+"px";
  }else if(r.top+r.height/2>innerHeight*.55)card.classList.add("is-top"); // target low on the screen: card goes up top
}

function start(from){
  if(el)return;back=from||document.activeElement;list=steps().filter(s=>s.at());
  if(!window.planner.isToday())window.planner.home();
  build();requestAnimationFrame(()=>{if(el)el.classList.add("is-in")});show(0);
}
// The chip: "Make it yours" on its own.
function choices(from){if(el)return;back=from;list=[];build();requestAnimationFrame(()=>{if(el)el.classList.add("is-in")});show(0)}

/* ---------- make it yours ---------- */
function startFresh(){
  window.planner.edit(st=>{st.base=[];delete st.bed;st.days={};st.mine=true},desk()?"Cleared. Start with New block, or press B.":"Cleared. Add your first block with +.",true,12000);
  close();
}
function keep(){window.planner.edit(st=>{st.mine=true},"It's yours now. Tap any block to change it.",false);close()}

/* ---------- the chip beside the day's name ---------- */
function paintChip(){
  const p=window.planner;if(!p)return;let c=$("smpC");const on=isSample(p.state());
  if(!on){if(c)c.remove();return}
  if(!c){c=document.createElement("button");c.type="button";c.id="smpC";c.className="smp";
    c.innerHTML="<span>Sample routine</span>";c.setAttribute("aria-haspopup","dialog");c.title="This is a sample routine. Make it yours";
    c.onclick=()=>choices(c);$("rel").after(c)}
}

/* ---------- wiring ---------- */
document.addEventListener("DOMContentLoaded",()=>{
  const p=window.planner;if(!p)return;
  const m=$("tourM");if(m){m.innerHTML=ICON+"<span>Show me around</span>";m.onclick=()=>{p.closeMenu();setTimeout(()=>start($("menuB")),250)}}
  DP.store.onSaved(k=>{if(k===DP.store.keys.state)paintChip()});
  paintChip();
  let auto=false;try{auto=forced||(fresh&&!localStorage.getItem(DONE))}catch(e){auto=forced}
  if(auto)setTimeout(()=>start(),reduced()?0:450);
});
DP.tour={start,isSample};
})();
