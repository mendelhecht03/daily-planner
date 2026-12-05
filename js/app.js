/* The planner: state, rendering and event wiring. Builds on DP (core.js) and DP.ui (ui.js). */
(function(){
"use strict";
const {CATS,CATS_ON,col,colB,DAY0,DAY1,esc,fmt,short,fh,hhmm,todayK,plusDays,nowMin,dayName,relName,
  blank,seed,normBed,routineBed,bedOf,eff,migrate,load,repairDay,isEmptyDay,makeOps,own,store,ui}=window.DP;
const {icon}=ui,CM=window.DP.commute;
const $=id=>document.getElementById(id);
const LS=store.keys.state,LS1=store.keys.legacy,LSH=store.keys.undo,HMAX=20;

/* ---------- state ---------- */
let st=load(store.get(LS));
if(!st){let old=null;try{old=JSON.parse(store.get(LS1))}catch(e){}
  try{st=old&&Array.isArray(old.base)&&old.base.length?migrate(old):seed()}catch(e){st=seed()}}
let mode="t",cur=todayK(),today=cur,hist=[],earlier=false;
const save=()=>{for(const k in st.days)if(isEmptyDay(st.days[k]))delete st.days[k];try{store.set(LS,JSON.stringify(st))}catch(e){}};
save();
// Undo history is kept in storage too, so a reload or the phone closing the app doesn't make a reset permanent.
try{const h=JSON.parse(store.get(LSH));if(Array.isArray(h))hist=h.filter(x=>typeof x==="string").slice(-HMAX)}catch(e){}
const saveHist=()=>{try{store.set(LSH,JSON.stringify(hist))}catch(e){hist=hist.slice(-3);try{store.set(LSH,JSON.stringify(hist))}catch(e2){}}};
const push=()=>{hist.push(JSON.stringify(st));if(hist.length>HMAX)hist.shift();saveHist()};
const day=k=>{let d=st.days[k];if(!d||typeof d!=="object")d=st.days[k]=blank();return repairDay(d)};
const D=()=>day(cur);
const isT=()=>mode==="t";
const blocks=()=>eff(st.base,D(),isT());
const ops=t=>makeOps(st,D(),t==="t");
const whenTxt=()=>cur===today?"today":"this day";
const typing=t=>t&&t.matches&&t.matches("input,textarea");
const sheetOpen=()=>!!document.querySelector("dialog[open]");
const reduced=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- static icons ---------- */
$("menuB").innerHTML=icon("more");$("prev").innerHTML=icon("chevL");$("next").innerHTML=icon("chevR");
$("dX").innerHTML=icon("x");$("addB").innerHTML=icon("plus")+"<span>Add a block</span>";
$("fF").insertAdjacentHTML("beforeend",icon("clock"));$("fU").insertAdjacentHTML("beforeend",icon("clock"));$("fC").insertAdjacentHTML("beforeend",icon("chevD"));
$("undoM").innerHTML=icon("undo")+"<span>Undo last change</span>";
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
  const d=D(),bs=blocks(),t=isT(),isToday=t&&cur===today,nm=nowMin();
  // header
  $("mT").setAttribute("aria-pressed",t);$("mD").setAttribute("aria-pressed",!t);
  $("step").classList.toggle("is-off",!t);
  $("pP").hidden=$("pT").hidden=!t;
  document.querySelector(".grid").classList.toggle("is-solo",!t&&!CATS_ON);
  $("tdy").hidden=!t||cur===today;
  $("rel").textContent=t?relName(cur,today):"Routine";
  $("h").textContent=t?dayName(cur):"Your default day";
  $("rst").innerHTML=icon("reset")+`<span>${t?(cur===today?"Reset today":"Reset this day"):"Reset to starter routine"}</span>`;
  $("undoM").disabled=!hist.length;
  $("homeM").hidden=!CM.on;$("homeM").innerHTML=icon("home")+`<span>${st.home?`Home · ${esc(st.home.l)}`:"Set home address"}</span>`;
  $("addB").lastChild.textContent=t?"Add a block":"Add to routine";
  const nCh=bs.filter(b=>b.ed).length+Object.values(d.ov).filter(o=>o.hide).length;
  $("hint").textContent=st.seen&&t?(nCh?`${nCh} block${nCh>1?"s":""} changed from your routine.`:"")
    :t?(nCh?`${nCh} block${nCh>1?"s":""} changed from your routine. A dot on the ribbon marks each one.`:`Tap a block to change it for this day only. ${matchMedia("(pointer:fine)").matches?"Right-click":"Press and hold"} for more, like Skip or Delete.`)
    :"The routine every new day starts from. Changes apply to days you haven't changed.";

  // ribbon: always 6 AM to 10 PM at least, wider for earlier or later blocks, and today it always includes now
  const pri=d.pri.map((p,i)=>({...p,n:i+1})).filter(p=>p.t&&p.at!=="");
  const bed=bedOf(st,d,t);
  let lo=Math.min(DAY0,...bs.map(b=>Math.floor(b.s/60)*60)),hi=Math.max(DAY1,Math.ceil(bed/60)*60,...bs.map(b=>Math.ceil(b.e/60)*60));
  const dk=t?cur:today,trips={};if(CM.on)bs.forEach(b=>{if(b.k==="commute")trips[b.id]=CM.trip(b,st.home,dk)});
  if(isToday){lo=Math.min(lo,Math.floor(nm/60)*60);hi=Math.max(hi,Math.min(1440,Math.floor(nm/60)*60+60))}
  const span=hi-lo,pos=m=>(m-lo)/span*100;
  $("rib").innerHTML=bs.map(b=>{const dn=d.done[b.id];
    const c=b.skip?"is-skip":t&&dn?"is-done":t?"is-todo":"";
    return `<div class="rs ${c}${b.ed?" is-ed":""}" data-id="${b.id}" style="left:${pos(b.s)}%;width:${(b.e-b.s)/span*100}%;--rs:${colB(b)}" title="${esc(fmt(b.s)+" to "+fmt(b.e)+" · "+b.a)}"></div>`}).join("")+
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
  bs.forEach(b=>{
    if(reach!==null&&b.s-reach>=5)rows+=`<li class="gap${isToday&&b.s<=nm?" past":""}" style="--m:${b.s-reach}"><button type="button" class="row gap__b" data-s="${reach}" data-e="${b.s}" data-fk="gap-${reach}" aria-label="Open time, ${fmt(reach)} to ${fmt(b.s)}, ${fh(b.s-reach)}. Add a block">${tmHtml(reach).replace('class="tm"','class="tm" style="color:var(--c-ink-3)"')}<span class="gap__rail"></span><span class="gap__t"><b>${fh(b.s-reach)}</b> open</span><span class="gap__plus">${icon("plus")}</span></button></li>`;
    const over=bs.filter(x=>x!==b&&x.s<b.e&&x.e>b.s&&!x.skip&&!b.skip);
    const dn=!!d.done[b.id],isNow=b===nowB,missed=past(b)&&!dn&&!b.skip;
    const tags=(isNow?`<span class="tag tag--now">Now</span>`:"")+pri.filter(p=>p.at===b.id).map(p=>`<span class="tag tag--ink">#${p.n}</span>`).join("")+
      (b.skip?`<span class="tag">Skipped</span>`:b.added?`<span class="tag">Added</span>`:b.ed?`<span class="tag">Changed</span>`:"");
    const moved=b.was&&(b.was.s!==b.s||b.was.e!==b.e);
    const usual=b.was&&!b.skip&&(b.was.a!==b.a||moved)?`<div class="meta">${b.was.a!==b.a?`Usually ${esc(b.was.a)}${moved?`, ${fmt(b.was.s)} to ${fmt(b.was.e)}`:""}`:`Usually ${fmt(b.was.s)} to ${fmt(b.was.e)}`}</div>`:"";
    const cls=[b.skip?"is-skip":t&&dn?"is-done":t?"is-todo":"",past(b)?"past":"",isNow?"is-now":"",b.e-b.s<45?"is-short":""].join(" ");
    // --m (minutes) sets the row's height, so a block's size on screen matches its share of the day
    rows+=`<li class="row bl ${cls}" style="--rs:${colB(b)};--m:${b.e-b.s}">${tmHtml(b.s)}<div class="bar"></div>
      <div class="body" data-id="${b.id}" data-fk="b-${b.id}" tabindex="0" role="button" aria-haspopup="dialog">
        <div class="ttl">${esc(b.a)}</div>
        <div class="meta"><span><span class="vh">${fmt(b.s)} </span>until ${fmt(b.e)} · ${fh(b.e-b.s)}</span><span class="catn">· ${esc(b.c)}</span>${trips[b.id]?tripMeta(b,trips[b.id]):""}${tags}</div>
        ${over.length?`<div class="meta warn">Overlaps ${over.map(x=>esc(x.a)).join(", ")}</div>`:""}${usual}${missed?`<div class="meta">Not checked off</div>`:""}${b.n?`<div class="note">${esc(b.n)}</div>`:""}</div>
      <div class="ra">${t?(b.skip?`<button type="button" class="btn btn--sm" data-un="${b.id}" data-fk="un-${b.id}" aria-label="Unskip ${esc(b.a)}">Unskip</button>`
        :`<button type="button" class="check" data-ck="${b.id}" data-fk="ck-${b.id}" aria-pressed="${dn}" aria-label="Done: ${esc(b.a)}, ${fmt(b.s)}"><span class="check__box">${icon("check")}</span></button>`):""}</div></li>`;
    reach=reach===null?b.e:Math.max(reach,b.e);
  });
  // lights out: open time up to bedtime, then the bedtime row itself (tap it to change)
  if(reach!==null&&bed-reach>=5)rows+=`<li class="gap${isToday&&bed<=nm?" past":""}" style="--m:${Math.min(bed,1440)-reach}"><button type="button" class="row gap__b" data-s="${reach}" data-e="${Math.min(bed,1440)}" data-fk="gap-${reach}" aria-label="Open time, ${fmt(reach)} to ${fmt(bed)}, ${fh(bed-reach)}. Add a block">${tmHtml(reach).replace('class="tm"','class="tm" style="color:var(--c-ink-3)"')}<span class="gap__rail"></span><span class="gap__t"><b>${fh(bed-reach)}</b> open</span><span class="gap__plus">${icon("plus")}</span></button></li>`;
  const bedOv=t&&Number.isFinite(d.bed),late=bs.filter(b=>!b.skip&&b.e>bed);
  $("list").innerHTML=rows+`<li class="row end">${tmHtml(bed)}<div></div><div class="body" data-bed="1" data-fk="bed" tabindex="0" role="button" aria-haspopup="dialog" aria-label="Lights out at ${fmt(bed)}${bedOv?`, usually ${fmt(routineBed(st))}`:""}. Change">
    <div class="ttl">Lights out</div>
    <div class="meta">${bedOv?`<span>Usually ${fmt(routineBed(st))}</span><span class="tag">Changed</span>`:`<span>Sleep isn't counted as a task or in the hours.</span>`}</div>
    ${late.length?`<div class="meta warn">${late.length===1?`${esc(late[0].a)} runs`:`${late.length} blocks run`} past lights out</div>`:""}</div>
    <div class="ra end__i">${icon("moon")}</div></li>`;
  $("list").classList.toggle("is-folded",isToday&&!earlier);
  markClip();

  // progress panel
  const C=2*Math.PI*38;
  $("prog").innerHTML=`<svg viewBox="0 0 88 88" role="img" aria-label="${pct}% done"><circle cx="44" cy="44" r="38" fill="none" stroke="var(--c-line)" stroke-width="8"/>${f>0?`<circle cx="44" cy="44" r="38" fill="none" stroke="var(--c-accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C*f} ${C}" transform="rotate(-90 44 44)"/>`:""}</svg>
    <div><div class="prog__pct">${pct}%</div><div class="prog__sub">${fh(dm)} of ${fh(tm)} done</div><div class="meta">${doneB.length} of ${live.length} blocks${bs.length-live.length?` · ${bs.length-live.length} skipped`:""}</div></div>`;
  drawPri(d,bs);

  // hours by category (only when categories are on)
  if(CATS_ON){
    const sum=list=>{const o=own(list),m={};list.forEach(x=>{if(!x.skip)m[x.c]=(m[x.c]||0)+o[x.id]});return m};
    const cm=sum(bs),bm=sum(eff(st.base,d,false)),tot=Object.values(cm).reduce((a,b)=>a+b,0);
    const first=live.length?Math.min(...live.map(b=>b.s)):DAY0,last=live.length?Math.max(...live.map(b=>b.e)):DAY1;
    $("balH").textContent=t?"Where this day's hours go":"Where a default day goes";
    $("bal").innerHTML=CATS.map(([c])=>{const h=cm[c]||0,df=h-(bm[c]||0);return `<div class="cat"><i class="dot" style="background:${col(c)}"></i><b>${esc(c)}</b><span>${fh(h)} · ${tot?Math.round(h/tot*100):0}%</span><div class="tr"><i style="width:${tot?h/tot*100:0}%;background:${col(c)}"></i></div>${t&&df?`<div class="diff">${df>0?"+":"−"}${fh(Math.abs(df))} vs. your routine</div>`:""}</div>`}).join("")+`<div class="meta">${fh(tot)} planned between ${fmt(first)} and ${fmt(last)}.</div>`;
  }
}

// A block too short to show everything fades out at the bottom instead of growing past its share of the day.
// Tapping it opens the editor, which shows the rest.
function markClip(){document.querySelectorAll("#list .bl .body").forEach(n=>n.classList.toggle("is-clip",n.scrollHeight>n.clientHeight+1))}

// A commute's line under its title: how, from where, and the live travel time when it doesn't fit the block.
function tripMeta(b,g){
  const m=CM.modeOf(g.mode),len=b.e-b.s;
  const when=g.min>0?(g.min>len?`<span class="warn">takes ${fh(g.min)}, ${fh(g.min-len)} more</span>`:`<span>${fh(g.min)}</span>`)
    :g.min===null?"<span>working out the time…</span>":g.min===-1?`<span class="warn">no ${m.label.toLowerCase()} route</span>`:g.min===-3?`<span class="warn">${esc(g.from.err)}</span>`:"";
  return `<div class="meta cmt">${icon(m.icon)}<span>${esc(g.from.l)} to ${esc(b.l||"…")}</span>${when?"· "+when:""}</div>`;
}

/* ---------- Top 3 ---------- */
// Built once and then updated in place, so typing and Tab order survive every re-render.
function drawPri(d,bs){
  const box=$("pri");
  if(!box.children.length)box.innerHTML=[0,1,2].map(i=>`<div class="pri">
    <button type="button" class="check" data-p="${i}" data-fk="pk${i}" aria-pressed="false" aria-label="Priority ${i+1} done"><span class="check__box"><span class="check__n">${i+1}</span>${icon("check")}</span></button>
    <input class="input" type="text" id="p${i}" data-pt="${i}" data-fk="pt${i}" aria-label="Priority ${i+1}" autocomplete="off" enterkeyhint="done">
    <button type="button" class="pri__pin" data-pin="${i}" data-fk="pn${i}" aria-haspopup="dialog">${icon("pin")}<span></span></button></div>`).join("");
  const live=bs.filter(x=>!x.skip),a=document.activeElement;
  d.pri.slice(0,3).forEach((p,i)=>{
    const row=box.children[i],ck=row.querySelector(".check"),inp=row.querySelector("input"),pin=row.querySelector(".pri__pin");
    row.classList.toggle("is-done",!!p.d);ck.setAttribute("aria-pressed",!!p.d);
    if(inp!==a)inp.value=p.t;
    inp.placeholder=i?"Something else that matters":cur===today?"What matters most today?":"What matters most this day?";
    const b=live.find(x=>x.id===p.at);
    pin.classList.toggle("is-set",!!b);
    pin.lastChild.textContent=b?`${fmt(b.s)} · ${b.a}`:"Pin to a block";
    pin.setAttribute("aria-label",b?`${fmt(b.s)} · ${b.a}: when to do priority ${i+1}. Change`:`Pin to a block: priority ${i+1}`);
    pin.hidden=!b&&!p.t.trim();
  });
  const set=d.pri.filter(p=>p.t.trim());
  $("priN").textContent=set.length?`${set.filter(p=>p.d).length} of ${set.length}`:"";
  $("priH").textContent=cur===today?"Top 3 today":cur===plusDays(today,1)?"Top 3 tomorrow":"Top 3";
  const c=carryInfo();
  $("carry").disabled=!c.todo.length;
  $("carry").innerHTML=(c.left.length&&!c.todo.length?icon("check","i-sm")+"<span>Carried to the next day</span>":icon("arrowR","i-sm")+`<span>${cur===today?"Carry unfinished to tomorrow":"Carry unfinished to the next day"}</span>`);
  $("carry").hidden=!set.length;
}
function carryInfo(){
  const d=D(),nk=plusDays(cur,1),n=st.days[nk],norm=s=>s.trim().toLowerCase();
  const have=new Set((n&&Array.isArray(n.pri)?n.pri:[]).filter(q=>q&&q.t&&q.t.trim()).map(q=>norm(q.t)));
  const left=d.pri.filter(p=>p.t.trim()&&!p.d),todo=left.filter(p=>!have.has(norm(p.t)));
  return {nk,left,todo};
}

/* ---------- feedback ---------- */
const toast=(msg,canUndo=true)=>ui.toast(msg,{undo:canUndo&&hist.length?undo:null});
function undo(){if(!hist.length)return;st=load(hist.pop())||st;saveHist();save();render();ui.toast("Undone")}

/* ---------- block editor ---------- */
let ed=null;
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
  else if(gap){tv.s=gap.s;tv.e=gap.e}
  else{const bs=blocks();tv.s=bs.length?Math.min(Math.max(...bs.map(x=>x.e)),1410):DAY0;tv.e=Math.min(tv.s+30,1440)}
  const when=cur===today?"today":"on "+dayName(cur);
  $("dH").textContent=b?(t?"Change this block":"Change a routine block"):(t?"Add a block":"Add to your routine");
  $("dS").textContent=b?`${fmt(b.s)} to ${fmt(b.e)}${t?", "+when:""}`:t?`Just for ${when}, unless you switch on the option below`:"Every day you haven't changed";
  $("fA").value=b?b.a:"";$("fN").value=b?b.n||"":"";$("fA").removeAttribute("aria-invalid");
  ed.c=b?b.c:CATS[4][0];$("fC").firstChild.textContent=ed.c;
  // commute fields (only shown for a commute, and only once Google Maps is set up)
  ed.k=b&&b.k==="commute"?"commute":"";ed.l=b?b.l||"":"";ed.lp=b?b.lp||"":"";ed.f=b?b.f||"":"";ed.fl=b?b.fl||"":"";ed.flp=b?b.flp||"":"";
  ed.m=b&&CM.modeOf(b.m)?b.m:CM.lastMode();ed.fixedE=!!b;ed.autoName=!b;
  // the Block/Commute switch shows when adding, and on a block that is (or is named like) a commute
  $("fK").hidden=!CM.on||!!b&&!ed.k&&!/commute/i.test(b.a);paintKind();
  paintTimes();["fF","fU"].forEach(k=>$(k).removeAttribute("aria-invalid"));$("fErr").textContent="";
  $("fBothL").hidden=!t;$("fBoth").checked=false;$("fBothT").textContent=b?"Also change my routine":"Also add to my routine";
  const ovd=b&&t&&b.kind==="base"&&D().ov[b.id];
  const sb=(x,label,cls="")=>`<button type="button" class="btn btn--ghost ${cls}" data-x="${x}">${label}</button>`;
  $("dL").innerHTML=b?sb("del","Delete","btn--danger")+(t&&!b.added?sb("skip","Skip"):"")+(ovd?sb("revert","Back to routine"):""):"";
  $("dSave").textContent=b?"Save":"Add";
  ui.openSheet($("ov"),{focus:b||ed.k?null:"#fA"});
}
const closeEd=()=>ui.closeSheet($("ov"));
$("ov").addEventListener("sheetclosed",()=>{
  const id=ed&&ed.id;ed=null;
  if(id&&!$("ov")._back?.isConnected){const n=document.querySelector(`.body[data-id="${id}"]`);n&&n.focus({preventScroll:true})}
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
$("fC").addEventListener("click",async()=>{
  const v=await ui.pick({title:"Category",value:ed.c,options:CATS.map(([c])=>({value:c,label:c})),back:$("fC")});
  if(v!==undefined){ed.c=v;$("fC").firstChild.textContent=v}
});
// Delete straight away and offer Undo, rather than asking first. From a day it only leaves that day; in Routine it leaves the routine.
function delBlock(id){
  const b=blocks().find(x=>x.id===id);if(!b)return;
  const all=blocks(),nxt=all[all.indexOf(b)+1]||all[all.indexOf(b)-1];
  push();ops(mode).remove(id);tidyPins(D());st.seen=true;save();render();
  const f=nxt&&document.querySelector(`.body[data-id="${nxt.id}"]`);if(f&&!typing(document.activeElement)&&!sheetOpen())f.focus({preventScroll:true});
  toast(`Deleted “${b.a}”${isT()?` from ${whenTxt()}`:" from your routine"}`);
}
// Drop Top 3 pins whose block no longer exists on that day.
const tidyPins=d=>{const ids=new Set(eff(st.base,d,true).filter(b=>!b.skip).map(b=>b.id));d.pri.forEach(p=>{if(p.at&&!ids.has(p.at))p.at=""})};
function apply(x){
  const d=D(),id=ed.id;let msg;
  if(x==="del"){const i=id;closeEd();delBlock(i);return}
  if(x==="skip"||x==="revert"){
    push();const o=ops(mode);
    if(x==="skip"){o.update(id,{skip:true});msg="Skipped"}
    else{delete d.ov[id];const b=o.baseOf(id);if(b)o.carve(b.s,b.e,id);msg="Back to your routine"}
  }else{
    const s=tv.s;let e=tv.e;
    if(e===0&&s>0)e=1440; // "until 12:00 AM" means midnight at the end of the day
    const err=(m,f)=>{$("fErr").textContent=m;if(f){f.setAttribute("aria-invalid","true");f.focus()}};
    const name=$("fA").value.trim();
    if(!name){err("Give the block a name.",$("fA"));return}
    if(e<=s){err("The end time has to be after the start time.",$("fU"));return}
    const v={s,e,a:name,c:CATS_ON?ed.c:(ed.b?ed.b.c:CATS[4][0]),n:$("fN").value.trim()};
    const cm=CM.on&&ed.k==="commute";
    if(cm&&!ed.lp){err("Pick where you're going.",$("fP"));return}
    if(CM.on)Object.assign(v,cm?{k:"commute",l:ed.l,lp:ed.lp,f:ed.f,fl:ed.f==="place"?ed.fl:"",flp:ed.f==="place"?ed.flp:"",m:ed.m}:{k:"",l:"",lp:"",f:"",fl:"",flp:"",m:""});
    push();
    if(x==="base"){const o=ops("d");o.carve(s,e,id);if(id)o.update(id,v);else o.add(v);msg=id?"Routine updated":"Added to your routine"}
    else if(x==="today"){const o=ops("t");o.carve(s,e,id);if(id)o.update(id,v);else o.add(v);msg=id?`Saved for ${whenTxt()}`:"Added"}
    else if(x==="both"){
      const ob=ops("d"),ot=ops("t"),isBase=!!(id&&ob.baseOf(id));
      ob.carve(s,e,isBase?id:null);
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
$("homeM").onclick=()=>{$("menu")._noReturn=true;closeMenu();setHome($("menuB"))};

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
  else if(gp)openEd(null,{s:+gp.dataset.s,e:+gp.dataset.e});
  else if(bd)openEd(bd.dataset.id);
  else if(ev.target.closest("[data-bed]"))setBed();
});
$("rib").addEventListener("click",ev=>{if(performance.now()<suppressClick)return;const r=ev.target.closest(".rs");if(!r)return;
  let el=document.querySelector(`.body[data-id="${r.dataset.id}"]`);
  if(el&&el.closest(".past")&&!earlier){earlier=true;render();el=document.querySelector(`.body[data-id="${r.dataset.id}"]`)}
  if(!el)return;el.scrollIntoView({block:"center",behavior:reduced()?"auto":"smooth"});el.focus({preventScroll:true})});
$("addB").onclick=()=>openEd(null);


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

/* ---------- Top 3 events ---------- */
// Text is saved as you type, so nothing is lost if you switch apps before leaving the field.
// Leaving the field does NOT re-render: a re-render between pointerdown and click would swallow the tap.
let priPushed=-1;
$("pri").addEventListener("focusin",ev=>{if(ev.target.dataset.pt!=null)priPushed=-1});
$("pri").addEventListener("input",ev=>{const t=ev.target;if(t.dataset.pt==null)return;const i=+t.dataset.pt;
  if(priPushed!==i){push();priPushed=i}
  D().pri[i].t=t.value;save();drawPri(D(),blocks())});
$("pri").addEventListener("keydown",ev=>{if(ev.key==="Enter"&&ev.target.dataset.pt!=null)ev.target.blur()});
$("pri").addEventListener("click",async ev=>{
  const pn=ev.target.closest("[data-pin]");
  if(pn){const i=+pn.dataset.pin,p=D().pri[i],live=blocks().filter(x=>!x.skip);
    pn.setAttribute("aria-expanded","true");
    const v=await ui.pick({title:`When to do “${p.t.trim()||"priority "+(i+1)}”`,value:live.some(x=>x.id===p.at)?p.at:"",back:pn,
      options:[{value:"",label:"No time set"},...live.map(x=>({value:x.id,label:x.a,sub:`${fmt(x.s)} to ${fmt(x.e)}`}))]});
    pn.setAttribute("aria-expanded","false");
    if(v===undefined||v===p.at)return;
    push();D().pri[i].at=v;save();render();return}
  const b=ev.target.closest("[data-p]");if(!b)return;push();const p=D().pri[b.dataset.p];p.d=!p.d;save();render()});
$("carry").onclick=()=>{
  const c=carryInfo();if(!c.todo.length)return;
  push();const n=day(c.nk),moved=[],full=[];
  c.todo.forEach(p=>{const slot=n.pri.find(q=>!q.t.trim());if(slot){slot.t=p.t;slot.d=false;slot.at="";moved.push(p.t)}else full.push(p.t)});
  if(!moved.length){hist.pop();saveHist();toast("The next day's Top 3 is already full.",false);return}
  save();render();
  toast(`Moved ${moved.length} to ${cur===today?"tomorrow":"the next day"}${full.length?`. ${full.length} didn't fit`:""}`);
};

/* ---------- navigation and menu ---------- */
const go=k=>{cur=k;earlier=false;render()};
$("prev").onclick=()=>go(plusDays(cur,-1));
$("next").onclick=()=>go(plusDays(cur,1));
$("tdy").onclick=()=>go(today);
$("mT").onclick=()=>{mode="t";render()};$("mD").onclick=()=>{mode="d";render()};
/* ---------- swipe between My day and Routine ---------- */
// The buttons read "My day | Routine", so swipe left (finger moves right to left) for Routine and right for My day.
// The axis is decided after the first 10px: anything mostly vertical is left to the page scroll untouched.
// Touches that start near either screen edge are ignored, so Safari's swipe-back/forward still works, and so
// are touches in the text field being typed in or in open sheets. Moving past 10px already cancels press-and-hold on a block.
(()=>{const main=document.querySelector("main"),EDGE=24,LOCK=10,DIST=64;let g=null;
  const slide=(x,o,ms)=>{main.style.transition=ms?`transform ${ms}ms ease-out,opacity ${ms}ms ease-out`:"none";main.style.transform=x?`translateX(${x}px)`:"";main.style.opacity=o==null||o===1?"":o};
  const reset=ms=>{slide(0,1,reduced()?0:ms);if(ms&&!reduced())setTimeout(()=>{if(!g)main.style.transition=""},ms)};
  document.addEventListener("touchstart",ev=>{g=null;
    if(ev.touches.length!==1||sheetOpen())return;const t=ev.touches[0],w=innerWidth;
    if(t.clientX<EDGE||t.clientX>w-EDGE||(typing(ev.target)&&ev.target===document.activeElement)||!ev.target.closest||!ev.target.closest(".wrap"))return;
    g={x:t.clientX,y:t.clientY,t:ev.timeStamp,dx:0,axis:null}},{passive:true});
  document.addEventListener("touchmove",ev=>{if(!g)return;
    if(sheetOpen()){g=null;reset(0);return}
    if(ev.touches.length!==1){g=null;reset(150);return}
    const t=ev.touches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
    if(!g.axis){if(Math.hypot(dx,dy)<LOCK)return;
      g.axis=Math.abs(dx)>Math.abs(dy)*1.2?"x":"y";if(g.axis==="y"){g=null;return}
      g.x+=Math.sign(dx)*LOCK}
    if(ev.cancelable)ev.preventDefault();
    g.dx=t.clientX-g.x;g.t1=ev.timeStamp;
    // Rubber-band when there's nothing that way (swiping right on My day, left on Routine).
    const ok=isT()?g.dx<0:g.dx>0,x=ok?g.dx*.6:g.dx*.15;
    if(!reduced())slide(x,ok?1-Math.min(.35,Math.abs(g.dx)/600):1,0)},{passive:false});
  const end=ev=>{const s=g;g=null;if(!s||s.axis!=="x")return;suppressClick=performance.now()+350;
    const v=Math.abs(s.dx)/Math.max(1,(s.t1||ev.timeStamp)-s.t),ok=isT()?s.dx<0:s.dx>0;
    if(ev.type==="touchend"&&ok&&(Math.abs(s.dx)>DIST||(Math.abs(s.dx)>28&&v>.45))){
      mode=isT()?"d":"t";render();navigator.vibrate&&navigator.vibrate(6);
      if(reduced()){slide(0,1,0);return}
      slide(-Math.sign(s.dx)*40,0,0);main.offsetWidth;slide(0,1,180);setTimeout(()=>{if(!g)main.style.transition=""},200)
    }else reset(180)};
  document.addEventListener("touchend",end);document.addEventListener("touchcancel",end)})();
/* ---------- light / dark ---------- */
// The header button flips between light and dark and remembers it on this device (not synced: each
// device has its own screen and system setting). Picking the same as the system forgets the choice,
// so the planner follows the system again. index.html's head script does the applying.
const TH=window.plannerTheme;
const themeNow=()=>document.documentElement.getAttribute("data-theme")==="dark"?"dark":"light";
const paintThemeB=()=>{const d=themeNow()==="dark";$("themeB").innerHTML=icon(d?"sun":"moon");$("themeB").setAttribute("aria-label",d?"Switch to light mode":"Switch to dark mode");$("themeB").title=d?"Light mode":"Dark mode"};
$("themeB").onclick=()=>{
  const next=themeNow()==="dark"?"light":"dark",root=document.documentElement;
  try{if(next===TH.system())localStorage.removeItem(TH.key);else localStorage.setItem(TH.key,next)}catch(e){}
  root.classList.add("is-theming");TH.apply();
  requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.remove("is-theming")));
};
document.addEventListener("planner-theme",paintThemeB);paintThemeB();
addEventListener("storage",ev=>{if(ev.key===TH.key)TH.apply()}); // another tab changed it
const closeMenu=()=>ui.closeSheet($("menu"));
$("menuB").onclick=()=>{const r=$("menuB").getBoundingClientRect();ui.openSheet($("menu"),{anchor:{x:r.right,y:r.bottom+6,right:true},focus:".menu__item:not(:disabled)"})};
ui.roving($("menu").querySelector(".mlist"),"button");
$("menu").addEventListener("click",ev=>{if(ev.target.closest("[data-close]"))closeMenu()});
$("undoM").onclick=()=>{closeMenu();undo()};
$("rst").onclick=async()=>{
  $("menu")._noReturn=true;closeMenu();
  const t=isT();
  const ok=await ui.confirm(t?{title:`Reset ${cur===today?"today":dayName(cur)}?`,body:"This clears its changes, check marks and Top 3. You can undo it.",ok:"Reset day",danger:true,back:$("menuB")}
    :{title:"Reset your routine?",body:"Your routine goes back to the starter routine. Days you've already changed keep their own changes. You can undo it.",ok:"Reset routine",danger:true,back:$("menuB")});
  if(!ok)return;
  push();if(t)delete st.days[cur];else{st.base=seed().base;delete st.bed}
  save();render();toast(t?"Day reset":"Routine reset");
};

/* ---------- keyboard ---------- */
document.addEventListener("keydown",ev=>{
  if((ev.key==="Enter"||ev.key===" ")&&ev.target.classList.contains("body")&&ev.target.dataset.id){ev.preventDefault();openEd(ev.target.dataset.id)}
  if((ev.key==="Enter"||ev.key===" ")&&ev.target.classList.contains("body")&&ev.target.dataset.bed){ev.preventDefault();setBed()}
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

/* ---------- hooks for the sync layer ---------- */
window.planner={store,state:()=>st,ui,closeMenu,
  replace(s){const v=load(typeof s==="string"?s:JSON.stringify(s));if(!v)return false;st=v;save();if(!sheetOpen())render();return true}};
render();
// Open on now: if the current block is below the fold, bring it into view.
{const n=document.querySelector(".bl.is-now");if(n&&n.getBoundingClientRect().top>innerHeight)n.scrollIntoView({block:"center"})}
})();
