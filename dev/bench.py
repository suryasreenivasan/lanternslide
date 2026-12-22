"""python dev/bench.py [course ...] : plays each course live for a few seconds at every quality level and prints real frame times."""
import sys
from edge import Page
cs = sys.argv[1:] or ["harbour", "cedar"]
with Page("index.html", limit=110) as p:
    p.wait("window.LS&&LS.ready", 40)
    gl = p.js("(()=>{const g=LS.view.rd.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()"); print(gl)
    p.js("""window.bench=async(id,lv,s)=>{LS.manual=false;LS.save.set.motion='full';LS.view.auto=false;LS.view.setLevel(lv);LS.auto=true;LS.begin(id);await new Promise(r=>setTimeout(r,4500));const f=[],c=[];let l=performance.now(),e=l+s*1000;const T=LS.view.frame;LS.view.frame=function(...a){const t=performance.now();T.apply(this,a);c.push(performance.now()-t)};
      await new Promise(r=>{const g=t=>{const n=performance.now();f.push(n-l);l=n;n<e?requestAnimationFrame(g):r()};requestAnimationFrame(g)});LS.view.frame=T;f.sort((a,b)=>a-b);c.sort((a,b)=>a-b);const q=(a,p)=>a[a.length*p|0].toFixed(1);return `${id} ${['Low','Medium','High','Full'][lv]}: median ${q(f,.5)} ms, 95% ${q(f,.95)} ms, worst ${q(f,.999)} ms, script ${q(c,.5)} ms`}""")
    for c in cs:
        for lv in (0, 1, 2, 3): print(p.js(f"bench('{c}',{lv},5)"), flush=True)
    print("\n".join(l[:300] for l in p.logs) or "no console messages")
