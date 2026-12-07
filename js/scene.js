/* Scene: an optional landscape behind the header (Hills, Peaks or Dunes). The sky, sun or moon, stars and land
   change colour with the real clock, from dawn at 5 AM to night at 11 PM. Picked under ⋯ → Appearance and
   remembered on this device, like light or dark. Drawn as one inline SVG; it repaints once a minute. */
(function(){
"use strict";
const DP=window.DP=window.DP||{};
const KEY="planner-scene",KINDS=["hills","peaks","dunes"];
const get=()=>{let v=null;try{v=localStorage.getItem(KEY)}catch(e){}return KINDS.includes(v)?v:"off"};

const hex=h=>{h=h.replace("#","");return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16))};
const mix=(a,b,t)=>{const A=hex(a),B=hex(b);return "#"+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,"0")).join("")};
// Colour keyframes through the day. t: 0 is 5 AM, 1 is 11 PM. top/hor: sky at the top and the horizon;
// far/near: the furthest and nearest layer of land; ink: white header text; st: how bright the stars are.
const K=(t,top,hor,far,near,sun,ink,st)=>({t,top,hor,far,near,sun,ink,st});
const PAL={
  hills:[K(0,"#2b2d5c","#f4a58a","#a97a9a","#3d3557","#ffd2a1",1,.5),K(.12,"#8fb7e0","#ffd6b0","#c7a7b8","#5e5a7a","#fff0c9",0,0),
    K(.4,"#78bff0","#d9f0ff","#9cc7c9","#3e7f6e","#fff7d6",0,0),K(.7,"#e98a6d","#ffd59a","#c97a72","#5a3348","#fff0b8",0,0),
    K(.82,"#3c3470","#d77a7c","#7a4f73","#2a2140","#ffd3a1",1,.4),K(1,"#0b1030","#2a3166","#262b57","#0f1229","#f2efd9",1,1)],
  peaks:[K(0,"#2a3358","#e9b0a4","#9aa0bf","#2c3350","#ffd9b5",1,.5),K(.12,"#a9c6e6","#fbe1d0","#b8c0d8","#4b5675","#fff3d8",0,0),
    K(.4,"#6aa9e0","#e6f3fb","#b9d3e6","#2f4c6b","#ffffff",0,0),K(.7,"#7f6fb0","#f7b99a","#b58fae","#2f2a4f","#ffe3b5",1,.1),
    K(.82,"#28285a","#a9708e","#5f5384","#1b1a36","#ffd9b5",1,.5),K(1,"#070b22","#1d2a55","#26335e","#0a0f24","#eef3ff",1,1)],
  dunes:[K(0,"#3a2d55","#f2a37f","#c98a76","#6b3f4a","#ffd29b",1,.4),K(.12,"#f0b98f","#ffe7c7","#e9b48a","#b06e4f","#fff1cf",0,0),
    K(.4,"#7cc2e8","#fff1d6","#efc896","#c98551","#fffbe8",0,0),K(.7,"#e2725b","#ffc977","#d98758","#7a3b3a","#fff1b0",0,0),
    K(.82,"#4a2a5a","#e0866f","#9a5a63","#3a1f35","#ffcf9a",1,.4),K(1,"#120c26","#3a2a52","#3a2c4c","#170f22","#f6efd8",1,1)]};
