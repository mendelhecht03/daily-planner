/* Task apps: where the To-do panel's items come from besides the planner's own list.
   Each app is a "source" registered with DP.tasks.add(). The panel (js/app.js) only talks to this file, so
   adding another app (Todoist, Microsoft To Do, TickTick...) is one more source object, nothing else.

   A source is:
     id, name, icon                 "gtasks", "Google Tasks", an icon name from ui.js
     available()                    can it be used here at all (its config is set up)
     connected()                    has this device connected it (device-local: tokens never sync)
     connect(back) / disconnect()   connect may open a pop-up; resolves true when it worked
     fetch()                        resolves to its open items: [{id, t, list, due, url}] (id unique within the source)
     setDone(item, done)            tick or untick it in the app
     create(text)  (optional)       add a new item to the app; resolves to the new item
     ready()                        false while it needs reconnecting (an expired sign-in)
   Items are cached on the device, so the panel shows them straight away and offline. The panel keys each one as
   "<source>:<id>"; what the planner adds to it (how long it takes, when it's planned) lives in st.tasks and syncs. */
(function(){
"use strict";
const DP=window.DP;
const LSI="daily-planner-task-items",LSO="daily-planner-task-sources";
const sources=[],subs=[];
let cache={};try{cache=JSON.parse(localStorage.getItem(LSI))||{}}catch(e){}
const saveCache=()=>{try{localStorage.setItem(LSI,JSON.stringify(cache))}catch(e){}};
const on=()=>{try{return JSON.parse(localStorage.getItem(LSO))||[]}catch(e){return []}};
const setOn=list=>{try{localStorage.setItem(LSO,JSON.stringify(list))}catch(e){}};
const changed=()=>subs.forEach(f=>{try{f()}catch(e){console.error(e)}});

function add(src){sources.push(src)}
const byId=id=>sources.find(s=>s.id===id);
const active=()=>sources.filter(s=>s.available()&&on().includes(s.id));

// Every connected source's items, as the panel shows them.
function items(){
  const out=[];
  active().forEach(s=>{const c=cache[s.id];if(!c||!Array.isArray(c.items))return;
    c.items.forEach(x=>out.push({...x,key:`${s.id}:${x.id}`,src:s.id,srcName:s.name}))});
  return out;
}
const status=id=>{const c=cache[id]||{},s=byId(id);
  return {at:c.at||0,err:c.err||"",need:!!(s&&!s.ready())}};

let busy=false;
async function refresh(force){
  if(busy)return;busy=true;
  try{
    for(const s of active()){
      const c=cache[s.id]||(cache[s.id]={items:[]});
      if(!force&&c.at&&Date.now()-c.at<4*60e3)continue;
      if(!s.ready()){c.err="";continue}
      try{c.items=await s.fetch();c.at=Date.now();c.err=""}
      catch(e){console.error(`${s.name} refresh failed`,e);c.err=e.message||String(e)}
    }
    saveCache();
  }finally{busy=false}
  changed();
}
async function connect(id,back){
  const s=byId(id);if(!s)return false;
  const ok=await s.connect(back);if(!ok)return false;
  if(!on().includes(id))setOn([...on(),id]);
  await refresh(true);return true;
}
function disconnect(id){const s=byId(id);if(s&&s.disconnect)s.disconnect();setOn(on().filter(x=>x!==id));delete cache[id];saveCache();changed()}
// Tick an item off in its app. Shown done straight away; if the app refuses, it comes back with the reason.
async function setDone(key,done){
  const [sid,...rest]=key.split(":"),id=rest.join(":"),s=byId(sid),c=cache[sid];if(!s||!c)return;
  const x=c.items.find(y=>y.id===id);if(!x)return;
  const was=!!x.d;x.d=done;saveCache();changed();
  try{await s.setDone(x,done)}catch(e){x.d=was;saveCache();changed();DP.ui.toast(`${s.name}: ${e.message||"couldn't update it"}`,{ms:7000})}
}
async function create(sid,text){
  const s=byId(sid),c=cache[sid]||(cache[sid]={items:[]});if(!s||!s.create)return null;
  const x=await s.create(text);c.items.unshift(x);saveCache();changed();return `${sid}:${x.id}`;
}
// Ticked items are kept until the next refresh drops them; this hides them now.
function clearDone(){active().forEach(s=>{const c=cache[s.id];if(c&&c.items)c.items=c.items.filter(x=>!x.d)});saveCache();changed()}

/* ---------- Google Tasks ---------- */
// Uses the planner's Google sign-in (Firebase) with access to Google Tasks, the same way Google Calendar does.
// Google gives a token that lasts an hour; after that the cached tasks still show and one tap reconnects.
(()=>{
  const SCOPE="https://www.googleapis.com/auth/tasks",LST="daily-planner-gtasks-token",API="https://tasks.googleapis.com/tasks/v1/";
  const token=()=>{try{const t=JSON.parse(localStorage.getItem(LST));if(t&&t.exp>Date.now()+60e3)return t.tok}catch(e){}return null};
  const keep=tok=>{try{localStorage.setItem(LST,JSON.stringify({tok,exp:Date.now()+55*60e3}))}catch(e){}};
  async function call(path,opt={}){
    const tok=token();if(!tok)throw new Error("Reconnect Google to refresh your tasks.");
    const r=await fetch(API+path,{...opt,headers:{Authorization:"Bearer "+tok,...(opt.body?{"Content-Type":"application/json"}:{})}});
    if(r.status===401){localStorage.removeItem(LST);throw new Error("Google sign-in for tasks expired. Reconnect to refresh.")}
    if(r.status===403){let m="";try{m=(await r.json()).error.message}catch(e){}
      throw new Error(/has not been used|disabled/i.test(m)?"The Google Tasks API isn't switched on in the planner's Google Cloud project yet (see the README).":`Google refused access to your tasks${m?`: ${m}`:"."}`)}
    if(!r.ok)throw new Error(`Google Tasks answered ${r.status}.`);
    return r.status===204?null:r.json();
  }
  let lists={};
  const G={id:"gtasks",name:"Google Tasks",icon:"google",
    available:()=>!!window.PLANNER_FIREBASE,
    ready:()=>!!token(),
    async connect(){
      const S=window.plannerSync;
      if(!S||!S.calendarToken)throw new Error("Google sign-in is still loading. Try again in a moment.");
      const tok=await S.calendarToken(SCOPE,"tasks");
      if(tok===null)return false; // gone to Google's page; finishes when the planner reloads
      if(!tok)throw new Error("Google didn't share your tasks. Try again and allow access to Google Tasks.");
      keep(tok);return true;
    },
    disconnect(){try{localStorage.removeItem(LST)}catch(e){}},
    async fetch(){
      const ls=((await call("users/@me/lists?maxResults=100")).items||[]);lists={};ls.forEach(l=>lists[l.id]=l.title);
      const out=[];
      for(const l of ls){let page="";
        for(let i=0;i<5;i++){
          const j=await call(`lists/${encodeURIComponent(l.id)}/tasks?showCompleted=false&showHidden=false&maxResults=100${page?`&pageToken=${encodeURIComponent(page)}`:""}`);
          (j.items||[]).forEach(t=>{if(!t.title||!t.title.trim()||t.deleted)return;
            out.push({id:`${l.id}/${t.id}`,t:t.title.trim(),list:ls.length>1?l.title:"",due:t.due?t.due.slice(0,10):"",url:t.webViewLink||""})});
          if(!j.nextPageToken)break;page=j.nextPageToken}
      }
      return out;
    },
    async setDone(x,done){const[l,t]=x.id.split("/");
      await call(`lists/${encodeURIComponent(l)}/tasks/${encodeURIComponent(t)}`,{method:"PATCH",body:JSON.stringify(done?{status:"completed"}:{status:"needsAction",completed:null})})},
    async create(text){const r=await call("lists/@default/tasks",{method:"POST",body:JSON.stringify({title:text})});
      // @default resolves to the first list; its real id comes back in the task's selfLink
      const m=/lists\/([^/]+)\/tasks/.exec(r.selfLink||"");return {id:`${m?m[1]:"@default"}/${r.id}`,t:r.title,list:"",due:"",url:r.webViewLink||""}}
  };
  add(G);
  // coming back from Google's page (home-screen app): carry on with the token it gave
  addEventListener("planner-calendar-token",ev=>{const x=ev.detail||{};if(x.tag!=="tasks")return;
    if(x.token){keep(x.token);if(!on().includes("gtasks"))setOn([...on(),"gtasks"]);refresh(true)}
    else DP.ui.toast(String(x.error&&x.error.message||x.error||"Couldn't connect Google Tasks."),{ms:9000})});
})();

// Keep connected lists fresh while the planner is open.
setInterval(()=>{if(!document.hidden)refresh(false)},5*60e3);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh(false)});
addEventListener("online",()=>refresh(false));
setTimeout(()=>refresh(false),0);

DP.tasks={add,sources,byId,active,items,status,refresh,connect,disconnect,setDone,create,clearDone,onChange:f=>subs.push(f)};
})();
