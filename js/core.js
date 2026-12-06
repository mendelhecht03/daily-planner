/* Core: data model, formatting and storage. No DOM here except the storage wrapper.
   Everything is exposed on window.DP so the other scripts (and the sync layer) can reach it. */
(function(){
"use strict";
const DP=window.DP=window.DP||{};

/* ---------- categories and the starter routine ---------- */
// Built-in categories: [name, colour token]. Your own categories (st.cats, a list of {n: name, col: "#hex"}) are
// added after these by setCats(), so CATS always holds the full list. DEF is the category a new block starts in.
// Each also has an emoji and a bar pattern (solid, dash, dot, diag, rungs, gap), so the day reads at a glance.
const CATS0=[["Work","--c-cat-work","💼","solid"],["Study","--c-cat-study","📚","rungs"],["Deep Work","--c-cat-deep","🧠","dash"],["Meetings & Admin","--c-cat-meet","💬","solid"],
  ["Health & Routine","--c-cat-health","🌿","dot"],["Personal & Rest","--c-cat-pers","🛋️","diag"],["Buffer / Open","--c-cat-buf","☕","gap"]];
const CATS=CATS0.slice(),DEF="Buffer / Open";
// Your own category's emoji: the one you picked, else a guess from its name, else a sparkle.
const EMO_GUESS=[[/gym|work ?out|exercise|fitness|run|sport|train/i,"💪"],[/read|book/i,"📖"],[/study|school|class|learn|homework|exam/i,"📚"],
  [/family|kids|home|house/i,"🏡"],[/friend|social|party/i,"🎉"],[/side|project|build|startup|code|dev/i,"🚀"],[/music|guitar|piano|sing/i,"🎵"],
  [/art|draw|paint|design|creative|writ/i,"🎨"],[/cook|meal|food|eat|lunch|dinner|breakfast/i,"🍳"],[/pray|church|shul|faith|medit|mindful/i,"🕯️"],
  [/sleep|nap|rest/i,"😴"],[/travel|commute|drive/i,"🚗"],[/shop|errand/i,"🛒"],[/money|finance|budget|bill/i,"💰"],[/clean|chore|laundry/i,"🧺"],
  [/health|doctor|therapy/i,"🩺"],[/game|play|fun/i,"🎮"],[/pet|dog|cat|walk/i,"🐾"],[/work|job|office/i,"💼"],[/meet|call/i,"💬"]];
const guessEmo=n=>(EMO_GUESS.find(([r])=>r.test(n))||[0,"✨"])[1];
// x (st.catx) changes the built-in ones: {col: {name: "#hex"}, hide: [names]}. A hidden category stays in CATS, so
// blocks already in it keep their colour; HIDE just keeps it out of the lists you pick from.
const HIDE=new Set();
const setCats=(list,x)=>{CATS.length=0;CATS0.forEach(([n,v,e,p])=>CATS.push([n,(x&&x.col&&x.col[n])||v,e,p]));
  (list||[]).forEach(c=>{if(c&&c.n&&!CATS.some(y=>y[0]===c.n))CATS.push([c.n,c.col,c.em||guessEmo(c.n),"solid"])});
  HIDE.clear();((x&&x.hide)||[]).forEach(n=>{if(n!==DEF)HIDE.add(n)})};
// Colours handed out to new categories, in turn, skipping ones already in use.
const CAT_COLS=["#c2255c","#2f9e44","#1c7ed6","#f08c00","#0c8599","#862e9c","#e03131","#66a80f","#5c7cfa","#a0522d"];
const nextCatCol=list=>CAT_COLS.find(c=>!(list||[]).some(x=>x.col===c))||CAT_COLS[(list||[]).length%CAT_COLS.length];
const CATS_ON=true;
const col=c=>{if(!CATS_ON)return "var(--c-block)";const v=(CATS.find(x=>x[0]===c)||CATS.find(x=>x[0]===DEF))[1];return v.startsWith("--")?`var(${v})`:v};
// A category's emoji and bar pattern. A removed category (blocks can still be in one) gets a guess and a solid bar.
const catOf=c=>CATS.find(x=>x[0]===c);
const emo=c=>{const x=catOf(c);return x?x[2]:guessEmo(c||"")};
const pat=c=>{const x=catOf(c);return x?x[3]:"solid"};
// A block's colour: commutes always have their own, whatever the categories say.
const colB=b=>b.k==="commute"?"var(--c-commute)":col(b.c);
const R=[["Morning Routine & Hydration",2,"No screens for first 20 mins"],["Exercise / Workout",2],["Shower & Breakfast",2],["Commute / Morning Prep",4],["Email & Daily Planning",1,"Review top 3 priorities"],["Deep Work Block 1",0,"Focus on #1 priority"],["Deep Work Block 1",0],["Deep Work Block 1",0],["Deep Work Block 1",0],["Short Break / Stretch",4],["Team Standup & Syncs",1],["Team Standup & Syncs",1],["Lunch & Walk",2,"Step away from desk"],["Lunch & Walk",2],["Meetings & Collaboration",1],["Meetings & Collaboration",1],["Deep Work Block 2",0],["Deep Work Block 2",0],["Deep Work Block 2",0],["Buffer & Admin Catch-up",4],["Admin, Inbox Zero & Wrap-up",1],["Admin, Inbox Zero & Wrap-up",1],["Shutdown & Tomorrow Prep",1],["Evening Walk / Decompress",2],["Dinner",2],["Dinner",2],["Personal & Family Time",3],["Personal & Family Time",3],["Personal & Family Time",3],["Reading / Leisure",3],["Wind-Down Routine",2],["Screen-Free / Prep for Sleep",3]];
// The starter routine's categories, by the index each row above uses.
const R_CATS=["Deep Work","Meetings & Admin","Health & Routine","Personal & Rest",DEF];
const DAY0=360,DAY1=1320; // 6 AM and 10 PM: the ribbon always shows at least this span
// Fields a day can change on a routine block. k is the block's type ("commute", or empty for a normal block).
// A commute has a destination (l, lp: its name and Google place id), a start (f: "" for Home, "here" for
// wherever you are, "place" for fl/flp) and a mode (m: walk, bike, drive, transit). An empty field and a
// missing one count as the same.
// tk: a block you tick off like a task (to-dos placed in the day are always tasks; see js/app.js)
const CF=["k","l","lp","f","fl","flp","m","tk"];
const F=["s","e","a","c","n",...CF];
const same=(x,y)=>x===y||((x==null||x==="")&&(y==null||y===""));

/* ---------- formatting ---------- */
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const fmt=m=>{let h=Math.floor(m/60)%24,mm=m%60,ap=h<12?"AM":"PM";h=h%12||12;return `${h}:${String(mm).padStart(2,"0")} ${ap}`};
const short=m=>{let h=Math.floor(m/60)%24,ap=h<12?"a":"p";h=h%12||12;return h+ap};
const fh=m=>m%60===0?`${m/60} h`:m<60?`${m} min`:`${Math.floor(m/60)} h ${m%60} min`;
const hhmm=m=>`${String(Math.floor(m/60)%24).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
const toMin=v=>{const[h,m]=String(v||"").split(":").map(Number);return Number.isFinite(h)&&Number.isFinite(m)?h*60+m:NaN};

/* ---------- dates ---------- */
const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const parse=k=>{const[y,m,d]=k.split("-").map(Number);return new Date(y,m-1,d)};
const todayK=()=>key(new Date());
const plusDays=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const nowMin=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()};
const dayName=k=>{const dd=parse(k),o={weekday:"long",month:"short",day:"numeric"};if(dd.getFullYear()!==new Date().getFullYear())o.year="numeric";return dd.toLocaleDateString("en-US",o)};
const relName=(k,today)=>{const n=Math.round((parse(k)-parse(today))/864e5);
  return n===0?"Today":n===-1?"Yesterday":n===1?"Tomorrow":n<0?`${-n} days ago`:`In ${n} days`};

/* ---------- model ---------- */
const blankPri=()=>({t:"",d:false,at:""});
const blank=()=>({ov:{},add:[],done:{},pri:[blankPri(),blankPri(),blankPri()]});
// Merge runs of identical half-hour rows (the old fixed grid) into blocks with real start and end times.
function mergeSlots(rows){
  const out=[];
  rows.forEach((r,i)=>{const p=out[out.length-1],s=DAY0+30*i;
    if(p&&p.a===r.a&&p.c===r.c&&p.e===s){p.e=s+30;if(!p.n&&r.n)p.n=r.n}
    else out.push({s,e:s+30,a:r.a,c:r.c,n:r.n||""})});
  return out;
}
const seed=()=>({v:2,nid:1,base:mergeSlots(R.map(r=>({a:r[0],c:R_CATS[r[1]],n:r[2]||""}))).map((b,i)=>({id:"r"+i,...b})),days:{}});
/* ---------- which days a routine block happens on ---------- */
// dw: the weekdays it happens on (0 Sunday to 6 Saturday). Missing means every day.
// wk: every other week. It holds the first day of a week the block happens in (YYYY-MM-DD); the week after is off,
// the one after that on again, and so on. Weeks are counted in 7-day steps from that date, so it doesn't matter
// which day a week starts on where you live, or on another device.
const ALLW=[0,1,2,3,4,5,6];
const dayNo=k=>Math.round(Date.UTC(...k.split("-").map((x,i)=>i===1?x-1:+x))/864e5);
const weekOn=(b,k)=>!b.wk||((Math.floor((dayNo(k)-dayNo(b.wk))/7)%2)+2)%2===0;
const daysOf=b=>Array.isArray(b.dw)&&b.dw.length?b.dw:ALLW;
// On a date: the weekday has to match, and for every other week, so does the week.
const onDate=k=>{const w=parse(k).getDay();return b=>daysOf(b).includes(w)&&weekOn(b,k)};
// On a weekday in general (the Routine view): every other week blocks count, whichever week it is.
const onWeekday=w=>b=>daysOf(b).includes(w);
// Could two routine blocks ever land on the same day? Only then does one make room for the other.
const shareDay=(x,y)=>{if(!daysOf(x).some(w=>daysOf(y).includes(w)))return false;
  if(x.wk&&y.wk&&Math.abs(Math.floor((dayNo(x.wk)-dayNo(y.wk))/7))%2===1)return false;return true};
// Where you live decides which day a week starts on and which days are the weekend. Browsers that can't say
// fall back to Sunday first for US English and Monday first elsewhere, with a Saturday and Sunday weekend.
const weekInfo=(()=>{let wi=null;
  try{const l=new Intl.Locale(navigator.language||"en-US");wi=typeof l.getWeekInfo==="function"?l.getWeekInfo():l.weekInfo}catch(e){}
  const first=wi&&Number.isInteger(wi.firstDay)?wi.firstDay%7:/^en-US$/i.test(navigator.language||"en-US")?0:1;
  const weekend=wi&&Array.isArray(wi.weekend)&&wi.weekend.length?wi.weekend.map(x=>x%7):[6,0];
  return {first,weekend,order:ALLW.map(i=>(first+i)%7)}})();
const wdName=(w,style="short")=>new Date(2026,0,4+w).toLocaleDateString("en-US",{weekday:style}); // Jan 4, 2026 was a Sunday
// "Every day", "Mon – Fri", "Tue, Thu", in the order your week runs, and "every other week" when it is.
function daysLabel(b){
  const set=daysOf(b),ord=weekInfo.order,on=ord.map(w=>set.includes(w));let txt;
  if(set.length===7)txt="Every day";
  else{const runs=[];ord.forEach((w,i)=>{if(!on[i])return;const r=runs[runs.length-1];if(r&&r.end===i-1)r.end=i;else runs.push({start:i,end:i})});
    // the week wraps around: Sat and Sun in a week that starts on Sunday read as "Sat, Sun"
    if(runs.length>1&&on[0]&&on[6]){const a=runs.shift(),z=runs[runs.length-1];z.end=a.end+7}
    const at=i=>ord[i%7];
    txt=runs.map(r=>r.end-r.start>=2?`${wdName(at(r.start))} – ${wdName(at(r.end))}`:r.end>r.start?`${wdName(at(r.start))}, ${wdName(at(r.end))}`:wdName(at(r.start))).join(", ")}
  return b.wk?(set.length===7?"Every other week":`${txt}, every other week`):txt;
}
// The first day of the week holding date k, by where you live.
const weekStart=k=>{const w=parse(k).getDay();return plusDays(k,-((w-weekInfo.first+7)%7))};
// Tidy a block's days: every day is stored as nothing at all.
const setDays=(b,dw,wk)=>{const d=[...new Set((dw||[]).filter(w=>ALLW.includes(w)))].sort();
  if(d.length&&d.length<7)b.dw=d;else delete b.dw;if(wk)b.wk=wk;else delete b.wk;return b};

// The blocks a day actually shows: the routine with the day's changes laid over it, plus blocks added just for that day.
// on, if given, picks the routine blocks that happen that day (onDate or onWeekday).
function eff(base,d,withDay,on){
  const out=[];
  if(on)base=base.filter(on);
  base.forEach(b=>{const o=withDay&&d.ov[b.id];
    if(!o){out.push({...b,kind:"base"});return}
    if(o.hide)return;
    const x={...b,...o,kind:"base",was:b};x.ed=F.some(f=>f in o&&!same(o[f],b[f]));out.push(x)});
  if(withDay)(d.add||[]).forEach(b=>{const w=b.of&&base.find(x=>x.id===b.of);out.push({...b,kind:"add",ed:true,added:!w,was:w||undefined})});
  return out.filter(b=>b.e>b.s).sort((x,y)=>x.s-y.s||x.e-y.e);
}
// Old saves stored the day as 32 half-hour rows. Turn them into blocks, keeping each day's edits, ticks and Top 3 times.
function migrate(old){
  const n={v:2,nid:1,base:[],days:{}};
  n.base=mergeSlots(old.base).map((b,i)=>({id:"m"+i,...b}));
  Object.entries(old.days||{}).forEach(([k,od])=>{
    const d=blank();d.pri=Array.isArray(od.pri)?od.pri.map(p=>({...p})):d.pri;
    const ov=od.ov||{};
    const eS=old.base.map((b,i)=>ov[i]?{...b,...ov[i],ed:true}:{...b});
    n.base.forEach(B=>{
      const i0=(B.s-DAY0)/30,i1=(B.e-DAY0)/30;
      let any=false;for(let i=i0;i<i1;i++)if(ov[i])any=true;
      if(!any)return;
      const runs=[];
      for(let i=i0;i<i1;i++){const x=eS[i],p=runs[runs.length-1];
        if(p&&p.a===x.a&&p.c===x.c&&!!p.skip===!!x.skip)p.e+=30;else runs.push({s:DAY0+30*i,e:DAY0+30*i+30,a:x.a,c:x.c,n:x.n||"",skip:!!x.skip})}
      if(runs.length===1){const r=runs[0],o={};["a","c","n"].forEach(f=>{if(r[f]!==B[f])o[f]=r[f]});if(r.skip)o.skip=true;if(Object.keys(o).length)d.ov[B.id]=o}
      else{d.ov[B.id]={hide:true};runs.forEach(r=>{const b={id:"b"+(n.nid++),s:r.s,e:r.e,a:r.a,c:r.c,n:r.n,of:B.id};if(r.skip)b.skip=true;d.add.push(b)})}
    });
    const nb=eff(n.base,d,true),at=s=>nb.filter(b=>b.s<=DAY0+30*s&&b.e>DAY0+30*s);
    // old ticks were stored on the first half-hour of each merged block; tick every new block inside it
    const oldBlocks=[];eS.forEach((x,i)=>{const p=oldBlocks[oldBlocks.length-1];if(p&&p.a===x.a&&p.c===x.c&&!!p.skip===!!x.skip&&!!p.ed===!!x.ed)p.e=i+1;else oldBlocks.push({...x,s:i,e:i+1})});
    oldBlocks.forEach(o=>{if(od.done&&od.done[o.s])nb.forEach(b=>{if(b.s>=DAY0+30*o.s&&b.s<DAY0+30*o.e)d.done[b.id]=true})});
    d.pri.forEach(p=>{if(p.at!==""&&p.at!=null){const b=at(+p.at)[0];p.at=b?b.id:""}});
    n.days[k]=d;
  });
  return n;
}
// Load a save, repairing anything partial or hand-edited so the page never renders blank.
function load(raw){
  let s=null;try{s=JSON.parse(raw)}catch(e){}
  if(!s||typeof s!=="object"||!Array.isArray(s.base))return null;
  s.base=s.base.filter(b=>b&&typeof b==="object"&&b.id&&Number.isFinite(b.s)&&Number.isFinite(b.e)).map(b=>setDays({...b,a:String(b.a??""),c:String(b.c??DEF),n:String(b.n??"")},
    Array.isArray(b.dw)?b.dw.filter(Number.isInteger):null,typeof b.wk==="string"&&/^\d{4}-\d\d-\d\d$/.test(b.wk)?b.wk:""));
  if(!s.days||typeof s.days!=="object"||Array.isArray(s.days))s.days={};
  if(s.home&&!(typeof s.home==="object"&&s.home.lp))delete s.home;
  // trip defaults: where trips leave from (f: "" Home, "here", "place" with fl/flp) and come back to (b: "" Home or
  // "place" with bl/blp), the last travel mode (m) and how long the last stay was (stay, minutes)
  if("trip" in s){const t=s.trip;if(!t||typeof t!=="object"||Array.isArray(t))delete s.trip;
    else{if(!/^(|here|place)$/.test(t.f||"")||(t.f==="place"&&!t.flp))t.f="";if(!/^(|place)$/.test(t.b||"")||(t.b==="place"&&!t.blp))t.b="";
      if(!Number.isFinite(t.stay)||t.stay<15||t.stay>720)delete t.stay}}
  let max=0;const seen=id=>{const m=/^b(\d+)/.exec(id||"");if(m)max=Math.max(max,+m[1])};
  s.base.forEach(b=>seen(b.id));Object.values(s.days).forEach(d=>d&&Array.isArray(d.add)&&d.add.forEach(b=>seen(b&&b.id)));
  if(!Number.isFinite(s.nid)||s.nid<=max)s.nid=max+1;
  if("bed" in s&&!Number.isFinite(s.bed))delete s.bed;
  // calendar subscriptions: {id, kind: "ics" | "file" | "google", n: name, col: colour, u: link, g: Google calendar id, off}
  if("cals" in s){s.cals=Array.isArray(s.cals)?s.cals.filter(c=>c&&typeof c==="object"&&c.id&&/^(ics|file|google)$/.test(c.kind)).map(c=>({...c,n:String(c.n??"Calendar"),col:/^#[0-9a-f]{3,8}$/i.test(c.col)?c.col:"#5d6068"})):[];if(!s.cals.length)delete s.cals}
  // your own categories: {n: name, col: "#hex"}
  if("cats" in s){const seen=new Set(CATS0.map(c=>c[0]));s.cats=Array.isArray(s.cats)?s.cats.filter(c=>c&&typeof c==="object"&&typeof c.n==="string"&&c.n.trim()).map(c=>{const o={n:c.n.trim().slice(0,40),col:/^#[0-9a-f]{3,8}$/i.test(c.col)?c.col:"#8d939b"};if(typeof c.em==="string"&&c.em.trim()&&[...c.em.trim()].length<=8)o.em=c.em.trim();return o}).filter(c=>!seen.has(c.n)&&seen.add(c.n)):[];if(!s.cats.length)delete s.cats}
  // changes to the built-in categories: colours and which are hidden
  if("catx" in s){const x=s.catx,names=new Set(CATS0.map(c=>c[0])),o={};
    if(x&&typeof x==="object"){const col={};Object.entries(x.col||{}).forEach(([n,c])=>{if(names.has(n)&&/^#[0-9a-f]{3,8}$/i.test(c))col[n]=c});
      if(Object.keys(col).length)o.col=col;const hide=Array.isArray(x.hide)?x.hide.filter(n=>names.has(n)&&n!==DEF):[];if(hide.length)o.hide=hide}
    if(Object.keys(o).length)s.catx=o;else delete s.catx}
  // to-do list: {id, t: text, len: minutes it takes, lenSet: you picked len, pl: {l, lp} where it's done, d: done,
  // at: {k: date, id: block, legs: [commute there, commute back], tr: {go, back, mode}} once it has a time}. An entry with
  // src belongs to a connected task app (js/tasks.js): it only holds what the planner adds to that app's task (len, at).
  if("tasks" in s){s.tasks=Array.isArray(s.tasks)?s.tasks.filter(x=>x&&typeof x==="object"&&x.id&&typeof x.t==="string"&&x.t.trim()).map(x=>{
    const o={id:String(x.id),t:x.t.trim().slice(0,120),len:Number.isFinite(x.len)&&x.len>=5&&x.len<=720?Math.round(x.len):30};if(x.d)o.d=true;if(typeof x.src==="string"&&x.src)o.src=x.src;
    if(x.lenSet)o.lenSet=true;if(x.pl&&typeof x.pl==="object"&&typeof x.pl.lp==="string"&&x.pl.lp)o.pl={l:String(x.pl.l||"Place").slice(0,80),lp:x.pl.lp.slice(0,300)};
    if(x.at&&typeof x.at==="object"&&/^\d{4}-\d\d-\d\d$/.test(x.at.k)&&x.at.id){o.at={k:x.at.k,id:String(x.at.id)};
      const t=x.at.tr;if(Array.isArray(x.at.legs)&&x.at.legs.length===2&&t&&Number.isFinite(t.go)&&Number.isFinite(t.back)){o.at.legs=x.at.legs.map(String);o.at.tr={go:t.go,back:t.back,mode:String(t.mode||"")}}}return o}):[];if(!s.tasks.length)delete s.tasks}
  return s;
}
// Make a stored day safe to use, filling in anything missing.
function repairDay(d){
  if(!Array.isArray(d.add))d.add=[];if(!d.ov||typeof d.ov!=="object")d.ov={};if(!d.done||typeof d.done!=="object")d.done={};
  if(!Array.isArray(d.pri))d.pri=blank().pri;while(d.pri.length<3)d.pri.push(blankPri());
  d.pri.forEach((p,i)=>{if(!p||typeof p!=="object")d.pri[i]=p=blankPri();p.t=String(p.t??"");p.at=p.at==null?"":String(p.at)});
  if("bed" in d&&!Number.isFinite(d.bed))delete d.bed;
  return d;
}
// A day with nothing in it is not worth storing; days you only looked at are dropped on save.
const isEmptyDay=d=>!d||(!Number.isFinite(d.bed)&&!Object.keys(d.ov||{}).length&&!(d.add||[]).length&&!Object.keys(d.done||{}).length&&!(d.pri||[]).some(p=>p&&(p.t||p.d)));

// Edits go through one small set of operations, aimed at a day's changes (inDay) or at the routine itself.
// on picks the routine blocks that happen on the day being changed (see eff).
function makeOps(st,d,inDay,on){
  // Block ids carry a random tail so two synced devices never mint the same id.
  const nid=()=>"b"+(st.nid++)+"-"+Math.random().toString(36).slice(2,6);
  const list=()=>eff(st.base,d,inDay,inDay?on:null);
  const baseOf=id=>st.base.find(b=>b.id===id);
  function update(id,f){
    if(!inDay){Object.assign(baseOf(id),f);return}
    const a=d.add.find(b=>b.id===id);
    if(a){Object.assign(a,f);if(!a.skip)delete a.skip;return}
    const b=baseOf(id),o={...(d.ov[id]||{}),...f};delete o.hide;
    F.forEach(k=>{if(k in o&&same(o[k],b[k]))delete o[k]});if(!o.skip)delete o.skip;
    if(Object.keys(o).length)d.ov[id]=o;else delete d.ov[id];
  }
  function remove(id){
    if(!inDay){st.base=st.base.filter(b=>b.id!==id);return}
    if(d.add.some(b=>b.id===id))d.add=d.add.filter(b=>b.id!==id);else d.ov[id]={hide:true};
    delete d.done[id];
  }
  function add(f){const b={id:nid(),s:f.s,e:f.e,a:f.a,c:f.c,n:f.n||""};CF.forEach(k=>{if(f[k])b[k]=f[k]});if(f.skip)b.skip=true;if(inDay&&f.of)b.of=f.of;if(inDay&&f.ev)b.ev=f.ev;if(!inDay)setDays(b,f.dw,f.wk);(inDay?d.add:st.base).push(b);return b.id}
  // Make room for s..e: blocks it fully covers go, blocks it cuts into are shortened, a block it lands inside is split in two.
  // In the routine, like gives the days the new time is for ({dw, wk}; none means every day): blocks on other days stay.
  function carve(s,e,keep,like){
    list().forEach(y=>{if(y.id===keep||y.s>=e||y.e<=s)return;
      if(!inDay&&!shareDay(y,like||{}))return;
      if(!inDay)y=narrow(y,like||{});
      if(y.s>=s&&y.e<=e)remove(y.id);
      else if(y.s<s&&y.e>e){update(y.id,{e:s});const nb=add({...y,s:e,of:y.kind==="base"?y.id:y.of});if(inDay&&d.done[y.id])d.done[nb]=true}
      else if(y.s<s)update(y.id,{e:s});
      else update(y.id,{s:e})});
  }
  // A routine block that also happens on days (or weeks) the new time isn't for keeps those as they are: it is
  // split, and only a copy for the shared days makes room. Returns the block that should make room.
  function narrow(y,like){
    const b=baseOf(y.id),yd=daysOf(y),ld=daysOf(like),rest=yd.filter(w=>!ld.includes(w)),off=!!like.wk&&!y.wk;
    if(!b||(!rest.length&&!off))return y;
    const shared=yd.filter(w=>ld.includes(w)),wk=y.wk||like.wk;
    const id=add({...b,dw:shared,wk});
    if(rest.length){setDays(b,rest,b.wk||"");if(off)add({...b,dw:shared,wk:plusDays(like.wk,7)})}
    else setDays(b,yd,plusDays(like.wk,7)); // only the other weeks are left
    return {...baseOf(id),kind:"base"};
  }
  return {update,remove,add,carve,list,baseOf};
}
// Minutes each block really owns: where blocks overlap, the later-starting one takes the shared time; skipped blocks own none.
function own(bs){
  const m={};bs.forEach(b=>m[b.id]=0);
  const live=bs.filter(b=>!b.skip);if(!live.length)return m;
  const lo=Math.min(...live.map(b=>b.s)),hi=Math.max(...live.map(b=>b.e));
  for(let t=lo;t<hi;t++){let w=null;for(const b of live)if(b.s<=t&&b.e>t&&(!w||b.s>=w.s))w=b;if(w)m[w.id]++}
  return m;
}

/* ---------- lights out ---------- */
// Bedtime is set by hand: st.bed for the routine, d.bed to change it for one day. Both are minutes from the
// day's midnight; a time before 6 AM means after midnight, so 12:30 AM is stored as 1470.
// Until a routine bedtime is set, it falls back to when the routine's last block ends.
const normBed=m=>{m=((m%1440)+1440)%1440;return m<DAY0?m+1440:m};
const routineBed=st=>{if(Number.isFinite(st.bed))return st.bed;const live=(st.base||[]).filter(b=>!b.skip);return live.length?Math.max(...live.map(b=>b.e)):DAY1};
const bedOf=(st,d,inDay)=>inDay&&d&&Number.isFinite(d.bed)?d.bed:routineBed(st);

/* ---------- storage ---------- */
const LS="daily-planner-v2",LS1="daily-planner-v1",LSH="daily-planner-undo";
// Every read and write of saved data goes through this one object, so a sync layer (such as a
// signed-in cloud copy) can be plugged in without touching the rest of the app:
//   store.get(k) / store.set(k, text)   raw text for a key ("" or null when missing)
//   store.onSaved(fn)                   fn(key, text) runs after every successful save
//   window.planner.replace(state)      swap in a state loaded from elsewhere and redraw (set up in app.js)
const store={
  get(k){try{return localStorage.getItem(k)}catch(e){return null}},
  set(k,v){localStorage.setItem(k,v);this._fns.forEach(f=>{try{f(k,v)}catch(e){}})},
  _fns:[],onSaved(fn){this._fns.push(fn)},
  keys:{state:LS,undo:LSH,legacy:LS1}
};

Object.assign(DP,{CATS,CATS0,DEF,HIDE,CAT_COLS,setCats,nextCatCol,CATS_ON,col,colB,emo,pat,DAY0,DAY1,F,esc,fmt,short,fh,hhmm,toMin,key,parse,todayK,plusDays,nowMin,dayName,relName,
  blank,blankPri,seed,normBed,routineBed,bedOf,eff,onDate,onWeekday,daysOf,setDays,shareDay,weekInfo,wdName,daysLabel,weekStart,migrate,load,repairDay,isEmptyDay,makeOps,own,store});
})();
