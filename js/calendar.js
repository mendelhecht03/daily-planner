/* Calendars: subscribe to calendars (an .ics / webcal link, an imported .ics file, or Google Calendar),
   show their events on a day, and add an event to the day as a block.

   The list of calendars lives in the planner's state (st.cals), so it is undoable and syncs with the rest.
   Events themselves are fetched on each device and kept in a device cache (localStorage), expanded into
   single occurrences from 30 days back to 180 days ahead. Exposed as DP.cal. */
(function(){
"use strict";
const DP=window.DP;
const {esc,fmt,fh,key,parse,todayK,plusDays,ui}=DP;
const {icon}=ui;
const CFG=window.PLANNER_CAL||{};
const PROXY=typeof CFG.proxy==="string"&&CFG.proxy?CFG.proxy:"";
const LSC="daily-planner-cals",LST="daily-planner-gcal-token";
const BACK=30,AHEAD=180,STALE=30*60e3,GSTALE=15*60e3;
const COLORS=["#3b4fd8","#d94f78","#b87800","#00a862","#8a4fd8","#0b8fa3","#c4581d","#5d6068"];
const GSCOPE="https://www.googleapis.com/auth/calendar.readonly";

/* ---------- device cache ---------- */
// {[calendarId]: {at: fetched ms, ex: window start day, ev: [occurrences], raw: text for imported files, err, via}}
let cache={};try{cache=JSON.parse(localStorage.getItem(LSC))||{}}catch(e){cache={}}
const saveCache=()=>{try{localStorage.setItem(LSC,JSON.stringify(cache))}catch(e){
  // over quota: keep the events, drop the raw file text (it can be imported again)
  Object.values(cache).forEach(c=>{delete c.raw});try{localStorage.setItem(LSC,JSON.stringify(cache))}catch(e2){}}};
const subs=[];const onChange=fn=>subs.push(fn);const changed=()=>subs.forEach(f=>{try{f()}catch(e){}});

/* ---------- time zones ---------- */
// A few Windows zone names Outlook and Exchange write instead of IANA ones.
const WIN={"Eastern Standard Time":"America/New_York","Central Standard Time":"America/Chicago","Mountain Standard Time":"America/Denver",
  "US Mountain Standard Time":"America/Phoenix","Pacific Standard Time":"America/Los_Angeles","Alaskan Standard Time":"America/Anchorage",
  "Hawaiian Standard Time":"Pacific/Honolulu","Atlantic Standard Time":"America/Halifax","GMT Standard Time":"Europe/London",
  "Greenwich Standard Time":"Atlantic/Reykjavik","W. Europe Standard Time":"Europe/Berlin","Romance Standard Time":"Europe/Paris",
  "Central Europe Standard Time":"Europe/Budapest","Central European Standard Time":"Europe/Warsaw","E. Europe Standard Time":"Europe/Chisinau",
  "FLE Standard Time":"Europe/Kiev","GTB Standard Time":"Europe/Bucharest","Israel Standard Time":"Asia/Jerusalem","Russian Standard Time":"Europe/Moscow",
  "India Standard Time":"Asia/Kolkata","China Standard Time":"Asia/Shanghai","Tokyo Standard Time":"Asia/Tokyo","Korea Standard Time":"Asia/Seoul",
  "Singapore Standard Time":"Asia/Singapore","AUS Eastern Standard Time":"Australia/Sydney","New Zealand Standard Time":"Pacific/Auckland",
  "South Africa Standard Time":"Africa/Johannesburg","Arabian Standard Time":"Asia/Dubai","E. South America Standard Time":"America/Sao_Paulo",
  "Canada Central Standard Time":"America/Regina","UTC":"UTC","Coordinated Universal Time":"UTC"};
const fmts={};
function zoneFmt(tz){
  if(!tz)return null;tz=WIN[tz]||tz.replace(/^\/[^/]+\/[^/]+\//,""); // some feeds prefix /mozilla.org/20050126_1/
  if(tz in fmts)return fmts[tz];
  try{fmts[tz]=new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric"})}
  catch(e){fmts[tz]=null}
  return fmts[tz];
}
const offsetAt=(ms,f)=>{const p={};f.formatToParts(new Date(ms)).forEach(x=>p[x.type]=x.value);
  return Date.UTC(+p.year,p.month-1,+p.day,+p.hour%24,+p.minute,+p.second)-Math.floor(ms/1000)*1000};
// Wall-clock time in a zone to a moment.
function zoned(y,mo,d,h,mi,s,f){const g=Date.UTC(y,mo-1,d,h,mi,s);let t=g-offsetAt(g,f);const o2=offsetAt(t,f);if(g-o2!==t)t=g-o2;return t}

/* ---------- parsing ---------- */
let ICAL=null;
const SRC=(document.currentScript&&document.currentScript.src)||location.href;
const loadIcal=async()=>ICAL||(ICAL=(await import(new URL("../vendor/ical.js",SRC).href)).default);
// An ical.js time to {ms} (a moment) or {d: "YYYY-MM-DD"} (an all-day date).
function moment(t,tzid){
  if(t.isDate)return {d:`${t.year}-${String(t.month).padStart(2,"0")}-${String(t.day).padStart(2,"0")}`};
  const z=t.zone&&t.zone.tzid;
  if(z==="UTC")return {ms:t.toUnixTime()*1000};
  const f=zoneFmt(tzid||t.timezone);
  if(f)return {ms:zoned(t.year,t.month,t.day,t.hour,t.minute,t.second,f)};
  if(t.zone&&z!=="floating")return {ms:t.toUnixTime()*1000};
  return {ms:new Date(t.year,t.month-1,t.day,t.hour,t.minute,t.second).getTime()}; // floating: this device's time
}
// Expand a calendar file into single occurrences inside the window. Returns {name, ev}.
async function parseIcs(text,from,to){
  const I=await loadIcal();
  const root=new I.Component(I.parse(text));
  const name=root.getFirstPropertyValue("x-wr-calname")||"";
  const all=root.getAllSubcomponents("vevent");
  const masters=new Map(),loose=[];
  all.forEach(c=>{if(!c.hasProperty("recurrence-id")){const u=c.getFirstPropertyValue("uid")||Math.random().toString(36);masters.set(u,c)}});
  const exc=new Map();
  all.forEach(c=>{if(c.hasProperty("recurrence-id")){const u=c.getFirstPropertyValue("uid");if(masters.has(u)){(exc.get(u)||exc.set(u,[]).get(u)).push(c)}else loose.push(c)}});
  const lo=new Date(from).getTime(),hi=new Date(to).getTime(),out=[];
  const push=(uid,item,sT,eT,tz)=>{
    if(item.component.getFirstPropertyValue("status")==="CANCELLED")return;
    const a=moment(sT,tz),b=eT?moment(eT,tz):null,t=item.summary||"(No title)",loc=item.location||"";
    if(a.d){const d1=b&&b.d&&b.d>a.d?b.d:plusDays(a.d,1);
      if(parse(d1).getTime()<=lo||parse(a.d).getTime()>=hi)return;
      out.push({u:uid+"@"+a.d,t,loc,d0:a.d,d1});return}
    const e=b&&b.ms>a.ms?b.ms:a.ms;
    if(e<lo||a.ms>=hi)return;
    out.push({u:uid+"@"+a.ms,t,loc,s:a.ms,e});
  };
  const tzOf=c=>{const p=c.getFirstProperty("dtstart");return p&&p.getParameter("tzid")};
  const end=I.Time.fromJSDate(new Date(hi),true);
  for(const [uid,c] of masters){
    try{
      const ev=new I.Event(c,{exceptions:exc.get(uid)||[]}),tz=tzOf(c);
      if(!ev.startDate)continue;
      if(!ev.isRecurring()){push(uid,ev,ev.startDate,ev.endDate,tz);continue}
      const it=ev.iterator();let n,k=0;
      while((n=it.next())&&k++<20000){
        if(n.compare(end)>0)break;
        const o=ev.getOccurrenceDetails(n);push(uid,o.item,o.startDate,o.endDate,tzOf(o.item.component)||tz);
      }
    }catch(e){console.warn("Skipped an event that couldn't be read",e)}
  }
  loose.forEach(c=>{try{const ev=new I.Event(c);if(ev.startDate)push(ev.uid,ev,ev.startDate,ev.endDate,tzOf(c))}catch(e){}});
  return {name,ev:out};
}
const windowNow=()=>{const t=todayK();return {from:parse(plusDays(t,-BACK)),to:parse(plusDays(t,AHEAD)),ex:t}};

/* ---------- fetching a link ---------- */
const normUrl=u=>{u=String(u||"").trim();if(/^webcals?:\/\//i.test(u))u="https://"+u.replace(/^webcals?:\/\//i,"");if(!/^https?:\/\//i.test(u))u="https://"+u;return u};
class CorsError extends Error{}
async function fetchText(url,via){
  const tryDirect=async()=>{const r=await fetch(url,{cache:"no-store"});if(!r.ok)throw new Error(`The calendar's server answered ${r.status}.`);return r.text()};
  const tryProxy=async()=>{const r=await fetch(PROXY+(PROXY.includes("?")?"&":"?")+"url="+encodeURIComponent(url),{cache:"no-store"});
    if(!r.ok)throw new Error(r.status===404||r.status===410?"That calendar link doesn't exist anymore.":r.status===403?"The calendar proxy refused this link.":`The calendar's server answered ${r.status}.`);return r.text()};
  if(via==="proxy"&&PROXY)return {text:await tryProxy(),via};
  try{return {text:await tryDirect(),via:"direct"}}
  catch(e){
    if(!(e instanceof TypeError))throw e; // a real answer from the server, not a blocked read
    if(navigator.onLine===false)throw new Error("You're offline.");
    if(!PROXY)throw new CorsError("This calendar's server doesn't let web pages read it directly. Set up the calendar proxy (see the README), or download the .ics file and import it.");
    return {text:await tryProxy(),via:"proxy"};
  }
}
const isIcs=t=>/BEGIN:VCALENDAR/i.test(t.slice(0,2000));

/* ---------- Google Calendar ---------- */
const gOn=()=>!!window.PLANNER_FIREBASE;
function gToken(){try{const t=JSON.parse(localStorage.getItem(LST));if(t&&t.exp>Date.now()+60e3)return t.tok}catch(e){}return null}
async function gConnect(){
  const S=window.plannerSync;
  if(!S||!S.calendarToken)throw new Error("Google sign-in is still loading. Try again in a moment.");
  const tok=await S.calendarToken(GSCOPE);
  if(tok===null)return null; // gone to Google's page; finishes when the planner reloads
  if(!tok)throw new Error("Google didn't share your calendars. Try again and allow calendar access.");
  keepToken(tok);
  return tok;
}
const keepToken=tok=>{try{localStorage.setItem(LST,JSON.stringify({tok,exp:Date.now()+55*60e3}))}catch(e){}};
// Why connecting failed, in words, with Google's own code at the end so it can be looked up.
function gWhy(e){
  const c=e&&e.code||"";
  const m=c==="auth/popup-blocked"?"Allow pop-ups for this site, then try again."
    :c==="auth/user-mismatch"?"Pick the Google account you're signed in to the planner with."
    :c==="auth/unauthorized-domain"?"Google sign-in isn't allowed on this web address yet (Firebase > Authentication > Settings > Authorized domains)."
    :c==="auth/network-request-failed"?"You're offline. Try again once you're connected."
    :c==="auth/internal-error"||c==="auth/admin-restricted-operation"||c==="auth/operation-not-allowed"?"Google turned down the calendar request. Check the Google Calendar setup in the README."
    :e&&e.message&&!c?e.message:"Couldn't connect Google Calendar.";
  return c?`${m} (${c.replace(/^auth\//,"")})`:m;
}
async function gGet(path,tok,params={}){
  const u=new URL("https://www.googleapis.com/calendar/v3/"+path);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,v));
  const r=await fetch(u,{headers:{Authorization:"Bearer "+tok}});
  if(r.status===401){localStorage.removeItem(LST);throw new Error("Google sign-in for calendars expired. Reconnect to refresh.")}
  if(r.status===403){let m="";try{m=(await r.json()).error.message}catch(e){}
    throw new Error(/has not been used|disabled/i.test(m)?"The Google Calendar API isn't switched on in the planner's Google Cloud project yet.":`Google refused calendar access${m?`: ${m}`:"."}`)}
  if(!r.ok)throw new Error(`Google Calendar answered ${r.status}.`);
  return r.json();
}
async function gEvents(gid,tok,from,to){
  const out=[];let page="";
  for(let i=0;i<10;i++){
    const j=await gGet(`calendars/${encodeURIComponent(gid)}/events`,tok,{singleEvents:"true",orderBy:"startTime",maxResults:"2500",
      timeMin:from.toISOString(),timeMax:to.toISOString(),...(page?{pageToken:page}:{})});
    (j.items||[]).forEach(x=>{
      if(x.status==="cancelled"||!x.start)return;
      if((x.attendees||[]).some(a=>a.self&&a.responseStatus==="declined"))return;
      const t=x.summary||"(Busy)",loc=x.location||"";
      if(x.start.date)out.push({u:x.id,t,loc,d0:x.start.date,d1:x.end&&x.end.date||plusDays(x.start.date,1)});
      else{const s=Date.parse(x.start.dateTime),e=x.end?Date.parse(x.end.dateTime):s;if(Number.isFinite(s))out.push({u:x.id,t,loc,s,e:Math.max(s,e)})}
    });
    if(!j.nextPageToken)break;page=j.nextPageToken;
  }
  return out;
}

/* ---------- refreshing ---------- */
let host=null; // {state(), edit(fn, message)} from app.js
const edit=(fn,msg)=>{host.edit(fn,msg);changed()};
const busy=new Set();
const calsOf=st=>Array.isArray(st&&st.cals)?st.cals:[];
async function refreshOne(c,force){
  const cc=cache[c.id]||{},w=windowNow();
  if(busy.has(c.id))return;
  if(c.kind==="file"){ // re-expand an imported file once its window has moved on
    if(cc.raw&&(force||!cc.ev||parse(w.ex)-parse(cc.ex||w.ex)>7*864e5)){busy.add(c.id);
      try{const p=await parseIcs(cc.raw,w.from,w.to);cache[c.id]={...cc,ev:p.ev,ex:w.ex,err:""}}catch(e){}busy.delete(c.id);saveCache();changed()}
    return;
  }
  if(c.kind==="google"){
    const tok=gToken();
    if(!tok){if(!cc.need){cache[c.id]={...cc,need:true};saveCache();changed()}return}
    if(!force&&cc.at&&Date.now()-cc.at<GSTALE&&cc.ex===w.ex)return;
    busy.add(c.id);changed();
    try{const ev=await gEvents(c.g,tok,w.from,w.to);cache[c.id]={at:Date.now(),ex:w.ex,ev,err:"",need:false}}
    catch(e){cache[c.id]={...cc,err:e.message,need:!gToken()}}
    busy.delete(c.id);saveCache();changed();return;
  }
  if(!force&&cc.at&&Date.now()-cc.at<STALE&&cc.ex===w.ex)return;
  if(navigator.onLine===false)return;
  busy.add(c.id);changed();
  try{const r=await fetchText(c.u,cc.via);if(!isIcs(r.text))throw new Error("That link didn't return a calendar (.ics).");
    const p=await parseIcs(r.text,w.from,w.to);cache[c.id]={at:Date.now(),ex:w.ex,ev:p.ev,via:r.via,err:""}}
  catch(e){cache[c.id]={...cc,err:e.message||"Couldn't update this calendar."}}
  busy.delete(c.id);saveCache();changed();
}
function refresh(force){
  if(!host)return;
  const cals=calsOf(host.state()),ids=new Set(cals.map(c=>c.id));
  let drop=false;Object.keys(cache).forEach(id=>{if(!ids.has(id)){delete cache[id];drop=true}});if(drop)saveCache();
  return Promise.all(cals.filter(c=>!c.off).map(c=>refreshOne(c,force)));
}

/* ---------- what a day shows ---------- */
// Timed events overlapping the day as {id, cid, t, loc, s, e} in minutes from its midnight (clipped to it),
// and all-day ones as {id, cid, t, all:true}. Each has the calendar's name (cal) and colour (col).
function eventsOn(st,k){
  const d0=parse(k).getTime(),d1=parse(plusDays(k,1)).getTime(),out=[];
  calsOf(st).forEach(c=>{if(c.off)return;const cc=cache[c.id];if(!cc||!cc.ev)return;
    cc.ev.forEach(x=>{const id=c.id+"|"+x.u;
      if(x.d0){if(x.d0<=k&&x.d1>k)out.push({id,cid:c.id,cal:c.n,col:c.col,t:x.t,loc:x.loc,all:true});return}
      if(x.e<=d0||x.s>=d1)return;
      if(x.e===x.s&&x.s<d0)return;
      const s=Math.max(0,Math.round((x.s-d0)/60e3)),e=Math.min(1440,Math.round((x.e-d0)/60e3));
      out.push({id,cid:c.id,cal:c.n,col:c.col,t:x.t,loc:x.loc,s,e:Math.max(e,s)}); // e===s: a moment, like a reminder
    })});
  return out.sort((a,b)=>(a.all?-1:a.s)-(b.all?-1:b.s));
}

/* ---------- managing calendars ---------- */
const nextColor=cals=>COLORS.find(c=>!cals.some(x=>x.col===c))||COLORS[cals.length%COLORS.length];
const newId=()=>"c"+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const ago=ms=>{const m=Math.round((Date.now()-ms)/60e3);return m<1?"just now":m<60?`${m} min ago`:m<1440?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} days ago`};
function status(c){
  const cc=cache[c.id]||{};
  if(c.off)return "Hidden";
  if(busy.has(c.id))return "Updating…";
  if(c.kind==="google"&&cc.need&&!gToken())return cc.at?`Updated ${ago(cc.at)} · reconnect Google to refresh`:"Connect Google to see these events";
  if(c.kind==="file"&&!cc.ev)return "Imported on another device. Import the file here to see it.";
  if(cc.err)return cc.err;
  const n=(cc.ev||[]).length;
  return c.kind==="file"?`Imported file · ${n} event${n===1?"":"s"}`:cc.at?`Updated ${ago(cc.at)} · ${n} event${n===1?"":"s"}`:"Not loaded yet";
}
const isErr=c=>{const cc=cache[c.id]||{};return !c.off&&!busy.has(c.id)&&!!cc.err};

// A small form sheet. fields: [{name,label,value,placeholder,type}]. submit(values) resolves to an error message, or "" when done.
function form({title,sub,fields,ok,back,submit}){
  return new Promise(res=>{
    let out;
    const d=document.createElement("dialog");d.className="sheet";d.setAttribute("aria-label",title);
    d.innerHTML=`<form class="sheet__in" tabindex="-1" novalidate><div class="sheet__grab" aria-hidden="true"></div>
      <div class="sheet__hd"><div><h2 class="sheet__title">${esc(title)}</h2>${sub?`<div class="sheet__sub">${esc(sub)}</div>`:""}</div></div>
      ${fields.map(f=>`<label class="field"><span class="field__label">${esc(f.label)}</span><input class="input" name="${f.name}" type="${f.type||"text"}" value="${esc(f.value||"")}" placeholder="${esc(f.placeholder||"")}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></label>`).join("")}
      <p class="ed__err" role="alert"></p>
      <div class="sheet__ft"><button type="button" class="btn grow" data-no>Cancel</button><button type="submit" class="btn btn--primary grow" data-ok>${esc(ok)}</button></div></form>`;
    document.body.appendChild(d);d.addEventListener("sheetclosed",()=>{d.remove();res(out)});
    const f=d.querySelector("form"),err=d.querySelector(".ed__err"),okB=d.querySelector("[data-ok]");
    d.querySelector("[data-no]").onclick=()=>ui.closeSheet(d);
    f.addEventListener("submit",async ev=>{ev.preventDefault();if(okB.disabled)return;
      const v={};fields.forEach(x=>v[x.name]=f.elements[x.name].value.trim());
      okB.disabled=true;const was=okB.textContent;okB.textContent="Working…";err.textContent="";
      let m="";try{m=await submit(v)}catch(e){m=e.message||"Something went wrong."}
      okB.disabled=false;okB.textContent=was;
      if(m){err.textContent=m;return}
      out=v;ui.closeSheet(d)});
    ui.openSheet(d,{back,focus:`input[name="${fields[0].name}"]`});
  });
}

async function subscribe(back){
  const st=host.state();
  await form({title:"Subscribe to a calendar",sub:"Paste a calendar link (.ics or webcal://). It updates by itself.",ok:"Subscribe",back,
    fields:[{name:"u",label:"Calendar link",placeholder:"webcal://… or https://….ics",type:"url"},{name:"n",label:"Name",placeholder:"Optional, like Work or Gym classes"}],
    submit:async v=>{
      if(!v.u)return "Paste the calendar's link.";
      const u=normUrl(v.u);
      if(calsOf(host.state()).some(c=>c.u===u))return "You're already subscribed to this calendar.";
      const r=await fetchText(u);
      if(!isIcs(r.text))return "That link didn't return a calendar. Look for a link ending in .ics, or one starting with webcal://.";
      const w=windowNow(),p=await parseIcs(r.text,w.from,w.to);
      const c={id:newId(),kind:"ics",n:v.n||p.name||new URL(u).hostname.replace(/^www\./,""),u,col:nextColor(calsOf(st))};
      cache[c.id]={at:Date.now(),ex:w.ex,ev:p.ev,via:r.via,err:""};saveCache();
      edit(s=>{s.cals=[...calsOf(s),c]},`Subscribed to ${c.n}`);
      return "";
    }});
}
function importFile(back,replace){
  const inp=document.createElement("input");inp.type="file";inp.accept=".ics,text/calendar";inp.style.display="none";document.body.appendChild(inp);
  inp.addEventListener("change",async()=>{
    const f=inp.files&&inp.files[0];inp.remove();if(!f)return;
    try{
      const text=await f.text();if(!isIcs(text)){ui.toast("That file isn't a calendar (.ics).");return}
      const w=windowNow(),p=await parseIcs(text,w.from,w.to);
      const id=replace?replace.id:newId();
      cache[id]={at:Date.now(),ex:w.ex,ev:p.ev,raw:text.length<1.5e6?text:undefined,err:""};saveCache();
      if(replace){changed();ui.toast(`${replace.n} imported on this device`);return}
      const c={id,kind:"file",n:p.name||f.name.replace(/\.ics$/i,""),col:nextColor(calsOf(host.state()))};
      edit(s=>{s.cals=[...calsOf(s),c]},`Imported ${c.n} · ${p.ev.length} event${p.ev.length===1?"":"s"}`);
    }catch(e){console.error(e);ui.toast("Couldn't read that calendar file.")}
  });
  inp.click();
}
let gErr="";
const gFail=msg=>{gErr=msg;ui.toast(msg,{ms:9000});changed();return false};
async function connectGoogle(back){
  let tok;
  try{tok=await gConnect()}catch(e){
    console.error("Connect Google Calendar failed",e);
    const c=e&&e.code;if(c==="auth/popup-closed-by-user"||c==="auth/cancelled-popup-request")return false;
    return gFail(gWhy(e))}
  if(tok===null)return false;
  return finishGoogle(tok);
}
async function finishGoogle(tok){
  let list;try{list=(await gGet("users/me/calendarList",tok,{minAccessRole:"reader"})).items||[]}catch(e){console.error(e);return gFail(e.message)}
  gErr="";
  const have=calsOf(host.state()),add=[];
  list.filter(x=>x.selected||x.primary).forEach(x=>{if(!have.some(c=>c.kind==="google"&&c.g===x.id))
    add.push({id:newId(),kind:"google",g:x.id,n:x.summaryOverride||x.summary||"Google Calendar",col:x.backgroundColor||nextColor([...have,...add])})});
  Object.values(cache).forEach(c=>{if(c.need)c.need=false});
  if(add.length)edit(s=>{s.cals=[...calsOf(s),...add]},`Added ${add.length} Google calendar${add.length===1?"":"s"}`);
  else{ui.toast(have.some(c=>c.kind==="google")?"Google Calendar reconnected":"No calendars found in that Google account.");}
  refresh(true);return true;
}

function calMenu(c,back,repaint){
  const cc=cache[c.id]||{};
  const items=[{label:c.off?"Show its events":"Hide its events",icon:c.off?"eye":"eyeOff",run:()=>edit(s=>{const x=calsOf(s).find(y=>y.id===c.id);if(x){if(x.off)delete x.off;else x.off=true}},c.off?`Showing ${c.n}`:`Hiding ${c.n}`)}];
  if(c.kind==="ics")items.push({label:"Update now",icon:"reset",run:()=>refreshOne(c,true)});
  if(c.kind==="google")items.push({label:gToken()?"Update now":"Reconnect Google",icon:"reset",run:()=>gToken()?refreshOne(c,true):connectGoogle(back)});
  if(c.kind==="file")items.push({label:cc.ev?"Import a newer file":"Import the file here",icon:"upload",run:()=>importFile(back,c)});
  items.push({label:"Rename",icon:"edit",noReturn:true,run:async()=>{
    await form({title:"Rename calendar",fields:[{name:"n",label:"Name",value:c.n}],ok:"Save",back,
      submit:async v=>{if(!v.n)return "Give it a name.";edit(s=>{const x=calsOf(s).find(y=>y.id===c.id);if(x)x.n=v.n},"Renamed");return ""}})}});
  items.push({label:"Change colour",icon:"dot",noReturn:true,run:async()=>{
    const v=await ui.pick({title:`Colour for ${c.n}`,value:c.col,back,options:COLORS.map((x,i)=>({value:x,label:["Blue","Pink","Amber","Green","Violet","Teal","Orange","Grey"][i]}))});
    if(v)edit(s=>{const x=calsOf(s).find(y=>y.id===c.id);if(x)x.col=v},"Colour changed")}});
  items.push("sep",{label:"Remove",icon:"trash",danger:true,run:()=>edit(s=>{s.cals=calsOf(s).filter(y=>y.id!==c.id)},`Removed ${c.n}`)});
  ui.menu({title:c.n,items,back});
}

// The Calendars sheet, opened from the header button.
function sheet(back){
  const d=document.createElement("dialog");d.className="sheet cals";d.setAttribute("aria-labelledby","calsH");
  d.innerHTML=`<div class="sheet__in" tabindex="-1"><div class="sheet__grab" aria-hidden="true"></div>
    <div class="sheet__hd"><div><h2 class="sheet__title" id="calsH">Calendars</h2><div class="sheet__sub">Their events show in My day, where you can add any of them to your plan.</div></div>
      <button type="button" class="btn btn--icon btn--ghost sheet__x" data-close aria-label="Close">${icon("x")}</button></div>
    <ul class="cals__list" aria-label="Your calendars"></ul>
    <div class="mlist cals__add">
      <button type="button" class="menu__item" data-a="link">${icon("link")}<span>Subscribe with a link</span></button>
      <button type="button" class="menu__item" data-a="file">${icon("upload")}<span>Import an .ics file</span></button>
      ${gOn()?`<button type="button" class="menu__item" data-a="google">${icon("google")}<span>Connect Google Calendar</span></button>`:""}
      ${DP.ai&&DP.ai.on?`<button type="button" class="menu__item" data-a="ai">${icon("spark")}<span>Build my routine from my calendars</span></button>`:""}
    </div>
    <p class="cals__note">${PROXY?"Links are read through your calendar proxy, so private links stay between you and it.":"Some calendar links (Google, Outlook, iCloud) can't be read straight from a web page. Import the .ics file instead, or turn on the calendar proxy in the README."}</p></div>`;
  document.body.appendChild(d);
  const list=d.querySelector(".cals__list");
  const note=d.querySelector(".cals__note"),note0=note.textContent;
  const paint=()=>{const cals=calsOf(host.state());
    note.textContent=gErr?`Google Calendar: ${gErr}`:note0;note.classList.toggle("warn",!!gErr);
    list.innerHTML=cals.length?cals.map(c=>`<li class="cal${c.off?" is-off":""}"><button type="button" class="cal__b" data-id="${esc(c.id)}" aria-haspopup="dialog">
      <i class="cal__dot" style="background:${esc(c.col)}"></i><span class="cal__t"><b>${esc(c.n)}</b><small class="${isErr(c)?"warn":""}">${esc(status(c))}</small></span>${icon("more")}</button></li>`).join("")
      :`<li class="cals__empty">No calendars yet. Add one below, like your work calendar, a class timetable or a sports team's fixtures.</li>`};
  paint();
  subs.push(paint);
  d.addEventListener("sheetclosed",()=>{const i=subs.indexOf(paint);if(i>=0)subs.splice(i,1);d.remove()});
  d.addEventListener("click",async ev=>{
    if(ev.target.closest("[data-close]")){ui.closeSheet(d);return}
    const a=ev.target.closest("[data-a]"),row=ev.target.closest(".cal__b");
    if(row){const c=calsOf(host.state()).find(x=>x.id===row.dataset.id);if(c)calMenu(c,row,paint);return}
    if(!a)return;
    if(a.dataset.a==="link")subscribe(a);
    else if(a.dataset.a==="file")importFile(a);
    else if(a.dataset.a==="google")connectGoogle(a);
    else if(a.dataset.a==="ai"){ui.closeSheet(d,{noReturn:true});DP.ai.open(back)}
  });
  ui.roving(d.querySelector(".cals__add"),"button");
  ui.openSheet(d,{back,focus:".cal__b, .cals__add .menu__item"});
  d._paint=paint;
  return d;
}

function init(h){
  host=h;
  // coming back from Google's page (home-screen app): carry on connecting with the token it gave
  addEventListener("planner-calendar-token",ev=>{const x=ev.detail||{};if(x.tag)return; // someone else's (Google Tasks)
    if(x.token){keepToken(x.token);finishGoogle(x.token)}else gFail(x.code?gWhy(x.error):String(x.error||"Couldn't connect Google Calendar."))});
  refresh(false);
  // keep subscriptions fresh while the app is open
  setInterval(()=>{if(!document.hidden)refresh(false)},5*60e3);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh(false)});
  addEventListener("online",()=>refresh(false));
}

// Every cached occurrence of one calendar ({t, s, e} in ms, or {t, d0, d1} for all-day ones), for the AI routine builder.
const occurrences=id=>(cache[id]&&cache[id].ev)||[];
const offChange=fn=>{const i=subs.indexOf(fn);if(i>=0)subs.splice(i,1)};
DP.cal={init,eventsOn,refresh,onChange,offChange,occurrences,sheet,connectGoogle,get any(){return !!(host&&calsOf(host.state()).some(c=>!c.off))}};
})();
