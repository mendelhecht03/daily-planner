/* Places and travel time, from Google Maps Platform (Places API (New) for search, Routes API for travel time).
   Off until maps-config.js sets window.PLANNER_MAPS = {key: "..."}: then blocks can have a place, and the
   schedule shows how long it takes to get from one place to the next. No Google script is loaded; the two
   REST endpoints are called directly, and travel times are cached on the device so a day costs a handful of
   requests, not one per redraw. Exposed as DP.commute. */
(function(){
"use strict";
const DP=window.DP=window.DP||{};
const cfg=window.PLANNER_MAPS,KEY=cfg&&cfg.key;
const {esc,fmt,fh,parse,store}=DP,{icon,openSheet,closeSheet}=DP.ui;

/* ---------- travel modes ---------- */
const MODES=[
  {id:"walk",api:"WALK",label:"Walk",verb:"walk",icon:"walk"},
  {id:"bike",api:"BICYCLE",label:"Bike",verb:"bike",icon:"bike"},
  {id:"drive",api:"DRIVE",label:"Drive",verb:"drive",icon:"car"},
  {id:"transit",api:"TRANSIT",label:"Transit",verb:"transit",icon:"transit"},
];
const modeOf=id=>MODES.find(m=>m.id===id)||null;
// The mode a new place starts with: the one you picked last on this device.
const LSM="daily-planner-travel-mode";
const lastMode=()=>{const v=store.get(LSM);return modeOf(v)?v:"drive"};
const setLastMode=v=>{if(modeOf(v))try{localStorage.setItem(LSM,v)}catch(e){}};

/* ---------- travel time cache ---------- */
// key -> {m: minutes (-1 = no route), t: when fetched}. Walking and biking don't depend on the time of day;
// driving (traffic) and transit (timetables) are cached per hour, weekday or weekend.
const LSC="daily-planner-commute",TTL=30*864e5,RETRY=5*60e3;
let cache={};try{cache=JSON.parse(store.get(LSC))||{}}catch(e){}
const now=Date.now();for(const k in cache)if(!cache[k]||now-cache[k].t>TTL)delete cache[k];
let saveT=0;const saveCache=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(LSC,JSON.stringify(cache))}catch(e){}},300)};
const failed={},inflight={},subs=[];
const onChange=fn=>subs.push(fn);
let changeT=0;const changed=()=>{clearTimeout(changeT);changeT=setTimeout(()=>subs.forEach(f=>{try{f()}catch(e){}}),60)};

// The moment you need to arrive, moved forward by whole weeks if it has passed: Google only plans
// traffic and transit for the future, and next week's same weekday and hour is the best stand-in.
function arriveAt(dayKey,min){
  const d=parse(dayKey);d.setHours(0,min,0,0);
  while(d.getTime()<Date.now()+60e3)d.setDate(d.getDate()+7);
  return d;
}
const slotOf=(mode,d)=>mode==="walk"||mode==="bike"?"":`${d.getDay()%6===0?"we":"wd"}${d.getHours()}`;

async function fetchRoute(from,to,mode,at){
  const m=modeOf(mode),body={origin:{placeId:from},destination:{placeId:to},travelMode:m.api};
  if(mode==="drive"){body.routingPreference="TRAFFIC_AWARE";
    // aim to leave about as long before the block as a typical city drive; close enough for the traffic model
    body.departureTime=new Date(Math.max(at.getTime()-25*60e3,Date.now()+60e3)).toISOString()}
  else if(mode==="transit")body.arrivalTime=at.toISOString();
  const r=await fetch("https://routes.googleapis.com/directions/v2:computeRoutes",{method:"POST",
    headers:{"Content-Type":"application/json","X-Goog-Api-Key":KEY,"X-Goog-FieldMask":"routes.duration"},body:JSON.stringify(body)});
  if(!r.ok)throw new Error("routes "+r.status);
  const j=await r.json(),s=j.routes&&j.routes[0]&&parseInt(j.routes[0].duration,10);
  return Number.isFinite(s)?Math.max(1,Math.round(s/60)):-1;
}
// Minutes from one place to another, or: null while it's being looked up, -1 when there's no route,
// -2 when the lookup failed (offline, quota). Starts the lookup if needed; onChange fires when it lands.
function minutes(from,to,mode,dayKey,arriveMin){
  if(!KEY||!from||!to||!modeOf(mode))return -2;
  const at=arriveAt(dayKey,arriveMin),k=`${from}>${to}>${mode}>${slotOf(mode,at)}`,c=cache[k];
  if(c)return c.m;
  if(failed[k]&&Date.now()-failed[k]<RETRY)return -2;
  if(!inflight[k]){
    if(navigator.onLine===false)return -2;
    inflight[k]=fetchRoute(from,to,mode,at)
      .then(m=>{cache[k]={m,t:Date.now()};delete failed[k];saveCache()})
      .catch(()=>{failed[k]=Date.now()})
      .finally(()=>{delete inflight[k];changed()});
  }
  return null;
}
// Look up every mode at once (for the mode picker), waiting up to `wait` ms for answers.
function allModes(from,to,dayKey,arriveMin,wait=1500){
  MODES.forEach(m=>minutes(from,to,m.id,dayKey,arriveMin));
  const ps=Object.values(inflight);
  return Promise.race([Promise.allSettled(ps),new Promise(r=>setTimeout(r,wait))])
    .then(()=>Object.fromEntries(MODES.map(m=>[m.id,minutes(from,to,m.id,dayKey,arriveMin)])));
}

