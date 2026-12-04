"""Drive the planner in iOS Safari on the iPhone Simulator (macOS only).

Uses Apple's safaridriver, which delivers taps as real single-finger touches.
Steps come from steps.json (or the file given as argv[2]); see README in this folder.
Usage: python3 run.py <url> [steps.json] [udid]
"""
import json, os, subprocess, sys, time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.safari.options import Options

URL = sys.argv[1]
STEPS = json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "steps.json")))
UDID = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("SIM_UDID")
OUT = os.environ.get("OUT_DIR", "ios-results")
os.makedirs(OUT, exist_ok=True)
log = []

# Records JS errors and what's open, so each step's report says what the tap did.
PROBE = """
if(!window.__iosErr){window.__iosErr=[];addEventListener('error',e=>__iosErr.push(String(e.message)));
 addEventListener('unhandledrejection',e=>__iosErr.push('promise: '+String(e.reason)));}
const o=[...document.querySelectorAll('dialog[open]')].map(d=>d.id||d.className);
const a=document.activeElement;
return {open:o, focused:a&&a!==document.body?(a.id||a.tagName.toLowerCase()+'.'+a.className):null,
 scrollY:Math.round(scrollY), vv:window.visualViewport?Math.round(visualViewport.height):null, errors:__iosErr.splice(0)};
"""

def shot(name):
    path = os.path.join(OUT, f"{name}.png")
    if UDID:  # whole phone screen, Safari's toolbars included
        subprocess.run(["xcrun", "simctl", "io", UDID, "screenshot", path], check=False, capture_output=True)
    else:
        drv.save_screenshot(path)
    return path

opts = Options()
opts.set_capability("platformName", "iOS")
opts.set_capability("safari:useSimulator", True)
if UDID:
    opts.set_capability("safari:deviceUDID", UDID)
drv = None
for attempt in range(3):
    try:
        drv = webdriver.Safari(options=opts)
        break
    except Exception as e:
        print(f"session attempt {attempt + 1} failed: {e}")
        time.sleep(10)
if not drv:
    sys.exit("Could not start a Safari session on the simulator")

failed = 0
try:
    drv.get(URL)
    time.sleep(3)
    drv.execute_script(PROBE)
    for i, st in enumerate(STEPS):
        if "note" in st and len(st) == 1:
            continue
        entry = {"step": i, **st}
        try:
            if "tap" in st:
                el = drv.find_element(By.CSS_SELECTOR, st["tap"])
                el.click()  # safaridriver turns this into a real touch
            if "type" in st:
                drv.find_element(By.CSS_SELECTOR, st["type"]).send_keys(st["text"])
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
