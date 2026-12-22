"""python dev/look.py yard:8 cedar:20 ... : drives there with the scripted driver and saves pictures in dev/out. Options: phone, wide, level=N, menu"""
import sys
from edge import Page, ROOT
a = sys.argv[1:]; phone = "phone" in a; land = "land" in a; size = (390, 844) if phone else (844, 390) if land else (1366, 768); lv = next((x[6:] for x in a if x.startswith("level=")), "3")
with Page("index.html", size, mobile=phone or land) as p:
    p.wait("window.LS&&LS.ready", 40); p.js(f"LS.save.set.motion='full'; LS.manual=true; LS.view.auto=false; LS.view.setLevel({lv}); 1")
    if "panels" in a:
        for q in ("settings", "pause"): p.js(f"LS.begin('harbour'); LS.go(.3,30); LS.pause(); if('{q}'==='settings')document.querySelector('#pause [data-go]').click(); 1"); p.shot(ROOT / f"dev/out/{q}{'-phone' if phone else '-land' if land else ''}.jpg"); p.js("LS.resume();LS.menu()")
    if "menu" in a: p.js("LS.go(6,30)"); p.shot(ROOT / f"dev/out/menu{'-phone' if phone else '-land' if land else ''}.jpg")
    for x in a:
        if ":" not in x: continue
        c, *ts = x.split(":"); p.js(f"LS.auto={'{keys:true}' if 'keys' in a else 'true'}; LS.begin('{c}'); 1"); t = 0
        for s in ts:
            if s == "end": p.js("LS.view.setLevel(0)"); p.js("(()=>{let n=0; while(LS.state==='play'&&n++<3000) LS.tick(1/15); LS.go(6,10)})()"); p.js(f"LS.view.setLevel({lv}); LS.go(.5,30)")
            else: p.js(f"LS.view.setLevel(0); LS.go({max(0, float(s) - t - 1.2)},15); LS.view.setLevel({lv}); LS.go(1.2,40)"); t = float(s)
            print(c, s, p.js("[LS.run.score,LS.run.pot|0,LS.run.heat.toFixed(2),LS.view.calls,LS.view.tris,LS.view.smoke.live].join(' ')")); p.shot(ROOT / f"dev/out/{c}-{s}{'-phone' if phone else '-land' if land else ''}.jpg")
    print("\n".join(l[:900] for l in p.logs) or "no console messages")
