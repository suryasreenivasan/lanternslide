"""python dev/gfx.py : checks the picture effects: each is on at the right quality level and really draws something, plants keep off the road, and no shader complains."""
import sys
from edge import Page
bad = 0; sys.stdout.reconfigure(encoding="utf-8")
def ok(name, good, note=""):
    global bad; bad += not good; print("ok  " if good else "FAIL", name, "|", note, flush=True)
SETUP = """(async()=>{const {LEVELS}=await import('/js/gfx/view.js'),{GRADES}=await import('/js/gfx/grade.js'),{U}=await import('/js/gfx/kit.js'),{COURSES,buildCourse,SHOULDER}=await import('/js/course.js'),{besideSteps}=await import('/js/gfx/scatter.js');Object.assign(window,{LEVELS,GRADES,U,COURSES,buildCourse,SHOULDER,besideSteps});
window.mean=(t,k)=>{const w=t.width,h=t.height,b=new Uint8Array(w*h*4);LS.view.rd.readRenderTargetPixels(t,0,0,w,h,b);let s=0;for(let i=k;i<b.length;i+=4)s+=b[i];return s/(w*h)};
window.look=()=>{const V=LS.view,extra=V.world.fields.filter(f=>f.extra);return {pbr:U.uPbr.value,tex:!!U.uTex.value,plants:extra.reduce((a,f)=>a+f.shown,0),all:extra.reduce((a,f)=>a+f.n,0),mirror:V.mirror.on,live:V.around.size>0&&V.car.uniforms.uEnvOn.value===1&&!!V.car.uniforms.uEnv.value,mir:V.mirror.on?mean(V.mirror.target,2):0,air:V.air?mean(V.v1,0):0,bloom:V.mOut.uniforms.bloom.value?mean(V.a1,0):0,grade:V.mOut.uniforms.shade.value.toArray().join()===GRADES[V.course.def.id].shade.join()}};return 1})()"""
with Page("index.html", limit=200) as p:
    p.wait("window.LS&&LS.ready", 40); p.js("LS.manual=true;LS.view.auto=false;LS.auto={keys:true};LS.view.setLevel(0);1"); p.js(SETUP)
    ok("the test browser asks for less motion, like the player's", p.js("matchMedia('(prefers-reduced-motion: reduce)').matches")); p.js("LS.begin('rain');LS.go(12,20);1"); seen = []; live = []
    for l, name in enumerate(("Low", "Medium", "High", "Full")):
        r = p.js(f"LS.view.setLevel({l});LS.tick(1/60);LS.tick(1/60);look()"); seen.append(r["plants"]); live.append(r["live"]); note = f"plants {r['plants']}, mirror {r['mir']:.1f}, air {r['air']:.1f}, glow {r['bloom']:.2f}"
        ok(f"{name}: surfaces, plants, bloom and light in the air are {'on' if l else 'off'}", r["tex"] and (r["pbr"] == 1 and r["plants"] > 20 and r["air"] > .1 and r["bloom"] > .02 if l else not (r["pbr"] or r["plants"] or r["air"] or r["bloom"])), note)
        ok(f"{name}: the mirror is {'on' if l > 1 else 'off'}, and the road has its own colours", r["mirror"] == (l > 1) and (r["mir"] > 1 or l < 2) and r["grade"], note)
    ok("the paint reflects the live surroundings at High and Full, and guesses them below", live == [False, False, True, True], live)
    ok("more plants at each level", seen == sorted(seen) and len(set(seen)) == 4, seen)
    # only things that shine feed the bloom: the lit road in front of the car is bright but does not
    a = p.js("(()=>{const V=LS.view;V.setLevel(2);V.marks.clear();LS.tick(1/60);const w=V.rw,h=V.rh,b=new Uint8Array(w*h*4);V.rd.readRenderTargetPixels(V.rt,0,0,w,h,b);let glow=0;for(let i=0;i<b.length;i+=4){if(b[i+3]>120)glow++;}let road=0;for(let y=0;y<h*.12|0;y++)for(let x=0;x<w;x++)road+=b[(y*w+x)*4+3]>40;return {glow,road:road/(w*(h*.12|0))}})()"); ok("the flame and lanterns glow, the road at your feet does not (hot tyre marks aside)", a["glow"] > 50 and a["road"] < .02, a)
    r = p.js("(()=>{LS.input.k.c=1;LS.tick(1/60);LS.tick(1/60);const e=LS.view.beamU.eye.value.map(q=>q.w),v=mean(LS.view.v1,0);LS.input.k.c=0;LS.tick(1/60);return {e,v,b:LS.view.beast.mesh.visible}})()"); ok("Rattlejaw's eyes throw light", r["b"] and r["e"] == [1, 1] and r["v"] > .5, r)
    # the same seed gives the same plants, and none of them stands where a car can go
    r = p.js("""(()=>{const grow=d=>{const g=besideSteps(buildCourse(d),d.theme,()=>0,()=>true);let q;while(!(q=g.next()).done);return q.value},sum=F=>F.map(f=>f.X.reduce((a,x,i)=>a+x*(i%7+1)+f.Z[i],0).toFixed(3)).join();let near=1e9,n=0;const sums=[];
      for(const d of COURSES){const F=grow(d),C=buildCourse(d);sums.push(sum(F));for(const f of F)for(let i=0;i<f.n;i++){n++;let g=1e9;for(let s=0;s<C.n;s++){const a=C.x[s]-f.X[i],b=C.z[s]-f.Z[i],q=Math.sqrt(a*a+b*b)-C.w[s]/2-SHOULDER;if(q<g)g=q}if(g<near)near=g}for(const f of F)f.mesh.geometry.dispose()}return {near,n,same:sum(grow(COURSES[3]))===sums[3],apart:new Set(sums).size}})()""")
    ok("the same seed grows the same plants", r["same"] and r["apart"] == 10); ok("every plant and post on all ten roads stands outside the rail", r["near"] > .3, f"{r['n']} of them, the closest {r['near']:.2f} m past the edge strip")
    # a slow computer: the automatic choice still steps down, all the way to Low
    r = p.js("(()=>{const V=LS.view,o=[];V.setLevel(2);V.auto=true;for(let k=0;k<3;k++){V.hold=0;V.ft.length=0;for(let i=0;i<91;i++)V.adapt(30);LS.tick(1/60);o.push(V.level+':'+V.mirror.on+':'+V.air+':'+U.uPbr.value)}V.auto=false;return o})()"); ok("a slow computer still drops to Low, effects and all", r == ["1:false:true:1", "0:false:false:0", "0:false:false:0"], r)
    r = p.js("(()=>{const o={};for(const c of COURSES){LS.view.setLevel(0);LS.begin(c.id);LS.go(5,20);LS.view.setLevel(2);LS.tick(1/60);const q=look();o[c.id]=[q.mirror,q.grade&&q.pbr===1&&q.air>0&&q.plants>10]}return o})()"); ok("all ten roads draw with every effect", all(v[1] for v in r.values()), r)
    ok("only roads with wet ground or water pay for a mirror", {k for k, v in r.items() if v[0]} <= {"yard", "harbour", "terrace", "rain"} and r["rain"][0] and r["harbour"][0])
    ok("no console messages", not p.logs, "; ".join(p.logs)[:900])
sys.exit(bool(bad))
