"""Run the game on this computer: python serve.py, then open http://127.0.0.1:8860"""
import sys, time; sys.path.insert(0, "dev")
from edge import serve
s = serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8860); print(f"Lanternslide is at http://127.0.0.1:{s.server_address[1]}  (Ctrl+C stops it)", flush=True)
try:
    while True: time.sleep(1)
except KeyboardInterrupt: pass
