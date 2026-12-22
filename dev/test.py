"""python dev/test.py : drives the car and every course with a scripted driver in headless Edge or Chrome."""
import sys
from edge import Page
with Page("dev/tests.html", gpu=False) as p:
    p.wait("window.ready"); r = p.js("runAll()"); bad = [x for x in r if not x[0]]; errs = [l for l in p.logs if l.startswith("error")]
for x in r: print("ok  " if x[0] else "FAIL", x[1], "|", x[2])
for l in errs: print(l)
print("ALL PASS" if not bad and not errs else f"{len(bad)} FAILED", len(r), "checks"); sys.exit(bool(bad or errs))
