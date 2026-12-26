"""python dev/cost.py [course:second ...] : the raw cost of one picture at every quality level, with nothing waiting for the screen. Close other games first."""
import sys
from edge import Page
cs = sys.argv[1:] or ["harbour:16", "rain:16"]
with Page("index.html", limit=100) as p:
    p.wait("window.LS&&LS.ready", 40)
    p.js("""window.cost=async(id,sec,lv)=>{LS.manual=true;LS.view.auto=false;LS.auto={keys:true};if(window.at!==id+sec){LS.view.setLevel(0);LS.begin(id);LS.go(sec,20);window.at=id+sec}LS.view.setLevel(lv);LS.tick(1/60);
      const V=LS.view,g=V.rd.getContext(),px=new Uint8Array(4),A=V.last,end=()=>{V.rd.setRenderTarget(null);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px)},o=[];for(let i=0;i<6;i++)V.frame(...A);end();
      for(let r=0;r<7;r++){const t=performance.now();for(let i=0;i<8;i++)V.frame(...A);end();o.push((performance.now()-t)/8);await new Promise(q=>setTimeout(q,30))}o.sort((a,b)=>a-b);return `${id}:${sec} ${['Low','Medium','High','Full'][lv]}: ${o[3].toFixed(1)} ms a picture (best ${o[0].toFixed(1)}), ${V.calls} draws, ${V.tris} triangles`}
      ;(()=>{const V=LS.view,F=V.frame;V.frame=function(run,pose,dt,o){V.last=[run,pose,0,{...o,frozen:true}];return F.call(V,run,pose,dt,o)}})()""")
    for c in cs:
        a, s = c.split(":")
        for lv in (0, 1, 2, 3): print(p.js(f"cost('{a}',{s},{lv})"), flush=True)
    print("\n".join(l[:300] for l in p.logs) or "no console messages")
