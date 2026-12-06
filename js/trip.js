/* Trips: pick a place and how long you'll stay, and the planner works out the travel there and back and finds
   a time in the day that fits all three: the drive (or walk, ride, transit) there, the visit, and the way back.
   Trips leave from and come back to your default places (Home unless you change them), and either can be changed
   for one trip. Adding a trip puts three blocks in the day: a commute there, the visit, and a commute back.
   Exposed as DP.trip: plan() is the slot finder (no DOM), sheet() is the "Plan a trip" sheet. */
(function(){
"use strict";
const DP=window.DP=window.DP||{};
const {esc,fmt,fh,DEF}=DP,{icon,openSheet,closeSheet}=DP.ui,CM=DP.commute;

/* ---------- finding a time ---------- */
// items: what's already in the day, as {s, e, a, w}. w is how much it costs to put the trip over it, per minute:
// 0 for open time (a Buffer block, say), 1 for a routine block, Infinity for things that can't move (calendar
// events, blocks you added just for this day, other commutes). legs: [there, stay, back] in minutes.
// Returns up to n times to leave, earliest first, each {s, e, cost, hit: names of blocks it takes time from},
// and best: the index of the one that costs least (the earliest of those on a tie).
function plan({items,from,to,legs,n=3,step=5,apart=60}){
  const total=legs.reduce((a,b)=>a+b,0),cands=[];
  if(!(total>0))return {opts:[],best:-1,total};
  for(let t=Math.ceil(from/step)*step;t+total<=to;t+=step){
    let cost=0,hard=false;const hit=[];
    for(const x of items){const o=Math.min(x.e,t+total)-Math.max(x.s,t);if(o<=0)continue;
      if(x.w===Infinity){hard=true;break}
      if(x.w>0){cost+=o*x.w;if(!hit.includes(x.a))hit.push(x.a)}}
    if(!hard)cands.push({s:t,e:t+total,cost,hit});
  }
  // the cheapest first, then spread out so the choices are really different times of day
  const out=[];
  for(const c of [...cands].sort((p,q)=>p.cost-q.cost||p.s-q.s)){
    if(out.length>=n)break;
    if(out.some(o=>Math.abs(o.s-c.s)<apart))continue;
    out.push(c);
  }
  const best=out[0]||null;out.sort((p,q)=>p.s-q.s);
  return {opts:out,best:out.indexOf(best),total};
}
// The longest stretch free of anything that can't move, for "doesn't fit" messages.
function longestFree(items,from,to){
  const hard=items.filter(x=>x.w===Infinity&&x.e>from&&x.s<to).sort((a,b)=>a.s-b.s);let at=from,best=0;
  hard.forEach(x=>{best=Math.max(best,x.s-at);at=Math.max(at,x.e)});return Math.max(best,to-at);
}
const up5=m=>Math.ceil(m/5)*5;

/* ---------- where a trip starts and ends ---------- */
// A trip's start (f) is "" for Home, "here" for where you are, or "place" (fl, flp). Its end (b) is "" for Home
// or "place" (bl, blp). Defaults live in st.trip; Home is st.home.
function placeOf(kind,l,lp,home){
  if(kind==="here"){const id=CM.here();return {id,l:"Current location",err:id?"":"Finding where you are…"}}
  if(kind==="place"&&lp)return {id:lp,l};
  return home&&home.lp?{id:home.lp,l:"Home",home:true}:{id:null,l:"Home",home:true,err:"Set your home address"};
}
const labelOf=(kind,l,lp,home)=>kind==="here"?"Current location":kind==="place"&&lp?l:home?"Home":"Home (not set yet)";

/* ---------- the sheet ---------- */
// ctx: {st, dayKey, dayLabel, from, to, items, recent, back, setHome(btn) -> Promise<bool>, commit(blocks, defaults)}
let open=null;
function sheet(ctx){
  if(open)return;
  const st=ctx.st,dft=st.trip||{};
  const t={l:"",lp:"",stay:Number.isFinite(dft.stay)?dft.stay:60,
    f:dft.f||"",fl:dft.fl||"",flp:dft.flp||"",b:dft.b||"",bl:dft.bl||"",blp:dft.blp||"",
    m:CM.modeOf(dft.m)?dft.m:CM.lastMode(),pick:null,custom:null};
  const d=document.createElement("dialog");d.className="sheet trip";d.setAttribute("aria-labelledby","trH");
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div>
    <div class="sheet__hd"><div><h2 class="sheet__title" id="trH">Plan a trip</h2><div class="sheet__sub">${esc(ctx.dayLabel)} · finds a time that fits the travel too</div></div>
      <button type="button" class="btn btn--icon btn--ghost sheet__x" data-no aria-label="Close">${icon("x")}</button></div>
    <div class="field"><span class="field__label" id="trPl">Going to</span><button type="button" class="pick is-empty" id="trP" aria-labelledby="trPl trP" aria-haspopup="dialog"><span>Where are you going?</span>${icon("chevD")}</button></div>
    <div class="field trip__stay"><span class="field__label" id="trSl">Staying for</span>
      <div class="stepper" role="group" aria-labelledby="trSl"><button type="button" class="btn btn--icon" data-st="-1" aria-label="15 minutes less">${icon("minus")}</button><output id="trS" aria-live="polite"></output><button type="button" class="btn btn--icon" data-st="1" aria-label="15 minutes more">${icon("plus")}</button></div></div>
    <div class="ed__times">
      <div class="field"><span class="field__label" id="trFl">Leaving from</span><button type="button" class="pick" id="trF" aria-labelledby="trFl trF" aria-haspopup="dialog"><span></span>${icon("chevD")}</button></div>
      <div class="field"><span class="field__label" id="trBl">Coming back to</span><button type="button" class="pick" id="trB" aria-labelledby="trBl trB" aria-haspopup="dialog"><span></span>${icon("chevD")}</button></div>
    </div>
    <label class="switch" id="trDL" hidden><span>Use these places for every trip</span><input type="checkbox" role="switch" id="trD"></label>
    <div class="field"><span class="field__label" id="trMl">Getting there</span><div class="seg seg--modes" id="trM" role="group" aria-labelledby="trMl">${
      CM.MODES.map(m=>`<button type="button" data-m="${m.id}" aria-pressed="false">${icon(m.icon)}<span>${m.label}</span></button>`).join("")}</div></div>
    <div class="field"><span class="field__label" id="trWl">When</span>
      <div class="trip__opts" id="trW" role="radiogroup" aria-labelledby="trWl"></div>
      <p class="trip__st" id="trT" aria-live="polite"></p></div>
    <div class="sheet__ft"><button type="button" class="btn grow" data-no>Cancel</button><button type="button" class="btn btn--primary grow" id="trOK" disabled>Add trip</button></div>
  </div>`;
  document.body.appendChild(d);open=d;
  const $=id=>d.querySelector("#"+id);
  let done=null,res=null; // the last plan: {there, back, opts, best} or a reason it can't plan yet
  const homeSet=()=>!!(st.home&&st.home.lp);
  // Minutes for one leg, or null while it's being looked up, or a reason it can't be.
  const leg=(a,b,at)=>{if(!a.id)return {err:a.err||"Pick a place"};const m=CM.minutes(a.id,b.id,t.m,ctx.dayKey,at);
    return m>0?{m}:m===null?{wait:true}:m===-1?{err:`No ${CM.modeOf(t.m).label.toLowerCase()} route`}:{err:"Travel time unavailable right now. Check your connection."}};
  function compute(){
    if(!t.lp)return {msg:"Pick where you're going and the planner finds a time."};
    const A=placeOf(t.f,t.fl,t.flp,st.home),B=placeOf(t.b,t.bl,t.blp,st.home),P={id:t.lp,l:t.l};
    if(!A.id)return {msg:A.home?"Set your home address under Leaving from.":A.err};
    if(!B.id)return {msg:"Set your home address under Coming back to."};
    // drive and transit times depend on the hour; each commute block shows the live time for its own hour once added
    // (looked up for the start of the window, so picking another time doesn't send it back to "working out")
    const ref=ctx.from;
    const g1=leg(A,P,ref);if(g1.err)return {msg:`${g1.err} to ${t.l}.`};
    const g2=leg(P,B,ref);if(g2.err)return {msg:`${g2.err} back from ${t.l}.`};
    if(g1.wait||g2.wait)return {msg:"Working out travel times…",wait:true};
    const there=up5(g1.m),back=up5(g2.m),legs=[there,t.stay,back],p=plan({items:ctx.items,from:ctx.from,to:ctx.to,legs});
    return {A,B,P,there,back,rawThere:g1.m,rawBack:g2.m,...p};
  }
  function paint(){
    $("trP").firstChild.textContent=t.lp?t.l:"Where are you going?";$("trP").classList.toggle("is-empty",!t.lp);
    $("trS").textContent=fh(t.stay);d.querySelector('[data-st="-1"]').disabled=t.stay<=15;d.querySelector('[data-st="1"]').disabled=t.stay>=720;
    $("trF").firstChild.textContent=labelOf(t.f,t.fl,t.flp,st.home);$("trF").classList.toggle("is-empty",!t.f&&!homeSet());
    $("trB").firstChild.textContent=labelOf(t.b,t.bl,t.blp,st.home);$("trB").classList.toggle("is-empty",!t.b&&!homeSet());
    const isDft=t.f===(dft.f||"")&&t.flp===(dft.flp||"")&&t.b===(dft.b||"")&&t.blp===(dft.blp||"");
    $("trDL").hidden=isDft;if(isDft)$("trD").checked=false;
    d.querySelectorAll("#trM [data-m]").forEach(x=>x.setAttribute("aria-pressed",x.dataset.m===t.m));
    res=compute();
    const W=$("trW"),T=$("trT");let sel=null;
    if(res.msg){W.innerHTML="";T.textContent=res.msg;T.classList.toggle("is-wait",!!res.wait)}
    else{
      T.classList.remove("is-wait");
      const opts=res.opts.map(o=>({...o}));
      if(t.custom!=null&&t.custom+res.total>1440)t.custom=null;
      if(t.custom!=null&&!opts.some(o=>o.s===t.custom)){const s=t.custom;opts.push({s,e:s+res.total,custom:true,hit:hitAt(s,res.total)});opts.sort((p,q)=>p.s-q.s)}
      // keep the time you picked when travel times or the stay change, as long as it still fits; else the best one
      sel=opts.find(o=>o.s===t.pick)||opts.find(o=>o.custom)||res.opts[res.best]||null;
      t.pick=sel?sel.s:null;
      W.innerHTML=opts.map(o=>optHtml(o,!!sel&&o.s===sel.s)).join("")+
        `<button type="button" class="trip__opt trip__opt--other" data-other>${icon("clock")}<span><b>${opts.length?"Another time…":"Pick a time…"}</b></span></button>`;
      T.innerHTML=sel?legsHtml(sel.s):noFit();
    }
    $("trOK").disabled=!sel;
  }
  // Names of the blocks a hand-picked time runs over, and whether it hits something that can't move.
  function hitAt(s,total){const hit=[];ctx.items.forEach(x=>{if(x.w!==0&&x.s<s+total&&x.e>s&&!hit.includes(x.a))hit.push(x.a)});return hit}
  function optHtml(o,on){
    const why=o.hit.length?`Takes time from ${o.hit.slice(0,2).join(", ")}${o.hit.length>2?` and ${o.hit.length-2} more`:""}`:"In open time";
    return `<button type="button" class="trip__opt${o.hit.length?"":" is-free"}" role="radio" aria-checked="${on}" data-s="${o.s}">
      <span><b>Leave ${fmt(o.s)}</b><small>Back ${fmt(o.e%1440)} · ${esc(why)}</small></span>${icon("check")}</button>`;
  }
  function legsHtml(s){
    const r=res,m=CM.modeOf(t.m),a=s+r.there,b=a+t.stay;
    const row=(ic,from,to,txt)=>`<li>${icon(ic)}<span class="trip__tm">${fmt(from)}</span><span>${txt}</span></li>`;
    return `<ol class="trip__legs">${row(m.icon,s,a,`${esc(fh(r.rawThere))} ${esc(m.verb)} from ${esc(r.A.l)}`)}${row("pin",a,b,`At ${esc(t.l)} for ${fh(t.stay)}`)}${row(m.icon,b,b+r.back,`${esc(fh(r.rawBack))} back to ${esc(r.B.l)}, ${r.B.home?"home":"there"} by ${fmt((b+r.back)%1440)}`)}</ol>`;
  }
  function noFit(){
    const free=longestFree(ctx.items,ctx.from,ctx.to);
    return `It doesn't fit ${esc(ctx.dayLabel.toLowerCase())} without moving something fixed: the trip takes ${fh(res.total)}, and the longest stretch without a calendar event or added block is ${fh(Math.max(0,free))}. Pick a time to put it in anyway.`;
  }
  // events
  d.addEventListener("click",async ev=>{
    const x=ev.target;
    if(x.closest("[data-no]")){closeSheet(d);return}
    const st1=x.closest("[data-st]");if(st1){t.stay=Math.max(15,Math.min(720,t.stay+15*+st1.dataset.st));paint();return}
    const mo=x.closest("#trM [data-m]");if(mo){t.m=mo.dataset.m;CM.setLastMode(t.m);paint();return}
    const op=x.closest(".trip__opt[data-s]");if(op){t.pick=+op.dataset.s;paint();const n=d.querySelector(`.trip__opt[data-s="${t.pick}"]`);n&&n.focus({preventScroll:true});return}
    if(x.closest("[data-other]")){
      const v=await DP.ui.time({title:"Leave at",value:t.pick!=null?t.pick:ctx.from,back:x.closest("[data-other]")});
      if(v===undefined)return;t.custom=v;t.pick=v;paint();return}
    if(x.closest("#trP")){
      const v=await CM.placeSheet({title:"Where to?",value:t.lp?{l:t.l,lp:t.lp}:null,recent:ctx.recent,back:$("trP")});
      if(v===undefined)return;t.l=v?v.l:"";t.lp=v?v.lp:"";paint();return}
    if(x.closest("#trF")||x.closest("#trB")){
      const isF=!!x.closest("#trF"),btn=isF?$("trF"):$("trB"),k=isF?"f":"b",kl=k+"l",kp=k+"lp";
      const opts=[{value:"",label:"Home",sub:st.home?st.home.l:"Set your home address"},
        ...(isF?[{value:"here",label:"Current location",sub:"Where your phone is when you look"}]:[]),
        {value:"place",label:t[k]==="place"&&t[kp]?t[kl]:"Another place…",sub:t[k]==="place"&&t[kp]?"Tap to change":"Search for a place"}];
      const v=await DP.ui.pick({title:isF?"Leaving from":"Coming back to",value:t[k]||"",options:opts,back:btn});
      if(v===undefined)return;
      if(v===""&&!homeSet()){if(!await ctx.setHome(btn))return}
      if(v==="place"){const p=await CM.placeSheet({title:isF?"Leaving from":"Coming back to",value:t[kp]?{l:t[kl],lp:t[kp]}:null,recent:ctx.recent,back:btn});if(!p)return;t[kl]=p.l;t[kp]=p.lp}
      if(v==="here")CM.here();
      t[k]=v;paint();return}
    if(x.closest("#trOK")){
      if(!res||res.msg||t.pick==null)return;
      const s=t.pick,a=s+res.there,b=a+t.stay,e=b+res.back,A=res.A,B=res.B;
      const from=t.f==="here"?{f:"here"}:t.f==="place"?{f:"place",fl:t.fl,flp:t.flp}:{f:""};
      const blocks=[
        {s,e:a,a:`Commute to ${t.l}`,c:DEF,k:"commute",l:t.l,lp:t.lp,...from,m:t.m},
        {s:a,e:b,a:t.l,c:"Personal & Rest"},
        {s:b,e,a:B.home?"Commute home":`Commute to ${B.l}`,c:DEF,k:"commute",l:B.home?"Home":B.l,lp:B.id,f:"place",fl:t.l,flp:t.lp,m:t.m}];
      const defaults=$("trD").checked?{f:t.f,fl:t.fl,flp:t.flp,b:t.b,bl:t.bl,blp:t.blp}:null;
      // add once the sheet has closed and the page is unpinned, so the new blocks can be scrolled into view
      done=()=>ctx.commit(blocks,{...(st.trip||{}),...(defaults||{}),m:t.m,stay:t.stay},{place:t.l,leave:s,back:e});
      closeSheet(d,{noReturn:true});
    }
  });
  // travel times landing (or your location being found) repaint the sheet
  const onLand=()=>{if(d.isConnected)paint()};CM.onChange(onLand);
  d.addEventListener("sheetclosed",()=>{d.remove();open=null;if(done)done()});
  paint();
  openSheet(d,{back:ctx.back});
}

DP.trip={plan,longestFree,sheet,get open(){return !!open}};
})();
