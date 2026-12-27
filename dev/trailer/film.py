"""Makes the trailer from real runs of the game, one frame at a time. Needs ffmpeg and Pillow; the sound step needs numpy.
   python dev/trailer/film.py stills 0,2.5,11   those moments on one sheet, in dev/out
   python dev/trailer/film.py cues              no pictures: writes the game's own sounds and the cue times, for music.py
   python dev/trailer/film.py full              every frame straight into ffmpeg, writes docs/trailer.mp4"""
import base64, io, json, pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent)); from edge import Page, ROOT
from PIL import Image
OUT = ROOT / "dev/out"; OUT.mkdir(exist_ok=True); mode = sys.argv[1]; t0 = time.time()
size = (1920, 1080) if mode != "cues" else (320, 180)
with Page("index.html", size, limit=1500 if mode == "full" else 110) as p:
    p.wait("window.LS&&LS.ready", 40); p.js("LS.view.frame=()=>{};1") if mode == "cues" else 0; print(p.js((ROOT / "dev/trailer/film.js").read_text("utf8"))); N = p.js("FILM.n"); at = [s * 30 for s in p.js("FILM.shots.map(s=>s.at)")]
    if mode == "stills":
        want = sorted({round(float(x) * 30) for x in sys.argv[2].split(",")}); cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3; ims = []
        shot = lambda i: max(a for a in at if a <= i); need = {}
        for i in want:
            need[shot(i)] = max(need.get(shot(i), 0), i)
            if i - shot(i) < 8 and shot(i): need.setdefault(max(a for a in at if a < shot(i)), shot(i) - 1)     # a push needs the end of the shot before it
        for i in range(N):
            if i <= need.get(shot(i), -1):
                b = p.js(f"FILM.frame({i},{'true' if i in want else 'false'})")
                if b: ims.append(Image.open(io.BytesIO(base64.b64decode(b))))
        if len(ims) == 1: ims[0].save(OUT / "sheet.jpg", quality=92)
        else:
            w = 1860 // cols; h = w * 9 // 16; S = Image.new("RGB", (cols * w, -(-len(ims) // cols) * h))
            for k, im in enumerate(ims): S.paste(im.resize((w - 4, h - 4), Image.LANCZOS), (k % cols * w, k // cols * h))
            S.save(OUT / "sheet.jpg", quality=88)
    elif mode == "cues":
        p.js("FILM.shots.length; LS.view.setLevel(0); for(let i=0;i<FILM.n;i++)FILM.frame(i,false); 1"); (OUT / "game.pcm").write_bytes(base64.b64decode(p.js("FILM.sound()"))); json.dump(p.js("FILM.events"), open(OUT / "cues.json", "w"))
    else:
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", "30", "-i", "-", "-i", str(OUT / "mix.wav"), "-c:v", "libx264", "-preset", "slow", "-threads", "3", "-crf", "20", "-maxrate", "3300k", "-bufsize", "6000k",
            "-vf", "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(ROOT / "docs/trailer.mp4")], stdin=subprocess.PIPE)
        for i in range(N):
            b = base64.b64decode(p.js(f"FILM.frame({i},true)")); ff.stdin.write(b)
            if i == 0: Image.open(io.BytesIO(b)).save(ROOT / "docs/trailer.jpg", quality=88)
            if i % 60 == 0: print(i, f"{time.time()-t0:.0f}s", flush=True)
        ff.stdin.close(); print("ffmpeg", ff.wait())
    print("\n".join(p.js("FILM.notes")), "\nlost" if p.js("!!LS.view.lost") else "\nok", [l[:300] for l in p.logs][:6], f"{time.time()-t0:.0f}s")
