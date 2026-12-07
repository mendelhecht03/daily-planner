/* Build my routine with AI: Claude reads a summary of your calendars and suggests a routine you review first.

   Privacy: the planner never sends events as they are. It groups the repeating ones by title on this device
   and sends only each group's title, calendar name, weekdays, how often it happened and its usual time.
   One-off events, locations, descriptions and who's invited stay on the device. The request goes to the
   planner's own server (ai-proxy/, a Cloudflare Worker holding the Claude API key) with your sign-in token.

   Off until ai-config.js has the server's address. Exposed as DP.ai. */
(function(){
"use strict";
const DP=window.DP;
const {esc,fmt,fh,col,CATS,DEF,setCats,nextCatCol,ui}=DP;
const {icon}=ui;
const CFG=window.PLANNER_AI||{};
const URL_=typeof CFG.url==="string"&&CFG.url?CFG.url:"";
const BACK=28,AHEAD=14,WEEKS=BACK/7,HINT="daily-planner-ai-hint";
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
let host=null; // {state(), edit(fn,msg), showRoutine()} from app.js
// How the suggestion is shown for review: "list", "timeline" or "compare". One will stay once a layout is picked.
let LAYOUT=CFG.layout||"list";

/* ---------- what gets sent ---------- */
const norm=t=>String(t||"").trim().replace(/\s+/g," ").toLowerCase();
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
const round5=m=>Math.round(m/5)*5;
// Repeating timed events from the chosen calendars, grouped by calendar and title.
function digest(st,on){
  const now=new Date(),lo=new Date(now.getFullYear(),now.getMonth(),now.getDate()-BACK).getTime(),hi=new Date(now.getFullYear(),now.getMonth(),now.getDate()+AHEAD).getTime();
  const groups=new Map();
  (st.cals||[]).forEach(c=>{if(c.off||!on.has(c.id))return;
    DP.cal.occurrences(c.id).forEach(x=>{
      if(!Number.isFinite(x.s)||x.s<lo||x.s>=hi)return;
      const len=(x.e-x.s)/60e3;if(len<5||len>14*60)return; // moments and multi-day stretches don't shape a routine
      const d=new Date(x.s),k=c.id+"|"+norm(x.t);
      const g=groups.get(k)||groups.set(k,{t:String(x.t||"").trim().slice(0,80),cal:c.n,cid:c.id,n:0,days:new Set(),weeks:new Set(),ss:[],es:[]}).get(k);
      const s=d.getHours()*60+d.getMinutes();
      g.n++;g.days.add(d.getDay());g.weeks.add(Math.floor((x.s-lo)/(7*864e5)));g.ss.push(s);g.es.push(Math.min(1440,s+len));
    })});
  return [...groups.values()].filter(g=>g.n>=2).sort((a,b)=>b.n-a.n).slice(0,150)
    .map(g=>({t:g.t,cal:g.cal,cid:g.cid,n:g.n,w:g.weeks.size,days:[...g.days].sort(),s:round5(median(g.ss)),e:round5(median(g.es))}));
}
const payload=(st,groups,note)=>({tz:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",weeks:WEEKS,
  cats:(setCats(st.cats,st.catx),CATS.map(c=>c[0])),note:note.slice(0,500),bed:Number.isFinite(st.bed)?st.bed:null,
  events:groups.map(({t,cal,n,w,days,s,e})=>({t,cal,n,w,days,s,e}))});
const dayList=ds=>ds.length===7?"every day":ds.join()==="1,2,3,4,5"?"weekdays":ds.map(d=>DAYS[d]).join(" ");
const line=g=>`${g.t} · ${dayList(g.days)} · ${fmt(g.s)} to ${fmt(g.e%1440)} · ${g.n}×`;

/* ---------- talking to the server ---------- */
async function ask(body,path="",good=j=>Array.isArray(j.blocks)){
  const S=window.plannerSync;
  const tok=S&&S.user&&S.idToken?await S.idToken():null;
  if(!tok)throw new Error("Sign in to the planner first.");
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),150e3);
  let r;
  try{r=await fetch(URL_.replace(/\/?$/,"/")+path,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:JSON.stringify(body),signal:ctl.signal})}
  catch(e){throw new Error(navigator.onLine===false?"You're offline.":e.name==="AbortError"?"That took too long. Try again.":"Couldn't reach the AI helper.")}
  finally{clearTimeout(t)}
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok||!j||!good(j))throw new Error(j&&j.error||`The AI helper answered ${r.status}.`);
  return j;
}

