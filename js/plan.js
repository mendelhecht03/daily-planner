/* Plan tomorrow: one sheet, three steps, usually in the evening.
     1. Wrap up today: to-dos that had a time and didn't get done. Each one goes to tomorrow, back on the list,
        is ticked off, or is dropped. Nothing changes until you press Next, and then it's one Undo.
     2. Tomorrow at a glance: tomorrow's routine for that weekday, its calendar events, lights out and how much
        open time is left, plus an optional note for Claude.
     3. Fill the gaps: Claude picks up to 6 open to-dos for tomorrow's open time, the ones moved from today first,
        through the same server call as "What should I do?". Untick what you don't want and add the rest.
        Without the AI helper (or signed out), the to-dos moved to tomorrow go into its first open times instead.
   The card under Lights out (shown from 6 PM) and the ⋯ menu open it. Exposed as DP.plan; app.js supplies the host. */
(function(){
"use strict";
const DP=window.DP;
const {esc,fmt,fh,short,ui}=DP;
const {icon}=ui;
const KEY="planner-plan-tomorrow"; // the date the evening card was last used or put away, on this device
const FROM=18*60; // the card shows from 6 PM
let host=null;

const shown=()=>{try{return localStorage.getItem(KEY)||""}catch(e){return ""}};
const mark=()=>{try{localStorage.setItem(KEY,host?host.today():DP.todayK())}catch(e){}};
// Should today's schedule show the card? From 6 PM (or 3 hours before lights out, if that's earlier) until
// you've planned tomorrow or put the card away for the night.
function due(nm,bed){return nm>=Math.min(FROM,bed-180)&&shown()!==DP.todayK()}

const CHOICES=[["tmr","Tomorrow"],["list","To-do list"],["done","Done"],["drop","Drop"]];

function open(back){
  if(!host)return;
  const left=host.leftovers();
  const pick=new Map(left.map(x=>[x.id,"tmr"]));
  const carry=new Set();
  let step=left.length?1:2,note="",res=null,keep=null,data=null,err="",busy=false;
  const steps=left.length?3:2,num=s=>left.length?s:s-1;
  const AI=DP.ai,aiOn=AI&&AI.on;
  const signedIn=()=>!!(window.plannerSync&&window.plannerSync.user);
  mark();

  const d=document.createElement("dialog");d.className="sheet ai plan";d.setAttribute("aria-labelledby","planH");
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div><div class="ai__body"></div></div>`;
  document.body.appendChild(d);
  const body=d.querySelector(".ai__body");
  const head=(t,sub,s)=>`<div class="sheet__hd"><div><div class="plan__step">Plan tomorrow · Step ${num(s)} of ${steps}</div><h2 class="sheet__title" id="planH">${t}</h2>${sub?`<div class="sheet__sub">${sub}</div>`:""}</div>
    <button type="button" class="btn btn--icon btn--ghost sheet__x" data-close aria-label="Close">${icon("x")}</button></div>`;

  /* ---------- 1. wrap up today ---------- */
  function paintWrap(){
    const row=x=>`<li class="plan__left"><div class="plan__lt"><b>${esc(x.t)}</b><small>${icon("clock","i-sm")}${esc(x.when)}</small></div>
      <div class="seg plan__seg" role="radiogroup" aria-label="What to do with ${esc(x.t)}">${CHOICES.filter(([v])=>!(v==="drop"&&x.app)).map(([v,l])=>
        `<button type="button" role="radio" data-id="${esc(x.id)}" data-v="${v}" aria-checked="${pick.get(x.id)===v}">${l}</button>`).join("")}</div></li>`;
    const n=left.length;
    body.innerHTML=head("Wrap up today",`${n===1?"One to-do":`${n} to-dos`} didn't get done. Choose what happens to ${n===1?"it":"each"}.`,1)+
      `<ul class="plan__lefts">${left.map(row).join("")}</ul>
      <p class="ai__fine">Tomorrow puts it first in line for tomorrow. To-do list takes its time away so you can plan it whenever. Undo puts everything back.</p>
      <div class="sheet__ft"><button type="button" class="btn btn--primary btn--block" data-a="wrap">Next: tomorrow ${icon("arrowR")}</button></div>`;
  }
  function wrap(){
    pick.forEach((v,id)=>{if(v==="tmr")carry.add(id)});
    host.wrapUp(pick);
    step=2;host.showTomorrow();paint();
  }

  /* ---------- 2. tomorrow at a glance ---------- */
  function paintGlance(){
    const t=host.tomorrow(),bs=t.blocks;
    const lo=Math.min(DP.DAY0,...bs.map(b=>b.s),...t.events.map(e=>e.s)),hi=Math.max(DP.DAY1,Math.min(t.bed,1440),...bs.map(b=>b.e));
    const pos=m=>(m-lo)/(hi-lo)*100;
    const first=[...bs.map(b=>({s:b.s,t:b.a})),...t.events.map(e=>({s:e.s,t:e.t}))].sort((a,b)=>a.s-b.s)[0];
    const facts=[`${bs.length} block${bs.length===1?"":"s"}`,t.events.length?`${t.events.length} event${t.events.length===1?"":"s"}`:"",t.open?`${fh(t.open)} open`:"no open time",`lights out ${fmt(t.bed%1440)}`].filter(Boolean);
    const evs=t.events.slice(0,4).map(e=>`<li><i class="dot" style="background:${esc(e.col)}"></i><span>${fmt(e.s)}</span><b>${esc(e.t)}</b></li>`).join("")+
      t.allDay.slice(0,2).map(e=>`<li><i class="dot" style="background:${esc(e.col)}"></i><span>All day</span><b>${esc(e.t)}</b></li>`).join("");
    const nCarry=carry.size,un=host.unplanned();
    const can=aiOn&&un>0;
    body.innerHTML=head(`${esc(t.wd)} at a glance`,esc(t.label),2)+
      `<div class="plan__first">${first?`${icon("sun")}<span>First up: <b>${esc(first.t)}</b> at ${fmt(first.s)}</span>`:`${icon("sun")}<span>Nothing planned yet. The whole day is open.</span>`}</div>
      <div><div class="ai__rib" aria-hidden="true">${bs.map(b=>`<i style="left:${pos(b.s)}%;width:${(b.e-b.s)/(hi-lo)*100}%;--rs:${b.col}"></i>`).join("")}${t.events.map(e=>`<i class="plan__ev" style="left:${pos(e.s)}%;width:${(e.e-e.s)/(hi-lo)*100}%;--rs:${esc(e.col)}"></i>`).join("")}</div>
        <div class="ai__ticks plan__ticks" aria-hidden="true"><span>${short(lo)}</span><span>${short(Math.round((lo+hi)/2/60)*60)}</span><span>${short(hi)}</span></div></div>
      <p class="plan__facts">${facts.join(" · ")}</p>
      ${evs?`<ul class="plan__evs" aria-label="Calendar">${evs}</ul>`:""}
      ${nCarry?`<p class="plan__carry">${icon("arrowR")}<span>${nCarry===1?"1 to-do":`${nCarry} to-dos`} moved here from today${t.planned?`, ${t.planned} already planned`:""}.</span></p>`:t.planned?`<p class="plan__carry">${icon("todo")}<span>${t.planned} to-do${t.planned===1?"":"s"} already planned.</span></p>`:""}
      ${can?`<label class="field"><span class="field__label">Anything Claude should know about tomorrow? <span class="ai__opt">Optional</span></span>
        <textarea class="input ai__note" rows="2" maxlength="300" placeholder="Like: dentist at 3, want an easy morning">${esc(note)}</textarea></label>`:""}
      <p class="ed__err" role="alert">${esc(err)}</p>
      <div class="sheet__ft">${can
        ?`<button type="button" class="btn grow" data-a="finish">Done for now</button><button type="button" class="btn btn--primary grow" data-a="fill">${icon("spark")}<span>Fill open time</span></button>`
        :nCarry?`<button type="button" class="btn grow" data-a="finish">Leave them unplanned</button><button type="button" class="btn btn--primary grow" data-a="fit">Put ${nCarry===1?"it":`all ${nCarry}`} in open time</button>`
        :`<button type="button" class="btn btn--primary btn--block" data-a="finish">Done</button>`}</div>`;
  }
  async function fit(){
    if(busy)return;busy=true;
    const n=await host.fill([...carry]);busy=false;
    if(n<carry.size&&d.open){err=n?`Only ${n} of ${carry.size} fit. The rest are on your list without a time.`:"None of them fit tomorrow's open time. They're on your list without a time.";carry.clear();paintGlance();return}
    finish();
  }

  /* ---------- 3. fill the gaps ---------- */
  const wait=(t,sub)=>head(t,sub,3)+`<div class="ai__wait" aria-hidden="true">${[70,46,58,52].map(w=>`<div class="ai__sk"><i></i><b style="width:${w}%"></b></div>`).join("")}</div>
    <div class="sheet__ft"><button type="button" class="btn btn--block" data-a="back">Back</button></div>`;
  function paintSignin(){
    body.innerHTML=head("Fill tomorrow's open time","Claude looks at your to-dos and tomorrow's open time and suggests what to put where. Nothing changes until you add it.",3)+
      `<div class="sheet__ft"><button type="button" class="btn btn--primary btn--block" data-a="signin">${icon("google")}<span>Sign in with Google to continue</span></button></div>`;
  }
  function paintResult(){
    const by=new Map(data.tasks.map(t=>[t.id,t])),n=keep.size;
    const row=(p,i)=>{const t=by.get(p.id);return `<li class="ai__b${keep.has(i)?"":" is-out"}"><button type="button" class="ai__bb" data-i="${i}" role="checkbox" aria-checked="${keep.has(i)}">
      <span class="check" aria-hidden="true"><span class="check__box">${icon("check")}</span></span>
      <span class="ai__bt"><span class="ai__tm">${fmt(p.s)} – ${fmt(p.e%1440)} · ${fh(p.e-p.s)}${t.go?` · leave ${fmt(p.s-t.go)}`:""}</span><b>${esc(t.t)}</b>
        ${t.carry||t.dueTxt||t.wayTxt?`<span class="ai__meta">${esc([t.carry?"From today":"",t.dueTxt,t.wayTxt].filter(Boolean).join(" · "))}</span>`:""}${p.why?`<small>${esc(p.why)}</small>`:""}</span></button></li>`};
    body.innerHTML=head(res.picks.length?"Here's a plan for tomorrow":"Nothing to fit in",esc(res.summary||""),3)+
      (res.picks.length?`<ul class="ai__list">${res.picks.map(row).join("")}</ul>`:"")+
      `<label class="field ai__again"><span class="field__label">Not quite? Tell Claude <span class="ai__opt">Optional</span></span>
        <input class="input ai__note" type="text" maxlength="300" placeholder="Like: nothing before 10, keep the evening free" value="${esc(note)}" enterkeyhint="send"></label>`+
      (res.left!==null&&res.left!==undefined&&res.left<=5?`<p class="ai__fine">${res.left} more suggestion${res.left===1?"":"s"} today.</p>`:"")+
      `<div class="sheet__ft"><button type="button" class="btn grow" data-a="ask">${icon("reset")}<span>Ask again</span></button>
        ${res.picks.length?`<button type="button" class="btn btn--primary grow" data-a="use"${n?"":" disabled"}>Add ${n} to tomorrow</button>`:`<button type="button" class="btn grow" data-a="finish">Done</button>`}</div>`;
  }
  function paintErr(){
    body.innerHTML=head("Fill tomorrow's open time","",3)+`<p class="ed__err" role="alert">${esc(err)}</p>
      <div class="sheet__ft"><button type="button" class="btn grow" data-a="back">Back</button><button type="button" class="btn btn--primary grow" data-a="ask">${icon("reset")}<span>Try again</span></button></div>`;
  }
  async function ask(){
    if(busy)return;busy=true;err="";step=3;res=null;data=null;
    body.innerHTML=wait("Planning tomorrow…","Working out its open time and travel.");
    try{data=await host.gather(carry)}catch(e){console.error(e);err="Couldn't read tomorrow.";busy=false;if(d.open)paintErr();return}
    if(!d.open){busy=false;return}
    if(!data.tasks.length){err="There are no open to-dos without a time to put in.";busy=false;paintErr();return}
    body.innerHTML=wait("Planning tomorrow…",`Weighing ${data.tasks.length} to-do${data.tasks.length===1?"":"s"} against ${data.slots.length?`${fh(data.slots.reduce((a,z)=>a+z.e-z.s,0))} of open time`:"a full day"}.`);
    try{res=await AI.ask({tz:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",date:data.date,now:null,bed:data.bed,note:note.trim(),home:data.home,max:6,
        plan:data.plan,slots:data.slots,tasks:data.tasks.map(({id,t,len,est,due,list,pl,go,back,mode,carry})=>({id,t,len,est,due,list,pl,go,back,mode,carry}))},"next",j=>Array.isArray(j.picks));
      res.picks=res.picks.filter(p=>data.tasks.some(t=>t.id===p.id));keep=new Set(res.picks.map((p,i)=>i))}
    catch(e){err=e.message||"Something went wrong.";res=null}
    busy=false;if(d.open&&step===3)(res?paintResult():paintErr());
  }
  function use(){
    const by=new Map(data.tasks.map(t=>[t.id,t]));
    host.place(res.picks.filter((p,i)=>keep.has(i)).map(p=>({key:by.get(p.id).key,s:p.s,e:p.e,tr:by.get(p.id).tr})));
    finish();
  }
  function fill(){if(signedIn())ask();else{step=3;paintSignin()}}

  function finish(){ui.closeSheet(d,{noReturn:true})}
  const paint=()=>{err=err&&step===2?err:"";step===1?paintWrap():step===2?paintGlance():res?paintResult():ask()};

  d.addEventListener("input",ev=>{if(ev.target.classList.contains("ai__note"))note=ev.target.value});
  d.addEventListener("keydown",ev=>{if(ev.key==="Enter"&&ev.target.matches("input.ai__note")){ev.preventDefault();ask()}});
  d.addEventListener("click",async ev=>{
    if(ev.target.closest("[data-close]")){ui.closeSheet(d);return}
    const c=ev.target.closest("[data-v]");
    if(c&&step===1){pick.set(c.dataset.id,c.dataset.v);c.parentElement.querySelectorAll("button").forEach(b=>{b.setAttribute("aria-checked",b===c)});return}
    const t=ev.target.closest("[data-i]");
    if(t&&res&&step===3){const i=+t.dataset.i;if(keep.has(i))keep.delete(i);else keep.add(i);paintResult();const f=d.querySelector(`[data-i="${i}"]`);if(f)f.focus({preventScroll:true});return}
    const a=ev.target.closest("[data-a]");if(!a)return;
    const act=a.dataset.a;
    if(act==="wrap")wrap();
    else if(act==="fill")fill();
    else if(act==="fit")fit();
    else if(act==="ask")ask();
    else if(act==="use")use();
    else if(act==="finish")finish();
    else if(act==="back"){step=2;res=null;paintGlance()}
    else if(act==="signin"){try{await window.plannerSync.signIn()}catch(e){}
      let k=0;const w=()=>{if(signedIn()){if(d.open)ask()}else if(k++<40)setTimeout(w,250)};w()}
  });
  d.addEventListener("sheetclosed",()=>d.remove());
  if(step===2)host.showTomorrow();
  paint();
  ui.openSheet(d,{back});
}

DP.plan={init(h){host=h},open,due,skipTonight:mark};
})();