function colours(kind,t,dark){
  const k=PAL[kind];let i=0;while(i<k.length-2&&t>k[i+1].t)i++;
  const a=k[i],b=k[i+1],f=Math.min(1,Math.max(0,(t-a.t)/(b.t-a.t))),o={};
  for(const n of ["top","hor","far","near","sun"])o[n]=mix(a[n],b[n],f);
  o.ink=(f<.5?a:b).ink;o.st=a.st+(b.st-a.st)*f;
  if(dark){const d=c=>mix(c,"#0d0e14",.42);Object.assign(o,{top:d(o.top),hor:d(o.hor),far:d(o.far),near:mix(o.near,"#0d0e14",.55),sun:mix(o.sun,"#0d0e14",.1),ink:1})}
  return o;
}
// A fixed pseudo-random sequence, so the land has the same shape every time.
let seed=1;const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
function ridge(kind,W,base,amp,layer){
  seed=11+layer*97;
  if(kind==="peaks"){const pts=[];let x=-20;
    while(x<W+40){pts.push([x,base-amp*(.35+rnd()*.65)]);x+=28+rnd()*46;pts.push([x,base-amp*rnd()*.35]);x+=18+rnd()*30}
    return `M-20 ${base+200}`+pts.map(p=>` L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("")+` L${W+60} ${base+200}Z`}
  const ph=rnd()*6,f1=(kind==="dunes"?.010:.013)*(1+layer*.25),f2=f1*2.3;let d=`M-10 ${base+200} L-10 ${base}`;
  for(let x=-10;x<=W+10;x+=4){
    let y=base-amp*(.55+.3*Math.sin(x*f1+ph)+.15*Math.sin(x*f2+ph*1.7));
    if(kind==="dunes"){const s=Math.sin(x*f1+ph);y=base-amp*(.5+.45*Math.pow(Math.abs(s),1.6)*(s>0?1:.4))}
    d+=` L${x} ${y.toFixed(1)}`}
  return d+` L${W+10} ${base+200}Z`;
}
// Where the day is: 5 AM is 0, 11 PM is 1; the small hours stay night.
const dayT=()=>{const n=new Date(),m=n.getHours()*60+n.getMinutes();return m<300?1:Math.min(1,(m-300)/1080)};
const SUNRISE=360,SUNSET=1110,f1=v=>v.toFixed(1); // 6 AM and 6:30 PM (when the sky's sunset colours end), in minutes after midnight
// The path the sun and moon take: u 0 is rising behind the land on the left, .5 is the top of the sky, 1 is setting on the right.
const arc=(u,W,H)=>({x:W*(.06+.88*u),y:H*.64-Math.sin(Math.PI*Math.min(1,Math.max(0,u)))*H*.5});
// Stars on a wide field (each seeded far apart and stirred twice: neighbouring seeds used to give every star the same x,
// which stacked them all in one column at the left edge) that turns about a point far below the land, so through the night they wheel slowly
// from left to right, as the real sky does. About one in six twinkles (not when reduced motion is on; see planner.css).
function skyStars(W,H,bright,u){
  const n=Math.round(Math.min(160,Math.max(45,W*H/3200))),px=W*.5,py=H*2.2,a=(u-.5)*36;let out="";
  for(let i=0;i<n;i++){seed=(500+i)*7919%2147483647;rnd();rnd();const x=-W*.6+rnd()*W*2.2,y=-H*.15+rnd()*H*.75,r=rnd()*1.1+.4,o=bright*(.4+rnd()*.6),tw=rnd()<.17;
    out+=`<circle${tw?` class="scene__tw" style="animation-delay:-${(rnd()*4).toFixed(1)}s"`:""} cx="${f1(x)}" cy="${f1(y)}" r="${r.toFixed(2)}" fill="#fff" opacity="${o.toFixed(2)}"/>`}
  return `<g transform="rotate(${a.toFixed(2)} ${f1(px)} ${f1(py)})">${out}</g>`;
}
// The moon in tonight's real phase: 0 is new, .5 is full. Counted from a known new moon (6 Jan 2000, 18:14 UTC).
const moonPhase=d=>{const p=((d.getTime()-Date.UTC(2000,0,6,18,14))/864e5/29.530589)%1;return p<0?p+1:p};
function moon(x,y,r,col,d){
  const ph=moonPhase(d),lit=ph<.5,k=Math.cos(2*Math.PI*ph),rx=Math.abs(k)*r,X=f1(x),Y=f1(y);
  // the lit side is a half circle; the terminator is half an ellipse that bulges toward or away from it
  const side=lit?1:0,term=(k>0)!==lit?1:0;
  const shape=`M${X} ${f1(y-r)} A${r} ${r} 0 0 ${side} ${X} ${f1(y+r)} A${f1(rx)} ${r} 0 0 ${term} ${X} ${f1(y-r)}Z`;
  return `<circle cx="${X}" cy="${Y}" r="${r*2.4}" fill="${col}" opacity=".1"/><circle cx="${X}" cy="${Y}" r="${r}" fill="${col}" opacity=".16"/><path d="${shape}" fill="${col}"/>`;
}

let el=null,lastKey="";
function paint(force){
  const root=document.documentElement,kind=get(),hd=document.querySelector(".hd");
  root.classList.toggle("has-scene",kind!=="off");
  if(kind==="off"){if(el){el.remove();el=null}root.classList.remove("scene-ink");lastKey="";return}
  if(!hd)return;
  const dark=root.getAttribute("data-theme")==="dark",t=dayT(),p=colours(kind,t,dark);
  // H is where the header ends; the scene runs on for F more pixels, where it fades into the page (see .scene in planner.css)
  // W is the scene's own width: on a computer the To-do sidebar takes the right edge, so it can be narrower than the window
  if(!el){el=document.createElement("div");el.className="scene";el.setAttribute("aria-hidden","true");document.body.prepend(el);
    if(window.ResizeObserver)new ResizeObserver(()=>paint()).observe(el)}
  const W=Math.round(el.getBoundingClientRect().width||document.documentElement.clientWidth),H=Math.round(hd.getBoundingClientRect().bottom+window.scrollY+4),F=Math.round(Math.min(72,Math.max(48,H*.12)));
  const key=[kind,dark,t.toFixed(3),new Date().getHours()*60+new Date().getMinutes(),W,H].join();if(!force&&key===lastKey)return;lastKey=key;
  el.style.height=(H+F)+"px";el.style.setProperty("--scene-fade",F+"px");
  root.classList.toggle("scene-ink",!!p.ink);
  // The sky keeps the real time, a little like a clock face: the sun rises behind the land on the left at 6 AM, is
  // highest at noon and sets on the right at 6:30 PM. The moon takes the same path through the night (6:30 PM to 6 AM) and
  // shows tonight's real phase, and the stars turn slowly across the sky as the night goes on.
  const n=new Date(),m=n.getHours()*60+n.getMinutes(),isSun=m>=SUNRISE&&m<SUNSET;
  const u=isSun?(m-SUNRISE)/(SUNSET-SUNRISE):((m-SUNSET+1440)%1440)/(1440-SUNSET+SUNRISE);
  const {x:ox,y:oy}=arc(u,W,H);
  const land=[.66,.75,.85,.97].map((g,i)=>`<path d="${ridge(kind,W,H*g,[60,46,36,28][i],i)}" fill="${mix(p.far,p.near,i/3)}"/>`).join("");
  const stars=p.st>0?skyStars(W,H,p.st,isSun?0:u):"";
  const orb=isSun?`<circle cx="${f1(ox)}" cy="${f1(oy)}" r="46" fill="${p.sun}" opacity=".18"/><circle cx="${f1(ox)}" cy="${f1(oy)}" r="30" fill="${p.sun}" opacity=".3"/><circle cx="${f1(ox)}" cy="${f1(oy)}" r="18" fill="${p.sun}"/>`
    :moon(ox,oy,15,p.sun,n);
  const birds=!p.ink&&kind!=="dunes"?[[.72,.33],[.76,.36],[.795,.32]].map(([x,y])=>`<path d="M${(W*x).toFixed(1)} ${(H*y).toFixed(1)} q4 -4 8 0 q4 -4 8 0" stroke="${p.near}" stroke-width="1.4" fill="none" opacity=".55"/>`).join(""):"";
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H+F}" preserveAspectRatio="none"><defs><linearGradient id="scnSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.top}"/><stop offset=".75" stop-color="${p.hor}"/></linearGradient></defs>
    <rect width="${W}" height="${H+F}" fill="url(#scnSky)"/>${stars}${orb}${birds}${land}</svg>`;
  // the phone's status bar takes the sky's colour
  const tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.setAttribute("content",p.top);
}
function set(kind){try{if(kind==="off")localStorage.removeItem(KEY);else localStorage.setItem(KEY,kind)}catch(e){}
  if(get()==="off"&&window.plannerTheme)window.plannerTheme.apply(); // puts the status bar colour back
  paint(true);document.dispatchEvent(new Event("planner-scene"))}

// Repaint when the header or the scene itself changes size (the To-do sidebar opening or minimizing) (fonts, rotation, the weekday chips), when light or dark changes, and each minute.
document.addEventListener("planner-theme",()=>paint(true));
addEventListener("storage",ev=>{if(ev.key===KEY){paint(true);document.dispatchEvent(new Event("planner-scene"))}});
addEventListener("DOMContentLoaded",()=>{
  const hd=document.querySelector(".hd");
  if(hd&&window.ResizeObserver)new ResizeObserver(()=>paint()).observe(hd);
  addEventListener("resize",()=>paint());
  paint(true);setInterval(()=>paint(),60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)paint()});
});
DP.scene={get,set,kinds:KINDS,paint};
})();
