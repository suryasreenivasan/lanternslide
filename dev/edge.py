"""A small headless-browser driver with no dependencies: serves the repo, opens a page in Edge or Chrome, runs code in it, presses keys, takes pictures."""
import base64, functools, http.server, json, os, pathlib, shutil, socket, struct, subprocess, tempfile, threading, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent
BROWSERS = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            "google-chrome", "chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]

def serve(port=0):
    class H(http.server.SimpleHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}
        def log_message(s, *a): pass
        def end_headers(s): s.send_header("Cache-Control", "no-store"); super().end_headers()
    class T(http.server.ThreadingHTTPServer):
        request_queue_size = 64; daemon_threads = True
        def handle_error(s, *a): pass
    t = T(("127.0.0.1", port), functools.partial(H, directory=str(ROOT)))
    threading.Thread(target=t.serve_forever, daemon=True).start(); return t

class Page:
    def __init__(self, path, size=(1366, 768), gpu=True, mobile=False, flags=(), limit=100):
        self.http = serve(); self.url = f"http://127.0.0.1:{self.http.server_address[1]}/{path}"; self.logs = []; self.n = 0
        exe = next(b for b in BROWSERS if os.path.exists(b) or shutil.which(b)); self.dir = tempfile.mkdtemp(prefix="lslide")
        self.p = subprocess.Popen([exe, "--headless=new", "--remote-debugging-port=0", "--no-first-run", "--mute-audio", "--disable-extensions", "--disable-component-update", "--disable-sync",
            "--disk-cache-size=1000000", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--autoplay-policy=no-user-gesture-required", f"--window-size={size[0]},{size[1]}", *([] if gpu else ["--disable-gpu"]), *flags,
            f"--user-data-dir={self.dir}", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        f = os.path.join(self.dir, "DevToolsActivePort"); end = time.time() + 40
        while not (os.path.exists(f) and open(f).read().count("\n")):
            if time.time() > end: self.close(); raise RuntimeError("browser did not start")
            time.sleep(.1)
        self.port = int(open(f).read().split()[0])
        t = next(t for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json")) if t["type"] == "page")
        self.s = socket.create_connection(("127.0.0.1", self.port)); self.buf = b""
        self.s.sendall(f"GET {t['webSocketDebuggerUrl'].split(str(self.port))[1]} HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        while b"\r\n\r\n" not in self.buf: self.buf += self.s.recv(4096)
        self.buf = self.buf.split(b"\r\n\r\n", 1)[1]
        self.guard = threading.Timer(limit, lambda: (print('time limit reached, closing the browser', flush=True), self.close(), os._exit(3))); self.guard.daemon = True; self.guard.start()   # never leave a browser behind
        self.cmd("Runtime.enable"); self.cmd("Log.enable"); self.cmd("Page.enable"); self.size(*size, mobile=mobile)
        self.cmd("Page.navigate", url=self.url)
    def size(self, w, h, mobile=False, dpr=1):
        self.cmd("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=dpr, mobile=mobile)
        if mobile: self.cmd("Emulation.setTouchEmulationEnabled", enabled=True, maxTouchPoints=5)
    def _read(self, n):
        while len(self.buf) < n:
            d = self.s.recv(1 << 16)
            if not d: raise RuntimeError("browser closed")
            self.buf += d
        r, self.buf = self.buf[:n], self.buf[n:]; return r
    def _msg(self):
        out = b""
        while True:
            a, b = self._read(2); n = b & 127
            if n == 126: n = struct.unpack(">H", self._read(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._read(8))[0]
            d = self._read(n)
            if a & 15 in (0, 1, 2): out += d
            if a & 128 and a & 15 < 8: return json.loads(out)
    def cmd(self, method, timeout=300, **params):
        self.n += 1; me = self.n; d = json.dumps({"id": me, "method": method, "params": params}).encode(); m = os.urandom(4); n = len(d)
        head = b"\x81" + (bytes([128 | n]) if n < 126 else bytes([254]) + struct.pack(">H", n) if n < 65536 else bytes([255]) + struct.pack(">Q", n))
        self.s.settimeout(timeout); self.s.sendall(head + m + bytes(c ^ m[i & 3] for i, c in enumerate(d)))
        while True:
            r = self._msg()
            if r.get("id") == me:
                if "error" in r: raise RuntimeError(r["error"])
                return r["result"]
            k, p = r.get("method"), r.get("params", {})
            if k == "Runtime.exceptionThrown": e = p["exceptionDetails"]; self.logs.append("error: " + e.get("exception", {}).get("description", e["text"]))
            elif k == "Runtime.consoleAPICalled" and p["type"] in ("error", "warning", "log"): self.logs.append(p["type"] + ": " + " ".join(str(a.get("value", a.get("description"))) for a in p["args"]))
            elif k == "Log.entryAdded" and p["entry"]["level"] in ("error", "warning"): self.logs.append(p["entry"]["level"] + ": " + p["entry"]["text"] + " " + p["entry"].get("url", ""))
    def js(self, code, timeout=300):
        r = self.cmd("Runtime.evaluate", timeout=timeout, expression=code, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", r["exceptionDetails"]["text"]))
        return r["result"].get("value")
    def wait(self, code, timeout=60):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if self.js(code): return
            except RuntimeError as e:
                if "closed" in str(e): raise
            if any("Failed to load" in l for l in self.logs) and getattr(self, "again", 0) < 5:   # a virus scanner can cut off the first request for a new file
                self.again = getattr(self, "again", 0) + 1; self.logs.clear(); time.sleep(.4); self.cmd("Page.navigate", url=self.url)
            if any(l.startswith("error") for l in self.logs): time.sleep(1); break
            time.sleep(.15)
        raise RuntimeError(f"timed out waiting for {code}\n" + "\n".join(self.logs))
    def key(self, code, down=True):
        self.cmd("Input.dispatchKeyEvent", type="keyDown" if down else "keyUp", code=code, key=code)
    def tap(self, code): self.key(code); time.sleep(.05); self.key(code, False)
    def shot(self, path, quality=88):
        self.cmd("Page.captureScreenshot", format="jpeg", quality=20)      # the first picture after a change can come out wrong, so keep the second
        pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True); png = str(path).endswith("png")
        pathlib.Path(path).write_bytes(base64.b64decode(self.cmd("Page.captureScreenshot", **({"format": "png"} if png else {"format": "jpeg", "quality": quality}))["data"]))
    def close(self):
        if hasattr(self, "guard"): self.guard.cancel()
        try: self.cmd("Browser.close", timeout=5)
        except Exception: pass
        try: self.p.wait(6)
        except Exception: self.p.kill()
        for _ in range(24):
            shutil.rmtree(self.dir, ignore_errors=True)
            if not os.path.exists(self.dir): break
            time.sleep(.25)
        self.http.shutdown()
    def __enter__(self): return self
    def __exit__(self, *a): self.close()
