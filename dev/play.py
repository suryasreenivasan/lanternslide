"""python dev/play.py : plays the real page with real key events: the lesson, restart, pause, settings, results, saving, ghost, with "phone": touch and gamepad. With "loading": the loading screen and what it says when something fails. With road names (harbour terrace ...): plays those roads to the end."""
import json, sys, time
from edge import Page
bad = 0; sys.stdout.reconfigure(encoding="utf-8")
def ok(name, good, note=""):
    global bad; bad += not good; print("ok  " if good else "FAIL", name, "|", note, flush=True)
DRIVE = """window.keys={};window.flush=()=>{const g=LS.view.rd.getContext();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4))};window.press=(c,d)=>{if(!!keys[c]===!!d)return;keys[c]=d;dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c,bubbles:true}))};
window.playKeys=async(max=80)=>{const {makeDriver,drive}=await import('/js/driver.js');const D=makeDriver({keys:true});const tips=[];let t=0;LS.tick(1/30);tips.push(document.querySelector('#tip').textContent);while(LS.state==='play'&&t<max){const i=drive(D,LS.run,1/30);press('ArrowLeft',i.steer>0);press('ArrowRight',i.steer<0);press('ArrowUp',i.throttle>0);press('ArrowDown',i.brake>0);press('Space',i.hand>0);LS.tick(1/30);t+=1/30;const e=document.querySelector('#tip');if(e.classList.contains('on')&&tips.at(-1)!==e.textContent)tips.push(e.textContent)}for(const k in keys)press(k,0);LS.go(3,10);return tips}"""
def desk():
    with Page("index.html") as p:
        p.wait("window.LS&&LS.ready", 40); p.js("LS.manual=true;LS.view.auto=false;LS.view.setLevel(0);1"); p.js(DRIVE)
        ok("opens on the hairpin picture", p.js("LS.state==='intro'&&document.querySelector('#intro').classList.contains('on')")); p.js("LS.go(5,30)"); ok("the title lights up letter by letter", p.js("document.querySelectorAll('#intro h1 i.lit').length") == 12)
        p.js("press('Enter',1);press('Enter',0)"); ok("any key leads to the menu with ten roads", p.js("LS.state==='menu'&&document.querySelectorAll('#courses button').length===10"))
        p.js("document.querySelector('#go').click()"); ok("Drive starts First Light", p.js("LS.state+LS.run.course.def.id") == "playyard")
        tips = p.js("playKeys()"); ok("the lesson walks through its tips", len(tips) >= 6 and "to go" in tips[0], f"{len(tips)} tips: " + " / ".join(t[:26] for t in tips))
        r = p.js("({s:LS.state,sc:LS.run.score,m:LS.run.medal,l:LS.run.litCount,b:LS.save.best.yard,t:document.querySelector('#rscore').textContent,k:document.querySelector('#result').classList.contains('on')})"); ok("finishing shows the result and saves it", r["s"] == "result" and r["k"] and r["b"]["score"] == r["sc"], f"{r['t']} points, medal {r['m']}, ghost {len(json.dumps(r['b']['ghost'])) // 1024} kB")
        ms = p.js("(()=>{flush();const t=performance.now();press('KeyR',1);press('KeyR',0);LS.tick(1/60);flush();return performance.now()-t})()"); ok("R restarts in under half a second", ms < 500 and p.js("LS.state==='play'&&LS.run.t===0&&LS.run.score===0"), f"{ms:.0f} ms")
        p.js("press('ArrowUp',1);LS.go(4,30)"); ok("the see-through car drives along on the first road", p.js("LS.view.ghost.root.visible")); before = p.js("LS.run.t")
        p.js("press('Escape',1);press('Escape',0);LS.go(1,30)"); ok("Escape pauses and time stops", p.js("LS.state") == "pause" and p.js("LS.run.t") == before)
        p.js("press('Escape',1);press('Escape',0);press('ArrowUp',0);LS.go(.5,30)"); ok("and carries on", p.js("LS.state==='play'") and p.js("LS.run.t") > before)
        p.js("""LS.restart();press('ArrowUp',1);press('ArrowRight',1);LS.go(3,30);window.sp0=LS.run.car.speed;press('ArrowRight',0);LS.go(9,30);press('ArrowUp',0)"""); ok("driving into the wall never leaves you stuck", p.js("LS.run.car.speed>3||LS.run.pos.s>60"), p.js("LS.run.pos.s|0"))
        p.js("LS.pause();document.querySelector('#pause [data-go]').click();const m=document.querySelector('#music');m.value=.2;m.dispatchEvent(new Event('input'));document.querySelector('#back').click();1"); ok("settings open from pause, save, and go back", p.js("document.querySelector('#pause').classList.contains('on')&&LS.save.set.music===.2"))
        r = p.js("(()=>{LS.begin('harbour');LS.go(2,30);const a=LS.view.mode;press('KeyV',1);press('KeyV',0);LS.go(.1,30);const b=LS.view.mode,s=LS.save.set.cam;press('KeyV',1);press('KeyV',0);LS.go(.1,30);return [a,b,s,LS.view.mode]})()"); ok("V moves the camera to the bonnet and back, and it is remembered", r == ["chase", "bonnet", "1", "chase"], r)
        r = p.js("LS.save.looks.map((l,i)=>{LS.view.setCar(l,i);const c=LS.view.car;c.shell.children[0].geometry.computeBoundingBox();const b=c.shell.children[0].geometry.boundingBox;return [+(b.max.z-b.min.z).toFixed(2),+(-b.min.x-b.max.x).toFixed(3),c.info.roof]})"); ok("six different bodies, each longer and lower than the last, the same on both sides", all(a[0] < b[0] and a[2] > b[2] for a, b in zip(r, r[1:])) and all(abs(a[1]) < .002 for a in r), r); p.js("LS.view.setCar(LS.save.looks[1],1)")
        # each road gives you its own car, and only a worse one can be picked instead
        p.js("LS.menu();LS.pick('lake');LS.go(.2,10)"); ok("the road picks the car, better ones are locked", p.js("[...document.querySelectorAll('#ride button')].map(b=>b.disabled?'x':b.getAttribute('aria-pressed')==='true'?'on':'o').join(' ')") == "o o o on x x")
        p.js("document.querySelector('#ride [data-n=\"1\"]').click();LS.begin('lake');1"); ok("a worse car can be chosen for a road", p.js("Math.round(LS.run.car.K.top*3.6)") == 118); p.js("LS.menu();document.querySelector('#ride [data-n=\"3\"]').click();LS.begin('lake');1"); ok("and the right one taken back", p.js("Math.round(LS.run.car.K.top*3.6)===150&&!('lake' in LS.save.worse)"))
        p.js("LS.menu();document.querySelector('#car').click();LS.go(.2,10);document.querySelector('[data-car=\"1\"]').click();document.querySelector('[data-k=paint][data-i=\"3\"]').click();document.querySelector('#gback').click();LS.go(.2,10)"); ok("the garage paints any car and it sticks", p.js("LS.save.looks[1].paint===3&&LS.state==='menu'"))
        # the chase
        p.js("LS.begin('harbour');press('ArrowUp',1);LS.go(7,30)"); ok("Rattlejaw wakes and nothing on screen counts for him", p.js("!!LS.run.beast&&LS.view.beast.mesh.visible&&!/bronze|more lantern/.test(document.body.innerText)")); p.js("press('KeyC',1);LS.go(.2,30)"); ok("holding C looks behind", p.js("LS.view.mode") == "back"); p.js("press('KeyC',1);LS.go(2,30)"); ok("and keeps looking while it is held", p.js("LS.view.mode") == "back"); p.js("press('KeyC',0);LS.go(.04,30)"); ok("letting go looks ahead at once", p.js("(()=>{const V=LS.view,d=V.cam.getWorldDirection(V.cam.position.clone()),c=LS.run.car;return V.mode==='chase'&&d.x*Math.sin(c.h)+d.z*Math.cos(c.h)>.7})()")); ok("no see-through car on this road", not p.js("LS.view.ghost.root.visible"))
        p.js("press('ArrowUp',0);LS.go(30,30)"); ok("stopping gets you caught", p.js("LS.state==='dead'&&document.querySelector('#dead').classList.contains('on')&&!LS.save.best.harbour"), p.js("document.querySelector('#dnote').textContent"))
        p.js("LS.begin('harbour');LS.auto={keys:true};LS.go(9,30);LS.auto=null;LS.run.gift=-900;LS.run.beast.s=LS.run.pos.s-10;LS.go(1.9,30)"); ok("caught on the road: the roof is off and the car is still there", p.js("LS.state==='dead'&&LS.view.car.roof.visible&&LS.view.car.root.visible&&LS.view.beast.mesh.visible&&!document.querySelector('#dead').classList.contains('on')")); p.js("LS.go(3,30)"); ok("then the panel", p.js("document.querySelector('#dead').classList.contains('on')"))
        p.js("LS.save.set.motion='calm';LS.begin('harbour');LS.auto={keys:true};LS.go(9,30);LS.auto=null;LS.run.gift=-900;LS.run.beast.s=LS.run.pos.s-10;LS.go(1.9,30)"); ok("the Calm setting skips the scene", p.js("LS.state==='dead'&&!LS.view.car.roof.visible&&document.querySelector('#dead').classList.contains('on')")); p.js("LS.save.set.motion='auto';1")
        p.js("press('KeyR',1);press('KeyR',0);LS.tick(1/30)"); ok("R tries again", p.js("LS.state==='play'&&!LS.run.beast&&LS.run.t===0&&!LS.view.car.roof.visible"))
        p.js("LS.menu();LS.save.set.beast='0';LS.begin('harbour');press('ArrowUp',1);LS.go(8,30);press('ArrowUp',0)"); ok("the chase can be turned off", not p.js("LS.run.beast")); p.js("LS.menu();1")
        p.js("LS.save.set.beast='1';LS.auto={keys:true};LS.begin('harbour');let n=0;while(LS.state==='play'&&n++<4000){LS.run.gift=60;LS.tick(1/30)}LS.auto=null;LS.go(6,30)"); ok("after the finish the car stops, stays put and goes quiet", p.js("LS.state==='result'&&Math.abs(LS.run.car.u)<.3"), p.js("LS.run.car.u.toFixed(2)+' m/s'")); p.js("delete LS.save.best.harbour;LS.menu();1")
        saved(p, 1)