/* ---------- the sheet ---------- */
const calRange=b=>`${fmt(b.s)} – ${fmt(b.e%1440)}`;
const catOf=(c,newCats)=>c&&(CATS.some(x=>x[0]===c)||newCats.includes(c))?c:DEF;
// A new category's colour before it exists: the one it will get.
function colOf(c,st,newCats){
  if(CATS.some(x=>x[0]===c))return col(c);
  const list=[...(st.cats||[])];for(const n of newCats){const x={n,col:nextCatCol(list)};list.push(x);if(n===c)return x.col}
  return col(DEF);
}
function ribbon(blocks,colour,lo,hi){
  return `<div class="ai__rib" aria-hidden="true">${blocks.map(b=>`<i style="left:${(b.s-lo)/(hi-lo)*100}%;width:${(b.e-b.s)/(hi-lo)*100}%;--rs:${colour(b)}"></i>`).join("")}</div>`;
}

function open(back){
  if(!URL_||!host)return;
  try{localStorage.setItem(HINT,"done")}catch(e){}
  const st0=host.state();
  const cals=(st0.cals||[]).filter(c=>!c.off);
  const on=new Set(cals.map(c=>c.id));
  let note="",res=null,keep=null,busy=false,err="",step="start";
  const d=document.createElement("dialog");d.className="sheet ai";d.setAttribute("aria-labelledby","aiH");
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div><div class="ai__body"></div></div>`;
  document.body.appendChild(d);
  const body=d.querySelector(".ai__body");
  const signedIn=()=>!!(window.plannerSync&&window.plannerSync.user);
  const head=(t,sub)=>`<div class="sheet__hd"><div><h2 class="sheet__title" id="aiH">${t}</h2>${sub?`<div class="sheet__sub">${sub}</div>`:""}</div>
    <button type="button" class="btn btn--icon btn--ghost sheet__x" data-close aria-label="Close">${icon("x")}</button></div>`;

  function paintStart(){
    const st=host.state(),groups=digest(st,on);
    const counts=new Map();groups.forEach(g=>counts.set(g.cid,(counts.get(g.cid)||0)+1));
    body.innerHTML=head(`${icon("spark")}Build my routine`,"Claude looks at the last 4 weeks of your calendar and suggests a routine. Nothing changes until you've reviewed it.")+
      (cals.length?`<div class="field"><span class="field__label">Calendars to read</span><ul class="ai__cals">${cals.map(c=>`<li><label class="switch ai__cal">
        <span><i class="cal__dot" style="background:${esc(c.col)}"></i><b>${esc(c.n)}</b><small>${counts.get(c.id)?`${counts.get(c.id)} repeating event${counts.get(c.id)===1?"":"s"}`:on.has(c.id)?"No repeating events in the last 4 weeks":"Not included"}</small></span>
        <input type="checkbox" role="switch" data-cal="${esc(c.id)}"${on.has(c.id)?" checked":""}></label></li>`).join("")}</ul></div>`
      :`<div class="ai__empty"><p>Add a calendar first, like your work calendar or class timetable. Claude can still suggest a routine from a few words if you'd rather not.</p>
        <button type="button" class="btn btn--sm" data-a="cals">${icon("cal")}<span>Add a calendar</span></button></div>`)+
      `<label class="field"><span class="field__label">Anything Claude should know? <span class="ai__opt">Optional</span></span>
        <textarea class="input ai__note" rows="2" maxlength="500" placeholder="Like: up at 7, gym Mon Wed Fri, in bed by 11">${esc(note)}</textarea></label>
      <details class="ai__sent"><summary>${icon("eye")}<span>What gets sent</span></summary>
        <p>Repeating events only: title, calendar, weekdays and usual time, plus your note. Locations, descriptions, guests and one-off events stay on this device. It goes to Claude (Anthropic's AI) through the planner's own server, which keeps nothing.</p>
        ${groups.length?`<ul>${groups.slice(0,40).map(g=>`<li>${esc(line(g))}</li>`).join("")}${groups.length>40?`<li>and ${groups.length-40} more</li>`:""}</ul>`:""}</details>
      <p class="ed__err" role="alert">${esc(err)}</p>
      <div class="sheet__ft">${signedIn()
        ?`<button type="button" class="btn btn--primary btn--block" data-a="go"${!groups.length&&!note.trim()?" disabled":""}>${icon("spark")}<span>Suggest a routine</span></button>`
        :`<button type="button" class="btn btn--primary btn--block" data-a="signin">${icon("google")}<span>Sign in with Google to continue</span></button>`}</div>`;
  }

  function paintBusy(n){
    body.innerHTML=head(`${icon("spark")}Building your routine…`,n?`Claude is reading ${n} repeating event${n===1?"":"s"}. This can take up to a minute.`:"This can take up to a minute.")+
      `<div class="ai__wait" aria-hidden="true">${[64,40,88,52,72,36].map(w=>`<div class="ai__sk"><i></i><b style="width:${w}%"></b></div>`).join("")}</div>
      <div class="sheet__ft"><button type="button" class="btn btn--block" data-close>Cancel</button></div>`;
  }

  function paintReview(){
    const st=host.state(),nc=res.newCats||[];
    const blocks=res.blocks.map(b=>({...b,c:catOf(b.c,nc)}));
    const n=keep.size,live=blocks.filter((b,i)=>keep.has(i));
    const lo=Math.min(360,...blocks.map(b=>b.s)),hi=Math.max(1320,...blocks.map(b=>b.e));
    const colour=b=>colOf(b.c,st,nc);
    const tag=b=>b.cal?`<span class="tag ai__from">${icon("cal")}From calendar</span>`:"";
    const row=(b,i)=>`<li class="ai__b${keep.has(i)?"":" is-out"}" style="--rs:${colour(b)}"><button type="button" class="ai__bb" data-i="${i}" role="checkbox" aria-checked="${keep.has(i)}">
      <span class="check" aria-hidden="true"><span class="check__box">${icon("check")}</span></span>
      <span class="ai__bt"><span class="ai__tm">${calRange(b)} · ${fh(b.e-b.s)}</span><b>${esc(b.a)}</b>
        <span class="ai__meta"><i class="dot" style="background:${colour(b)}"></i>${esc(b.c)}${nc.includes(b.c)?" (new)":""}${tag(b)}</span>
        ${LAYOUT!=="compare"&&b.why?`<small>${esc(b.why)}</small>`:""}</span></button></li>`;
    let list;
    if(LAYOUT==="timeline"){
      // blocks laid out on a time rail, each as tall as it is long (with a floor so short ones stay tappable)
      const PX=1.1,MIN=46;let y=0,last=lo;const items=[];
      blocks.forEach((b,i)=>{y+=Math.min(60,(b.s-last)*PX*0.5);const h=Math.max(MIN,(b.e-b.s)*PX*0.62);items.push({b,i,y,h});y+=h+4;last=b.e});
      list=`<div class="ai__tl" style="height:${y}px">${items.map(({b,i,y,h})=>`<button type="button" class="ai__card${keep.has(i)?"":" is-out"}" data-i="${i}" role="checkbox" aria-checked="${keep.has(i)}" style="top:${y}px;height:${h}px;--rs:${colour(b)}">
        <span class="ai__ctm">${fmt(b.s).replace(":00","").replace(" AM","a").replace(" PM","p")}</span><span class="ai__cbody"><b>${b.cal?icon("cal"):""}${esc(b.a)}</b><small>${esc(b.why||b.c)}</small></span>
        <span class="check" aria-hidden="true"><span class="check__box">${icon("check")}</span></span></button>`).join("")}</div>`;
    }else list=`<ul class="ai__list">${blocks.map(row).join("")}</ul>`;
    const cur=(st.base||[]).filter(b=>!b.skip);
    body.innerHTML=head(`${icon("spark")}Your suggested routine`,esc(res.summary||""))+
      (LAYOUT==="compare"
        ?`<div class="ai__cmp"><div><span>Now</span>${ribbon(cur,b=>DP.colB(b),lo,hi)}</div><div><span>Suggested</span>${ribbon(live,colour,lo,hi)}</div>
          <div class="ai__ticks"><span>${DP.short(lo)}</span><span>${DP.short(Math.round((lo+hi)/2/60)*60)}</span><span>${DP.short(hi)}</span></div></div>`
        :LAYOUT==="list"?ribbon(live,colour,lo,hi):"")+
      list+
      (Number.isFinite(res.bed)?`<p class="ai__bed">${icon("moon")}<span>Lights out at <b>${fmt(res.bed%1440)}</b></span></p>`:"")+
      `<p class="ai__fine">Tap a block to leave it out. Using this replaces your routine; days you've already changed keep their changes, and Undo puts everything back.</p>
      <div class="sheet__ft"><button type="button" class="btn grow" data-a="again">${icon("reset")}<span>Try again</span></button>
        <button type="button" class="btn btn--primary grow" data-a="use"${n?"":" disabled"}>Use ${n} block${n===1?"":"s"}</button></div>`;
  }

  const paint=()=>{if(step==="start")paintStart();else if(step==="review")paintReview()};
  async function go(){
    if(busy)return;busy=true;err="";
    const st=host.state(),groups=digest(st,on);
    step="busy";paintBusy(groups.length);
    try{res=await ask(payload(st,groups,note.trim()));keep=new Set(res.blocks.map((b,i)=>i));step="review"}
    catch(e){err=e.message||"Something went wrong.";step="start"}
    busy=false;if(d.open)paint();
  }
  function use(){
    const nc=res.newCats||[];
    const chosen=res.blocks.filter((b,i)=>keep.has(i)).map(b=>({...b,c:catOf(b.c,nc)}));
    const used=nc.filter(c=>chosen.some(b=>b.c===c));
    host.edit(s=>{
      const tail=Math.random().toString(36).slice(2,6);
      s.base=chosen.map((b,i)=>({id:`ai${i}-${tail}`,s:b.s,e:b.e,a:b.a,c:b.c,n:b.n||""}));
      if(used.length){const list=[...(s.cats||[])];used.forEach(n=>{if(!list.some(c=>c.n===n))list.push({n,col:nextCatCol(list)})});s.cats=list;setCats(list,s.catx)}
      if(Number.isFinite(res.bed))s.bed=res.bed;
      s.seen=true;
    },`Routine updated · ${chosen.length} blocks`);
    ui.closeSheet(d,{noReturn:true});
    host.showRoutine();
  }

  d.addEventListener("input",ev=>{if(ev.target.classList.contains("ai__note")){note=ev.target.value;const g=d.querySelector('[data-a="go"]');if(g)g.disabled=!digest(host.state(),on).length&&!note.trim()}});
  d.addEventListener("change",ev=>{const id=ev.target.dataset&&ev.target.dataset.cal;if(!id)return;if(ev.target.checked)on.add(id);else on.delete(id);paintStart()});
  d.addEventListener("click",async ev=>{
    if(ev.target.closest("[data-close]")){ui.closeSheet(d);return}
    const t=ev.target.closest("[data-i]");
    if(t&&step==="review"){const i=+t.dataset.i;if(keep.has(i))keep.delete(i);else keep.add(i);paintReview();const f=d.querySelector(`[data-i="${i}"]`);if(f)f.focus({preventScroll:true});return}
    const a=ev.target.closest("[data-a]");if(!a)return;
    if(a.dataset.a==="go")go();
    else if(a.dataset.a==="again"){step="start";paint()}
    else if(a.dataset.a==="use")use();
    else if(a.dataset.a==="cals"){ui.closeSheet(d,{noReturn:true});DP.cal.sheet(back)}
    else if(a.dataset.a==="signin"){try{await window.plannerSync.signIn()}catch(e){}
      // signing in can take a moment to report back; repaint once it has
      let k=0;const wait=()=>{if(signedIn()||k++>40){if(d.open&&step==="start")paintStart()}else setTimeout(wait,250)};wait()}
  });
  // calendars still loading when the sheet opened: show their events as they land
  const onCal=()=>{const a=document.activeElement;if(d.open&&step==="start"&&!(a&&a.classList.contains("ai__note")))paintStart()};
  DP.cal.onChange(onCal);
  d.addEventListener("sheetclosed",()=>{DP.cal.offChange(onCal);d.remove()});
  paintStart();
  ui.openSheet(d,{back});
}

/* ---------- What should I do? ---------- */
// Claude picks up to 3 open to-dos to put into the open time of the day being shown. The planner sends the day's
// blocks (titles and times), its open time, the time now and the to-dos (title, length, due date, list), nothing else.
// h (from app.js): {gather() -> Promise {date, when, now, bed, home, plan, slots, tasks:[{id,key,t,len,est,due,list,pl,go,back,mode,tr}]},
//                   place([{key,s,e,tr}])}. A to-do with a place (pl) comes with its travel there (go) and back, in minutes.
function next(h,back){
  if(!URL_)return;
  let res=null,keep=null,note="",err="",busy=false,data=null;
  const d=document.createElement("dialog");d.className="sheet ai ai--next";d.setAttribute("aria-labelledby","aiH");
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div><div class="ai__body"></div></div>`;
  document.body.appendChild(d);
  const body=d.querySelector(".ai__body");
  const signedIn=()=>!!(window.plannerSync&&window.plannerSync.user);
  const head=(t,sub)=>`<div class="sheet__hd"><div><h2 class="sheet__title" id="aiH">${icon("spark")}${t}</h2>${sub?`<div class="sheet__sub">${sub}</div>`:""}</div>
    <button type="button" class="btn btn--icon btn--ghost sheet__x" data-close aria-label="Close">${icon("x")}</button></div>`;
  const sentNote=`<details class="ai__sent"><summary>${icon("eye")}<span>What gets sent</span></summary>
    <p>Your open to-dos (title, how long each takes, due date, list, and the name of the place it's done with the travel time there), this day's blocks (title, category and time), its open time, the time now and your note. It goes to Claude (Anthropic's AI) through the planner's own server, which keeps nothing.</p></details>`;
  const ask_=`<label class="field ai__again"><span class="field__label">Not quite? Tell Claude <span class="ai__opt">Optional</span></span>
    <input class="input ai__note" type="text" maxlength="300" placeholder="Like: low energy, only 30 minutes, nothing for work" value="${esc(note)}" enterkeyhint="send"></label>`;
  function paintSignin(){
    body.innerHTML=head("What should I do?","Claude looks at your to-dos and the open time in your day, and suggests what to slot in. Nothing changes until you add it.")+sentNote+
      `<div class="sheet__ft"><button type="button" class="btn btn--primary btn--block" data-a="signin">${icon("google")}<span>Sign in with Google to continue</span></button></div>`;
  }
  function paintBusy(){
    if(!data){body.innerHTML=head("Thinking about your day…","Working out your open time and travel.")+`<div class="ai__wait" aria-hidden="true">${[70,46,58].map(w=>`<div class="ai__sk"><i></i><b style="width:${w}%"></b></div>`).join("")}</div>
      <div class="sheet__ft"><button type="button" class="btn btn--block" data-close>Cancel</button></div>`;return}
    body.innerHTML=head("Thinking about your day…",`Weighing ${data.tasks.length} to-do${data.tasks.length===1?"":"s"} against ${data.slots.length?`${fh(data.slots.reduce((a,z)=>a+z.e-z.s,0))} of open time ${esc(data.when)}`:`a full day`}.`)+
      `<div class="ai__wait" aria-hidden="true">${[70,46,58].map(w=>`<div class="ai__sk"><i></i><b style="width:${w}%"></b></div>`).join("")}</div>
      <div class="sheet__ft"><button type="button" class="btn btn--block" data-close>Cancel</button></div>`;
  }
  function paintErr(){
    body.innerHTML=head("What should I do?","")+`<p class="ed__err" role="alert">${esc(err)}</p>`+ask_+
      `<div class="sheet__ft"><button type="button" class="btn btn--block" data-close>Close</button><button type="button" class="btn btn--primary btn--block" data-a="again">${icon("reset")}<span>Try again</span></button></div>`;
  }
  function paintResult(){
    const by=new Map(data.tasks.map(t=>[t.id,t])),n=keep.size;
    const row=(p,i)=>{const t=by.get(p.id);return `<li class="ai__b${keep.has(i)?"":" is-out"}"><button type="button" class="ai__bb" data-i="${i}" role="checkbox" aria-checked="${keep.has(i)}">
      <span class="check" aria-hidden="true"><span class="check__box">${icon("check")}</span></span>
      <span class="ai__bt"><span class="ai__tm">${i===0?"Next · ":""}${fmt(p.s)} – ${fmt(p.e%1440)} · ${fh(p.e-p.s)}${t.go?` · leave ${fmt(p.s-t.go)}`:""}</span><b>${esc(t.t)}</b>
        ${t.due||t.wayTxt?`<span class="ai__meta">${esc([t.dueTxt,t.wayTxt].filter(Boolean).join(" · "))}</span>`:""}${p.why?`<small>${esc(p.why)}</small>`:""}</span></button></li>`};
    body.innerHTML=head(res.picks.length?`What to do ${esc(data.when.toLowerCase())}`:"Nothing to slot in",esc(res.summary||""))+
      (res.picks.length?`<ul class="ai__list">${res.picks.map(row).join("")}</ul>`:"")+
      ask_+(res.left!==null&&res.left!==undefined&&res.left<=5?`<p class="ai__fine">${res.left} more suggestion${res.left===1?"":"s"} today.</p>`:"")+
      `<div class="sheet__ft"><button type="button" class="btn grow" data-a="again">${icon("reset")}<span>Ask again</span></button>
        ${res.picks.length?`<button type="button" class="btn btn--primary grow" data-a="use"${n?"":" disabled"}>Add ${n} to my day</button>`:`<button type="button" class="btn grow" data-close>Close</button>`}</div>`;
  }
  async function go(){
    if(busy)return;busy=true;err="";
    data=null;paintBusy();
    try{data=await h.gather()}catch(e){console.error(e);err="Couldn't read your day.";busy=false;paintErr();return}
    if(!d.open){busy=false;return}
    if(!data.tasks.length){err="No open to-dos without a time. Add one first.";busy=false;paintErr();return}
    paintBusy();
    try{res=await ask({tz:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",date:data.date,now:data.now,bed:data.bed,note:note.trim(),home:data.home,
        plan:data.plan,slots:data.slots,tasks:data.tasks.map(({id,t,len,est,due,list,pl,go,back,mode})=>({id,t,len,est,due,list,pl,go,back,mode}))},"next",j=>Array.isArray(j.picks));
      res.picks=res.picks.filter(p=>data.tasks.some(t=>t.id===p.id));keep=new Set(res.picks.map((p,i)=>i))}
    catch(e){err=e.message||"Something went wrong.";res=null}
    busy=false;if(d.open)(res?paintResult():paintErr());
  }
  function use(){
    const by=new Map(data.tasks.map(t=>[t.id,t]));
    const chosen=res.picks.filter((p,i)=>keep.has(i)).map(p=>({key:by.get(p.id).key,s:p.s,e:p.e,tr:by.get(p.id).tr}));
    ui.closeSheet(d,{noReturn:true});
    h.place(chosen);
  }
  d.addEventListener("input",ev=>{if(ev.target.classList.contains("ai__note"))note=ev.target.value});
  d.addEventListener("keydown",ev=>{if(ev.key==="Enter"&&ev.target.classList.contains("ai__note")){ev.preventDefault();go()}});
  d.addEventListener("click",async ev=>{
    if(ev.target.closest("[data-close]")){ui.closeSheet(d);return}
    const t=ev.target.closest("[data-i]");
    if(t&&res){const i=+t.dataset.i;if(keep.has(i))keep.delete(i);else keep.add(i);paintResult();const f=d.querySelector(`[data-i="${i}"]`);if(f)f.focus({preventScroll:true});return}
    const a=ev.target.closest("[data-a]");if(!a)return;
    if(a.dataset.a==="again")go();
    else if(a.dataset.a==="use")use();
    else if(a.dataset.a==="signin"){try{await window.plannerSync.signIn()}catch(e){}
      let k=0;const wait=()=>{if(signedIn()){if(d.open)go()}else if(k++<40)setTimeout(wait,250)};wait()}
  });
  d.addEventListener("sheetclosed",()=>d.remove());
  if(signedIn())paintBusy();else paintSignin();
  ui.openSheet(d,{back});
  if(signedIn())go();
}

// The card that offers this to someone new: shown until they open it or close the card, on a routine they haven't touched.
function offer(st){
  if(!URL_)return false;
  try{if(localStorage.getItem(HINT))return false}catch(e){return false}
  return !st.seen;
}
const dismiss=()=>{try{localStorage.setItem(HINT,"dismissed")}catch(e){}};

DP.ai={init(h){host=h},open,next,ask,offer,dismiss,get on(){return !!URL_},set layout(v){LAYOUT=v}};
})();
