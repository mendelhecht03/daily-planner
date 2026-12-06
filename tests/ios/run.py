"""Drive the planner in iOS Safari on the iPhone Simulator (macOS only).

Uses Apple's safaridriver, which delivers taps as real single-finger touches.
Steps come from steps.json (or the file given as argv[2]); see README in this folder.
Usage: python3 run.py <url> [steps.json] [udid]
"""
import json, os, subprocess, sys, time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.safari.options import Options

# DRIVER=appium (default): Appium's XCUITest driver taps at the element's spot on the
# screen like a finger (nativeWebTap) and shows the keyboard. DRIVER=safaridriver: Apple's
# driver; lighter, but its taps were unreliable on GitHub's runners.
DRIVER = os.environ.get("DRIVER", "appium")

URL = sys.argv[1]
def load_steps(path):
    """A step {"include": "other.json"} is replaced by that file's steps (path relative to this one)."""
    out = []
    for st in json.load(open(path)):
        if "include" in st:
            out += load_steps(os.path.join(os.path.dirname(path), st["include"]))
        else:
            out.append(st)
    return out
STEPS = load_steps(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "steps.json"))
UDID = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("SIM_UDID")
OUT = os.environ.get("OUT_DIR", "ios-results")
os.makedirs(OUT, exist_ok=True)
log = []

# Records JS errors and what's open, so each step's report says what the tap did.
PROBE = """
if(!window.__iosErr){window.__iosErr=[];window.__iosEv=[];window.__iosT0=performance.now();
 addEventListener('error',e=>__iosErr.push(String(e.message)));
 addEventListener('unhandledrejection',e=>__iosErr.push('promise: '+String(e.reason)));
 const nm=t=>t&&t.nodeType===1?(t.id?'#'+t.id:t.tagName.toLowerCase()+(t.className&&typeof t.className==='string'?'.'+t.className.split(' ')[0]:'')):'doc';
 ['touchstart','touchend','touchcancel','pointerdown','pointerup','pointercancel','click','contextmenu','focusin'].forEach(k=>
  addEventListener(k,e=>__iosEv.push(k+(e.pointerType?'('+e.pointerType+')':'')+' '+nm(e.target)+' @'+Math.round(performance.now()-__iosT0)+'ms'+(e.defaultPrevented?' prevented':'')),true));
 document.addEventListener('selectionchange',()=>{const s=String(getSelection());if(s)__iosEv.push('selected "'+s.slice(0,30)+'" @'+Math.round(performance.now()-__iosT0)+'ms')});}
const o=[...document.querySelectorAll('dialog[open]')].map(d=>d.id||d.className);
const a=document.activeElement;
return {open:o, focused:a&&a!==document.body?(a.id||a.tagName.toLowerCase()+'.'+a.className):null,
 scrollY:Math.round(scrollY), vv:window.visualViewport?Math.round(visualViewport.height):null, errors:__iosErr.splice(0), events:__iosEv.splice(0),
 title:(document.querySelector('h1')||{}).textContent, pressed:[...document.querySelectorAll('[aria-pressed=true]')].map(b=>b.id), btn:(document.getElementById('b')||{}).textContent};
"""

DESCRIBE = """const e=arguments[0],r=e.getBoundingClientRect();
return {text:(e.innerText||e.value||e.getAttribute('aria-label')||'').trim().slice(0,40), x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height)};"""

def visible(sel):
    """First match that is actually on the page (hidden matches can't be tapped)."""
    els = drv.find_elements(By.CSS_SELECTOR, sel)
    for e in els:
        if e.is_displayed():
            return e
    raise RuntimeError(f"no visible match for {sel} ({len(els)} hidden)")

def typ(sel, text):
    """Type on the on-screen keyboard (Appium) into sel, tapping it first if it isn't focused."""
    focused = drv.execute_script("return document.activeElement===document.querySelector(arguments[0])", sel)
    if not focused:
        visible(sel).click()
        time.sleep(0.8)
    if DRIVER != "appium":
        visible(sel).send_keys(text)
        return
    web = drv.current_context
    drv.switch_to.context("NATIVE_APP")
    try:
        drv.execute_script("mobile: keys", {"keys": list(text)})
    finally:
        drv.switch_to.context(web)