def saved(p, n):
    p.cmd("Page.reload"); time.sleep(1); p.wait("window.LS&&LS.ready", 40); ok("progress is still there after a reload", p.js("Object.keys(LS.save.best).length") == n)
    ok("no console messages", not p.logs, "; ".join(p.logs)[:600])

def roads(names):
    with Page("index.html") as p:
        p.wait("window.LS&&LS.ready", 40); p.js("LS.manual=true;LS.view.auto=false;LS.view.setLevel(0);1"); p.js(DRIVE)
        for c in names:
            p.js(f"LS.begin('{c}');1"); n = p.js("playKeys(110).then(()=>[LS.state,LS.run.score,LS.run.medal,LS.run.time&&LS.run.time.toFixed(1)].join(' '))"); ok(f"{c}: played to the end on the keyboard", n.startswith("result"), n)
        saved(p, len(names))

def phone():
    with Page("index.html", (390, 844), mobile=True) as p:
        p.wait("window.LS&&LS.ready", 40); p.js("LS.manual=true;LS.view.auto=false;LS.view.setLevel(0);LS.go(4,30)"); w = p.js("[document.querySelector('#intro h1').getBoundingClientRect().right,innerWidth]"); ok("phone: the title fits the screen", w[0] <= w[1], w); p.cmd("Input.dispatchTouchEvent", type="touchStart", touchPoints=[dict(x=195, y=300)]); p.cmd("Input.dispatchTouchEvent", type="touchEnd", touchPoints=[]); time.sleep(.4); ok("phone: a tap opens the menu", p.js("LS.state") == "menu"); p.js("LS.begin('yard');LS.go(.2,30)")
        ok("phone: touch controls show", p.js("getComputedStyle(document.querySelector('#touch')).display") == "block")
        mid = lambda q: p.js(f"(()=>{{const r=document.querySelector('{q}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
        hx, hy = mid("[data-pedal=h]"); touch = lambda kind, *pts: p.cmd("Input.dispatchTouchEvent", type=kind, touchPoints=[dict(x=x, y=y, id=i) for i, x, y in pts])
        touch("touchStart", (1, hx, hy)); p.js("LS.go(.1,30)"); touch("touchEnd"); p.js("LS.go(3.4,30)"); v = p.js("LS.run.car.speed"); ok("phone: a tap starts the car and it drives itself", v > 10, f"{v:.1f} m/s")
        touch("touchStart", (1, 100, 760)); touch("touchMove", (1, 40, 760)); touch("touchStart", (1, 40, 760), (2, hx, hy)); p.js("LS.go(.6,30)"); ok("phone: drag steers left and the handbrake works with it", p.js("LS.run.car.steer>.5&&LS.run.car.beta<-.2"), p.js("LS.run.car.beta.toFixed(2)"))
        p.js("LS.go(.1,30)"); ok("phone: the flame lights", p.js("LS.run.alive")); touch("touchEnd")
        w = p.js("[document.documentElement.scrollWidth,innerWidth]"); ok("phone: nothing runs off the side", w[0] <= w[1], w)
        p.js("""window.fake={connected:true,axes:[0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};navigator.getGamepads=()=>[fake];LS.begin('yard');fake.buttons[7]={value:1,pressed:true};LS.go(3,30);fake.axes[0]=-1;fake.buttons[0]={value:1,pressed:true};LS.go(.4,30);fake.buttons[0]={value:0,pressed:false};LS.go(.8,30)""")
        ok("gamepad: trigger, stick and A button drive and slide", p.js("LS.run.alive&&LS.run.car.beta<-.2"), p.js("LS.run.car.beta.toFixed(2)")); p.js("fake.buttons[3]={value:1,pressed:true};LS.tick(1/30)"); ok("gamepad: Y restarts", p.js("LS.run.t<.1"))
        p.js("fake.buttons.forEach(b=>{b.value=0;b.pressed=false});LS.tick(1/30);LS.menu();LS.pick('yard');LS.tick(1/30);fake.buttons[13].pressed=true;LS.tick(1/30);fake.buttons[13].pressed=false;LS.tick(1/30);fake.buttons[0].pressed=true;LS.tick(1/30)"); ok("gamepad: picks a road and starts it from the menu", p.js("LS.state+LS.run.course.def.id") == "playharbour")
        ok("phone: no console messages", not p.logs, "; ".join(p.logs)[:600])
def loading():
    with Page("LICENSE") as p:
        go = lambda: p.cmd("Page.navigate", url=p.url.replace("LICENSE", "index.html")); p.cmd("Network.enable"); see = "(e=>!!e&&!e.hidden&&getComputedStyle(e).visibility!=='hidden')(document.querySelector('%s'))"
        # hold back one of the game's files: the page has to say so instead of sitting there
        p.cmd("Network.setBlockedURLs", urls=["*js/gfx/world.js*"]); go(); p.wait("!!document.querySelector('#fail')&&!document.querySelector('#fail').hidden", 30)
        ok("a missing file ends in a message with a way out", p.js("document.querySelector('#fail p').textContent.includes('could not finish loading')&&!document.querySelector('#load')&&!!document.querySelector('#fail button')&&!!document.querySelector('#fail a')")); p.logs.clear()
        p.cmd("Network.setBlockedURLs", urls=[]); s = p.cmd("Page.addScriptToEvaluateOnNewDocument", source="const G=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:G.call(this,t,...a)}")["identifier"]; go()
        time.sleep(.5); p.wait("!!document.querySelector('#fail')&&!document.querySelector('#fail').hidden", 30); ok("no WebGL says so", "needs WebGL" in p.js("document.querySelector('#fail p').textContent")); p.logs.clear(); p.cmd("Page.removeScriptToEvaluateOnNewDocument", identifier=s)
        # note what is on show at every step of a normal load
        p.cmd("Page.addScriptToEvaluateOnNewDocument", source="window.seen=[];new MutationObserver(()=>{const l=document.querySelector('#load'),g=document.querySelector('#go');if(l&&g)seen.push([!l.classList.contains('off'),g.disabled,l.innerText.includes('Lighting the road'),!!(window.LS&&LS.ready),document.querySelector('#live').textContent])}).observe(document,{subtree:true,childList:true,attributes:true,characterData:true})"); go(); time.sleep(.5); p.wait("window.LS&&LS.ready", 60); q = p.js("seen")
        ok("while loading: the message shows and Drive is off", len(q) > 5 and all(d and t for on, d, t, r, l in q if on), f"{len(q)} steps seen"); ok("screen readers hear the start and the end", any(x[4] == "Lighting the road" for x in q) and p.js("document.querySelector('#live').textContent").startswith("Ready"))
        time.sleep(.5); ok("then the picture shows and Drive is on", not p.js(see % "#load") and p.js("LS.state==='intro'&&!document.querySelector('#go').disabled"))
        p.tap("Enter"); p.wait("LS.state==='menu'", 60); time.sleep(.5); ok("a key leads to the menu, with a link home", not p.js(see % "#load") and p.js("(a=>a.offsetWidth>0&&a.href)(document.querySelector('#title .home'))") == "https://suryasreenivasan.github.io/")
        p.js("LS.begin('yard')"); ok("the link is gone while driving", p.js("[...document.querySelectorAll('.home')].every(a=>!a.offsetWidth)")); ok("loading: no console messages", not p.logs, "; ".join(p.logs)[:600])

a = sys.argv[1:]; loading() if "loading" in a else phone() if "phone" in a else roads(a) if a else desk()
print("ALL PASS" if not bad else f"{bad} FAILED"); sys.exit(bool(bad))
