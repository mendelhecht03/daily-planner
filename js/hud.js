/* Viewport HUD for iPhone testing. Loaded only when the URL has ?hud (see index.html), never for normal use.
   It prints the numbers that iOS keyboard and layout bugs depend on in a small box at the top of the screen,
   so a screenshot from a cloud iPhone (where the test tool can't read the page or run JavaScript) shows them.
   Lines turn red when something looks wrong: Safari zoomed in, or the focused field is under 16px (which makes
   iOS zoom on tap). window.__hud() returns the same numbers as an object for tools that can run JavaScript. */
(function(){
  if(!/[?&]hud\b/.test(location.search))return;
  if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",start);return}start();
  function start(){
  const vv=window.visualViewport,root=document.documentElement;
  // Elements sized with the units under test, so their real heights can be read back.
  const probe=css=>{const d=document.createElement("div");d.setAttribute("aria-hidden","true");
    d.style.cssText="position:fixed;left:0;top:0;width:0;visibility:hidden;pointer-events:none;"+css;document.body.appendChild(d);return d};
  const pDvh=probe("height:100dvh"),pSvh=probe("height:100svh"),pLvh=probe("height:100lvh"),
    pSafe=probe("padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)"),
    pBot=probe("top:auto;bottom:0;height:0");
  const box=document.createElement("pre");box.id="hud";box.setAttribute("aria-hidden","true");
  box.style.cssText="position:fixed;z-index:2147483647;top:calc(env(safe-area-inset-top,0px) + 4px);left:4px;right:4px;margin:0;padding:6px 8px;"+
    "font:600 11px/1.35 ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.78);border-radius:8px;pointer-events:none;white-space:pre-wrap";
  document.body.appendChild(box);
  const h=el=>Math.round(el.getBoundingClientRect().height);
  function read(){
    const cs=getComputedStyle(pSafe),a=document.activeElement,typing=a&&a.matches&&a.matches("input,textarea,select,[contenteditable]");
    const fs=typing?parseFloat(getComputedStyle(a).fontSize):null;
    return {
      inner:innerWidth+"x"+innerHeight,
      vv:vv?{w:Math.round(vv.width),h:Math.round(vv.height),top:Math.round(vv.offsetTop),scale:+vv.scale.toFixed(3)}:null,
      dvh:h(pDvh),svh:h(pSvh),lvh:h(pLvh),fixedBottom:Math.round(pBot.getBoundingClientRect().bottom),
      kb:root.style.getPropertyValue("--kb")||"0px",kbOpen:root.classList.contains("kb-open"),
      safe:[cs.paddingTop,cs.paddingRight,cs.paddingBottom,cs.paddingLeft].map(parseFloat).join(" "),
      scrollY:Math.round(scrollY),
      focus:typing?(a.tagName.toLowerCase()+(a.id?"#"+a.id:"")+(a.name?"[name="+a.name+"]":"")):(a&&a!==document.body?a.tagName.toLowerCase():"-"),
      focusFontPx:fs,
      standalone:!!(navigator.standalone||matchMedia("(display-mode: standalone)").matches),
      ios:(navigator.userAgent.match(/OS (\d+)[._](\d+)/)||[]).slice(1).join(".")||"-"
    };
  }
  let queued=false;
  function draw(){queued=false;const r=read(),bad=s=>"❌ "+s;
    const lines=[
      "inner "+r.inner+"  scrollY "+r.scrollY+"  iOS "+r.ios+(r.standalone?"  PWA":""),
      r.vv?(r.vv.scale>1.01?bad:String)("vv "+r.vv.w+"x"+r.vv.h+" top "+r.vv.top+" scale "+r.vv.scale):"vv n/a",
      "dvh "+r.dvh+"  svh "+r.svh+"  lvh "+r.lvh+"  fixedBottom "+r.fixedBottom,
      "--kb "+r.kb+(r.kbOpen?" (kb-open)":"")+"  safe t/r/b/l "+r.safe,
      r.focusFontPx==null?"focus "+r.focus:(r.focusFontPx<16?bad:String)("focus "+r.focus+" font "+r.focusFontPx+"px")
    ];
    box.textContent=lines.join("\n");box.style.outline=lines.some(l=>l.startsWith("❌"))?"2px solid #ff453a":"none";
  }
  const later=()=>{if(!queued){queued=true;requestAnimationFrame(draw)}};
  if(vv){vv.addEventListener("resize",later);vv.addEventListener("scroll",later)}
  ["resize","scroll","focusin","focusout","orientationchange"].forEach(e=>addEventListener(e,later,{passive:true}));
  // The keyboard animates in; re-read a few times after focus changes so the box settles on the final numbers.
  addEventListener("focusin",()=>[150,400,800].forEach(t=>setTimeout(later,t)));
  addEventListener("focusout",()=>[150,400,800].forEach(t=>setTimeout(later,t)));
  window.__hud=read;draw();
  }
})();
