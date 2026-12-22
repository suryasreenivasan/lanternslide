"""python dev/test.py        everything: the car, the roads, and the real page with keys, touch and gamepad (about a minute)
   python dev/test.py quick  only the car and the roads (a few seconds)"""
import os, subprocess, sys
from edge import Page
here = os.path.dirname(os.path.abspath(__file__)); pages = [] if "quick" in sys.argv else [[], ["phone"]]
with Page("dev/tests.html", gpu=False) as p:
    p.wait("window.ready"); r = p.js("runAll()"); errs = [l for l in p.logs if l.startswith("error")]
for x in r: print("ok  " if x[0] else "FAIL", x[1], "|", x[2])
for l in errs: print(l)
bad = len([x for x in r if not x[0]]) + len(errs); print(f"{len(r)} checks of the car and roads, {bad} failed", flush=True)
for q in [subprocess.Popen([sys.executable, os.path.join(here, "play.py"), *a]) for a in pages]: bad += bool(q.wait())
print("EVERYTHING PASSES" if not bad else "SOMETHING FAILED"); sys.exit(bool(bad))