def swipe(sel, dy, dx=0):
    """Drag a finger dy CSS px down (negative: up) and dx px right (negative: left) from near the top
    of sel, like a quick swipe. A sideways swipe starts off-centre so it stays on the element."""
    el = visible(sel)
    r = drv.execute_script(DESCRIBE, el)
    web = drv.current_context
    drv.switch_to.context("NATIVE_APP")
    try:
        from selenium.webdriver.common.actions.action_builder import ActionBuilder
        from selenium.webdriver.common.actions.pointer_input import PointerInput
        from selenium.webdriver.common.actions import interaction
        wv = drv.find_element(By.XPATH, "//XCUIElementTypeWebView").rect
        x = int(wv["x"] + r["x"] + r["w"] / 2 - dx / 2); y = int(wv["y"] + r["y"] + min(r["h"] / 2, 20))
        ab = ActionBuilder(drv, mouse=PointerInput(interaction.POINTER_TOUCH, "finger"))
        f = ab.pointer_action
        f.move_to_location(x, y).pointer_down()
        for k in range(1, 9):
            f.move_to_location(int(x + dx * k / 8), int(y + dy * k / 8))
            f.pause(0.03)
        f.pointer_up()
        ab.perform()
    finally:
        drv.switch_to.context(web)
    return r

def shot(name):
    path = os.path.join(OUT, f"{name}.png")
    if UDID:  # whole phone screen, Safari's toolbars included
        subprocess.run(["xcrun", "simctl", "io", UDID, "screenshot", path], check=False, capture_output=True)
    else:
        drv.save_screenshot(path)
    return path

def start():
    if DRIVER == "appium":
        from appium import webdriver as appium_webdriver
        from appium.options.ios import XCUITestOptions
        o = XCUITestOptions()
        o.browser_name = "Safari"
        o.udid = UDID
        o.set_capability("appium:nativeWebTap", True)
        o.set_capability("appium:safariIgnoreFraudWarning", True)
        o.set_capability("appium:wdaLaunchTimeout", 600000)
        o.set_capability("appium:newCommandTimeout", 600)
        return appium_webdriver.Remote("http://127.0.0.1:4723", options=o)
    o = Options()
    o.set_capability("platformName", "iOS")
    o.set_capability("safari:useSimulator", True)
    if UDID:
        o.set_capability("safari:deviceUDID", UDID)
    return webdriver.Safari(options=o)

drv = None
# Safari on a fresh simulator is sometimes slow to show up to the driver: restart it and retry.
for attempt in range(5):
    try:
        drv = start()
        break
    except Exception as e:
        print(f"session attempt {attempt + 1} failed: {str(e).splitlines()[0][:200]}")
        if UDID:
            subprocess.run(["xcrun", "simctl", "terminate", UDID, "com.apple.mobilesafari"], capture_output=True)
            subprocess.run(["xcrun", "simctl", "launch", UDID, "com.apple.mobilesafari"], capture_output=True)
        time.sleep(20)
if not drv:
    sys.exit("Could not start a Safari session on the simulator")

failed = 0
try:
    ctl = os.environ.get("CONTROL_URL")
    if ctl:  # same driver, a bare button: tells driver problems apart from app problems
        drv.get(ctl); time.sleep(2); drv.execute_script(PROBE)
        for n in range(2):
            visible("#b").click(); time.sleep(1)
        c = drv.execute_script(PROBE)
        c["shot"] = shot("00-control")
        log.append({"step": "control", **c}); print(json.dumps(log[-1]))
    drv.get(URL)
    time.sleep(3)
    drv.execute_script(PROBE)
    for i, st in enumerate(STEPS):
        if "note" in st and len(st) == 1:
            continue
        entry = {"step": i, **st}
        try:
            if "tap" in st:
                el = visible(st["tap"])
                # A finger can only tap what's on screen: scroll it into view first, like a person would.
                drv.execute_script("const r=arguments[0].getBoundingClientRect();if(r.top<60||r.bottom>innerHeight-90)arguments[0].scrollIntoView({block:'center'})", el)
                time.sleep(0.6)
                entry["target"] = drv.execute_script(DESCRIBE, el)
                el.click()  # safaridriver turns this into a real touch
            if "swipe" in st:
                entry["target"] = swipe(st["swipe"], st.get("dy", 0 if "dx" in st else 300), st.get("dx", 0))
            if "type" in st:
                typ(st["type"], st["text"])
            if "js" in st:
                entry["js_result"] = drv.execute_script(st["js"])
            time.sleep(st.get("wait", 1.2))
            entry["state"] = drv.execute_script(PROBE)
            entry["ok"] = True
        except Exception as e:
            entry["ok"] = False
            entry["error"] = str(e).splitlines()[0]
            failed += 1
        if "shot" in st:
            entry["screenshot"] = shot(st["shot"])
        print(json.dumps(entry))
        log.append(entry)
finally:
    json.dump({"url": URL, "steps": log, "failed": failed}, open(os.path.join(OUT, "report.json"), "w"), indent=2)
    drv.quit()
sys.exit(1 if failed else 0)
