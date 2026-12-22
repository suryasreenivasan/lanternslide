"""python dev/probe.py "<js using T>" : run one expression against the car and print it. For tuning."""
import sys, json
sys.path.insert(0, "dev")
from edge import Page
with Page("dev/tests.html", gpu=False) as p:
    p.wait("window.ready")
    for a in sys.argv[1:]:
        r = p.js(a); print(r if isinstance(r, str) else json.dumps(r))