/* ---------- the legs of a day ---------- */
// Walk the day's blocks in order, remembering the last place you were. Each block at a different place
// gets a leg: where from, how, and how long. Blocks with no place (like "Commute") can happen on the way,
// so the time free to travel runs from the end of the last block with a place to the start of this one.
function legs(bs,dayKey){
  if(!KEY)return [];
  const out=[];let at=null;
  bs.forEach(b=>{
    if(b.skip||!b.lp)return;
    if(at&&at.lp!==b.lp){const mode=modeOf(b.m)?b.m:lastMode(),min=minutes(at.lp,b.lp,mode,dayKey,b.s);
      out.push({to:b,from:at,mode,min,leave:min>0?b.s-min:null,free:Math.max(0,b.s-at.e)})}
    if(!at||at.lp!==b.lp||b.e>at.e)at=b;
  });
  return out;
}
const legText=g=>{const m=modeOf(g.mode);
  if(g.min===null)return `${m.label} · working out the time…`;
  if(g.min===-1)return `No ${m.label.toLowerCase()} route from ${g.from.l}`;
  if(g.min===-2)return `${m.label} · travel time unavailable`;
  return `<b>${fh(g.min)}</b> ${m.verb} · leave ${fmt(g.leave)}`;
};

/* ---------- place search ---------- */
async function autocomplete(input,session,signal){
  const r=await fetch("https://places.googleapis.com/v1/places:autocomplete",{method:"POST",signal,
    headers:{"Content-Type":"application/json","X-Goog-Api-Key":KEY},body:JSON.stringify({input,sessionToken:session})});
  if(!r.ok)throw new Error("places "+r.status);
  const j=await r.json();
  return (j.suggestions||[]).map(s=>s.placePrediction).filter(Boolean).map(p=>({
    lp:p.placeId,l:(p.structuredFormat&&p.structuredFormat.mainText&&p.structuredFormat.mainText.text)||p.text.text,
    sub:(p.structuredFormat&&p.structuredFormat.secondaryText&&p.structuredFormat.secondaryText.text)||""}));
}
const token=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2));
// Search for a place. recent: [{l,lp}] shown before you type. Resolves with {l,lp}, null to clear, or undefined if dismissed.
function placeSheet({value,recent=[],back}){
  return new Promise(res=>{
    let out,results=[],ctl=null,t=0;const session=token();
    const d=document.createElement("dialog");d.className="sheet";d.setAttribute("aria-label","Place");
    d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div>
      <div class="sheet__hd"><h2 class="sheet__title">Place</h2></div>
      <label class="field plq"><span class="vh">Search for a place</span>${icon("search")}<input class="input" type="text" placeholder="Search places" autocomplete="off" enterkeyhint="search" aria-controls="plList" aria-autocomplete="list"></label>
      <div class="lb pl" id="plList" role="listbox" aria-label="Places"></div>
      <p class="pl__by">Places from Google Maps</p></div>`;
    document.body.appendChild(d);d.addEventListener("sheetclosed",()=>{d.remove();res(out)});
    const inp=d.querySelector("input"),lb=d.querySelector(".lb");
    const paint=(items,note)=>{results=items;
      lb.innerHTML=items.map((o,i)=>`<div class="lb__opt" role="option" tabindex="-1" data-i="${i}" aria-selected="${!!value&&o.lp===value.lp}"><span>${o.clear?icon("x"):icon("pin")}<span>${esc(o.l)}${o.sub?`<small>${esc(o.sub)}</small>`:""}</span></span>${icon("check")}</div>`).join("")+
        (note?`<p class="pl__note">${esc(note)}</p>`:"")};
    const home=()=>{const seen=new Set(),rs=[];
      if(value&&value.lp){rs.push({...value,sub:"Current place"});seen.add(value.lp)}
      recent.forEach(p=>{if(p.lp&&!seen.has(p.lp)){seen.add(p.lp);rs.push({l:p.l,lp:p.lp})}});
      if(value&&value.lp)rs.push({clear:true,l:"No place"});
      paint(rs.slice(0,8),rs.length?"":"Type to find a place, like an address, a gym or an office.")};
    const search=()=>{const q=inp.value.trim();clearTimeout(t);if(ctl)ctl.abort();
      if(q.length<2){home();return}
      t=setTimeout(()=>{ctl=new AbortController();
        autocomplete(q,session,ctl.signal).then(r=>paint(r,r.length?"":"No places found.")).catch(e=>{if(e.name!=="AbortError")paint([],"Couldn't search right now. Check your connection.")})},220)};
    inp.addEventListener("input",search);
    const choose=i=>{const o=results[i];if(!o)return;out=o.clear?null:{l:o.l,lp:o.lp};closeSheet(d)};
    lb.addEventListener("click",ev=>{const o=ev.target.closest(".lb__opt");if(o)choose(+o.dataset.i)});
    // arrow keys move from the search box into the list and back
    d.addEventListener("keydown",ev=>{const opts=[...lb.querySelectorAll(".lb__opt")],i=opts.indexOf(document.activeElement);
      if(ev.key==="ArrowDown"&&opts.length){ev.preventDefault();opts[Math.min(i+1,opts.length-1)].focus()}
      else if(ev.key==="ArrowUp"&&i>=0){ev.preventDefault();(i?opts[i-1]:inp).focus()}
      else if(ev.key==="Enter"&&(i>=0||ev.target===inp)){ev.preventDefault();choose(i>=0?i:0)}});
    home();
    openSheet(d,{back,focus:"input"});
  });
}

DP.commute={on:!!KEY,MODES,modeOf,lastMode,setLastMode,minutes,allModes,legs,legText,placeSheet,onChange};
})();
