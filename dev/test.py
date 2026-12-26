"""python dev/test.py        everything: the car, the roads, and the real page with keys, touch and gamepad (several minutes)
   python dev/test.py quick  only the car and the roads (a few seconds)"""
import os, subprocess, sys
from edge import Page
here = os.path.dirname(os.path.abspath(__file__)); pages = [] if "quick" in sys.argv else [[], *[[c] for c in ("harbour", "terrace", "lake", "cedar", "mist", "crown", "rain", "dragon", "dawn")], ["phone"], ["loading"]]
with Page("dev/tests.html", gpu=False) as p:
    p.wait("window.ready"); r = p.js("runAll()"); errs = [l for l in p.logs if l.startswith("error")]
for x in r: print("ok  " if x[0] else "FAIL", x[1], "|", x[2])
for l in errs: print(l)
bad = len([x for x in r if not x[0]]) + len(errs); print(f"{len(r)} checks of the car and roads, {bad} failed", flush=True)
if "quick" not in sys.argv: bad += bool(subprocess.call([sys.executable, os.path.join(here, "gfx.py")]))   # the picture effects, alone because they need the graphics chip
while pages:   # two browsers at a time, so a small laptop keeps up
    for q in [subprocess.Popen([sys.executable, os.path.join(here, "play.py"), *a]) for a in pages[:2]]: bad += bool(q.wait())
    pages = pages[2:]
print("EVERYTHING PASSES" if not bad else "SOMETHING FAILED"); sys.exit(bool(bad))
