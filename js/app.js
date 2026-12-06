/* The planner: state, rendering and event wiring. Builds on DP (core.js) and DP.ui (ui.js). */
(function(){
"use strict";
const {CATS,CATS0,DEF,setCats,nextCatCol,CATS_ON,col,colB,emo,pat,DAY0,DAY1,esc,fmt,short,fh,hhmm,todayK,plusDays,nowMin,dayName,relName,
  blank,seed,normBed,routineBed,bedOf,eff,onDate,onWeekday,daysOf,setDays,shareDay,weekInfo,wdName,daysLabel,weekStart,parse,migrate,load,repairDay,isEmptyDay,makeOps,own,store,ui}=window.DP;
const {icon}=ui,CM=window.DP.commute,CAL=window.DP.cal,AI=window.DP.ai;
const $=id=>document.getElementById(id);
const LS=store.keys.state,LS1=store.keys.legacy,LSH=store.keys.undo,HMAX=20;
const RIB_MIN=360; // the ribbon never shows less than six hours, so a single short block still reads as part of a day

/* ---------- state ---------- */
let st=load(store.get(LS));
if(!st){let old=null;try{old=JSON.parse(store.get(LS1))}catch(e){}
  try{st=old&&Array.isArray(old.base)&&old.base.length?migrate(old):seed()}catch(e){st=seed()}}
let mode="t",cur=todayK(),today=cur,hist=[],earlier=false;
// The weekday the Routine view shows (0 Sunday to 6 Saturday). Switching to Routine starts on the day you were looking at.
let rw=parse(cur).getDay(),drawnMode=mode;
const save=()=>{for(const k in st.days)if(isEmptyDay(st.days[k]))delete st.days[k];try{store.set(LS,JSON.stringify(st))}catch(e){}};
save();
// Undo history is kept in storage too, so a reload or the phone closing the app doesn't make a reset permanent.
try{const h=JSON.parse(store.get(LSH));if(Array.isArray(h))hist=h.filter(x=>typeof x==="string").slice(-HMAX)}catch(e){}
const saveHist=()=>{try{store.set(LSH,JSON.stringify(hist))}catch(e){hist=hist.slice(-3);try{store.set(LSH,JSON.stringify(hist))}catch(e2){}}};
const push=()=>{hist.push(JSON.stringify(st));if(hist.length>HMAX)hist.shift();saveHist()};
const day=k=>{let d=st.days[k];if(!d||typeof d!=="object")d=st.days[k]=blank();return repairDay(d)};
const D=()=>day(cur);
const isT=()=>mode==="t";
// Only the routine blocks that happen on this day: by date in My day, by weekday in Routine.
const onNow=()=>isT()?onDate(cur):onWeekday(rw);
const blocks=()=>eff(st.base,D(),isT(),onNow());
const ops=t=>makeOps(st,D(),t==="t",onDate(cur));
const whenTxt=()=>cur===today?"today":"this day";
const typing=t=>t&&t.matches&&t.matches("input,textarea");
const sheetOpen=()=>!!document.querySelector("dialog[open]");
const reduced=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- static icons ---------- */
$("menuB").innerHTML=icon("more");$("calB").innerHTML=icon("cal");$("prev").innerHTML=icon("chevL");$("next").innerHTML=icon("chevR");
$("dX").innerHTML=icon("x");$("addB").innerHTML=icon("plus")+"<span>Add a block</span>";
$("fF").insertAdjacentHTML("beforeend",icon("clock"));$("fU").insertAdjacentHTML("beforeend",icon("clock"));$("fC").insertAdjacentHTML("beforeend",icon("chevD"));
$("undoM").innerHTML=icon("undo")+"<span>Undo last change</span>";
$("catM").innerHTML=icon("tag")+"<span>Categories</span>";$("catM").hidden=!CATS_ON;
$("aiM").innerHTML=icon("spark")+"<span>Build my routine with AI</span>";$("aiM").hidden=!AI.on;
document.body.classList.toggle("no-cats",!CATS_ON);
$("fP").insertAdjacentHTML("beforeend",icon("chevD"));$("fO").insertAdjacentHTML("beforeend",icon("chevD"));
$("fK").lastElementChild.insertAdjacentHTML("afterbegin",icon("transit"));
$("fM").innerHTML=CM.MODES.map(m=>`<button type="button" data-m="${m.id}" aria-pressed="false">${icon(m.icon)}<span>${m.label}</span></button>`).join("");

/* ---------- render ---------- */
// Re-rendering replaces most of the page, so put keyboard focus (and the caret) back where it was.
function render(){
  const a=document.activeElement,fk=a&&a.dataset&&a.dataset.fk,sel=a&&a.type==="text"?[a.selectionStart,a.selectionEnd]:null;
  draw();
  if(fk){const n=document.querySelector(`[data-fk="${fk}"]`);if(n&&n!==a){n.focus({preventScroll:true});if(sel&&n.setSelectionRange)n.setSelectionRange(...sel)}}
}
function draw(){
  setCats(st.cats);
  const d=D(),bs=blocks(),t=isT(),isToday=t&&cur===today,nm=nowMin();
  // header
  $("mT").setAttribute("aria-pressed",t);$("mD").setAttribute("aria-pressed",!t);
  $("step").classList.toggle("is-off",!t);
  $("cmdB").hidden=!t;$("newB").lastChild&&($("newB").lastChild.textContent=t?"New block":"Add to routine");
  $("pP").hidden=!t;
  document.querySelector(".grid").classList.toggle("is-solo",!t&&!CATS_ON);
  $("tdy").hidden=!t||cur===today;
  $("rel").textContent=t?relName(cur,today):"Routine";
  if(!t&&drawnMode==="t")rw=parse(cur).getDay();drawnMode=mode;
  const anyDays=st.base.some(b=>b.dw||b.wk);
  $("h").textContent=t?dayName(cur):anyDays?`${wdName(rw,"long")}s`:"Your default day";
  $("wdays").hidden=t;
  if(!t){const tw=parse(today).getDay();
    $("wdays").innerHTML=weekInfo.order.map(w=>`<button type="button" data-w="${w}" data-fk="wd-${w}" aria-pressed="${w===rw}" class="${w===tw?"is-today":""}" aria-label="${wdName(w,"long")}${w===tw?", today":""}">${wdName(w)}</button>`).join("")}
  $("rst").innerHTML=icon("reset")+`<span>${t?(cur===today?"Reset today":"Reset this day"):"Reset to starter routine"}</span>`;
  $("undoM").disabled=!hist.length;
  $("aiCard").hidden=!AI.offer(st);
  $("homeM").hidden=!CM.on;$("homeM").innerHTML=icon("home")+`<span>${st.home?`Home · ${esc(st.home.l)}`:"Set home address"}</span>`;
  $("addB").lastChild.textContent=t?"Add a block":"Add to routine";$("addB").setAttribute("aria-label",t?"Add a block":"Add to routine");$("addB").title=t?"Add a block":"Add to routine";
  const nCh=bs.filter(b=>b.ed).length+Object.values(d.ov).filter(o=>o.hide).length;
  $("hint").textContent=st.seen&&t?(nCh?`${nCh} block${nCh>1?"s":""} changed from your routine.`:"")
    :t?(nCh?`${nCh} block${nCh>1?"s":""} changed from your routine. A dot on the ribbon marks each one.`:`Tap a block to change it for this day only. ${matchMedia("(pointer:fine)").matches?"Right-click":"Press and hold"} for more, like Skip or Delete.`)
    :anyDays?`What a ${wdName(rw,"long")} starts from. Blocks with days on them only happen on those days.`
    :"The routine every new day starts from. To have a block only on some days, tap it and pick its days.";

  // ribbon: fitted to the planned blocks (see below), and today it always includes now
  // calendar events (My day only): ones already added as blocks show as those blocks instead
  const evs=t?CAL.eventsOn(st,cur):[],taken=new Set(bs.filter(b=>b.ev).map(b=>b.ev));
  const tev=evs.filter(e=>!e.all&&!taken.has(e.id)),aev=evs.filter(e=>e.all);
  shownEv=new Map(evs.map(e=>[e.id,e]));
  const bed=bedOf(st,d,t);
  // the ribbon fits what's planned (an hour of room on each side, at least RIB_MIN wide) rather than always
  // spanning 6 AM to 10 PM, so a morning-only day isn't squeezed into one corner. Today it also always includes now.
  const ts=[...bs,...tev];
  let lo=ts.length?Math.floor(Math.min(...ts.map(x=>x.s))/60)*60-60:DAY0,hi=ts.length?Math.ceil(Math.max(...ts.map(x=>x.e))/60)*60+60:DAY1;
  const dk=t?cur:today,trips={};if(CM.on)bs.forEach(b=>{if(b.k==="commute")trips[b.id]=CM.trip(b,st.home,dk)});
  if(isToday){lo=Math.min(lo,Math.floor(nm/60)*60);hi=Math.max(hi,Math.floor(nm/60)*60+60)}
  if(hi-lo<RIB_MIN){const add=RIB_MIN-(hi-lo);lo-=Math.floor(add/120)*60;hi+=add-Math.floor(add/120)*60}
  if(lo<0){hi-=lo;lo=0}if(hi>1440){lo=Math.max(0,lo-(hi-1440));hi=1440}
  const span=hi-lo,pos=m=>(m-lo)/span*100;
  $("rib").innerHTML=bs.map(b=>{const dn=d.done[b.id];
    const c=b.skip?"is-skip":t&&dn?"is-done":t?"is-todo":"";
    return `<div class="rs ${c}${b.ed?" is-ed":""}" data-id="${b.id}" style="left:${pos(b.s)}%;width:${(b.e-b.s)/span*100}%;--rs:${colB(b)}" title="${esc(fmt(b.s)+" to "+fmt(b.e)+" · "+b.a)}"></div>`}).join("")+
    tev.map(e=>`<div class="rev" style="left:${pos(e.s)}%;width:max(4px,${(e.e-e.s)/span*100}%);--ev:${esc(e.col)}"></div>`).join("")+
    (isToday?`<div class="ribbon__past" style="width:${pos(nm)}%"></div>`:"");
  // the "you are here" marker sits outside the clipped ribbon so its pill and knobs are never cut off
  document.querySelectorAll("#ribBox .nowm,#ribBox .nowp").forEach(n=>n.remove());
  if(isToday){
    $("rib").insertAdjacentHTML("afterend",`<div class="nowm" style="left:${pos(nm)}%"></div><div class="nowp">${fmt(nm)}</div>`);
    const m=document.querySelector("#ribBox .nowm");m.style.height=($("rib").offsetHeight+12)+"px";
    const p=document.querySelector("#ribBox .nowp"),w=$("ribBox").offsetWidth,pw=p.offsetWidth,x=pos(nm)/100*w;
    p.style.left=Math.max(pw/2,Math.min(w-pw/2,x))+"px";
  }
  const narrow=$("rib").offsetWidth<560,stepH=60*Math.ceil(span/60/(narrow?5:8)),tk=[];
  for(let x=lo;x<=hi;x+=stepH)tk.push(x);if(hi-tk[tk.length-1]>=stepH/2)tk.push(hi);else tk[tk.length-1]=hi;
  $("tk").innerHTML=tk.map(x=>`<span style="left:${pos(x)}%">${short(x)}</span>`).join("");

  // progress numbers (shared by the strip and the panel)
  const mins=own(bs),live=bs.filter(b=>!b.skip),doneB=live.filter(b=>d.done[b.id]);
  const tm=live.reduce((a,b)=>a+mins[b.id],0),dm=doneB.reduce((a,b)=>a+mins[b.id],0),f=tm?dm/tm:0;
  const pct=f>=1?100:Math.min(99,Math.round(f*100)); // never round up to 100% while something is still open

  // strip: where you are in the day, and how far through it
  const nowL=isToday?live.filter(b=>b.s<=nm&&b.e>nm):[],nowB=nowL[nowL.length-1];
  let where="";
  if(isToday){
    const next=live.filter(b=>b.s>nm).sort((a,b)=>a.s-b.s)[0];
    // within half an hour of when you need to leave for the next place, that matters more than what's on now
    // a commute starting within half an hour matters more than what's on now
    const go=live.find(b=>b.k==="commute"&&b.lp&&b.s>nm&&b.s<=nm+30&&!d.done[b.id]);
    if(go)where=`<b>Leave at ${fmt(go.s)}</b> for ${esc(go.l)}`;
    else if(nowB)where=`<b>Now</b> · ${esc(nowB.a)} · ${fh(nowB.e-nm)} left`;
    else if(!live.length)where="Nothing planned today";
    else if(nm<Math.min(...live.map(b=>b.s)))where=`<b>Day starts</b> at ${fmt(next.s)} · in ${fh(next.s-nm)}`;
    else if(next)where=`<b>Open time</b> · ${esc(next.a)} at ${fmt(next.s)}`;
    else if(nm<bed)where=`<b>Open time</b> · lights out at ${fmt(bed)} · in ${fh(bed-nm)}`;
    else where=`<b>Lights out</b> · ${fmt(bed)}`;
  }else if(!t)where=`${fh(tm)} planned · ${live.length} blocks`;
  $("strip").innerHTML=(where?`<span class="strip__now">${where}</span>`:"<span></span>")+(t?`<span class="strip__pct"><b>${pct}%</b> done</span>`:"");

  // schedule
  const past=b=>isToday&&b.e<=nm,pastLive=bs.filter(b=>past(b)&&!b.skip);
  let rows="",reach=null;
  if(isToday&&bs.some(past)){const k=pastLive.filter(b=>d.done[b.id]).length;
    rows+=`<li class="fold"><button type="button" class="fold__b" data-fk="fold" aria-expanded="${earlier}"><span>Earlier today · ${pastLive.length} block${pastLive.length===1?"":"s"}, ${k} done</span>${icon("chevD")}</button></li>`}
  const tmHtml=m=>`<div class="tm">${fmt(m).replace(/ (AM|PM)/,"")}<small>${fmt(m).slice(-2)}</small></div>`;
  // calendar events sit in the list by their start time, between the blocks
  let ei=0;const evUntil=ok=>{while(ei<tev.length&&ok(tev[ei].s))rows+=evRow(tev[ei++],bs,isToday,nm,tmHtml)};
  // lights out: open time up to bedtime, then the bedtime row itself (tap it to change). It sits in time order, so a
  // block that runs late comes after it; time past lights out isn't open time.
  const bedOv=t&&Number.isFinite(d.bed),late=bs.filter(b=>!b.skip&&b.e>bed);
  let bedDone=false;
  const placeBed=()=>{bedDone=true;
    if(reach!==null)evUntil(x=>x<Math.min(reach,bed));
    if(reach!==null&&bed-reach>=5)rows+=`<li class="gap${isToday&&bed<=nm?" past":""}" data-m="${Math.min(bed,1440)-reach}"><button type="button" class="row gap__b" data-s="${reach}" data-e="${Math.min(bed,1440)}" data-fk="gap-${reach}" aria-label="Open time, ${fmt(reach)} to ${fmt(bed)}, ${fh(bed-reach)}. Add a block">${tmHtml(reach).replace('class="tm"','class="tm" style="color:var(--c-ink-3)"')}<span class="gap__rail"></span><span class="gap__t"><b>${fh(bed-reach)}</b> open</span><span class="gap__plus">${icon("plus")}</span></button></li>`;
    evUntil(x=>x<bed);
    rows+=`<li class="row end">${tmHtml(bed)}<div></div><div class="body" data-bed="1" data-fk="bed" tabindex="0" role="button" aria-haspopup="dialog" aria-label="Lights out at ${fmt(bed)}${bedOv?`, usually ${fmt(routineBed(st))}`:""}. Change">
    <div class="ttl">Lights out</div>
    <div class="meta">${bedOv?`<span>Usually ${fmt(routineBed(st))}</span><span class="tag">Changed</span>`:`<span>Sleep isn't counted as a task or in the hours.</span>`}</div>
    ${late.length?`<div class="meta warn">${late.length===1?`${esc(late[0].a)} runs`:`${late.length} blocks run`} past lights out</div>`:""}</div>
    <div class="ra end__i">${icon("moon")}</div></li>`;reach=null};
  bs.forEach(b=>{
    if(!bedDone&&b.s>=bed)placeBed();
    if(reach!==null)evUntil(x=>x<reach);
    if(reach!==null&&b.s-reach>=5)rows+=`<li class="gap${isToday&&b.s<=nm?" past":""}" data-m="${b.s-reach}"><button type="button" class="row gap__b" data-s="${reach}" data-e="${b.s}" data-fk="gap-${reach}" aria-label="Open time, ${fmt(reach)} to ${fmt(b.s)}, ${fh(b.s-reach)}. Add a block">${tmHtml(reach).replace('class="tm"','class="tm" style="color:var(--c-ink-3)"')}<span class="gap__rail"></span><span class="gap__t"><b>${fh(b.s-reach)}</b> open</span><span class="gap__plus">${icon("plus")}</span></button></li>`;
    const over=bs.filter(x=>x!==b&&x.s<b.e&&x.e>b.s&&!x.skip&&!b.skip&&(t||shareDay(x,b)));
    const dn=!!d.done[b.id],isNow=b===nowB;
    const tags=(isNow?`<span class="tag tag--now">Now</span>`:"")+
      (!t&&(b.dw||b.wk)?`<span class="tag tag--days">${esc(daysLabel(b))}</span>`:"")+(b.skip?`<span class="tag">Skipped</span>`:b.ev?`<span class="tag">From calendar</span>`:b.added?`<span class="tag">Added</span>`:b.ed?`<span class="tag">Changed</span>`:"");
    const moved=b.was&&(b.was.s!==b.s||b.was.e!==b.e);
    const usual=b.was&&!b.skip&&(b.was.a!==b.a||moved)?`<div class="meta">${b.was.a!==b.a?`Usually ${esc(b.was.a)}${moved?`, ${fmt(b.was.s)} to ${fmt(b.was.e)}`:""}`:`Usually ${fmt(b.was.s)} to ${fmt(b.was.e)}`}</div>`:"";
    const cls=[b.skip?"is-skip":t&&dn?"is-done":t?"is-todo":"",past(b)?"past":"",isNow?"is-now":"",b.e-b.s<30&&b.k!=="commute"?"is-brief":""].join(" ");
    // data-m (minutes) sets the row's height in sizeRows(), so a block's size on screen matches its share of the day.
    // A commute has none: it keeps a standard size, just tall enough for its route and travel time.
    evUntil(x=>x<=b.s);
    // each category has its own emoji and bar pattern (commutes keep their own look)
    const cat=CATS_ON&&b.k!=="commute";
    rows+=`<li class="row bl ${cls}" style="--rs:${colB(b)}"${cat?` data-pat="${pat(b.c)}"`:""}${b.k==="commute"?"":` data-m="${b.e-b.s}"`}>${tmHtml(b.s)}<div class="bar"></div>
      <div class="body" data-id="${b.id}" data-fk="b-${b.id}" tabindex="0" role="button" aria-haspopup="dialog">
        <div class="ttl">${cat?`<span class="emo" aria-hidden="true">${esc(emo(b.c))}</span>`:""}${esc(b.a)}</div>
        <div class="meta"><span><span class="vh">${fmt(b.s)} </span>until ${fmt(b.e)} · ${fh(b.e-b.s)}<span class="catn">&nbsp;· <span>${esc(b.c)}</span></span></span>${tags}</div>${trips[b.id]?tripMeta(b,trips[b.id]):""}
        ${over.length?`<div class="meta warn">Overlaps ${over.map(x=>esc(x.a)).join(", ")}</div>`:""}${usual}${b.n?`<div class="note">${esc(b.n)}</div>`:""}</div>
      <div class="ra">${t?(b.skip?`<button type="button" class="btn btn--sm" data-un="${b.id}" data-fk="un-${b.id}" aria-label="Unskip ${esc(b.a)}">Unskip</button>`
        :`<button type="button" class="check" data-ck="${b.id}" data-fk="ck-${b.id}" aria-pressed="${dn}" aria-label="Done: ${esc(b.a)}, ${fmt(b.s)}"><span class="check__box">${icon("check")}</span></button>`):""}</div></li>`;
    reach=reach===null?b.e:Math.max(reach,b.e);
  });
  // no block starts after lights out: it goes last
  if(!bedDone)placeBed();
  evUntil(()=>true);
  $("list").innerHTML=rows;
  $("list").classList.toggle("is-folded",isToday&&!earlier);
  $("allday").hidden=!aev.length;
  $("allday").innerHTML=aev.length?`<span class="allday__l">All day</span>${aev.map(e=>`<span class="allday__e" style="--ev:${esc(e.col)}" title="${esc(e.cal)}">${esc(e.t)}</span>`).join("")}`:"";
  drawSug(d,bs,tev,bed,isToday,nm);
  sizeRows();

  // progress panel
  const C=2*Math.PI*38;
  $("prog").innerHTML=`<svg viewBox="0 0 88 88" role="img" aria-label="${pct}% done"><circle cx="44" cy="44" r="38" fill="none" stroke="var(--c-line)" stroke-width="8"/>${f>0?`<circle cx="44" cy="44" r="38" fill="none" stroke="var(--c-accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C*f} ${C}" transform="rotate(-90 44 44)"/>`:""}</svg>
    <div><div class="prog__pct">${pct}%</div><div class="prog__sub">${fh(dm)} of ${fh(tm)} done</div><div class="meta">${doneB.length} of ${live.length} blocks${bs.length-live.length?` · ${bs.length-live.length} skipped`:""}</div></div>`;
  drawTodo();

  // hours by category (only when categories are on)
  if(CATS_ON){
    const sum=list=>{const o=own(list),m={};list.forEach(x=>{if(!x.skip)m[x.c]=(m[x.c]||0)+o[x.id]});return m};
    const cm=sum(bs),bm=sum(eff(st.base,d,false,onNow())),tot=Object.values(cm).reduce((a,b)=>a+b,0);
    const first=live.length?Math.min(...live.map(b=>b.s)):DAY0,last=live.length?Math.max(...live.map(b=>b.e)):DAY1;
    $("balH").textContent=t?"Where this day's hours go":"Where a default day goes";
    // only the categories this day or the routine actually uses, so a long list of your own doesn't crowd the panel
    $("bal").innerHTML=CATS.filter(([c])=>cm[c]||bm[c]).map(([c])=>{const h=cm[c]||0,df=h-(bm[c]||0);return `<div class="cat"><i class="dot" style="background:${col(c)}"></i><b><span class="emo-i" aria-hidden="true">${esc(emo(c))}</span>${esc(c)}</b><span>${fh(h)} · ${tot?Math.round(h/tot*100):0}%</span><div class="tr"><i style="width:${tot?h/tot*100:0}%;background:${col(c)}"></i></div>${t&&df?`<div class="diff">${df>0?"+":"−"}${fh(Math.abs(df))} vs. your routine</div>`:""}</div>`}).join("")+`<div class="meta">${fh(tot)} planned between ${fmt(first)} and ${last>=1440?"midnight":fmt(last)}.</div>`;
  }
}

// Size the schedule by time, like a calendar: each block and open-time row is PPM pixels a minute tall (30 min is
// 72px, 1 h is 144px), but never shorter than what it needs to show its details. When a row grows for its details,
// every longer row stays at least STEP taller than it, so a shorter block never looks bigger than a longer one.
// PPM (pixels per minute) and STEP are for phones; a desktop scales them down with the rest of the page (--u, css/tokens.css).
let PPM=2.4,STEP=6;const GAP_MAX=40,LONG_MAX=240;
const U=()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--u"))||1;
function sizeRows(){
  {const u=U();PPM=2.4*u;STEP=6*u}
  const rows=[...document.querySelectorAll("#list>li[data-m]")];
  rows.forEach(r=>r.style.minHeight="");
  // open time is drawn to scale up to 40 minutes (96px) and no taller, so a free afternoon doesn't push the rest of the day
  // off the screen; its label still says how long it is
  rows.filter(r=>r.offsetParent&&r.classList.contains("gap")).forEach(r=>r.style.minHeight=Math.max(r.offsetHeight,Math.round(Math.min(+r.dataset.m,GAP_MAX)*PPM))+"px");
  // blocks and events: to scale up to four hours (576px), never shorter than their details, and longer is never shorter
  const it=rows.filter(r=>r.offsetParent&&!r.classList.contains("gap")).map(r=>({r,m:Math.min(+r.dataset.m,LONG_MAX)}))
    .map(x=>({...x,h:Math.max(x.r.offsetHeight,Math.round(x.m*PPM))})).sort((a,b)=>a.m-b.m);
  let below=0;
  for(let i=0;i<it.length;){let j=i,top=below;
    for(;j<it.length&&it[j].m===it[i].m;j++){it[j].h=Math.max(it[j].h,below?below+STEP:0);top=Math.max(top,it[j].h)}
    below=top;i=j}
  it.forEach(x=>x.r.style.minHeight=x.h+"px");
}
document.fonts&&document.fonts.ready.then(sizeRows);

// A commute's line under its title: how, from where, and the live travel time when it doesn't fit the block.
function tripMeta(b,g){
  const m=CM.modeOf(g.mode),len=b.e-b.s;
  const when=g.min>0?(g.min>len?`<span class="warn">takes ${fh(g.min)}, ${fh(g.min-len)} more</span>`:`<span>${fh(g.min)}</span>`)
    :g.min===null?"<span>working out the time…</span>":g.min===-1?`<span class="warn">no ${m.label.toLowerCase()} route</span>`:g.min===-3?`<span class="warn">${esc(g.from.err)}</span>`:"";
  return `<div class="meta cmt">${icon(m.icon)}<span>${esc(g.from.l)} to ${esc(b.l||"…")}</span>${when?"· "+when:""}</div>`;
}

/* ---------- calendar events and ideas for open time ---------- */
let shownEv=new Map();
// A short, selector-safe key for an event id (ids come from calendar feeds and can hold any character).
const evKey=id=>{let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))|0;return (h>>>0).toString(36)};
function evRow(e,bs,isToday,nm,tmHtml){
  const k=evKey(e.id),over=bs.filter(b=>!b.skip&&b.s<Math.max(e.e,e.s+1)&&b.e>e.s);
  const len=e.e>e.s?`until ${fmt(e.e)} · ${fh(e.e-e.s)}`:"at this time";
  return `<li class="row ev${isToday&&Math.max(e.e,e.s+1)<=nm?" past":""}" style="--ev:${esc(e.col)}"${e.e>e.s?` data-m="${e.e-e.s}"`:""}>${tmHtml(e.s)}<div class="ev__bar"></div>
    <div class="body ev__body" data-evo="${k}" data-fk="evo-${k}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="${esc(e.t)}, ${fmt(e.s)}, from ${esc(e.cal)}. Add it with changes">
      <div class="ttl">${esc(e.t)}</div>
      <div class="meta"><span>${len}</span><span class="ev__cal"><i></i>${esc(e.cal)}</span></div>
      ${over.length?`<div class="meta">During ${over.map(x=>esc(x.a)).join(", ")}</div>`:""}${e.loc?`<div class="note">${esc(e.loc)}</div>`:""}</div>
    <div class="ra"><button type="button" class="ev__add" data-ev="${k}" data-fk="eva-${k}" aria-label="Add ${esc(e.t)} to ${whenTxt()}">${icon("plus")}</button></div></li>`;
}
const evByKey=k=>[...shownEv.values()].find(e=>evKey(e.id)===k);
// Put something into the day as a block, making room for it like the editor does. Undo puts it all back.
function addToDay({s,e,a,n="",ev},msg){
  push();const o=ops("t");o.carve(s,e,null);const id=o.add({s,e,a,c:DEF,n,ev});
  tidyPins(D());st.seen=true;save();render();toast(msg);
  const el=document.querySelector(`.body[data-id="${id}"]`);if(el&&!sheetOpen())el.focus({preventScroll:true});
}
const evTimes=e=>({s:e.s,e:e.e>e.s?e.e:Math.min(1440,e.s+30)});
function addEvent(e){const tm=evTimes(e);addToDay({...tm,a:e.t,n:e.loc||"",ev:e.id},`Added “${e.t}” at ${fmt(tm.s)}`)}

// Ideas for open time: calendar events that fit in it, and things you've
// added on several recent days. Each comes with a time that fits; Add puts it in, × hides it for the day.
const LSG="daily-planner-hidden-ideas";
const hiddenIdeas=()=>{try{return JSON.parse(store.get(LSG))||{}}catch(e){return {}}};
function hideIdea(k){const h=hiddenIdeas();(h[cur]=h[cur]||[]).push(k);
  Object.keys(h).forEach(x=>{if(x<plusDays(today,-3))delete h[x]});try{store.set(LSG,JSON.stringify(h))}catch(e){}}
let ideas=[];
// Blocks named as spare time (like "Buffer & Admin Catch-up" or "Free time") count as open for ideas.
// ("Screen-Free" or "Sugar-free" isn't spare time.)
const flex=b=>/(^|[^-\w])(buffer|open|free)\b/i.test(b.a);
function openSlots(bs,from,bed){
  const live=bs.filter(b=>!b.skip&&!flex(b)).sort((a,b)=>a.s-b.s),out=[];let at=from;
  live.forEach(b=>{if(b.s-at>=20)out.push({s:at,e:b.s});at=Math.max(at,b.e)});
  const end=Math.min(bed,1440);if(end-at>=20)out.push({s:at,e:end});
  return out;
}
function habits(bs){
  const h={},on=new Set(bs.map(b=>b.a.trim().toLowerCase()));
  for(let i=1;i<=28;i++){const dd=st.days[plusDays(cur,-i)];if(!dd||!Array.isArray(dd.add))continue;const seen=new Set();
    dd.add.forEach(b=>{if(!b||b.of||b.ev||b.k||b.skip||!b.a)return;const n=b.a.trim().toLowerCase();if(!n||seen.has(n)||on.has(n))return;seen.add(n);
      const x=h[n]||(h[n]={a:b.a.trim(),ss:[],ls:[]});x.ss.push(b.s);x.ls.push(b.e-b.s)})}
  const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
  return Object.values(h).filter(x=>x.ss.length>=2).sort((a,b)=>b.ss.length-a.ss.length).map(x=>({a:x.a,n:x.ss.length,s:med(x.ss),len:med(x.ls)}));
}
function drawSug(d,bs,tev,bed,isToday,nm){
  ideas=[];
  const show=isT()&&cur>=today;
  if(show){
    const live=bs.filter(b=>!b.skip),first=live.length?Math.min(...live.map(b=>b.s)):DAY0;
    const from=isToday?Math.max(first,Math.ceil((nm+5)/5)*5):first,slots=openSlots(bs,from,bed),hid=new Set(hiddenIdeas()[cur]||[]);
    const inFlex=(s,e)=>{const f=live.filter(b=>flex(b)&&b.s<e&&b.e>s);return f.length?` · instead of ${f.map(b=>b.a).join(", ")}`:""};
    const take=(s,e)=>{const i=slots.findIndex(x=>x.s<=s&&x.e>=e);if(i<0)return;const x=slots[i],parts=[];
      if(s-x.s>=20)parts.push({s:x.s,e:s});if(x.e-e>=20)parts.push({s:e,e:x.e});slots.splice(i,1,...parts)};
    // calendar events that fit in open time
    tev.forEach(e=>{const tm=evTimes(e);if(tm.s<from||hid.has("ev:"+e.id))return;if(!slots.some(x=>x.s<=tm.s&&x.e>=tm.e))return;
      ideas.push({k:"ev:"+e.id,icon:"cal",t:e.t,sub:`${fmt(tm.s)} to ${fmt(tm.e)} · ${e.cal}${inFlex(tm.s,tm.e)}`,go:()=>addEvent(e),col:e.col});take(tm.s,tm.e)});
    // things you keep adding
    habits(bs).forEach(hb=>{if(hid.has("h:"+hb.a.toLowerCase()))return;
      let best=null;slots.forEach(x=>{if(x.e-x.s<hb.len)return;const s=Math.max(x.s,Math.min(hb.s,x.e-hb.len)),dist=Math.abs(s-hb.s);if(!best||dist<best.dist)best={s,dist}});
      if(!best||best.dist>240)return;const s=Math.round(best.s/5)*5,e=Math.min(1440,s+hb.len);
      ideas.push({k:"h:"+hb.a.toLowerCase(),icon:"spark",t:hb.a,sub:`You added it on ${hb.n} recent days · ${fh(hb.len)} at ${fmt(s)}${inFlex(s,e)}`,go:()=>addToDay({s,e,a:hb.a},`Added “${hb.a}” at ${fmt(s)}`)});take(s,e)});
    ideas=ideas.slice(0,matchMedia("(max-width:860px)").matches?3:5);
  }
  $("pS").hidden=!ideas.length;
  $("sugH").textContent=isToday?"Ideas for your open time":"Ideas for this day";
  $("sug").innerHTML=ideas.map((x,i)=>`<li class="sug__i"><span class="sug__ic"${x.col?` style="color:${esc(x.col)}"`:""}>${icon(x.icon)}</span>
    <span class="sug__t"><b>${esc(x.t)}</b><small>${esc(x.sub)}</small></span>
    <button type="button" class="btn btn--sm" data-sg="${i}" data-fk="sg-${evKey(x.k)}" aria-label="Add ${esc(x.t)}, ${esc(x.sub)}">Add</button>
    <button type="button" class="btn btn--sm btn--icon btn--ghost sug__x" data-sx="${i}" aria-label="Hide this idea for ${whenTxt()}">${icon("x")}</button></li>`).join("");
}

/* ---------- feedback ---------- */
const toast=(msg,canUndo=true)=>ui.toast(msg,{undo:canUndo&&hist.length?undo:null});
function undo(){if(!hist.length)return;st=load(hist.pop())||st;saveHist();save();render();ui.toast("Undone")}

/* ---------- block editor ---------- */
let ed=null,focusAfter=null;
const tv={s:0,e:0}; // the editor's From and Until, in minutes
function paintTimes(){
  $("fF").firstChild.textContent=fmt(tv.s);$("fU").firstChild.textContent=fmt(tv.e%1440);
  $("fF").dataset.m=tv.s;$("fU").dataset.m=tv.e;
  const e=tv.e===0&&tv.s>0?1440:tv.e;
  $("fDur").textContent=e>tv.s?fh(e-tv.s):"";
  if(ed&&ed.k==="commute")paintTrip();
}
function openEd(id,gap){
  const b=id?blocks().find(x=>x.id===id):null;if(id&&!b)return;
  const t=isT();ed={id:b?b.id:null,b};
  if(b){tv.s=b.s;tv.e=b.e}
  else if(gap&&gap.s!=null){tv.s=gap.s;tv.e=gap.e}
  else{const bs=blocks();tv.s=bs.length?Math.min(Math.max(...bs.map(x=>x.e)),1410):DAY0;tv.e=Math.min(tv.s+30,1440)}
  const when=cur===today?"today":"on "+dayName(cur);
  $("dH").textContent=b?(t?"Change this block":"Change a routine block"):(t?"Add a block":"Add to your routine");
  $("dS").textContent=b?`${fmt(b.s)} to ${fmt(b.e)}${t?", "+when:""}`:t?`Just for ${when}, unless you switch on the option below`:"Every day you haven't changed";
  $("fA").value=b?b.a:gap&&gap.a||"";$("fN").value=b?b.n||"":gap&&gap.n||"";ed.ev=!b&&gap&&gap.ev||"";$("fA").removeAttribute("aria-invalid");
  ed.c=b?b.c:gap&&gap.c||DEF;paintCat();
  // Picked from the Add menu: an empty Activity takes the category's name, so one more tap on Add is enough.
  ed.pc=!b&&gap&&gap.c||"";$("fA").placeholder=ed.pc;
  // commute fields (only shown for a commute, and only once Google Maps is set up)
  ed.k=b&&b.k==="commute"||!b&&gap&&gap.k==="commute"&&CM.on?"commute":"";ed.l=b?b.l||"":"";ed.lp=b?b.lp||"":"";ed.f=b?b.f||"":"";ed.fl=b?b.fl||"":"";ed.flp=b?b.flp||"":"";
  ed.m=b&&CM.modeOf(b.m)?b.m:CM.lastMode();ed.fixedE=!!b;ed.autoName=!b&&!ed.ev;
  if(!b&&ed.k==="commute"&&ed.autoName&&!$("fA").value)$("fA").value="Commute";
  // the Block/Commute switch shows when adding, and on a block that is (or is named like) a commute
  $("fK").hidden=!CM.on||!!b&&!ed.k&&!/commute/i.test(b.a);paintKind();
  paintTimes();["fF","fU"].forEach(k=>$(k).removeAttribute("aria-invalid"));$("fErr").textContent="";
  // which days (Routine only): a block's own days, or every day for a new one
  $("fRL").hidden=t;ed.dw=b&&b.kind==="base"?[...daysOf(b)]:[0,1,2,3,4,5,6];ed.wk=b&&b.kind==="base"?b.wk||"":"";paintRep();
  $("fBothL").hidden=!t;$("fBoth").checked=false;$("fBothT").textContent=b?"Also change my routine":"Also add to my routine";
  const ovd=b&&t&&b.kind==="base"&&D().ov[b.id];
  const sb=(x,label,cls="")=>`<button type="button" class="btn btn--ghost ${cls}" data-x="${x}">${label}</button>`;
  $("dL").innerHTML=b?sb("del","Delete","btn--danger")+(t&&!b.added?sb("skip",b.skip?"Unskip":"Skip"):"")+(ovd?sb("revert","Back to routine"):""):"";
  $("dSave").textContent=b?"Save":"Add";
  // With a mouse or keyboard, a new block starts in Activity. On a phone the keyboard would pop up with the sheet
  // and hide most of it (times, category, the Add button), so the whole sheet shows first and a tap starts typing.
  ui.openSheet($("ov"),{focus:b||ed.k||matchMedia("(pointer:coarse)").matches?null:"#fA"});
}
const closeEd=()=>ui.closeSheet($("ov"));
/* ---------- which days a routine block happens on ---------- */
// Seven day chips in the order your week runs, a few quick picks, and every other week.
const workdays=()=>weekInfo.order.filter(w=>!weekInfo.weekend.includes(w));
const QUICK=[["Every day",()=>[0,1,2,3,4,5,6]],["Weekdays",workdays],["Weekends",()=>weekInfo.order.filter(w=>weekInfo.weekend.includes(w))]];
const sameSet=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
function paintRep(){
  $("fR").innerHTML=weekInfo.order.map(w=>`<button type="button" data-w="${w}" aria-pressed="${ed.dw.includes(w)}" aria-label="${wdName(w,"long")}">${wdName(w,"narrow")}</button>`).join("");
  $("fRQ").innerHTML=QUICK.map(([l,f],i)=>`<button type="button" data-q="${i}" aria-pressed="${sameSet(ed.dw,f())}">${l}</button>`).join("");
  $("fW").checked=!!ed.wk;$("fWS").hidden=!ed.wk;
  // the "this week" choice is whichever of this week and next the block is on
  if(ed.wk){const n=Math.round((Date.parse(weekStart(today))-Date.parse(ed.wk))/6048e5),on=n%2===0;
    $("fWS").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String((x.dataset.wk==="0")===on)))}
  // spell out the next two dates, so "this week" is never a guess
  const nx=[],on=onDate,blk={dw:ed.dw,wk:ed.wk};
  if(ed.wk&&ed.dw.length)for(let i=0;i<35&&nx.length<2;i++){const k=plusDays(today,i);if(on(k)(blk))nx.push(parse(k).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"}))}
  $("fWN").textContent=ed.wk&&nx.length?`Next on ${nx[0]}${nx[1]?`, then ${nx[1]}`:""}`:"";$("fWN").hidden=!ed.wk;
}
$("fR").addEventListener("click",ev=>{const c=ev.target.closest("[data-w]");if(!c)return;const w=+c.dataset.w;
  ed.dw=ed.dw.includes(w)?ed.dw.filter(x=>x!==w):[...ed.dw,w];if(ed.dw.length&&$("fErr").textContent.startsWith("Pick"))$("fErr").textContent="";paintRep()});
$("fRQ").addEventListener("click",ev=>{const q=ev.target.closest("[data-q]");if(!q)return;ed.dw=QUICK[+q.dataset.q][1]();$("fErr").textContent="";paintRep()});
$("fW").addEventListener("change",()=>{ed.wk=$("fW").checked?weekStart(today):"";paintRep()});
$("fWS").addEventListener("click",ev=>{const x=ev.target.closest("[data-wk]");if(!x)return;ed.wk=plusDays(weekStart(today),x.dataset.wk==="1"?7:0);paintRep()});
$("ov").addEventListener("sheetclosed",()=>{
  const id=ed&&ed.id;ed=null;const nx=focusAfter;focusAfter=null;
  if(id&&!$("ov")._back?.isConnected){const n=document.querySelector(`.body[data-id="${id}"]`)||nx&&document.querySelector(`.body[data-id="${nx}"]`);n&&n.focus({preventScroll:true})}
});
async function pickTime(which){
  const lbl=which==="s"?"From":"Until",btn=$(which==="s"?"fF":"fU");
  btn.setAttribute("aria-expanded","true");
  const m=await ui.time({title:lbl,value:tv[which]%1440,back:btn});
  btn.setAttribute("aria-expanded","false");
  if(m===undefined)return;
  tv[which]=m;if(which==="e")ed.fixedE=true;
  // keep the length when the start moves past the end
  if(which==="s"&&!(tv.e>tv.s||(tv.e===0&&tv.s>0))){tv.e=Math.min(1440,m+30)}
  $("fErr").textContent="";["fF","fU"].forEach(k=>$(k).removeAttribute("aria-invalid"));paintTimes();
}
$("fF").addEventListener("click",()=>pickTime("s"));
$("fU").addEventListener("click",()=>pickTime("e"));
const paintCat=()=>{$("fC").firstChild.innerHTML=`<i class="dot" style="background:${col(ed.c)}" aria-hidden="true"></i><span class="emo-i" aria-hidden="true">${esc(emo(ed.c))}</span>${esc(ed.c)}`};
const NEWCAT="\u0000new";
$("fC").addEventListener("click",async()=>{
  setCats(st.cats);
  const opts=CATS.map(([c])=>({value:c,label:c,dot:col(c),emo:emo(c)}));
  // a block can be in a category you've since removed: keep it listed so it still shows as chosen
  if(!CATS.some(x=>x[0]===ed.c))opts.push({value:ed.c,label:ed.c,dot:col(ed.c),sub:"Removed"});
  opts.push({value:NEWCAT,label:"New category…",icon:"plus"});
  const v=await ui.pick({title:"Category",value:ed.c,options:opts,back:$("fC")});
  if(v===NEWCAT){const n=await newCat($("fC"));if(n){ed.c=n;paintCat()}}
  else if(v!==undefined&&ed){ed.c=v;paintCat()}
});
// Make one of your own categories. Resolves with its name, or undefined if you cancel.
async function newCat(back){
  const n=await ui.ask({title:"New category",label:"Name",placeholder:"For example, Side project",ok:"Add category",back,
    check:v=>CATS.some(([c])=>c.toLowerCase()===v.toLowerCase())?"You already have a category with that name.":""});
  if(!n)return;
  const list=st.cats||[];push();st.cats=[...list,{n,col:nextCatCol(list)}];setCats(st.cats);save();render();
  toast(`Added the “${n}” category`);
  return n;
}
// Remove one of your own categories. Blocks in it move to Buffer / Open; Undo brings it all back.
function removeCat(n){
  push();st.cats=(st.cats||[]).filter(c=>c.n!==n);if(!st.cats.length)delete st.cats;
  const fix=b=>{if(b&&b.c===n)b.c=DEF};
  st.base.forEach(fix);Object.values(st.days).forEach(d=>{if(!d)return;(d.add||[]).forEach(fix);Object.values(d.ov||{}).forEach(fix)});
  setCats(st.cats);save();render();toast(`Removed “${n}”. Its blocks are now in ${DEF}`);
}
// Pick the emoji for one of your own categories (until you do, it shows one guessed from its name).
async function catEmoji(n,back){
  const v=await ui.ask({title:`Emoji for “${n}”`,label:"Emoji",value:emo(n),placeholder:"Type or pick an emoji",ok:"Save",back,
    check:v=>[...v.trim()].length>8?"Use a single emoji.":""});
  if(!v)return;
  push();st.cats=(st.cats||[]).map(c=>{if(c.n!==n)return c;return {...c,em:v.trim()}});
  setCats(st.cats);save();render();toast(`“${n}” now shows ${emo(n)}`);
}
function catsMenu(back){
  const mine=st.cats||[];
  ui.menu({title:mine.length?"Your categories":"Categories",back,items:[
    {label:"New category…",icon:"plus",noReturn:true,run:()=>newCat(back)},
    ...(mine.length?["sep",...mine.map(c=>({label:`Change “${c.n}” emoji…`,emo:emo(c.n),noReturn:true,run:()=>catEmoji(c.n,back)}))]:[]),
    ...(mine.length?["sep",...mine.map(c=>({label:`Remove “${c.n}”`,icon:"x",danger:true,run:()=>removeCat(c.n)}))]:[])]});
}
// Delete straight away and offer Undo, rather than asking first. From a day it only leaves that day; in Routine it leaves the routine.
function delBlock(id){
  const b=blocks().find(x=>x.id===id);if(!b)return;
  const all=blocks(),i=all.findIndex(x=>x.id===id),nxt=all[i+1]||all[i-1];
  push();ops(mode).remove(id);tidyPins(D());st.seen=true;save();render();
  const f=nxt&&document.querySelector(`.body[data-id="${nxt.id}"]`);if(f&&!typing(document.activeElement)&&!sheetOpen())f.focus({preventScroll:true});
  else if(nxt&&$("ov").open)focusAfter=nxt.id; // deleted from the editor: focus the next block once it has closed
  toast(`Deleted “${b.a}”${isT()?` from ${whenTxt()}`:" from your routine"}`);
}
// Drop Top 3 pins whose block no longer exists on that day.
const tidyPins=d=>{const ids=new Set(eff(st.base,d,true,onDate(cur)).filter(b=>!b.skip).map(b=>b.id));d.pri.forEach(p=>{if(p.at&&!ids.has(p.at))p.at=""})};
function apply(x){
  const d=D(),id=ed.id;let msg;
  if(x==="del"){const i=id;closeEd();delBlock(i);return}
  if(x==="skip"||x==="revert"){
    push();const o=ops(mode);
    if(x==="skip"){const on=!(ed.b&&ed.b.skip);o.update(id,{skip:on});msg=on?`Skipped for ${whenTxt()}`:"Unskipped"}
    else{delete d.ov[id];const b=o.baseOf(id);if(b)o.carve(b.s,b.e,id);msg="Back to your routine"}
  }else{
    const s=tv.s;let e=tv.e;
    if(e===0&&s>0)e=1440; // "until 12:00 AM" means midnight at the end of the day
    const err=(m,f)=>{$("fErr").textContent=m;if(f){f.setAttribute("aria-invalid","true");f.focus()}};
    const name=$("fA").value.trim()||(!id&&ed.pc)||"";
    if(!name){err("Give the block a name.",$("fA"));return}
    if(e<=s){err("The end time has to be after the start time.",$("fU"));return}
    const v={s,e,a:name,c:CATS_ON?ed.c:(ed.b?ed.b.c:DEF),n:$("fN").value.trim()};
    const cm=CM.on&&ed.k==="commute";
    if(cm&&!ed.lp){err("Pick where you're going.",$("fP"));return}
    if(CM.on)Object.assign(v,cm?{k:"commute",l:ed.l,lp:ed.lp,f:ed.f,fl:ed.f==="place"?ed.fl:"",flp:ed.f==="place"?ed.flp:"",m:ed.m}:{k:"",l:"",lp:"",f:"",fl:"",flp:"",m:""});
    if(!id&&ed.ev)v.ev=ed.ev;
    if(x==="base"&&!ed.dw.length){err("Pick at least one day.");return}
    push();
    if(x==="base"){
      const like=setDays({},ed.dw,ed.wk),o=ops("d");
      o.carve(s,e,id,like);if(id){o.update(id,v);setDays(o.baseOf(id),ed.dw,ed.wk)}else o.add({...v,...like});
      msg=id?"Routine updated":"Added to your routine";
      // Show a day the block is on, so it doesn't seem to vanish.
      if(!daysOf(like).includes(rw))rw=weekInfo.order.find(w=>daysOf(like).includes(w));
    }
    else if(x==="today"){const o=ops("t");o.carve(s,e,id);if(id)o.update(id,v);else o.add(v);msg=id?`Saved for ${whenTxt()}`:"Added"}
    else if(x==="both"){
      const ob=ops("d"),ot=ops("t"),isBase=!!(id&&ob.baseOf(id));
      ob.carve(s,e,isBase?id:null,isBase?ob.baseOf(id):null);
      let keep=id;
      if(isBase){ob.update(id,v);delete d.ov[id]}
      else{keep=ob.add(v);
        if(id){d.add=d.add.filter(b=>b.id!==id);if(d.done[id]){d.done[keep]=true;delete d.done[id]}d.pri.forEach(p=>{if(p.at===id)p.at=keep})}}
      ot.carve(s,e,keep); // anything this day still has in that time makes room too
      msg="Saved here and in your routine";
    }
  }
  tidyPins(d);st.seen=true;save();closeEd();render();toast(msg);
}
$("dlg").addEventListener("submit",ev=>{ev.preventDefault();apply(isT()?($("fBoth").checked?"both":"today"):"base")});
$("dlg").addEventListener("click",ev=>{const b=ev.target.closest("[data-x]");if(!b)return;if(b.dataset.x==="cancel")closeEd();else apply(b.dataset.x)});
$("fA").addEventListener("input",()=>{$("fA").removeAttribute("aria-invalid");if($("fErr").textContent.startsWith("Give"))$("fErr").textContent=""});

/* ---------- commute blocks ---------- */
// "Add a block" can add a Commute instead: To, From (Home, where you are, or another place) and how.
// Its length follows the travel time until you set Until yourself.
const fromLabel=()=>ed.f==="here"?"Current location":ed.f==="place"&&ed.flp?ed.fl:st.home?`Home · ${st.home.l}`:"Home (not set yet)";
function paintKind(){
  const c=ed.k==="commute";
  $("fK").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.k===ed.k));
  $("fCM").hidden=!c;
  $("fP").firstChild.textContent=ed.lp?ed.l:"Where are you going?";$("fP").classList.toggle("is-empty",!ed.lp);
  $("fO").firstChild.textContent=fromLabel();$("fO").classList.toggle("is-empty",ed.f!=="here"&&ed.f!=="place"&&!st.home);
  $("fM").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.m===ed.m));
  if(c)paintTrip();else paintTimesOnly();
}
const paintTimesOnly=()=>{const e=tv.e===0&&tv.s>0?1440:tv.e;$("fDur").textContent=e>tv.s?fh(e-tv.s):""};
// The travel time for the editor's choices, and (unless Until was set by hand) the block's end.
function paintTrip(){
  if(!ed||ed.k!=="commute")return;
  const g=CM.trip({k:"commute",l:ed.l,lp:ed.lp,f:ed.f,flp:ed.flp,fl:ed.fl,m:ed.m,s:tv.s},st.home,isT()?cur:today),m=CM.modeOf(g.mode);
  if(g.min>0&&!ed.fixedE){const e=Math.min(1440,tv.s+Math.ceil(g.min/5)*5);if(e!==tv.e){tv.e=e;$("fU").firstChild.textContent=fmt(tv.e%1440);$("fU").dataset.m=tv.e}}
  $("fDur").textContent=!ed.lp?"Pick where you're going and the time works itself out."
    :g.min>0?`${fh(g.min)} ${m.verb} · arrive ${fmt(tv.s+g.min)}`
    :g.min===null?"Working out the travel time…":g.min===-1?`No ${m.label.toLowerCase()} route between these places.`
    :g.min===-3?(ed.f==="here"?g.from.err||"Finding where you are…":"Set your home address under Starting from."):"Travel time unavailable right now.";
}
$("fK").addEventListener("click",ev=>{const b=ev.target.closest("[data-k]");if(!b||!ed)return;ed.k=b.dataset.k;
  if(ed.k==="commute"&&ed.autoName&&!$("fA").value.trim())$("fA").value=ed.lp?`Commute to ${ed.l}`:"Commute";
  if(!ed.k&&ed.autoName&&/^Commute( to |$)/.test($("fA").value))$("fA").value="";
  paintKind()});
$("fA").addEventListener("input",()=>{if(ed)ed.autoName=false});
// Places used by any commute, most used first, so Work and the gym are one tap away.
function recentPlaces(){
  const n={},all=[...st.base];Object.values(st.days).forEach(d=>{(d.add||[]).forEach(b=>all.push(b));Object.values(d.ov||{}).forEach(o=>all.push(o))});
  const add=(l,lp)=>{if(lp&&(!st.home||lp!==st.home.lp)){const x=n[lp]||(n[lp]={l,lp,k:0});x.k++}};
  all.forEach(b=>{if(b){add(b.l,b.lp);add(b.fl,b.flp)}});
  return Object.values(n).sort((a,b)=>b.k-a.k);
}
async function askPlace(btn,title,value){
  btn.setAttribute("aria-expanded","true");
  const v=await CM.placeSheet({title,value,recent:recentPlaces(),back:btn});
  btn.setAttribute("aria-expanded","false");return v;
}
$("fP").addEventListener("click",async()=>{
  const v=await askPlace($("fP"),"Where to?",ed.lp?{l:ed.l,lp:ed.lp}:null);if(v===undefined)return;
  ed.l=v?v.l:"";ed.lp=v?v.lp:"";ed.fixedE=false;
  if(ed.autoName||!$("fA").value.trim()){$("fA").value=ed.lp?`Commute to ${ed.l}`:"Commute";ed.autoName=true}
  paintKind();
});
async function setHome(back){
  const v=await askPlace(back,"Home address",st.home||null);if(v===undefined)return false;
  push();if(v)st.home={l:v.l,lp:v.lp};else delete st.home;save();render();toast(v?"Home address saved":"Home address removed");return true;
}
$("fO").addEventListener("click",async()=>{
  const opts=[{value:"",label:"Home",sub:st.home?st.home.l:"Set your home address"},{value:"here",label:"Current location",sub:"Where your phone is when you look"},
    {value:"place",label:ed.f==="place"&&ed.flp?ed.fl:"Another place…",sub:ed.f==="place"&&ed.flp?"Tap to change":"Search for a place"}];
  $("fO").setAttribute("aria-expanded","true");
  const v=await ui.pick({title:"Starting from",value:ed.f||"",options:opts,back:$("fO")});
  $("fO").setAttribute("aria-expanded","false");
  if(v===undefined)return;
  if(v===""&&!st.home){if(!await setHome($("fO")))return}
  if(v==="place"){const p=await askPlace($("fO"),"Starting from",ed.flp?{l:ed.fl,lp:ed.flp}:null);if(!p)return;ed.fl=p.l;ed.flp=p.lp}
  if(v==="here")CM.here();
  ed.f=v;ed.fixedE=false;paintKind();
});
$("fM").addEventListener("click",ev=>{const b=ev.target.closest("[data-m]");if(!b)return;ed.m=b.dataset.m;ed.fixedE=false;CM.setLastMode(ed.m);paintKind()});
/* ---------- trips ---------- */
// Plan a trip (js/trip.js): it finds a time for travel there, the stay and travel back. What's in the day decides
// where it can go: open time (gaps, Buffer blocks) is free, routine blocks can give up time, and calendar events,
// blocks you added for this day and other commutes stay put.
function tripItems(){
  const bs=blocks().filter(b=>!b.skip),taken=new Set(bs.filter(b=>b.ev).map(b=>b.ev));
  const fixed=b=>b.k==="commute"||!!b.ev||(b.kind==="add"&&!b.of&&!flex(b));
  return [...bs.map(b=>({s:b.s,e:b.e,a:b.a,w:fixed(b)?Infinity:flex(b)||b.c===DEF?0:1})),
    ...CAL.eventsOn(st,cur).filter(e=>!e.all&&!taken.has(e.id)).map(e=>({s:e.s,e:Math.max(e.e,e.s+5),a:e.t,w:Infinity}))];
}
function openTrip(back){
  if(!CM.on||!isT())return;
  const live=blocks().filter(b=>!b.skip),first=live.length?Math.min(DAY0,...live.map(b=>b.s)):DAY0;
  const from=cur===today?Math.max(first,Math.ceil((nowMin()+5)/5)*5):first,to=Math.min(bedOf(st,D(),true),1440);
  window.DP.trip.sheet({st,dayKey:cur,dayLabel:cur===today?"Today":dayName(cur),from,to,items:tripItems(),recent:recentPlaces(),
    back:back||$("addB"),setHome,
    commit(list,defaults,info){
      push();const o=ops("t");let id0=null;
      list.forEach(b=>{o.carve(b.s,b.e,null);const id=o.add(b);if(!id0)id0=id});
      st.trip=defaults;tidyPins(D());st.seen=true;save();render();
      toast(`Trip added: leave at ${fmt(info.leave)}`);
      const el=document.querySelector(`.body[data-id="${id0}"]`);if(el){el.scrollIntoView({block:"center",behavior:reduced()?"auto":"smooth"});el.focus({preventScroll:true})}
    }});
}
$("catM").onclick=()=>{$("menu")._noReturn=true;closeMenu();catsMenu(menuAt())};
$("aiM").onclick=()=>{$("menu")._noReturn=true;closeMenu();AI.open(menuAt())};
$("homeM").onclick=()=>{$("menu")._noReturn=true;closeMenu();setHome(menuAt())};

/* ---------- block actions ---------- */
function toggleDone(id){push();const d=D();if(d.done[id])delete d.done[id];else d.done[id]=true;save();render()}
function toggleSkip(id){const b=blocks().find(z=>z.id===id);if(!b)return;push();ops("t").update(id,{skip:!b.skip});tidyPins(D());st.seen=true;save();render();toast(b.skip?"Unskipped":`Skipped for ${whenTxt()}`)}
// Press and hold a block (or right-click it, or press the menu key) for Edit, Done, Skip and Delete.
let suppressClick=0;
function blockMenu(id,anchor){
  const b=blocks().find(z=>z.id===id);if(!b)return;
  const t=isT(),dn=!!D().done[id],back=document.querySelector(`.body[data-id="${id}"]`);
  const items=[{label:"Edit",icon:"edit",run:()=>openEd(id),noReturn:true}];
  if(t&&!b.skip)items.push({label:dn?"Mark not done":"Mark done",icon:"done",run:()=>toggleDone(id)});
  if(t&&!b.added)items.push({label:b.skip?"Unskip":`Skip ${whenTxt()}`,icon:"skip",run:()=>toggleSkip(id)});
  items.push("sep",{label:`Delete${t?` from ${whenTxt()}`:" from routine"}`,icon:"trash",danger:true,run:()=>delBlock(id),noReturn:true});
  ui.menu({title:`${b.a} · ${fmt(b.s)}`,items,anchor,back});
}
const blockAt=t=>{const el=t.closest&&t.closest(".bl .body,.bl,.rs");if(!el)return null;return el.dataset.id||(el.querySelector(".body")||{}).dataset?.id||null};
function onCtx(ev){const id=blockAt(ev.target);if(!id)return;ev.preventDefault();
  let x=ev.clientX,y=ev.clientY;if(!x&&!y){const r=ev.target.getBoundingClientRect();x=r.left+20;y=r.bottom}
  blockMenu(id,lpFired?null:{x,y})}
// iOS Safari doesn't fire contextmenu on a long press, so time touches ourselves.
let lp=null,lpFired=false;
// When the menu opens the finger is still down, and the sheet now sits where it was. Swallow the tap that
// lifting it sends, or iOS would press whichever menu item ended up under the finger (often Delete).
let lpHeld=false;
const lpStart=ev=>{if(ev.pointerType!=="touch")return;const id=blockAt(ev.target);if(!id)return;
  const x=ev.clientX,y=ev.clientY;lp={x,y,t:setTimeout(()=>{lp=null;lpFired=lpHeld=true;setTimeout(()=>lpFired=false,800);navigator.vibrate&&navigator.vibrate(8);blockMenu(id,null);suppressClick=performance.now()+700},480)}};
const lpLift=()=>{if(lpHeld){lpHeld=false;suppressClick=performance.now()+400}};
addEventListener("pointerup",lpLift,true);addEventListener("pointercancel",lpLift,true);
addEventListener("click",ev=>{if(lpHeld||performance.now()<suppressClick){ev.preventDefault();ev.stopPropagation()}},true);
const lpEnd=()=>{if(lp){clearTimeout(lp.t);lp=null}};
["list","rib"].forEach(k=>{const el=$(k);
  el.addEventListener("contextmenu",ev=>{if(lpFired){ev.preventDefault();return}onCtx(ev)});
  el.addEventListener("pointerdown",lpStart);el.addEventListener("pointerup",lpEnd);el.addEventListener("pointercancel",lpEnd);
  el.addEventListener("pointermove",ev=>{if(lp&&Math.hypot(ev.clientX-lp.x,ev.clientY-lp.y)>10)lpEnd()})});
$("list").addEventListener("click",ev=>{
  if(performance.now()<suppressClick)return;
  const ck=ev.target.closest("[data-ck]"),un=ev.target.closest("[data-un]"),bd=ev.target.closest(".body[data-id]"),gp=ev.target.closest(".gap__b"),fo=ev.target.closest(".fold__b");
  if(ck)toggleDone(ck.dataset.ck);
  else if(un)toggleSkip(un.dataset.un);
  else if(fo){earlier=!earlier;render()}
  else if(gp){if(picked&&isT())placePicked(gp);else openEd(null,{s:+gp.dataset.s,e:+gp.dataset.e})}
  else if(bd&&picked&&isT()&&desk()){const b=blocks().find(z=>z.id===bd.dataset.id);if(b)placePicked(null,b)}
  else if(bd)openEd(bd.dataset.id);
  else if(ev.target.closest("[data-bed]"))setBed();
});
$("rib").addEventListener("click",ev=>{if(performance.now()<suppressClick)return;const r=ev.target.closest(".rs");if(!r)return;
  let el=document.querySelector(`.body[data-id="${r.dataset.id}"]`);
  if(el&&el.closest(".past")&&!earlier){earlier=true;render();el=document.querySelector(`.body[data-id="${r.dataset.id}"]`)}
  if(!el)return;el.scrollIntoView({block:"center",behavior:reduced()?"auto":"smooth"});el.focus({preventScroll:true})});
/* ---------- Add menu ---------- */
// Add fans out into your categories, the ones you use most nearest the button, then Commute (when travel times
// are set up) and "Something else" for a blank block. Picking one opens the editor already in that category.
function addMenu(){
  const dlg=$("addM"),use={};
  [...st.base,...blocks()].forEach(b=>{if(b&&b.k!=="commute"&&b.c)use[b.c]=(use[b.c]||0)+1});
  const cats=CATS_ON?CATS.map((c,i)=>({n:c[0],i,u:use[c[0]]||0})).sort((x,y)=>y.u-x.u||x.i-y.i):[];
  const item=(attrs,inner,cls="")=>`<button type="button" class="addm__i ${cls}" ${attrs}>${inner}</button>`;
  $("addML").innerHTML=cats.map(c=>item(`data-c="${esc(c.n)}" aria-label="Add a ${esc(c.n)} block"`,`<span class="addm__dot" style="--cc:${col(c.n)}"></span>${esc(c.n)}`)).join("")
    +(CM.on?item(`data-k="commute" aria-label="Add a commute"`,icon("car")+"Commute"):"")
    +(CM.on&&isT()?item(`data-k="trip" aria-label="Plan a trip: travel there and back, fitted into the day"`,icon("route")+"Trip"):"")
    +item(`data-c="" aria-label="Add something else"`,icon("plus")+"Something else","addm__i--soft");
  $("addML").querySelectorAll(".addm__i").forEach((x,i)=>x.style.setProperty("--n",i));
  // the × takes the Add button's current shape and label, then turns into a round ×
  const fab=$("addB");$("addMX").classList.toggle("from-wide",!fab.classList.contains("is-mini"));$("addMX").lastChild.textContent=fab.lastChild.textContent;
  dlg.classList.remove("is-closing");dlg.showModal();$("addML").scrollTop=$("addML").scrollHeight;
  const first=$("addML").firstElementChild;first.focus({preventScroll:true});
}
function closeAddMenu(then){const dlg=$("addM");if(!dlg.open)return;
  const fin=()=>{dlg.close();dlg.classList.remove("is-closing");if(then)then()};
  if(then||reduced())fin();else{dlg.classList.add("is-closing");setTimeout(fin,220)}}
$("addMX").innerHTML=icon("plus")+"<span></span>";
$("addB").onclick=addMenu;
$("addMX").onclick=()=>closeAddMenu();
$("addM").addEventListener("cancel",ev=>{ev.preventDefault();closeAddMenu()});
// a tap on the dimmed page (not a button) closes it
$("addM").addEventListener("click",ev=>{
  const it=ev.target.closest(".addm__i");
  if(!it){if(!ev.target.closest(".addm__x"))closeAddMenu();return}
  if(it.dataset.k==="trip"){closeAddMenu(()=>openTrip());return}
  const g=it.dataset.k==="commute"?{k:"commute"}:it.dataset.c?{c:it.dataset.c}:null;
  closeAddMenu(()=>openEd(null,g));
});
// Up and Down move along the list the way it looks: the bottom one is first.
$("addM").addEventListener("keydown",ev=>{if(ev.key!=="ArrowUp"&&ev.key!=="ArrowDown")return;
  const o=[...$("addML").children].reverse().concat($("addMX")),j=o.indexOf(document.activeElement);if(j<0)return;
  ev.preventDefault();const n=o[(j+(ev.key==="ArrowDown"?1:-1)+o.length)%o.length];n.focus();n.scrollIntoView({block:"nearest"})});
// iOS ignores overflow:hidden on the page; keep a drag on the dimmed area from scrolling the planner behind.
$("addM").addEventListener("touchmove",ev=>{if(!ev.target.closest(".addm__list"))ev.preventDefault()},{passive:false});
// The floating Add button shows its label only at the top of the page and is a round + everywhere else, so it
// never sits over a block's text while you read the day. It goes by where you are, not which way you last
// scrolled: on iPhone the rubber-band bounce at either end, momentum and Safari's toolbar resizing all reverse
// the scroll for a moment, which flipped the old scroll-direction version back to the big label at random.
// While a sheet pins the page (scrollY reads 0) it keeps its state.
// The To-do button beside it on phones shrinks the same way, to its icon and count.
// On wide screens it is always the round +: there the side panels reach the bottom right, and the wide label
// sat over the side panels. Its name shows as a tooltip (set in render).
{const fab=$("addB"),wide=matchMedia("(min-width:861px)"),set=()=>{if(document.body.style.position==="fixed")return;
    fab.classList.toggle("is-mini",wide.matches||scrollY>48);$("tdP").classList.toggle("is-mini",scrollY>48)};
  addEventListener("scroll",set,{passive:true});addEventListener("pageshow",set);wide.addEventListener("change",set);set()}
// calendar events in the list: + adds one as it is; tapping it opens the editor filled in, to change it first
$("list").addEventListener("click",ev=>{
  if(performance.now()<suppressClick)return;
  const a=ev.target.closest("[data-ev]"),o=ev.target.closest("[data-evo]");
  if(a){const e=evByKey(a.dataset.ev);if(e)addEvent(e)}
  else if(o){const e=evByKey(o.dataset.evo);if(e)openEd(null,{...evTimes(e),a:e.t,n:e.loc||"",ev:e.id})}
});
$("sug").addEventListener("click",ev=>{
  const a=ev.target.closest("[data-sg]"),x=ev.target.closest("[data-sx]");
  if(a){const it=ideas[+a.dataset.sg];if(it)it.go()}
  else if(x){const it=ideas[+x.dataset.sx];if(!it)return;hideIdea(it.k);render();
    const n=document.querySelector("#sug [data-sg]")||$("addB");n.focus({preventScroll:true})}
});


/* ---------- to-do ---------- */
// Things to do some time: the planner's own list (st.tasks entries without src) plus any connected task app
// (js/tasks.js, such as Google Tasks). Drag one onto the schedule, or tap its clock, and it goes into the day as a
// block in the time it lands on. The planner remembers that block ({k: date, id}) in st.tasks, so the to-do shows
// its time, ticks off with the block, and moves if you drag it again. For an app's task, st.tasks holds only that
// (and how long it takes), keyed "<app>:<its id>"; the task itself stays in the app.
const TK=window.DP.tasks;
let drag=null; // a to-do being dragged (see Dragging below)
let picked=null; // desktop: the to-do you clicked, waiting for a click on open time (see Desktop below)
const tasks=()=>st.tasks||(st.tasks=[]);
const LENS=[15,30,45,60,90,120,180];
// Every to-do the panel shows, one shape for all: {id, t, len, lenSet, pl, at, d, src, srcName, list, due}.
// pl is where it has to be done ({l, lp}, a Google place), if anywhere: slotting it in then leaves time to get
// there and back (see Travel below). lenSet is true once you've picked its length rather than the 30 min default.
function todoItems(){
  const own=tasks().filter(x=>!x.src).map(x=>({...x,meta:x}));
  const ext=TK.items().map(i=>{const m=tasks().find(x=>x.id===i.key);return {id:i.key,t:i.t,len:m?m.len:30,lenSet:!!(m&&m.lenSet),pl:m&&m.pl,at:m&&m.at,d:!!i.d,src:i.src,srcName:i.srcName,list:i.list,due:i.due,meta:m}});
  return [...own,...ext];
}
const itemById=id=>todoItems().find(x=>x.id===id);
// What the planner keeps for a to-do; for an app's task it's made the first time it's needed.
function metaOf(x){if(x.meta)return x.meta;let m=tasks().find(y=>y.id===x.id);if(!m){m={id:x.id,src:x.src,t:x.t,len:30};tasks().push(m)}return x.meta=m}
// The block a to-do was put in, if it's still there (deleting the block or resetting the day frees the to-do again).
function taskBlock(x){if(!x.at)return null;const dd=st.days[x.at.k];if(!dd||!Array.isArray(dd.add))return null;
  const b=dd.add.find(z=>z&&z.id===x.at.id);return b&&!b.skip?b:null}
const taskDone=x=>!!x.d||!!(x.at&&taskBlock(x)&&st.days[x.at.k].done&&st.days[x.at.k].done[x.at.id]);
// Drop what's no longer needed: an app's entry whose task is gone (done or deleted there) and has no planned time ahead.
function tidyTasks(){
  const live=new Set(TK.items().map(i=>i.key)),act=new Set(TK.active().map(s=>s.id));
  if(st.tasks)st.tasks=st.tasks.filter(x=>{if(x.at&&!taskBlock(x))delete x.at;
    if(!x.src)return true;if(!act.has(x.src))return !!x.at;return live.has(x.id)||(x.at&&x.at.k>=today)});
  if(st.tasks&&!st.tasks.length)delete st.tasks}
const whenLabel=k=>k===today?"Today":k===plusDays(today,1)?"Tomorrow":k===plusDays(today,-1)?"Yesterday":parse(k).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
const addTarget=()=>TK.active().find(s=>s.create&&s.ready());
function drawTodo(){
  const t=isT();$("pK").hidden=$("tdP").hidden=!t;if(!t){drawer(false);return}
  const list=todoItems(),open=list.filter(x=>!taskDone(x)),done=list.filter(taskDone);
  // open ones: those with a due date first (soonest first), then the rest as they came
  open.sort((a,b)=>(a.due||"9")<(b.due||"9")?-1:(a.due||"9")>(b.due||"9")?1:0);
  $("tdN").textContent=list.length?`${open.length} left`:"";
  const fine=matchMedia("(pointer:fine)").matches,tg=addTarget();
  $("tdI").placeholder=tg?`Add to ${tg.name}`:"Add a to-do";
  // a connected app that needs signing in again, or that failed, says so above the list
  const warn=TK.active().map(s=>{const z=TK.status(s.id);return z.need?`<button type="button" class="td__src" data-tsrc="${s.id}">${icon(s.icon)}<span>${esc(s.name)} · reconnect to refresh</span></button>`
    :z.err?`<button type="button" class="td__src is-err" data-tsrc="${s.id}">${icon(s.icon)}<span>${esc(s.name)}: ${esc(z.err)}</span></button>`:""}).join("");
  $("tdHint").innerHTML=warn+(!open.length?"":open.some(x=>!taskBlock(x))?`<span>${desk()?(picked?"Now click open time (or a block, to take its time) to put it there, or press Enter for the next free time. Esc to cancel.":"Click a to-do, then click open time to put it there. Enter puts it in the next free time."):fine?"Drag one onto open time, use its clock, or point at it and press X for the next free time.":"Tap a clock to give one a time, or drag it by its handle."}</span>`:"");
  const row=x=>{const b=taskBlock(x),dn=taskDone(x),id=esc(x.id);
    const due=x.due?(x.due<today?`<span class="td__due is-late">Overdue</span>`:`<span class="td__due">Due ${esc(whenLabel(x.due))}</span>`):"";
    return `<li class="td__i${dn?" is-done":""}${b?" is-set":""}${x.id===picked&&!dn?" is-picked":""}" data-tk="${id}" data-fk="td-${id}" tabindex="-1">
      <button type="button" class="check" data-tc="${id}" aria-pressed="${dn}" aria-label="Done: ${esc(x.t)}"><span class="check__box">${icon("check")}</span></button>
      <span class="td__t"><span class="td__n">${esc(x.t)}</span><small>${b?`<span class="td__at">${icon("clock","i-sm")}${esc(whenLabel(x.at.k))} · ${fmt(b.s)}</span>`:""}<button type="button" class="td__len" data-tl="${id}" aria-label="Takes ${fh(x.len)}. Change">${fh(x.len)}</button>${CM.on||x.pl?`<button type="button" class="td__len td__pl${x.pl?" is-set":""}" data-tpl="${id}" aria-haspopup="dialog" aria-label="${x.pl?`At ${esc(x.pl.l)}. Change`:"Add where it's done"}">${icon("pin","i-sm")}${x.pl?`<span>${esc(x.pl.l)}</span>`:""}</button>`:""}${due}${x.src?`<span class="td__from" title="${esc(x.srcName)}">${icon(TK.byId(x.src).icon,"i-sm")}${esc(x.list||"")}</span>`:""}</small></span>
      ${dn?(x.src?"":`<button type="button" class="btn btn--sm btn--icon btn--ghost td__x" data-tx="${id}" aria-label="Remove ${esc(x.t)}">${icon("x")}</button>`)
        :`<button type="button" class="btn btn--sm btn--icon btn--ghost td__go" data-tg="${id}" aria-haspopup="dialog" aria-label="${b?"Move":"Give a time to"}: ${esc(x.t)}">${icon("clock")}</button>`}
      ${dn?"":`<span class="td__grip" data-tdrag aria-hidden="true">${icon("grip")}</span>`}</li>`};
  $("tdL").innerHTML=open.map(row).join("")+done.map(row).join("");
  $("tdAI").hidden=!nextOn();
  $("tdClr").hidden=!done.length;$("tdClr").textContent=`Clear ${done.length} done`;
  $("tdP").innerHTML=icon("todo")+`<span class="td__pill-l">To-do</span>`+(open.length?`<span class="td__pill-n">${open.length}</span>`:"");
  $("tdP").setAttribute("aria-label",`To-do${open.length?`, ${open.length} open`:""}`);
}
$("tdB").innerHTML=icon("plus");$("tdAI").innerHTML=icon("spark")+"<span>What should I do?</span>";$("tdS").innerHTML=icon("link");
let addAndPlace=false;
$("tdI").addEventListener("keydown",ev=>{if(ev.key==="Enter")addAndPlace=ev.shiftKey;
  // Down from the box goes into the list (desktop)
  if(ev.key==="ArrowDown"&&desk()){const f=$("tdL").querySelector(".td__i:not(.is-done)");if(f){ev.preventDefault();f.focus()}}});
$("tdF").addEventListener("submit",async ev=>{ev.preventDefault();const v=$("tdI").value.trim().slice(0,120);if(!v)return;
  const place=addAndPlace;addAndPlace=false;
  const tg=addTarget();$("tdI").value="";
  if(tg){try{await TK.create(tg.id,v)}catch(e){$("tdI").value=v;toast(`${tg.name}: ${e.message}`,false)}$("tdI").focus();return}
  // "Call the dentist 45m" adds "Call the dentist", taking 45 minutes
  const q=parseTodo(v);push();const id=newTodo(q);
  save();render();$("tdI").focus();
  if(place){const x=itemById(id);if(x)autoPlace(x,$("tdI"))}});
// On a phone the panel is a drawer that pulls up over the bottom of the day, so the schedule stays in view above
// it: open it from the To-do button, drag a to-do up onto the day by its handle (the drawer drops out of the way
// while you drag), and close it with the grab bar, Escape, or a swipe down on the bar.
const narrowNow=()=>matchMedia("(max-width:860px)").matches;
function drawer(on){document.body.classList.toggle("td-open",on);$("tdP").setAttribute("aria-expanded",on);
  if(on&&narrowNow())$("pK").focus({preventScroll:true})}
$("pK").tabIndex=-1;
$("tdP").onclick=()=>drawer(true);
$("tdX").onclick=()=>{drawer(false);$("tdP").focus({preventScroll:true})};
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&document.body.classList.contains("td-open")&&!sheetOpen()&&!(drag&&drag.on))drawer(false)});
// Swipe down to close: from the grab bar or the header anywhere, or from the list once it's scrolled to its top.
// The drawer follows the finger and closes past 70px (or on a quick flick); otherwise it springs back.
{let sw=null;const pk=$("pK");
  pk.addEventListener("touchstart",ev=>{if(!narrowNow()||ev.touches.length>1||ev.target.closest("input,[data-tdrag]")){sw=null;return}
    const t=ev.touches[0],top=!!ev.target.closest(".td__grab,.panel__hd,.td__add");
    sw={y0:t.clientY,x0:t.clientX,t0:performance.now(),top,on:false,dy:0};if(top)ev.stopPropagation()},{passive:true});
  pk.addEventListener("touchmove",ev=>{if(!sw||(drag&&drag.on))return;const t=ev.touches[0],dy=t.clientY-sw.y0;
    if(!sw.on){if(Math.abs(dy)<8)return;
      if(dy<0||Math.abs(t.clientX-sw.x0)>Math.abs(dy)||(!sw.top&&$("tdL").scrollTop>0)){sw=null;return}
      sw.on=true;sw.y0=t.clientY;pk.style.transition="none"}
    sw.dy=Math.max(0,t.clientY-sw.y0);pk.style.transform=`translateY(${sw.dy}px)`;if(ev.cancelable)ev.preventDefault()},{passive:false});
  const end=()=>{if(!sw)return;const z=sw;sw=null;if(!z.on)return;
    const v=z.dy/Math.max(1,performance.now()-z.t0);pk.style.transition="";pk.style.transform="";
    if(z.dy>70||(v>.5&&z.dy>20)){suppressClick=performance.now()+350;drawer(false)}};
  pk.addEventListener("touchend",end);pk.addEventListener("touchcancel",end)}
// Task apps: connect, refresh or disconnect each one.
function sourcesMenu(back){
  const items=[];
  TK.sources.filter(s=>s.available()).forEach(s=>{const act=TK.active().includes(s),z=TK.status(s.id);
    if(!act)items.push({label:`Connect ${s.name}`,icon:s.icon,run:()=>connectSource(s,back)});
    else{items.push(z.need?{label:`Reconnect ${s.name}`,icon:"reset",run:()=>connectSource(s,back)}:{label:`Refresh ${s.name}`,icon:"reset",run:()=>TK.refresh(true)});
      items.push({label:`Disconnect ${s.name}`,icon:"x",danger:true,run:()=>{TK.disconnect(s.id);push();tidyTasks();save();render();toast(`${s.name} disconnected`,false)}})}});
  if(!items.length){toast("Task apps need Google sign-in set up first (see the README).",false);return}
  ui.menu({title:"Task apps",items,back});
}
async function connectSource(s,back){
  try{if(await TK.connect(s.id,back))toast(`${s.name} connected`,false)}
  catch(e){const c=e&&e.code;if(c==="auth/popup-closed-by-user"||c==="auth/cancelled-popup-request")return;console.error(e);toast(`${s.name}: ${e.message||"couldn't connect"}`,false)}
}
// When an app's list changes: drop entries for tasks that are gone, then redraw (later, if you're typing).
const tasksLanded=()=>{if(typing(document.activeElement)||(drag&&drag.on)){setTimeout(tasksLanded,800);return}
  const was=JSON.stringify(st.tasks||null);tidyTasks();if(JSON.stringify(st.tasks||null)!==was)save();draw()};
TK.onChange(tasksLanded);
// Blocks on the day being shown that hold a to-do, by block id.
const todoBlocks=()=>new Map(tasks().filter(m=>m.at&&m.at.k===cur&&taskBlock(m)).map(m=>[m.at.id,m]));
// Make way for s..e: other to-dos it lands on move to the next free time after it, rather than being cut.
// Routine blocks and calendar events never move (they're trimmed as before); a to-do that no longer fits before
// lights out goes back to the list without a time. Returns what moved, for the message.
function makeWay(s,e){
  const bs=blocks().filter(z=>!z.skip),mine=todoBlocks(),out={moved:[],off:[]};
  // a to-do with travel moves with its Commute blocks, as one stretch from leaving to getting home
  const legs=new Set();mine.forEach(m=>(m.at.legs||[]).forEach(id=>legs.add(id)));
  const pad=m=>{const live=(m.at.legs||[]).filter(id=>bs.some(z=>z.id===id)),t=m.at.tr;return live.length===2&&t?t:{go:0,back:0}};
  const hit=bs.filter(z=>mine.has(z.id)&&z.s-pad(mine.get(z.id)).go<e&&z.e+pad(mine.get(z.id)).back>s).sort((a,b)=>a.s-b.s);if(!hit.length)return out;
  const ids=new Set(hit.map(z=>z.id));hit.forEach(z=>{const m=mine.get(z.id);if(pad(m).go)(m.at.legs||[]).forEach(id=>ids.add(id))});
  const busy=bs.filter(z=>!flex(z)&&!ids.has(z.id)).map(z=>[z.s,z.e]);busy.push([s,e]);
  const bed=Math.min(bedOf(st,D(),true),1440),from=cur===today?Math.ceil(nowMin()/5)*5:0,o=ops("t");
  hit.forEach(z=>{const m=mine.get(z.id),p=pad(m),len=z.e-z.s,all=p.go+len+p.back;let t=Math.max(e,from),c;
    while((c=busy.find(([a,b])=>a<t+all&&b>t)))t=c[1];
    if(t+all>bed){if(p.go)m.at.legs.forEach(id=>o.remove(id));o.remove(z.id);delete m.at;out.off.push(z.a);return}
    const ts=t+p.go;o.update(z.id,{s:ts,e:ts+len});
    if(p.go){o.update(m.at.legs[0],{s:t,e:ts});o.update(m.at.legs[1],{s:ts+len,e:ts+len+p.back})}
    if(p.go){o.carve(t,ts,m.at.legs[0]);o.carve(ts+len,ts+len+p.back,m.at.legs[1])}o.carve(ts,ts+len,z.id);
    busy.push([t,t+all]);out.moved.push({a:z.a,s:ts})});
  return out;
}
const wayTxt=w=>[w.moved.length===1?`moved “${w.moved[0].a}” to ${fmt(w.moved[0].s)}`:w.moved.length?`moved ${w.moved.length} to-dos later`:"",
  w.off.length===1?`“${w.off[0]}” didn't fit and is back on your list`:w.off.length?`${w.off.length} didn't fit and are back on your list`:""].filter(Boolean).join(", ");
/* Travel. A to-do with a place (pl) is done there, so slotting it in also needs the way there before it and the
   way back after it: from and to Home, by the mode Trips use (st.trip.m, else the last one picked), with travel
   times from Google (js/commute.js, cached per hour). The legs go in as Commute blocks either side of the to-do,
   and the to-do remembers them (at.legs) so moving it or taking it out moves or removes them too. */
const tripMode=()=>st.trip&&CM.modeOf(st.trip.m)?st.trip.m:CM.lastMode();
const up5=m=>Math.ceil(m/5)*5;
// Resolves {go, back, mode} (minutes, rounded up to 5), null when no travel is needed or known, or {err} saying why.
function travelOf(x,leave){
  const p=x.pl;if(!p||!p.lp||!CM.on)return Promise.resolve(null);
  if(!st.home||!st.home.lp)return Promise.resolve({err:"Set your home address to count travel"});
  if(p.lp===st.home.lp)return Promise.resolve(null);
  const mode=tripMode(),from=st.home.lp,day0=cur,t0=Date.now();
  return new Promise(res=>{const look=()=>{
    const a=CM.minutes(from,p.lp,mode,day0,leave),b=a>0?CM.minutes(p.lp,from,mode,day0,leave+a+x.len):a;
    if(a!==null&&b!==null){res(a>0&&b>0?{go:up5(a),back:up5(b),mode}:{err:a===-1||b===-1?`No ${CM.modeOf(mode).verb} route to ${p.l}`:"Couldn't get travel times"});return}
    if(Date.now()-t0>10e3){res({err:"Travel times are taking too long"});return}
    setTimeout(look,250)};look()});
}
const travelTxt=tr=>tr&&tr.go?`${fh(tr.go)}${tr.back!==tr.go?`/${fh(tr.back)}`:""} ${CM.modeOf(tr.mode).verb} each way`:"";
// Where in a stretch of open time a to-do (and its travel) goes: the to-do's own s..e, or null if it doesn't fit.
const fitIn=(z,len,tr)=>{const go=tr&&tr.go||0,back=tr&&tr.back||0;return z.e-z.s>=go+len+back?{s:z.s+go,e:z.s+go+len}:null};
// The Commute blocks around a to-do at s..e.
function legsFor(x,s,e,tr){
  if(!tr||!tr.go)return [];const p=x.pl,h=st.home,out=[];
  if(s-tr.go>=0)out.push({s:s-tr.go,e:s,a:`Commute to ${p.l}`,c:DEF,k:"commute",l:p.l,lp:p.lp,f:"",fl:"",flp:"",m:tr.mode});
  if(e+tr.back<=1440)out.push({s:e,e:e+tr.back,a:"Commute home",c:DEF,k:"commute",l:"Home",lp:h.lp,f:"place",fl:p.l,flp:p.lp,m:tr.mode});
  return out;
}
// Take a to-do's block (and its travel) out of the day it's on.
function unplace(x){const b=taskBlock(x);if(!b)return;const k=x.at.k,o=makeOps(st,day(k),true,onDate(k));
  (x.at.legs||[]).forEach(id=>{if((day(k).add||[]).some(z=>z&&z.id===id))o.remove(id)});o.remove(b.id)}
// Put a to-do in at s..e with its travel, on the ops given. Returns the to-do block's id.
function putTask(o,x,s,e,tr){
  const legs=legsFor(x,s,e,tr),lo=legs.length?Math.min(s,...legs.map(l=>l.s)):s,hi=legs.length?Math.max(e,...legs.map(l=>l.e)):e;
  o.carve(lo,hi,null);const id=o.add({s,e,a:x.t,c:DEF}),ids=legs.map(l=>o.add(l));
  const m=metaOf(x);m.at={k:cur,id};if(ids.length){m.at.legs=ids;m.at.tr={go:tr.go,back:tr.back,mode:tr.mode}}delete m.d;return id;
}
// Put a to-do into the day being shown, s to e. A to-do that already has a time moves (its old block goes).
// Other to-dos in the way move later (see makeWay) unless keep is set (Shift held while dropping).
// One with a place gets its travel either side; tr is that travel if the caller already worked it out.
async function placeTask(x,s,e,keep,tr){
  if(tr===undefined&&x.pl){tr=await travelOf(x,s-30);if(tr&&tr.err){toast(`${tr.err}. Added “${x.t}” without travel time.`,false);tr=null}}
  const b=taskBlock(x),gh=gapHeightAt(s);push();
  if(b)unplace(x);
  const go=tr&&tr.go||0,back=tr&&tr.back||0;
  const w=keep?{moved:[],off:[]}:makeWay(s-go,e+back);
  const id=putTask(ops("t"),x,s,e,tr);
  tidyPins(D());st.seen=true;save();render();
  const more=wayTxt(w);
  toast(`${b?"Moved":"Added"} “${x.t}” ${cur===today?"":"on "+whenLabel(cur)+" "}at ${fmt(s)}${go?`, leaving at ${fmt(s-go)}`:""}${e-s<x.len?`, ${fh(e-s)} (that's the time free)`:""}${more?`. Also ${more}`:""}`);
  const el=document.querySelector(`.body[data-id="${id}"]`);if(el)el.classList.add("is-landed");
  growIn(id,gh);
}
// The first open time that fits the whole to-do and its travel (from now, today), no questions asked. If nothing
// fits, the clock's list of open times comes up instead, so a shorter slot can still be picked.
async function autoPlace(x,back){
  let tr=x.pl?await travelOf(x,nowMin()):null;if(tr&&tr.err)tr=null;
  const f=freeSlots().map(z=>fitIn(z,x.len,tr)).find(Boolean);
  if(!f){pickTaskTime(x,back,tr);return}
  placeTask(x,f.s,f.e,false,tr);
}
// "What should I do?" (js/ai.js): Claude picks to-dos for the open time of the day being shown. Only to-dos that are
// open and don't have a time yet are offered; its picks go in the same way a drag does, all as one Undo step.
const unplanned=()=>todoItems().filter(x=>!taskDone(x)&&!taskBlock(x));
const nextOn=()=>AI.on&&isT()&&cur>=today&&unplanned().length>0;
const aiNext={
  // Travel for to-dos with a place is worked out first (one lookup each way, cached), so Claude plans around it.
  async gather(){
    const list=unplanned().sort((a,b)=>(a.due||"9")<(b.due||"9")?-1:(a.due||"9")>(b.due||"9")?1:0).slice(0,100);
    const slots=freeSlots(),leave=slots.length?slots[0].s:nowMin();
    const trs=await Promise.all(list.map(x=>x.pl?travelOf(x,leave):null));
    return {date:cur,when:cur===today?"Today":whenLabel(cur),now:cur===today?nowMin():null,bed:bedOf(st,D(),true),
      plan:blocks().filter(b=>!b.skip).map(b=>({s:b.s,e:Math.min(b.e,1440),t:b.a,c:b.c||"",pl:b.k==="commute"?b.l||"":""})),
      slots:slots.map(z=>({s:z.s,e:Math.min(z.e,1440)})),home:!!(st.home&&st.home.lp),
      tasks:list.map((x,i)=>{const tr=trs[i]&&!trs[i].err?trs[i]:null;
        return {id:String(i+1),key:x.id,t:x.t,len:x.len,est:!x.lenSet,due:x.due||"",list:x.list||"",
          pl:x.pl?x.pl.l:"",go:tr?tr.go:0,back:tr?tr.back:0,mode:tr?CM.modeOf(tr.mode).verb:"",tr,
          dueTxt:x.due?(x.due<today?"Overdue":`Due ${whenLabel(x.due)}`):"",
          wayTxt:x.pl?(tr?`At ${x.pl.l} · ${travelTxt(tr)}`:`At ${x.pl.l}${trs[i]&&trs[i].err?` · ${trs[i].err.toLowerCase()}`:""}`):""}})};
  },
  place(picks){
    const list=picks.map(p=>({x:itemById(p.key),s:p.s,e:p.e,tr:p.tr||null})).filter(p=>p.x&&!taskBlock(p.x));if(!list.length)return;
    push();const o=ops("t"),ids=[];
    const ghs=list.map(p=>gapHeightAt(p.s));
    list.forEach(({x,s,e,tr})=>ids.push(putTask(o,x,s,e,tr)));
    tidyPins(D());st.seen=true;save();render();
    toast(list.length===1?`Added “${list[0].x.t}” at ${fmt(list[0].s)}`:`Added ${list.length} to-dos ${cur===today?"today":"on "+whenLabel(cur)}`);
    ids.forEach((id,i)=>{const el=document.querySelector(`.body[data-id="${id}"]`);if(el)el.classList.add("is-landed");growIn(id,ghs[i])});
  }
};
// Open time from now (today) or the start of the day, the same as Ideas uses.
function freeSlots(){const bs=blocks(),live=bs.filter(b=>!b.skip),nm=nowMin(),first=live.length?Math.min(...live.map(b=>b.s)):DAY0;
  const from=cur===today?Math.max(first,Math.ceil((nm+5)/5)*5):first;return openSlots(bs,from,bedOf(st,D(),true))}
async function pickTaskTime(x,back,tr){
  if(tr===undefined&&x.pl)tr=await travelOf(x,nowMin());
  const err=tr&&tr.err;if(err)tr=null;
  const slots=freeSlots(),opts=[];
  if(tr&&tr.go){
    // with travel: only stretches that fit the way there, the to-do and the way back
    slots.forEach(z=>{const f=fitIn(z,x.len,tr);if(f)opts.push({value:`${f.s}-${f.e}`,label:`${fmt(f.s)} to ${fmt(f.e)}`,sub:`Leave ${fmt(f.s-tr.go)}, home ${fmt(f.e+tr.back)} · ${travelTxt(tr)}`})});
    if(!opts.length){toast(`No open time ${whenTxt()} fits “${x.t}” with the travel (${fh(tr.go+x.len+tr.back)} in all). Drag it onto a block to make room.`,false);return}
  }else{
    slots.forEach(z=>{const len=Math.min(x.len,z.e-z.s);opts.push({value:`${z.s}-${z.s+len}`,label:`${fmt(z.s)} to ${fmt(z.s+len)}`,sub:`${fh(z.e-z.s)} free${len<x.len?`, shorter than the ${fh(x.len)} it takes`:""}`})});
    if(!opts.length){toast(`No open time left ${whenTxt()}. Drag it onto a block to make room.`,false);return}
  }
  opts[0].sub=`First free time · ${opts[0].sub}`;
  const v=await ui.pick({title:`When to do “${x.t}”`,options:opts,back});
  if(!v)return;const[s,e]=v.split("-").map(Number);placeTask(x,s,e,false,tr||null);
  if(err)toast(`${err}, so “${x.t}” went in without travel time.`,false);
}
$("pK").addEventListener("click",async ev=>{
  if(performance.now()<suppressClick)return;
  if(ev.target.closest("#tdS")){sourcesMenu($("tdS"));return}
  if(ev.target.closest("#tdAI")){AI.next(aiNext,$("tdAI"));return}
  const sr=ev.target.closest("[data-tsrc]");if(sr){const s=TK.byId(sr.dataset.tsrc);if(s)(TK.status(s.id).need?connectSource(s,sr):TK.refresh(true));return}
  if(ev.target.closest("#tdClr")){push();st.tasks=tasks().filter(x=>x.src||!taskDone(x));TK.clearDone();tidyTasks();save();render();toast("Cleared done to-dos");return}
  const c=ev.target.closest("[data-tc]"),g=ev.target.closest("[data-tg]"),l=ev.target.closest("[data-tl]"),r=ev.target.closest("[data-tx]"),pl=ev.target.closest("[data-tpl]");
  const el=c||g||l||r||pl;if(!el)return;const x=itemById(el.dataset.tc||el.dataset.tg||el.dataset.tl||el.dataset.tx||el.dataset.tpl);if(!x)return;
  if(pl){if(!CM.on)return;const v=await CM.placeSheet({title:`Where “${x.t}” is done`,value:x.pl||null,recent:recentPlaces(),back:pl});
    if(v===undefined)return;push();const m=metaOf(x);if(v)m.pl={l:v.l,lp:v.lp};else delete m.pl;save();render();
    if(v&&!(st.home&&st.home.lp))toast("Set your home address (⋯ menu) so travel there is counted",false);return}
  if(c){const was=taskDone(x),b=taskBlock(x);push();
    if(b){if(was)delete st.days[x.at.k].done[b.id];else day(x.at.k).done[b.id]=true}
    if(!x.src){if(was)delete x.meta.d;else x.meta.d=true}
    save();render();
    if(x.src)TK.setDone(x.id,!was)}
  else if(r){push();st.tasks=tasks().filter(z=>z.id!==x.id);tidyTasks();save();render()}
  else if(g)pickTaskTime(x,g);
  else if(l){const v=await ui.pick({title:`How long “${x.t}” takes`,value:x.len,back:l,options:LENS.map(m=>({value:m,label:fh(m)}))});
    if(v===undefined)return;push();const m=metaOf(x);m.len=v;m.lenSet=true;save();render()}
});
// Dragging. One pointer-based version for mouse, pen and touch (HTML drag and drop does nothing on iPhone).
// A mouse drags a to-do from anywhere on it; a finger drags it by its handle, so scrolling the list still works.
// Over open time (or a Buffer/Open/Free block) that row opens up to scale and the to-do becomes a slot of its own
// length inside it, which slides with the pointer in 15-minute steps and clings to the edges of the blocks around it.
// So it fills only its own time, not the whole gap. Over any other block it says which block it would cut into.
// The slot sits where the floating card's top is (above the finger on a phone), so what you see is where it lands.
const SNAP=15,MAGNET=10;
function zoneOpen(r,lo,hi){
  if(drag.zone&&drag.zone.r===r)return drag.zone;zoneClose();
  // to scale where it fits: at most about half the screen tall, never less than it already is
  const was=r.offsetHeight,m=hi-lo,ppm=Math.max(was/m,Math.min(PPM,innerHeight*.5/m));
  const sl=document.createElement("div");sl.className="slot";sl.innerHTML=`<b>${esc(drag.x.t)}</b><small></small>`;
  const tx=r.querySelector(".gap__t,.ttl");sl.style.left=(tx?tx.getBoundingClientRect().left-r.getBoundingClientRect().left:72)+"px";
  r.classList.add("is-slotting");r.dataset.was=r.style.minHeight;r.style.minHeight=Math.round(m*ppm)+"px";r.appendChild(sl);
  // faint half-hour lines, with the hour beside them, so the time under the slot reads at a glance
  for(let t=Math.ceil((lo+1)/30)*30;t<hi;t+=30){const k=document.createElement("div");k.className="slot__tick"+(t%60?"":" is-hr");k.style.top=Math.round((t-lo)*ppm)+"px";
    if(!(t%60))k.innerHTML=`<span>${fmt(t)}</span>`;r.appendChild(k)}
  return drag.zone={r,lo,hi,ppm,sl}}
function zoneClose(){const z=drag&&drag.zone;if(!z)return;drag.zone=null;z.sl.remove();z.r.querySelectorAll(".slot__tick").forEach(n=>n.remove());z.r.classList.remove("is-slotting");z.r.style.minHeight=z.r.dataset.was||""}
function dropAt(px,py){
  const top=py-drag.oy,zr=drag.zone&&drag.zone.r.getBoundingClientRect();
  // the opened row stays the target a little past its top edge, so the slot can be pushed right up against it
  const y=top+16,el=zr&&y>=zr.top-28&&y<=zr.bottom&&px>=zr.left&&px<=zr.right?drag.zone.r:document.elementFromPoint(px,Math.max(1,y)),r=el&&el.closest("#list>li");
  if(!r||r.classList.contains("fold")||r.classList.contains("end")){zoneClose();return null}
  const nm=nowMin(),bed=Math.min(bedOf(st,D(),true),1440),len=drag.x.len,bs=blocks(),from=cur===today?Math.ceil(nm/5)*5:0;
  const gb=r.querySelector(".gap__b"),bd=r.querySelector(".body[data-id]"),b=bd&&bs.find(z=>z.id===bd.dataset.id);
  if(gb||(b&&flex(b))){
    const z=zoneOpen(r,gb?+gb.dataset.s:b.s,gb?+gb.dataset.e:b.e),lo=Math.max(z.lo,from),hi=z.hi,l=Math.min(len,hi-lo);
    if(l<5){zoneClose();return null}
    let s=z.lo+(top-r.getBoundingClientRect().top)/z.ppm;
    s=Math.round(s/SNAP)*SNAP;
    if(s-lo<MAGNET)s=lo;if(hi-(s+l)<MAGNET)s=hi-l; // cling to the block before or after
    s=Math.max(lo,Math.min(s,hi-l));const e=s+l;
    z.sl.style.top=Math.round((s-z.lo)*z.ppm)+"px";z.sl.style.height=Math.max(22,Math.round(l*z.ppm))+"px";
    z.sl.classList.toggle("is-tight",l*z.ppm<44);
    z.sl.lastChild.textContent=`${fmt(s)} to ${fmt(e)}${l<len?` · ${fh(l)} free`:""}`;
    return {r,s,e,hit:[],slot:true};
  }
  zoneClose();if(!b)return null;
  let s=Math.max(b.s,from);s=Math.round(s/5)*5;const e=Math.min(s+len,bed);if(e-s<5)return null;
  const hit=bs.filter(z=>!z.skip&&!flex(z)&&z.s<e&&z.e>s&&!(drag.from&&z.id===drag.from));
  return {r,s,e,hit};
}
function track(){
  const t=dropAt(drag.px,drag.py);drag.t=t;
  document.querySelectorAll("#list>li.is-drop").forEach(n=>{if(!t||t.slot||n!==t.r)n.classList.remove("is-drop")});
  drag.gh.classList.toggle("is-hid",!!(t&&t.slot));
  if(t&&!t.slot){t.r.classList.add("is-drop");drag.gh.classList.add("is-ok");
    const mine=drag.shift?new Map():todoBlocks(),mv=t.hit.filter(z=>mine.has(z.id)),cut=t.hit.filter(z=>!mine.has(z.id));
    drag.gh.lastChild.textContent=`${fmt(t.s)} to ${fmt(t.e)}${mv.length?` · moves ${mv.map(z=>z.a).join(", ")} later`:""}${cut.length?` · cuts into ${cut.map(z=>z.a).join(", ")}`:""}`}
  else if(!t){drag.gh.classList.remove("is-ok");drag.gh.lastChild.textContent=`${fh(drag.x.len)} · drop it on open time`}
}
function dragMove(ev){
  if(!drag||ev.pointerId!==drag.pid)return;
  const dx=ev.clientX-drag.x0,dy=ev.clientY-drag.y0;
  if(!drag.on){if(Math.hypot(dx,dy)<6)return;
    drag.on=true;const src=drag.el,rc=src.getBoundingClientRect();
    drag.gh=document.createElement("div");drag.gh.className="td__ghost";drag.gh.style.width=Math.min(rc.width,320)+"px";
    drag.gh.innerHTML=`<b>${esc(drag.x.t)}</b><small>${fh(drag.x.len)}</small>`;document.body.appendChild(drag.gh);
    src.classList.add("is-lifted");document.body.classList.add("is-dragging");drag.ox=Math.min(ev.clientX-rc.left,300);drag.oy=ev.pointerType==="mouse"?Math.min(ev.clientY-rc.top,24):drag.gh.offsetHeight+28; // a finger would hide it: float it above
    navigator.vibrate&&navigator.vibrate(6)}
  ev.preventDefault();drag.px=ev.clientX;drag.py=ev.clientY;drag.shift=ev.shiftKey;
  const gw=drag.gh.offsetWidth;drag.gh.style.transform=`translate(${Math.max(8,Math.min(innerWidth-gw-8,ev.clientX-drag.ox))}px,${ev.clientY-drag.oy}px)`;
  track();
  // scroll the page when held near the top or bottom
  const edge=70;drag.vy=ev.clientY<edge?-(edge-ev.clientY)/4:ev.clientY>innerHeight-edge?(ev.clientY-(innerHeight-edge))/4:0;
  if(drag.vy&&!drag.raf){const step=()=>{if(!drag||!drag.vy){if(drag)drag.raf=0;return}scrollBy(0,drag.vy);track();drag.raf=requestAnimationFrame(step)};drag.raf=requestAnimationFrame(step)}
}
function dragEnd(ev){
  if(!drag||(ev&&ev.pointerId!==drag.pid))return;zoneClose();const d0=drag;drag=null;
  removeEventListener("pointermove",dragMove,true);removeEventListener("pointerup",dragEnd,true);removeEventListener("pointercancel",dragEnd,true);
  if(d0.raf)cancelAnimationFrame(d0.raf);
  if(!d0.on)return;
  suppressClick=performance.now()+350;
  d0.gh.remove();d0.el.classList.remove("is-lifted");document.body.classList.remove("is-dragging");
  document.querySelectorAll("#list>li.is-drop").forEach(n=>n.classList.remove("is-drop"));
  // on a phone the drawer stays out of the way once it has landed, so the new block is in view; a cancelled drag brings it back
  if(ev&&ev.type==="pointerup"&&d0.t){if(narrowNow())drawer(false);placeTask(d0.x,d0.t.s,d0.t.e,!!(ev.shiftKey||d0.shift))}
}
const isToday=()=>isT()&&cur===today;
$("tdL").addEventListener("pointerdown",ev=>{
  if(ev.button!==0||drag)return;const li=ev.target.closest(".td__i");if(!li||li.classList.contains("is-done"))return;
  const onGrip=!!ev.target.closest("[data-tdrag]");
  if(ev.pointerType!=="mouse"&&!onGrip)return;
  if(!onGrip&&ev.target.closest("button,input"))return;
  const x=itemById(li.dataset.tk);if(!x)return;const b=taskBlock(x);
  drag={x,el:li,pid:ev.pointerId,x0:ev.clientX,y0:ev.clientY,on:false,from:b&&x.at.k===cur?b.id:null};
  if(onGrip)ev.preventDefault();
  addEventListener("pointermove",dragMove,{capture:true,passive:false});addEventListener("pointerup",dragEnd,true);addEventListener("pointercancel",dragEnd,true);
});
// the handle owns its touches: no page scroll or swipe between views starts from it
$("tdL").addEventListener("touchstart",ev=>{if(ev.target.closest("[data-tdrag]"))ev.stopPropagation()},{passive:true});
$("tdL").addEventListener("touchmove",ev=>{if(drag&&drag.on&&ev.cancelable)ev.preventDefault()},{passive:false});
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&drag&&drag.on){drag.t=null;dragEnd(null)}
  // Shift while dragging over a to-do: show that it will be cut, not moved
  if(ev.key==="Shift"&&drag&&drag.on&&!drag.shift){drag.shift=true;track()}
  // X on a to-do (pointed at, or focused from the keyboard): put it in the next free time
  if(ev.key.toLowerCase()==="x"&&!ev.ctrlKey&&!ev.metaKey&&!ev.altKey&&!ev.repeat&&!(drag&&drag.on)&&!sheetOpen()&&!typing(ev.target)&&isT()){
    const li=(document.activeElement&&document.activeElement.closest&&document.activeElement.closest(".td__i"))||$("tdL").querySelector(".td__i:hover");
    const x=li&&!li.classList.contains("is-done")&&itemById(li.dataset.tk);if(x){ev.preventDefault();autoPlace(x,li.querySelector("[data-tg]")||li)}}});
document.addEventListener("keyup",ev=>{if(ev.key==="Shift"&&drag&&drag.on&&drag.shift){drag.shift=false;track()}});

/* ---------- desktop: quick add and place ---------- */
// With a mouse on a wide screen the To-do list sits beside the day and everything works from it or the keyboard:
// type a to-do with how long it takes ("Call the dentist 45m") and Enter adds it, Shift+Enter puts it straight into
// the next free time. Click a to-do (or move to it with the arrows) and click open time in the day to put it there,
// or press Enter for the next free time. Ctrl/Cmd+K opens a bar that does the same from anywhere and offers the open
// times it fits. N jumps to the add box, B adds a block. A to-do that goes in grows into its place.
function desk(){return matchMedia("(min-width:861px) and (pointer:fine)").matches}
// "Gym 1h", "Call mom 20 min", "Report 1h30", "Read 1.5h": a length at the end is taken off the text.
function parseTodo(v){
  const m=v.match(/^(.*?)\s+(?:for\s+)?(?:(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?\.?)?\s*(?:(\d+)\s*(?:m|mins?|minutes?)?\.?)?$/i);
  if(m&&m[1]&&(m[2]||m[3])&&(m[2]||/\d\s*m|\dmin|\d\s+min/i.test(v.slice(m[1].length)))){
    const len=Math.round((parseFloat(m[2]||0)*60+parseInt(m[3]||0))/5)*5;
    if(len>=5&&len<=12*60)return {t:m[1].trim(),len,set:true}}
  return {t:v,len:30,set:false};
}
function newTodo(q){const id="t"+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  tasks().unshift({id,t:q.t,len:q.len,...(q.set?{lenSet:true}:{})});return id}
// The height of the open time a new block is about to go into, so the block can grow out of it.
function gapHeightAt(s){const g=[...document.querySelectorAll("#list .gap__b")].find(b=>+b.dataset.s<=s&&s<+b.dataset.e);return g?g.closest("li").offsetHeight:0}
// The new block grows from nothing to its size while the open time it came out of shrinks to what's left,
// so it looks like the to-do fills the free space.
function growIn(id,gapH){
  if(reduced())return;const li=document.querySelector(`#list .body[data-id="${id}"]`);const row=li&&li.closest("li");if(!row)return;
  const h=row.offsetHeight,opt={duration:560,easing:"cubic-bezier(.2,1.25,.35,1)"};
  const run=(el,from,to)=>{el.style.overflow="hidden";el.animate([{height:from+"px",minHeight:from+"px"},{height:to+"px",minHeight:to+"px"}],opt).onfinish=()=>el.style.overflow=""};
  const nx=row.nextElementSibling&&row.nextElementSibling.classList.contains("gap")?row.nextElementSibling:null;
  run(row,0,h);
  if(nx&&gapH>nx.offsetHeight)run(nx,gapH,nx.offsetHeight);
}
function pickTodo(id){
  picked=id||null;document.body.classList.toggle("is-placing",!!picked);
  $("tdL").querySelectorAll(".td__i").forEach(li=>li.classList.toggle("is-picked",li.dataset.tk===picked));
  drawHint();
}
function drawHint(){const h=$("tdHint").querySelector("span:last-child");if(!h||!desk())return;
  h.textContent=picked?"Now click open time (or a block, to take its time) to put it there, or press Enter for the next free time. Esc to cancel."
    :"Click a to-do, then click open time to put it there. Enter puts it in the next free time."}
// Clicked open time: the to-do goes in at its start (or now, today). Clicked a block: it goes in at the block's start
// and takes that time, the same as dropping it there (Undo puts the block back).
function placePicked(gp,b){const x=itemById(picked);if(!x)return;
  const lo=gp?+gp.dataset.s:b.s,hi=gp?+gp.dataset.e:b.e,from=cur===today?Math.ceil(nowMin()/5)*5:0,s=Math.max(lo,from);
  if(hi-s<5){toast("That time has already gone. Pick open time later in the day.",false);return}
  pickTodo(null);placeTask(x,s,gp||flex(b)?Math.min(hi,s+x.len):s+x.len,false)}
// a second click on the picked to-do puts it down again (focus picks it first, so remember what was picked before)
let pickedBefore=null;
$("tdL").addEventListener("pointerdown",()=>{pickedBefore=picked},true);
$("tdL").addEventListener("click",ev=>{if(!desk()||!isT()||performance.now()<suppressClick)return;
  const li=ev.target.closest(".td__i");if(!li||li.classList.contains("is-done")||ev.target.closest("button,input"))return;
  if(pickedBefore===li.dataset.tk){pickTodo(null);li.blur();return}
  li.focus({preventScroll:true});pickTodo(li.dataset.tk)});
$("tdL").addEventListener("focusin",ev=>{const li=ev.target.closest&&ev.target.closest(".td__i");
  if(desk()&&li&&ev.target===li&&!li.classList.contains("is-done")&&picked!==li.dataset.tk)pickTodo(li.dataset.tk)});
$("tdL").addEventListener("keydown",ev=>{if(!desk())return;const li=ev.target.closest(".td__i");if(!li||ev.target!==li)return;
  if(ev.key==="ArrowDown"||ev.key==="ArrowUp"){ev.preventDefault();
    const all=[...$("tdL").querySelectorAll(".td__i:not(.is-done)")],j=all.indexOf(li),n=all[j+(ev.key==="ArrowDown"?1:-1)];
    if(n)n.focus();else if(ev.key==="ArrowUp"){pickTodo(null);$("tdI").focus()}}
  else if(ev.key==="Enter"||ev.key.toLowerCase()==="p"){ev.preventDefault();const x=itemById(li.dataset.tk);pickTodo(null);if(x)autoPlace(x,li)}
});
// Desktop "New block": the Add button's categories, as a menu under the header button.
function newBlockMenu(btn){
  const use={};[...st.base,...blocks()].forEach(b=>{if(b&&b.k!=="commute"&&b.c)use[b.c]=(use[b.c]||0)+1});
  const cats=CATS_ON?CATS.map((c,i)=>({n:c[0],i,u:use[c[0]]||0})).sort((x,y)=>y.u-x.u||x.i-y.i):[];
  const r=btn.getBoundingClientRect();
  ui.menu({title:isT()?"Add a block":"Add to routine",back:btn,anchor:{x:r.right,y:r.bottom+6,right:true},items:[
    ...cats.map(c=>({label:c.n,run:()=>openEd(null,{c:c.n})})),
    ...(CM.on?[{label:"Commute",icon:"car",run:()=>openEd(null,{k:"commute"})}]:[]),
    ...(CM.on&&isT()?[{label:"Trip",icon:"route",run:()=>openTrip()}]:[]),
    {label:"Something else",icon:"plus",run:()=>openEd(null,null)}]});
}
const MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
$("newB").innerHTML=icon("plus")+"<span>New block</span>";
$("newB").onclick=()=>newBlockMenu($("newB"));
$("cmdB").innerHTML=icon("plus")+`<span>Add a to-do</span><kbd>${MAC?"⌘":"Ctrl "}K</kbd>`;
$("cmdB").onclick=()=>openCmd();
// The command bar: type a to-do, and it lists the open times it fits; Enter takes the first.
let cmdSel=0,cmdOpts=[];
function cmdDraw(){
  const v=$("cmdI").value.trim(),q=v?parseTodo(v):null,t=isT();cmdOpts=[];
  if(q&&q.t){
    if(t){freeSlots().map(z=>fitIn(z,q.len,null)).filter(Boolean).slice(0,3).forEach((f,i)=>cmdOpts.push({
      label:`${fmt(f.s)} to ${fmt(f.e)}`,sub:i?"":`First open time ${whenTxt()}`,go:()=>{const id=newTodo(q);const x=itemById(id);placeTask(x,f.s,f.e,false)}}));
      cmdOpts.push({label:"Keep it in To-do",sub:"No time yet",go:()=>{push();newTodo(q);save();render();toast(`Added “${q.t}” to To-do`)}})}
    cmdOpts.push({label:t?"Make it a block instead…":"Add it to your routine…",sub:"Pick the time and category",go:()=>openEd(null,{a:q.t})});
  }
  cmdSel=Math.min(cmdSel,Math.max(0,cmdOpts.length-1));
  $("cmdH").textContent=q&&q.t?`“${q.t}” · ${fh(q.len)}${q.set?"":" (add a length like 45m)"}`:"Type a to-do. Add how long it takes at the end, like “Call the dentist 45m”.";
  $("cmdL").innerHTML=cmdOpts.map((o,i)=>`<button type="button" class="cmdk__o${i===cmdSel?" is-on":""}" role="option" aria-selected="${i===cmdSel}" data-co="${i}"><span>${esc(o.label)}</span><small>${esc(o.sub)}</small>${i===cmdSel?"<kbd>⏎</kbd>":""}</button>`).join("");
}
function openCmd(){if(sheetOpen())return;$("cmdI").value="";cmdSel=0;cmdDraw();$("cmdK").showModal();$("cmdI").focus()}
function cmdGo(i){const o=cmdOpts[i];if(!o)return;$("cmdK").close();o.go()}
$("cmdI").addEventListener("input",()=>{cmdSel=0;cmdDraw()});
$("cmdI").addEventListener("keydown",ev=>{
  if(ev.key==="ArrowDown"||ev.key==="ArrowUp"){ev.preventDefault();if(!cmdOpts.length)return;cmdSel=(cmdSel+(ev.key==="ArrowDown"?1:-1)+cmdOpts.length)%cmdOpts.length;cmdDraw()}
  else if(ev.key==="Enter"){ev.preventDefault();cmdGo(cmdSel)}});
$("cmdL").addEventListener("click",ev=>{const b=ev.target.closest("[data-co]");if(b)cmdGo(+b.dataset.co)});
$("cmdK").addEventListener("click",ev=>{if(ev.target===$("cmdK"))$("cmdK").close()});
document.addEventListener("keydown",ev=>{
  if((ev.metaKey||ev.ctrlKey)&&!ev.shiftKey&&!ev.altKey&&ev.key.toLowerCase()==="k"&&desk()){ev.preventDefault();if($("cmdK").open)$("cmdK").close();else openCmd();return}
  if(!desk()||sheetOpen()||ev.ctrlKey||ev.metaKey||ev.altKey||ev.repeat)return;
  if(ev.key==="Escape"&&picked){pickTodo(null);return}
  if(typing(ev.target))return;
  const k=ev.key.toLowerCase();
  if(k==="n"&&isT()){ev.preventDefault();$("tdI").focus()}
  else if(k==="b"){ev.preventDefault();newBlockMenu($("newB"))}
});

/* ---------- lights out ---------- */
// Pick bedtime on the time wheel. From a day it changes just that day (picking the routine's time puts it back);
// the switch, or the Routine view, changes the bedtime every day starts from.
async function setBed(){
  const t=isT(),d=D(),was=bedOf(st,d,t),back=document.querySelector("[data-bed]");
  const r=await ui.time({title:"Lights out",sub:t?(cur===today?"Today":dayName(cur)):"Every day",value:was%1440,back,
    toggle:t?{label:"Also change my routine",on:false}:null});
  if(r===undefined)return;
  const m=normBed(t?r.m:r),both=t&&r.on;
  const before=JSON.stringify(st);push();
  if(!t||both)st.bed=m;
  if(t){if(both||m===routineBed(st))delete d.bed;else d.bed=m}
  if(JSON.stringify(st)===before){hist.pop();saveHist();return}
  save();render();
  toast(!t?`Lights out at ${fmt(m)} every day`:both?`Lights out at ${fmt(m)}, here and in your routine`:`Lights out at ${fmt(m)} ${whenTxt()}`);
}

/* ---------- navigation and menu ---------- */
const go=k=>{cur=k;earlier=false;render()};
$("prev").onclick=()=>go(plusDays(cur,-1));
$("next").onclick=()=>go(plusDays(cur,1));
$("tdy").onclick=()=>go(today);
$("mT").onclick=()=>{mode="t";render()};
$("wdays").addEventListener("click",ev=>{const b=ev.target.closest("[data-w]");if(!b)return;rw=+b.dataset.w;render()});$("mD").onclick=()=>{mode="d";render()};
/* ---------- swipe between My day and Routine ---------- */
// The buttons read "My day | Routine", so swipe left (finger moves right to left) for Routine and right for My day.
// The axis is decided after the first 10px: anything more vertical than sideways is left to the page scroll
// (a 45° split, so a curved thumb swipe still counts).
// Touches that start near either screen edge are ignored, so Safari's swipe-back/forward still works, and so
// are touches in the text field being typed in or in open sheets. Moving past 10px already cancels press-and-hold on a block.
(()=>{const main=document.querySelector("main"),EDGE=24,LOCK=10,DIST=64;let g=null;
  // Moved with left, not transform: a transform would make the floating Add button (position:fixed, inside
  // main) follow main instead of the screen, so it jumped off the bottom while you swiped. No fade, for the same reason.
  const slide=(x,ms)=>{main.style.transition=ms?`left ${ms}ms ease-out`:"none";main.style.left=x?`${x}px`:"0px"};
  const reset=ms=>{slide(0,reduced()?0:ms);if(ms&&!reduced())setTimeout(()=>{if(!g)main.style.transition=""},ms)};
  document.addEventListener("touchstart",ev=>{g=null;
    if(ev.touches.length!==1||sheetOpen())return;const t=ev.touches[0],w=innerWidth;
    if(t.clientX<EDGE||t.clientX>w-EDGE||(typing(ev.target)&&ev.target===document.activeElement)||!ev.target.closest||!ev.target.closest(".wrap")||(ev.target.closest("#pK")&&narrowNow()))return;
    g={x:t.clientX,y:t.clientY,t:ev.timeStamp,dx:0,axis:null}},{passive:true});
  document.addEventListener("touchmove",ev=>{if(!g)return;
    if(sheetOpen()){g=null;reset(0);return}
    if(ev.touches.length!==1){g=null;reset(150);return}
    const t=ev.touches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
    if(!g.axis){if(Math.hypot(dx,dy)<LOCK)return;
      g.axis=Math.abs(dx)>Math.abs(dy)?"x":"y";if(g.axis==="y"){g=null;return}
      g.x+=Math.sign(dx)*LOCK}
    if(ev.cancelable)ev.preventDefault();
    g.dx=t.clientX-g.x;g.t1=ev.timeStamp;
    // Rubber-band when there's nothing that way (swiping right on My day, left on Routine).
    const ok=isT()?g.dx<0:g.dx>0,x=ok?g.dx*.6:g.dx*.15;
    if(!reduced())slide(x,0)},{passive:false});
  const end=ev=>{const s=g;g=null;if(!s||s.axis!=="x")return;suppressClick=performance.now()+350;
    const v=Math.abs(s.dx)/Math.max(1,(s.t1||ev.timeStamp)-s.t),ok=isT()?s.dx<0:s.dx>0;
    if(ev.type==="touchend"&&ok&&(Math.abs(s.dx)>DIST||(Math.abs(s.dx)>28&&v>.45))){
      mode=isT()?"d":"t";render();navigator.vibrate&&navigator.vibrate(6);
      if(reduced()){slide(0,0);return}
      slide(-Math.sign(s.dx)*40,0);main.offsetWidth;slide(0,180);setTimeout(()=>{if(!g)main.style.transition=""},200)
    }else reset(180)};
  document.addEventListener("touchend",end);document.addEventListener("touchcancel",end)})();
/* ---------- light / dark ---------- */
// Appearance in the ⋯ menu: Auto follows the system, Light or Dark is remembered on this device (not synced:
// each device has its own screen and system setting). index.html's head script does the applying.
const TH=window.plannerTheme;
const themePref=()=>{let p=null;try{p=localStorage.getItem(TH.key)}catch(e){}return p==="light"||p==="dark"?p:"auto"};
const paintTheme=()=>{const p=themePref();$("thS").querySelectorAll("[data-th]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.th===p)))};
$("thS").addEventListener("click",ev=>{
  const b=ev.target.closest("[data-th]");if(!b)return;const root=document.documentElement;
  try{if(b.dataset.th==="auto")localStorage.removeItem(TH.key);else localStorage.setItem(TH.key,b.dataset.th)}catch(e){}
  root.classList.add("is-theming");TH.apply();
  requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.remove("is-theming")));
});
document.addEventListener("planner-theme",paintTheme);paintTheme();
// Scene: a landscape behind the header (js/scene.js draws it).
const paintScene=()=>{const v=DP.scene.get();$("scS").querySelectorAll("[data-sc]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sc===v)))};
$("scS").addEventListener("click",ev=>{const b=ev.target.closest("[data-sc]");if(b)DP.scene.set(b.dataset.sc)});
document.addEventListener("planner-scene",paintScene);paintScene();
addEventListener("storage",ev=>{if(ev.key===TH.key)TH.apply()}); // another tab changed it
const closeMenu=()=>ui.closeSheet($("menu"));
// Signed in, the account avatar stands in for the ⋯ button: it opens this menu and focus returns to it.
const menuAt=()=>{const c=$("syncChip");return c&&c.offsetParent?c:$("menuB")};
$("menuB").onclick=()=>{const b=menuAt(),r=b.getBoundingClientRect();ui.openSheet($("menu"),{back:b,anchor:{x:r.right,y:r.bottom+6,right:true},focus:".menu__item:not(:disabled)"})};
ui.roving($("menu").querySelector(".mlist"),"button");
$("menu").addEventListener("click",ev=>{if(ev.target.closest("[data-close]"))closeMenu()});
$("undoM").onclick=()=>{closeMenu();undo()};
$("rst").onclick=async()=>{
  $("menu")._noReturn=true;closeMenu();
  const t=isT();
  const ok=await ui.confirm(t?{title:`Reset ${cur===today?"today":dayName(cur)}?`,body:"This clears its changes and check marks. You can undo it.",ok:"Reset day",danger:true,back:menuAt()}
    :{title:"Reset your routine?",body:"Your routine goes back to the starter routine. Days you've already changed keep their own changes. You can undo it.",ok:"Reset routine",danger:true,back:menuAt()});
  if(!ok)return;
  push();if(t)delete st.days[cur];else{st.base=seed().base;delete st.bed}
  save();render();toast(t?"Day reset":"Routine reset");
};

/* ---------- keyboard ---------- */
document.addEventListener("keydown",ev=>{
  if((ev.key==="Enter"||ev.key===" ")&&ev.target.classList.contains("body")&&ev.target.dataset.id){ev.preventDefault();openEd(ev.target.dataset.id)}
  if((ev.key==="Enter"||ev.key===" ")&&ev.target.classList.contains("body")&&ev.target.dataset.bed){ev.preventDefault();setBed()}
  if((ev.key==="Enter"||ev.key===" ")&&ev.target.dataset&&ev.target.dataset.evo){ev.preventDefault();ev.target.click()}
  if((ev.ctrlKey||ev.metaKey)&&!ev.shiftKey&&ev.key.toLowerCase()==="z"&&!sheetOpen()&&!typing(ev.target)){ev.preventDefault();undo()}
});

/* ---------- other tabs, clock, midnight ---------- */
// Another open tab saved: take its data instead of overwriting it later.
addEventListener("storage",ev=>{
  if(ev.key===LS&&ev.newValue){const s=load(ev.newValue);if(s){st=s;if(!sheetOpen()&&!typing(document.activeElement))render()}}
  else if(ev.key===LSH){try{const h=JSON.parse(ev.newValue);if(Array.isArray(h))hist=h}catch(e){}}
});
// Keep the clock moving, and roll over to the new day at midnight, even for an app left open overnight.
// Skipped while a sheet is open or you're typing, so nothing you're in the middle of gets rebuilt.
// A finger on the screen counts too: rebuilding the list mid-tap would lose the tap. Try again just after it lifts.
let downAt=0,tickLate=false;
addEventListener("pointerdown",()=>downAt=performance.now(),true);
["pointerup","pointercancel"].forEach(t=>addEventListener(t,()=>{downAt=0;if(tickLate){tickLate=false;setTimeout(tick,350)}},true));
function tick(){
  if(downAt&&performance.now()-downAt<3000){tickLate=true;return}
  if(sheetOpen()||typing(document.activeElement))return;
  const k=todayK();
  if(k!==today){const was=today;today=k;if(cur===was)go(k);else render();return}
  render();
}
// line the refresh up with the start of each minute, so the marker moves when the clock does
setTimeout(()=>{tick();setInterval(tick,60000)},60000-Date.now()%60000+50);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()});
addEventListener("pageshow",tick);addEventListener("focus",tick);
// Only a change in width changes the layout. iPhone Safari fires resize every time its toolbar grows or shrinks
// while you scroll, and rebuilding the list then could swallow the tap you were in the middle of.
let rz=0,rzW=innerWidth;addEventListener("resize",()=>{if(innerWidth===rzW)return;rzW=innerWidth;clearTimeout(rz);rz=setTimeout(()=>{if(!typing(document.activeElement))draw()},120)});

// When travel times arrive, redraw; if a sheet is open or you're typing, wait until you're done.
// When travel times arrive: update the editor if it's open, and redraw once nothing is open or being typed in.
const tripsLanded=()=>{if(ed&&ed.k==="commute")paintTrip();if(sheetOpen()||typing(document.activeElement)){setTimeout(tripsLanded,800);return}tick()};
CM.onChange(tripsLanded);

/* ---------- calendars ---------- */
$("calB").onclick=()=>CAL.sheet($("calB"));
CAL.init({state:()=>st,edit(fn,msg){push();fn(st);if(Array.isArray(st.cals)&&!st.cals.length)delete st.cals;save();render();toast(msg)}});
// New events landed: redraw, unless you're typing (then wait until you're done).
const calsLanded=()=>{if(typing(document.activeElement)){setTimeout(calsLanded,800);return}draw()};
CAL.onChange(calsLanded);

/* ---------- build my routine with AI ---------- */
AI.init({state:()=>st,edit(fn,msg){push();fn(st);save();render();toast(msg)},showRoutine(){mode="d";render();scrollTo({top:0,behavior:reduced()?"auto":"smooth"})}});
$("aiGo").onclick=()=>{$("aiCard").hidden=true;AI.open($("addB"))};
$("aiNo").onclick=()=>{AI.dismiss();$("aiCard").hidden=true};

/* ---------- hooks for the sync layer ---------- */
window.planner={store,state:()=>st,ui,closeMenu,
  replace(s){const v=load(typeof s==="string"?s:JSON.stringify(s));if(!v)return false;st=v;save();if(!sheetOpen())render();return true}};
render();
// Open on now: if the current block is below the fold, scroll so the schedule starts at the top of the screen
// (the "Earlier today" line, then Now). Centring the Now block used to stop part-way through the panel above it.
{const n=document.querySelector(".bl.is-now");if(n&&n.getBoundingClientRect().top>innerHeight){
  const t=document.querySelector("#list .fold")||n;scrollTo({top:t.getBoundingClientRect().top+scrollY-16})}}
})();
