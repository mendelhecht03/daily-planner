/* Scene: an optional landscape behind the header (Hills, Peaks or Dunes). The sky, sun or moon, stars and land
   change colour with the real clock, from dawn at 5 AM to night at 11 PM. Picked under ⋯ → Appearance and
   remembered on this device, like light or dark. Drawn as one inline SVG (vector, so it stays sharp on any screen); it repaints once a minute. */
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
// One ridge line as points every few pixels, left to right. Hills roll (several sine waves on top of each other),
// peaks are jagged (a few big summits, then each slope is split again and again with a little random kink, so the
// edge looks rocky at any size), dunes have soft windward sides and sharp crests.
function ridgePts(kind,W,base,amp,layer){
  seed=11+layer*97;rnd();
  if(kind==="peaks"){const key=[];let x=-60,up=true;
    while(x<W+80){key.push([x,up?base-amp*(.4+rnd()*.6):base-amp*rnd()*.3,up]);x+=up?(26+rnd()*58)*(1+layer*.18):(20+rnd()*44)*(1+layer*.18);up=!up}
    const out=[];
    for(let i=0;i<key.length-1;i++){let seg=[key[i],key[i+1]];
      for(let lv=0;lv<4;lv++){const nx=[];for(let j=0;j<seg.length-1;j++){const A=seg[j],B=seg[j+1],len=Math.hypot(B[0]-A[0],B[1]-A[1]);
        nx.push(A,[(A[0]+B[0])/2+(rnd()-.5)*len*.08,(A[1]+B[1])/2+(rnd()-.5)*len*.13])}nx.push(seg[seg.length-1]);seg=nx}
      out.push(...seg.slice(0,-1))}
    out.push(key[key.length-1]);return {pts:out,key}}
  const ph=rnd()*6,ph2=rnd()*6,ph3=rnd()*6,f1=(kind==="dunes"?.0085:.011)*(1+layer*.22),pts=[];
  for(let x=-10;x<=W+10;x+=3){let y;
    if(kind==="dunes"){const s=Math.sin(x*f1+ph),c=Math.cos(x*f1+ph);
      // a crest leans downwind: the curve is pushed sideways so one side is long and gentle, the other short and steep
      const sk=Math.sin(x*f1+ph-.55*c);y=base-amp*(.42+.42*Math.pow((sk+1)/2,1.7)+.12*Math.sin(x*f1*2.6+ph2)*.5)}
    else y=base-amp*(.55+.27*Math.sin(x*f1+ph)+.12*Math.sin(x*f1*2.3+ph2)+.05*Math.sin(x*f1*5.1+ph3));
    pts.push([x,y])}
  return {pts,key:null};
}
const P=v=>v.toFixed(1),line=pts=>pts.map((q,i)=>(i?" L":"M")+P(q[0])+" "+P(q[1])).join("");
const yAt=(pts,x)=>{let i=1;while(i<pts.length-1&&pts[i][0]<x)i++;const A=pts[i-1],B=pts[i],f=(x-A[0])/((B[0]-A[0])||1);return A[1]+(B[1]-A[1])*Math.min(1,Math.max(0,f))};
// Small pines along a ridge, in loose groups, all in the ridge's own colour so they read as one silhouette.
function pines(pts,W,size,dens,layer){
  seed=7000+layer*131;let d="",x=rnd()*40;
  while(x<W+10){if(rnd()<dens){const n=1+Math.floor(rnd()*4);
      for(let k=0;k<n;k++){const h=size*(.6+rnd()*.7),w=h*.36,tx=x+k*w*1.1,ty=yAt(pts,tx)+1.5;
        d+=`M${P(tx-w*.08)} ${P(ty)}V${P(ty-h*.2)}L${P(tx-w)} ${P(ty-h*.2)}L${P(tx-w*.45)} ${P(ty-h*.5)}L${P(tx-w*.75)} ${P(ty-h*.5)}L${P(tx)} ${P(ty-h)}L${P(tx+w*.75)} ${P(ty-h*.5)}L${P(tx+w*.45)} ${P(ty-h*.5)}L${P(tx+w)} ${P(ty-h*.2)}L${P(tx+w*.08)} ${P(ty-h*.2)}V${P(ty)}Z`}
      x+=n*size*.45+20+rnd()*60}else x+=30+rnd()*90}
  return d;
}
// Where the day is: 5 AM is 0, 11 PM is 1; the small hours stay night.
const dayT=()=>{const n=new Date(),m=n.getHours()*60+n.getMinutes();return m<300?1:Math.min(1,(m-300)/1080)};
const SUNRISE=360,SUNSET=1110; // 6 AM and 6:30 PM (when the sky's sunset colours end), in minutes after midnight
// The path the sun and moon take: u 0 is rising behind the land on the left, .5 is the top of the sky, 1 is setting on the right.
const arc=(u,W,H)=>({x:W*(.06+.88*u),y:H*.64-Math.sin(Math.PI*Math.min(1,Math.max(0,u)))*H*.5});
// Stars on a wide field (each seeded far apart and stirred twice: neighbouring seeds used to give every star the same x,
// which stacked them all in one column at the left edge) that turns about a point far below the land, so through the night they wheel slowly
// from left to right, as the real sky does. Most are fine pinpricks; a few bright ones carry a soft glow, and a faint band of
// light crosses the sky when it is fully dark. About one in six twinkles (not when reduced motion is on; see planner.css).
function skyStars(W,H,bright,u){
  const n=Math.round(Math.min(320,Math.max(90,W*H/1500))),px=W*.5,py=H*2.2,a=(u-.5)*36;let out="",glow="";
  for(let i=0;i<n;i++){seed=(500+i)*7919%2147483647;rnd();rnd();const x=-W*.6+rnd()*W*2.2,y=-H*.15+rnd()*H*.8,m=rnd(),big=m>.955,
    r=big?1.05+rnd()*.5:.28+Math.pow(rnd(),2)*.75,o=bright*(big?.95:.3+rnd()*.6),tw=rnd()<.17;
    if(big)glow+=`<circle cx="${P(x)}" cy="${P(y)}" r="${P(r*5)}" fill="url(#scnStar)" opacity="${o.toFixed(2)}"/>`;
    out+=`<circle${tw?` class="scene__tw" style="animation-delay:-${(rnd()*4).toFixed(1)}s"`:""} cx="${P(x)}" cy="${P(y)}" r="${r.toFixed(2)}" fill="#fff" opacity="${o.toFixed(2)}"/>`}
  const band=bright>.6?`<ellipse cx="${P(W*.5)}" cy="${P(H*.2)}" rx="${P(W*.9)}" ry="${P(H*.16)}" transform="rotate(-9 ${P(W*.5)} ${P(H*.2)})" fill="url(#scnBand)" opacity="${((bright-.6)*1.6).toFixed(2)}"/>`:"";
  return `<g transform="rotate(${a.toFixed(2)} ${P(px)} ${P(py)})">${band}${glow}${out}</g>`;
}
// The moon in tonight's real phase: 0 is new, .5 is full. Counted from a known new moon (6 Jan 2000, 18:14 UTC).
const moonPhase=d=>{const p=((d.getTime()-Date.UTC(2000,0,6,18,14))/864e5/29.530589)%1;return p<0?p+1:p};
function moon(x,y,r,col,d){
  const ph=moonPhase(d),lit=ph<.5,k=Math.cos(2*Math.PI*ph),rx=Math.abs(k)*r,X=P(x),Y=P(y);
  // the lit side is a half circle; the terminator is half an ellipse that bulges toward or away from it
  const side=lit?1:0,term=(k>0)!==lit?1:0,full=1-Math.abs(k)*(k>0?1:0);
  const shape=`M${X} ${P(y-r)} A${r} ${r} 0 0 ${side} ${X} ${P(y+r)} A${P(rx)} ${r} 0 0 ${term} ${X} ${P(y-r)}Z`;
  // a wide soft halo (brighter near full moon), the dark part of the disc faintly lit, then the lit part with a few soft grey seas
  return `<circle cx="${X}" cy="${Y}" r="${r*7}" fill="url(#scnGlow)" opacity="${(.35+.45*(1-Math.abs(.5-ph)*2)).toFixed(2)}"/>`+
    `<circle cx="${X}" cy="${Y}" r="${r}" fill="${col}" opacity=".13"/><clipPath id="scnMoon"><path d="${shape}"/></clipPath>`+
    `<g clip-path="url(#scnMoon)"><circle cx="${X}" cy="${Y}" r="${r}" fill="${col}"/>`+
    `<circle cx="${P(x-r*.3)}" cy="${P(y-r*.25)}" r="${P(r*.28)}" fill="#8a90a8" opacity=".18"/><circle cx="${P(x+r*.25)}" cy="${P(y+r*.2)}" r="${P(r*.36)}" fill="#8a90a8" opacity=".14"/><circle cx="${P(x+r*.35)}" cy="${P(y-r*.4)}" r="${P(r*.16)}" fill="#8a90a8" opacity=".16"/></g>`;
}
// Soft clouds: each is a few overlapping blurred-edge ovals (radial gradients, so they stay smooth at any zoom) that
// drift a little to and fro. Lit warm at dawn and dusk, white by day, dim blue-grey at night.
function clouds(W,H,col,op,kind){
  seed=kind==="dunes"?4242:kind==="peaks"?3131:2121;const n=kind==="dunes"?2:3+Math.round(W/700);let out="";
  for(let i=0;i<n;i++){const cx=W*(.08+(i+rnd()*.6)/n*.92),cy=H*(.1+rnd()*.28),w=90+rnd()*150,dur=140+rnd()*120,ph=(Date.now()/1000)%dur;
    let g="";const puffs=4+Math.floor(rnd()*4);
    for(let j=0;j<puffs;j++){const px=cx+(j/(puffs-1)-.5)*w+(rnd()-.5)*20,py=cy+(rnd()-.5)*8-(1-Math.abs(j/(puffs-1)-.5)*2)*6,rx=w*(.18+rnd()*.16),ry=rx*(.28+rnd()*.14);
      g+=`<ellipse cx="${P(px)}" cy="${P(py)}" rx="${P(rx)}" ry="${P(ry)}" fill="url(#scnCl)"/>`}
    out+=`<g class="scene__cl" style="animation-duration:${dur.toFixed(0)}s;animation-delay:-${ph.toFixed(0)}s" opacity="${(op*(.6+rnd()*.4)).toFixed(2)}">${g}</g>`}
  return out;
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
  const H2=H+F,hz=H*.6,lowSun=isSun?Math.max(0,1-Math.sin(Math.PI*u)*2.2):0; // lowSun: 1 at sunrise and sunset, 0 by mid-morning
  // Land: six layers, far to near. The far ones take on the sky's horizon colour (air between you and them), and each
  // fades a little toward the horizon colour at its foot, like mist lying in the valleys. At night there is less of both,
  // so the land reads as dark silhouettes against the sky.
  const N=6,bases=[.54,.62,.7,.79,.89,1],amps=kind==="peaks"?[78,64,52,42,34,28]:kind==="dunes"?[40,38,36,34,32,30]:[52,46,40,34,30,26];
  let land="",grads="";
  for(let i=0;i<N;i++){const dep=i/(N-1),base=H*bases[i],amp=amps[i]*Math.min(1.25,Math.max(.7,H/230));
    const {pts,key}=ridgePts(kind,W,base,amp,i);
    const fog=1-.55*p.st,c=mix(mix(p.far,p.near,Math.pow(dep,1.15-.45*p.st)),p.hor,.2*fog*(1-dep)*(1-dep)),foot=mix(c,p.hor,(.18*(1-dep)+.03)*fog);
    grads+=`<linearGradient id="scnL${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${P(base-amp)}" x2="0" y2="${P(base+amp*.6)}"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${foot}"/></linearGradient>`;
    let lay=`<path d="${line(pts)} L${W+80} ${P(H2+40)} L-80 ${P(H2+40)}Z" fill="url(#scnL${i})"/>`;
    // peaks: the face of each summit turned away from the sun sits in shade, and the far summits catch a little snow
    if(key&&i<5){const away=ox<W/2?1:-1;let sh="";
      for(let k=0;k<key.length-1;k++){if(!key[k][2])continue;const pk=key[k],v=key[k+away]||key[k+1];if(!v)continue;
        const seg=pts.filter(q=>away>0?q[0]>=pk[0]&&q[0]<=v[0]:q[0]<=pk[0]&&q[0]>=v[0]);if(seg.length<2)continue;
        sh+=line(away>0?seg:seg.reverse())+` L${P(pk[0]+(v[0]-pk[0])*.18)} ${P(base+amp*.5)}Z`}
      lay+=`<path d="${sh}" fill="#0b0d1c" opacity="${(.08+.06*dep).toFixed(2)}"/>`;
      if(i<2&&!dark){const snow=mix("#ffffff",p.hor,.25+.4*p.st);let sd="";
        for(const pk of key){if(!pk[2]||pk[1]>base-amp*.72)continue;const lim=pk[1]+amp*.16;
          const near=pts.filter(q=>Math.abs(q[0]-pk[0])<amp*.6);const L=near.filter(q=>q[0]<=pk[0]),R=near.filter(q=>q[0]>=pk[0]);
          const l=[];for(let j=L.length-1;j>=0&&L[j][1]<lim;j--)l.unshift(L[j]);const r=[];for(let j=0;j<R.length&&R[j][1]<lim;j++)r.push(R[j]);
          if(l.length+r.length<3)continue;const all=l.concat(r.slice(1));
          // a ragged snow line: zig-zag back under the summit
          let back="";for(let j=all.length-1;j>=0;j-=2){back+=` L${P(all[j][0])} ${P(Math.min(lim,all[j][1]+amp*(.05+((j*37)%7)/70)))}`}
          sd+=line(all)+back+"Z"}
        lay+=`<path d="${sd}" fill="${snow}" opacity="${(.55-.2*i).toFixed(2)}"/>`}}
    // a thin line of light along the far ridges when the sun is low, or along the near dunes' crests by day
    if(isSun&&(lowSun>.05&&i<3||kind==="dunes"&&i>2))lay+=`<path d="${line(pts)}" fill="none" stroke="${p.sun}" stroke-width="${kind==="dunes"?1:1.2}" stroke-linejoin="round" opacity="${(kind==="dunes"&&i>2?.32:.5*lowSun*(1-dep)).toFixed(2)}"/>`;
    if(kind!=="dunes"&&i>=3)lay+=`<path d="${pines(pts,W,(kind==="peaks"?9:8)+i*3.2,kind==="peaks"?.55:.32,i)}" fill="url(#scnL${i})"/>`;
    land+=lay}
  const stars=p.st>0?skyStars(W,H,p.st,isSun?0:u):"";
  const orb=isSun?`<circle cx="${P(ox)}" cy="${P(oy)}" r="${P(Math.max(W,H)*.42)}" fill="url(#scnGlow)" opacity="${(.5+.35*lowSun).toFixed(2)}"/><circle cx="${P(ox)}" cy="${P(oy)}" r="40" fill="url(#scnGlow)"/><circle cx="${P(ox)}" cy="${P(oy)}" r="17" fill="url(#scnDisc)"/>`
    :moon(ox,oy,13,p.sun,n);
  // a warm wash along the horizon under a low sun, widest where the sun is
  const wash=isSun&&lowSun>0?`<ellipse cx="${P(ox)}" cy="${P(hz)}" rx="${P(W*.6)}" ry="${P(H*.32)}" fill="url(#scnGlow)" opacity="${(.7*lowSun).toFixed(2)}"/>`:"";
  const night=!isSun,clCol=night?mix(p.top,"#c9d2f0",.18):mix("#ffffff",p.sun,.25+.55*lowSun),clOp=night?.35+.25*(1-p.st):(dark?.55:.85);
  const cl=clouds(W,H,clCol,clOp,kind);
  // a small flock, by day, away from the sun
  seed=99;const bx=ox<W/2?.62:.24;
  const birds=isSun&&!p.ink&&kind!=="dunes"?[0,1,2,3,4].map(i=>{const s=.7+rnd()*.6,x=W*(bx+i*.022+rnd()*.012),y=H*(.3+(i%2)*.035+rnd()*.03);
    return `<path d="M${P(x)} ${P(y)} q${P(3*s)} ${P(-3.6*s)} ${P(6.5*s)} ${P(-.4*s)} q${P(3.5*s)} ${P(-3.2*s)} ${P(6.5*s)} ${P(.4*s)}" stroke="${mix(p.near,p.top,.25)}" stroke-width="${P(1.1*s)}" stroke-linecap="round" fill="none" opacity=".6"/>`}).join(""):"";
  // the sky: four stops from the top down to a pale band at the horizon, rather than two
  const mid=mix(p.top,p.hor,.45),low=mix(p.top,p.hor,.82),glowC=isSun?p.sun:mix(p.sun,p.top,.35);
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H2}" preserveAspectRatio="none" shape-rendering="geometricPrecision"><defs>
    <linearGradient id="scnSky" x1="0" y1="0" x2="0" y2="${P(hz+20)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${p.top}"/><stop offset=".45" stop-color="${mid}"/><stop offset=".8" stop-color="${low}"/><stop offset="1" stop-color="${mix(p.hor,"#ffffff",dark?.02:.12)}"/></linearGradient>
    <radialGradient id="scnGlow"><stop offset="0" stop-color="${glowC}" stop-opacity=".75"/><stop offset=".25" stop-color="${glowC}" stop-opacity=".32"/><stop offset=".6" stop-color="${glowC}" stop-opacity=".08"/><stop offset="1" stop-color="${glowC}" stop-opacity="0"/></radialGradient>
    <radialGradient id="scnDisc" cx=".42" cy=".4" r=".65"><stop offset="0" stop-color="${mix(p.sun,"#ffffff",.6)}"/><stop offset="1" stop-color="${p.sun}"/></radialGradient>
    <radialGradient id="scnStar"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="scnBand"><stop offset="0" stop-color="#dfe6ff" stop-opacity=".16"/><stop offset=".6" stop-color="#dfe6ff" stop-opacity=".05"/><stop offset="1" stop-color="#dfe6ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="scnCl"><stop offset="0" stop-color="${clCol}" stop-opacity=".9"/><stop offset=".55" stop-color="${clCol}" stop-opacity=".5"/><stop offset="1" stop-color="${clCol}" stop-opacity="0"/></radialGradient>${grads}</defs>
    <rect width="${W}" height="${H2}" fill="url(#scnSky)"/>${stars}${wash}${orb}${cl}${birds}${land}</svg>`;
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
