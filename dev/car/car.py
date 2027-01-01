"""The six cars, modelled here in Blender. Invented shapes: no real car, badge or brand.

  blender -b -P dev/car/car.py -- export            writes assets/cars.bin for the game
  blender -b -P dev/car/car.py -- still 0 rear      draws car 0 to dev/out/car0-rear.png (views: front rear side top lamp)
  add "save" to keep a .blend you can open

A body is a smooth solid made by trimming a block with curves (side view, plan, sections) and melting the cuts together.
It is meshed finely, cut along the panel gaps, windows and lamps, thinned out, and given the exact normals of the smooth solid.
Game axes: x across, y up, z forward. Only the half with x >= 0 is made; the game mirrors it."""
import bpy, bmesh, sys, os, math, json, struct, gzip
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, "dev", "out"); os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["export"]
# materials, shared with js/gfx/car.js
DULL, PAINT, GLASS, HEAD, TAIL, METAL, GLOSS, LENS, CABIN, TRIM, BRASS, REDLENS, RIM, TYRE, CHROME, AMBER = range(16)

# ---------- curves and soft cuts ----------
def spline(pts):
    """Smooth curve (continuous bend) through (x, y) points, straight beyond the ends."""
    P = np.array(sorted(pts), float); x, y = P[:, 0], P[:, 1]; n = len(x); h = np.diff(x); A = np.eye(n); r = np.zeros(n)
    for i in range(1, n - 1): A[i, i - 1:i + 2] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]; r[i] = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])
    m = np.linalg.solve(A, r); s0 = (y[1] - y[0]) / h[0] - h[0] * m[1] / 6; s1 = (y[-1] - y[-2]) / h[-1] + h[-1] * m[-2] / 6
    def f(q):
        q = np.asarray(q, float); i = np.clip(np.searchsorted(x, q) - 1, 0, n - 2); a = (x[i + 1] - q) / h[i]; b = 1 - a
        v = a * y[i] + b * y[i + 1] + ((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h[i] ** 2 / 6
        return np.where(q < x[0], y[0] + s0 * (q - x[0]), np.where(q > x[-1], y[-1] + s1 * (q - x[-1]), v))
    return f
def smax(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6
def smin(a, b, k): return -smax(-a, -b, k)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10)
def poly(pts, r=0):
    """Signed distance to a closed outline in a plane, corners rounded by r."""
    P = np.array(pts, float); area = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    if area < 0: P = P[::-1]
    if r:   # shrink by r, then measure and grow back
        N = len(P); Q = []
        for i in range(N):
            a, b, c = P[i - 1], P[i], P[(i + 1) % N]; u = (b - a) / np.linalg.norm(b - a); v = (c - b) / np.linalg.norm(c - b); nu, nv = np.array([-u[1], u[0]]), np.array([-v[1], v[0]]); w = nu + nv; Q.append(b + w * r / max(.3, np.dot(w, nu)))
        P = np.array(Q)
    def f(a, b):
        d = np.full(np.shape(a), 1e9); ins = np.zeros(np.shape(a), bool)
        for i in range(len(P)):
            (x0, y0), (x1, y1) = P[i], P[(i + 1) % len(P)]; ex, ey = x1 - x0, y1 - y0; t = np.clip(((a - x0) * ex + (b - y0) * ey) / (ex * ex + ey * ey), 0, 1)
            d = np.minimum(d, np.hypot(a - x0 - t * ex, b - y0 - t * ey)); c = (y0 > b) != (y1 > b); ins ^= c & (a < (x1 - x0) * (b - y0) / np.where(y1 == y0, 1e-9, y1 - y0) + x0)
        return np.where(ins, -d, d) - r
    return f

# ---------- the six designs ----------
BASE = dict(name="Ember", zf=2.10, zr=-2.08, roof=1.245, belt=.865, hood=.0, width=.0, flareF=.018, flareR=.03, screen=(.72, -.02), back=(-1.52, -.74), rake=.10, lamp="wide", tail="bar", deck=.0, chin=.19, vents=0, lip=1, skirt=1, duct=0, pipes=1, diff=0, wheelR=.31)
SPEC = [
    dict(BASE, name="Spark", zf=1.99, zr=-1.98, roof=1.29, belt=.875, flareF=.012, flareR=.014, screen=(.70, .06), back=(-1.62, -.92), rake=.05, lamp="box", tail="box", hood=.012, lip=0, skirt=0),
    dict(BASE, name="Ember", zf=2.08, zr=-2.07, lamp="wide", tail="bar"),
    dict(BASE, name="Torch", zf=2.16, zr=-2.10, roof=1.225, belt=.855, back=(-1.72, -.66), rake=.13, lamp="round", tail="round", width=.012, flareF=.028, flareR=.045, hood=-.015),
    dict(BASE, name="Blaze", zf=2.22, zr=-2.14, roof=1.205, belt=.85, back=(-1.56, -.70), rake=.12, lamp="slant", tail="quad", width=.02, flareF=.04, flareR=.06, hood=-.005, vents=1),
    dict(BASE, name="Beacon", zf=2.28, zr=-2.18, roof=1.185, belt=.845, back=(-1.86, -.62), rake=.13, lamp="slit", tail="blade", width=.025, flareF=.048, flareR=.07, hood=-.008, vents=1, duct=1, diff=1),
    dict(BASE, name="Wildfire", zf=2.34, zr=-2.22, roof=1.165, belt=.835, back=(-1.92, -.58), rake=.15, lamp="blade", tail="ring", width=.035, flareF=.055, flareR=.085, hood=-.010, vents=2, duct=1, diff=1, pipes=2)]
AX, RW = (1.22, -1.30), .31          # axles and tyre radius: the same for every car, because the driving model uses them

class Body:
    """Everything about one body: the solid, and the outlines cut into it."""
    def __init__(s, D):
        s.D = D; s.dy = D["belt"] - .865 + D["hood"]; zf, zr, hd, bl = D["zf"], D["zr"], D["hood"], D["belt"]; w = D["width"]
        s.top = spline([(zr - .1, bl - .015 + D["deck"]), (zr + .16, bl + .028 + D["deck"]), (-1.55, bl + .035), (-.9, bl + .02), (0, bl - .005), (.72, bl - .045 + hd * .4), (1.25, bl - .105 + hd), (1.70, bl - .185 + hd), (zf - .1, bl - .275 + hd)])
        s.plan = spline([(zr, .775 + w), (-1.75, .835 + w), (-1.3, .853 + w), (-.5, .842 + w), (.3, .838 + w), (1.1, .842 + w), (1.65, .815 + w), (zf, .735 + w)])
        s.cant = spline([(-2.6, .60), (-1.7, .628), (-.9, .665), (-.2, .675), (.35, .655), (1.0, .60)])      # half width of the cabin at the belt
        s.rl = spline([(-2.3, D["roof"] - .27), (-1.35, D["roof"] - .062), (-.85, D["roof"] - .012), (-.35, D["roof"]), (.1, D["roof"] - .018), (.5, D["roof"] - .07)])
        h = bl - .02; s.ws = (D["screen"][0], h - .025, D["screen"][1], D["roof"] - .012); s.bw = (D["back"][0], h + .04, D["back"][1], D["roof"] - .02)
    def screen(s, x, y): z0, y0, z1, y1 = s.ws; return z0 + (y - y0) * (z1 - z0) / (y1 - y0) - .20 * x * x
    def rearwin(s, x, y): z0, y0, z1, y1 = s.bw; t = (y - y0) / (y1 - y0); return z0 + t * (z1 - z0) + .16 * x * x - .05 * np.clip(1 - (2 * t - 1) ** 2, -1, 1) * (1 if s.D["back"][0] < -1.6 else .3)
    def cabinW(s, y, z): d = y - s.D["belt"]; return s.cant(z) - .30 * d - .28 * d * d
    def width(s, y, z):
        D = s.D; W = s.plan(z); up = np.maximum(y - .56, 0); dn = np.maximum(.44 - y, 0); W = W - .55 * up ** 2 - .9 * dn ** 2
        crease = .60 + .045 * (-z + 1.2) / 2.5                                                                        # the line along the side, rising to the tail
        W = W + .016 * step(-.055, .004, y - crease) * (1 - step(.0, .12, y - crease)) + .006
        W = W - .020 * np.exp(-((y - .40) / .085) ** 2) * step(-.95, -.55, z) * (1 - step(.55, .85, z))               # hollow along the door
        for ax, fl, rr in ((AX[0], D["flareF"], .5), (AX[1], D["flareR"], .55)):
            r = np.hypot(z - ax, (y - RW) * 1.04); W = W + fl * (1 - step(.375, rr, r)) * step(.10, .26, y)
        return W
    def height(s, x, z):
        D = s.D; W = s.plan(z); q = np.abs(x) / W; H = s.top(z) - .055 * np.abs(q) ** 2.4
        for ax, fl, sz in ((AX[0], .020 + D["flareF"] * .35, .42), (AX[1], .008 + D["flareR"] * .35, .45)): H = H + fl * np.exp(-((np.abs(x) - W * .86) / .17) ** 2) * np.exp(-((z - ax) / sz) ** 2)   # the wings stand a little proud
        f = step(.72, .95, z) * (1 - step(D["zf"] - .5, D["zf"] - .15, z)); H = H + .016 * f * (1 - step(.25, .33, np.abs(x)))                             # raised middle of the bonnet
        lipz = D["zr"] + .1; H = H + .020 * np.exp(-((z - lipz) / .075) ** 2) * (1 - step(.5, .74, np.abs(x)))                                            # turned-up edge of the boot
        return H
    def nose(s, x, y):
        D = s.D; a = np.abs(x); z = D["zf"] - .30 * (a / .8) ** 3.2 - .03 * a * a; u = y - .40; z = z - np.where(u > 0, D["rake"] * 1.7 * u + 1.1 * u * u, .9 * u * u)
        return z + .018 * (1 - step(.28, .335, y)) - .02 * step(.540 + s.dy, .570 + s.dy, y)                                       # chin stands forward, and a step above the bumper
    def rump(s, x, y):
        D = s.D; a = np.abs(x); z = D["zr"] + .22 * (a / .8) ** 3.4 + .02 * a * a; u = y - .46; z = z + np.where(u > 0, .10 * u + .35 * u * u, 1.3 * u * u)
        return z + .03 * step(.515, .56, y) - .012 * step(.80, .84, y)
    def raw(s, x, y, z):
        """Lower body and cabin melted together, before any holes."""
        D = s.D; a = np.abs(x); yb = .165 + .10 * step(-1.65, D["zr"], z) + .03 * step(1.75, D["zf"], z)
        side = a - s.width(y, z); top = y - s.height(x, z); f = smax(side, top, .10); f = smax(f, (z - s.nose(x, y)) * .93, .085); f = smax(f, (s.rump(x, y) - z) * .96, .07); f = smax(f, yb - y, .035)
        c = smax((a - s.cabinW(y, z)) * .95, y - (s.rl(z) - .10 * a * a), .095); ze, k = .80, .62
        n0 = math.cos(math.atan2(s.ws[3] - s.ws[1], s.ws[0] - s.ws[2])); n1 = abs((s.bw[3] - s.bw[1]) / math.hypot(s.bw[3] - s.bw[1], s.bw[2] - s.bw[0]))
        sw = math.sin(math.atan2(s.ws[3] - s.ws[1], s.ws[0] - s.ws[2])); c = smax(c, (z - s.screen(x, y)) * sw, .05); c = smax(c, (s.rearwin(x, y) - z) * n1, .06); c = smax(c, D["belt"] - .075 - y, .02)
        back = step(.1, -.9, z); return smin(f, c, .018 + .05 * back)                                                 # crisp at the screen, melted at the rear quarter
    def solid(s, x, y, z):
        f = s.raw(x, y, z); a = np.abs(x); D = s.D
        for ax in AX: r = np.hypot(z - ax, y - RW); f = smax(f, -np.maximum(r - .352, .50 - a), .014)               # wheel wells
        m = (np.abs(f) < .2) & ((z > D["zf"] - .62) | (z < D["zr"] + .52)) & (y < .70)                                # openings only near the two ends
        if m.any():
            X, Y, Z, q = (np.broadcast_to(v, f.shape)[m] for v in (x, y, z, f))
            for g, depth in s.pockets(): q = smax(q, -np.maximum(g(X, Y, Z), -q - depth), .014)
            f = np.array(f); f[m] = q
        return f
    def pockets(s):
        """Openings in the nose and tail: (outline, how deep)."""
        D = s.D; zf = D["zf"]; kind = D["lamp"]; o = []
        low = {"box": [(0, .255), (.46, .255), (.43, .375), (0, .375)], "wide": [(0, .235), (.50, .235), (.44, .40), (0, .40)]}.get(kind, [(0, .225), (.46, .225), (.40, .425), (0, .425)])
        full = lambda half: [(-x, y) for x, y in half[::-1] if x > 0] + [(x, y) for x, y in half if x > 0]
        g = poly(full(low), .03); o.append((lambda x, y, z: np.maximum(g(x, y), zf - .6 - z), .10))
        if kind not in ("box",): e = poly([(.56, .25), (.71, .27), (.70, .385), (.60, .395)], .025); o.append((lambda x, y, z: np.maximum(e(np.abs(x), y), zf - .7 - z), .07))
        u = poly(full([(0, .580 + s.dy), (.30, .580 + s.dy), (.305, .622 + s.dy), (0, .626 + s.dy)]), .012); o.append((lambda x, y, z: np.maximum(u(x, y), zf - .7 - z), .05))
        d = poly(full([(0, .17), (.52, .17), (.46, .315), (0, .315)]), .03); o.append((lambda x, y, z: np.maximum(d(x, y), z - D["zr"] - .5), .11))                              # round the exhaust
        pl = poly(full([(0, .40), (.20, .40), (.20, .505), (0, .505)]), .012); o.append((lambda x, y, z: np.maximum(pl(x, y), z - D["zr"] - .4), .014))                            # where a plate would go
        return o
    # outlines: negative inside
    def lampF(s, x, y, z):
        a = np.abs(x); k = s.D["lamp"]; P = {"box": [(.43, .565), (.735, .56), (.735, .675), (.43, .68)], "wide": [(.40, .575), (.79, .575), (.80, .665), (.40, .645)], "round": [(.44, .565), (.79, .57), (.78, .69), (.50, .675)], "slant": [(.40, .565), (.80, .60), (.81, .675), (.46, .635)], "slit": [(.38, .57), (.82, .595), (.82, .655), (.42, .612)], "blade": [(.36, .565), (.80, .575), (.84, .665), (.50, .610)]}[k]
        return np.maximum(poly(P, .016)(a, y - s.dy), s.D["zf"] - .75 - z)
    def lampR(s, x, y, z):
        a = np.abs(x); k = s.D["tail"]; P = {"box": [(.38, .585), (.74, .585), (.74, .725), (.38, .725)], "bar": [(.30, .60), (.78, .60), (.78, .715), (.30, .715)], "round": [(.34, .575), (.77, .575), (.77, .735), (.34, .735)], "quad": [(.32, .59), (.79, .59), (.79, .735), (.32, .725)], "blade": [(.0, .655), (.80, .635), (.80, .735), (.0, .715)], "ring": [(.34, .60), (.80, .60), (.80, .75), (.38, .74)]}[k]
        if P[0][0] == 0: P = [(-q[0], q[1]) for q in P[2:0:-1]][::1] + P[1:3]
        return np.maximum(poly(P, .018)(a, y), z - s.D["zr"] - .55)
    def front(s, x, y, z):
        a = np.abs(x); top = s.D["roof"] - .035 - .10 * a * a; return np.maximum(np.maximum(np.maximum(a - s.cabinW(y, z) + .058, y - top), s.top(z) + .012 - y), np.maximum((z - s.screen(x, y) - .05) * .5, (s.screen(x, y) - .035 - z) * .5))
    def rear(s, x, y, z):
        a = np.abs(x); top = s.D["roof"] - .045 - .10 * a * a; return np.maximum(np.maximum(np.maximum(a - s.cabinW(y, z) + .085, y - top), s.D["belt"] + .062 - y), np.maximum(z - s.rearwin(x, y) - .035, s.rearwin(x, y) - .06 - z) * .5)
    def side(s, x, y, z):
        D = s.D; a = np.abs(x); bl = D["belt"]; up = s.rl(z) - .077; z1 = s.screen(.62, y) - .055; t = (y - bl) / (D["roof"] - bl)
        rear = s.rearwin(.6, y) + .30 + .05 * t; return smax(smax(smax(y - up, bl + .025 - y, .03), (z - z1) * .55, .04), (rear - z) * .62, .05) + np.where(a < .4, 1, 0)
    def doorline(s, x, y, z): P = [(.655, .235), (.655, .80), (.62, s.D["belt"] + .02), (-.50, s.D["belt"] + .02), (-.56, .62), (-.52, .40), (-.44, .235)]; return np.where(np.abs(x) > .45, poly(P, .05)(z, y), .5)
    def gaps(s):
        D = s.D; zf, zr = D["zf"], D["zr"]; a = np.abs
        bon = lambda x, y, z: np.maximum(np.maximum(a(x) - (.665 - .10 * step(1.3, zf, z)), .735 - z + .10 * x * x), z - s.nose(x, .60) + .085) + np.where((y < s.top(z) - .16) | (y > s.top(z) + .06), .5, 0)
        boot = lambda x, y, z: np.maximum(np.maximum(a(x) - .655, .575 - y), z - s.bw[0] + .055 + .05 * x * x)
        fb = lambda x, y, z: np.maximum(y - .552 - s.dy, 1.63 - z); rb = lambda x, y, z: np.maximum(y - .562, z - zr - .40)
        flap = lambda x, y, z: np.where(a(x) > .5, np.hypot(z + 1.16, y - .755) - .062, .5)
        return [s.doorline, bon, boot, fb, rb]

# ---------- meshing ----------
def nets(f, lo, hi, h, half=True):
    """Turns f < 0 into quads (surface nets), then slides every corner onto the true surface."""
    lo = np.array(lo, float); n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1
    if half: lo[0] = -h * 1.5
    ax = [lo[i] + np.arange(n[i] + (2 if half and i == 0 else 0)) * h for i in range(3)]; X, Y, Z = np.meshgrid(*ax, indexing="ij", sparse=False); F = f(X, Y, Z); S = F < 0; nx, ny, nz = F.shape
    cs = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; sl = lambda i, n: slice(i, n - 1 + i); cnt = sum(S[sl(i, nx), sl(j, ny), sl(k, nz)].astype(int) for i, j, k in cs); act = (cnt > 0) & (cnt < 8); idx = np.full(act.shape, -1); I = np.argwhere(act); idx[act] = np.arange(len(I))
    P = np.zeros((len(I), 3)); W = np.zeros(len(I))
    for a in cs:
        for d in range(3):
            if a[d]: continue
            b = list(a); b[d] = 1; fa = F[tuple((I + a).T)]; fb = F[tuple((I + b).T)]; c = (fa < 0) != (fb < 0); t = np.where(c, fa / np.where(c, fa - fb, 1), 0); q = np.tile(np.array(a, float), (len(I), 1)); q[:, d] += t; P += q * c[:, None]; W += c
    P = lo + (I + P / W[:, None]) * h; Q = []
    for d in range(3):
        e = np.eye(3, dtype=int)[d]; u, v = [np.eye(3, dtype=int)[q] for q in ((d + 1) % 3, (d + 2) % 3)]; A = S[tuple(slice(0, n_ - e[q]) for q, n_ in enumerate(F.shape))]; B_ = S[tuple(slice(e[q], n_) for q, n_ in enumerate(F.shape))]; E = np.argwhere(A != B_); fl = A[tuple(E.T)]
        ok = (E[:, (d + 1) % 3] > 0) & (E[:, (d + 2) % 3] > 0) & np.all(E < np.array(F.shape) - 1, 1); E, fl = E[ok], fl[ok]; c = [idx[tuple((E - o).T)] for o in (u + v, v, 0 * u, u)]; q = np.stack(c, 1); q = np.where(fl[:, None], q, q[:, ::-1]); Q.append(q[np.all(q >= 0, 1)])
    Q = np.concatenate(Q); P = settle(f, P, h)
    if half:   # keep x >= 0 and put the middle row exactly on the middle
        P[np.abs(P[:, 0]) < h * .75, 0] = 0; Q = Q[np.all(P[Q][:, :, 0] >= 0, 1) & (np.sum(P[Q][:, :, 0] == 0, 1) < 4)]; P = settle(f, P, h, True)
    return P, Q
def grad(f, P, e=8e-4): return np.stack([f(*(P + e * np.eye(3)[d]).T) - f(*(P - e * np.eye(3)[d]).T) for d in range(3)], 1) / (2 * e)
def settle(f, P, h, hold=False):
    P = P.copy()
    for _ in range(4):
        g = grad(f, P); d = f(*P.T)[:, None] * g / np.maximum(np.sum(g * g, 1), .05)[:, None]; L = np.linalg.norm(d, axis=1, keepdims=True); d *= np.minimum(1, h * .5 / np.maximum(L, 1e-9))
        if hold: d[P[:, 0] == 0, 0] = 0
        P -= d
    return P
def normals(f, P):
    g = grad(f, P, 1.5e-3); g[P[:, 0] == 0, 0] = 0; return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
def tris(Q): return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
def split(P, T, tag, s):
    """Cuts triangles along s = 0. Returns points, triangles, tags, and which triangles are inside (s < 0)."""
    v = s(*P.T); v = np.where(np.abs(v) < 2e-5, 2e-5, v); sg = v[T] < 0; c = sg.sum(1); keep = (c == 0) | (c == 3); out = [T[keep]]; tg = [tag[keep]]; ins = [c[keep] == 3]; M, mt, ms = T[~keep], tag[~keep], sg[~keep]
    if not len(M): return P, T, tag, c == 3
    one = ms.sum(1) == 1; odd = np.where(one[:, None], ms, ~ms).argmax(1); R = np.arange(len(M)); a, b, d = M[R, odd], M[R, (odd + 1) % 3], M[R, (odd + 2) % 3]
    E = np.concatenate([np.stack([a, b], 1), np.stack([a, d], 1)]); E.sort(1); U, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.ravel(); t = v[U[:, 0]] / (v[U[:, 0]] - v[U[:, 1]]); N = P[U[:, 0]] + (P[U[:, 1]] - P[U[:, 0]]) * t[:, None]; o = len(P); ab, ad = inv[:len(M)] + o, inv[len(M):] + o
    out += [np.stack([a, ab, ad], 1), np.stack([ab, b, d], 1), np.stack([ab, d, ad], 1)]; tg += [mt] * 3; ins += [one, ~one, ~one]
    return np.concatenate([P, N]), np.concatenate(out), np.concatenate(tg), np.concatenate(ins)
def tidy(P, T):
    u, inv = np.unique(T, return_inverse=True); return P[u], inv.reshape(T.shape)
def thin(P, T, ratio, limit=None):
    """Blender's own thinning, which keeps flat places coarse and bends fine."""
    P, T = tidy(P, T); me = bpy.data.meshes.new("t"); me.from_pydata(P.tolist(), [], T.tolist()); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=4e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=3e-4); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("t", me); bpy.context.scene.collection.objects.link(ob); m = ob.modifiers.new("d", "DECIMATE"); m.ratio = ratio; m.use_collapse_triangulate = True; ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
    p = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get("co", p); t = np.empty(len(ev.loop_triangles) * 3, int); ev.loop_triangles.foreach_get("vertices", t); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return p.reshape(-1, 3), t.reshape(-1, 3)

class Kit:
    """Collects finished pieces: points, normals, triangles and a material for each point."""
    def __init__(s): s.P, s.N, s.T, s.M, s.n = [], [], [], [], 0
    def add(s, P, N, T, m): P = np.asarray(P, float); s.P.append(P); s.N.append(np.asarray(N, float)); s.T.append(np.asarray(T, int) + s.n); s.M.append(np.full(len(P), m)); s.n += len(P); return s
    def solid(s, f, lo, hi, h, m, ratio=.3, half=False):
        P, Q = nets(f, lo, hi, h, half); T = tris(Q); P, T = thin(P, T, ratio) if ratio < 1 else tidy(P, T); P = settle(f, P, h); return s.add(P, normals(f, P), T, m)
    def flat(s, P, T, m):   # hard-edged: every triangle gets its own corners
        P = np.asarray(P, float)[np.asarray(T, int)]; n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); return s.add(P.reshape(-1, 3), np.repeat(n, 3, 0), np.arange(len(P) * 3).reshape(-1, 3), m)
    def box(s, c, sz, m, turn=0, r=.006):
        """Box with soft edges. turn: tilt about the x axis."""
        c, q = np.array(c, float), np.array(sz, float) / 2; r = min(r, q.min() * .9); V, N, T = [], [], []; k = math.cos(turn), math.sin(turn)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz_ in (-1, 1):
                    for d in range(3): p = np.array([sx, sy, sz_]) * (q - r); p[d] += r * (sx, sy, sz_)[d]; n = np.array([sx, sy, sz_]) * .35; n[d] = (sx, sy, sz_)[d]; V.append(p); N.append(n / np.linalg.norm(n))
        id_ = lambda a, b, c_, d: ((a > 0) * 4 + (b > 0) * 2 + (c_ > 0)) * 3 + d; C = np.mean(V, 0)
        def quad(*i):
            a, b, c_ = (np.array(V[j]) for j in i[:3]); i = i if np.dot(np.cross(b - a, c_ - a), (a + np.array(V[i[2]])) / 2 - C) > 0 else i[::-1]; T.extend([[i[0], i[1], i[2]], [i[0], i[2], i[3]]])
        for d in range(3):
            o = [q_ for q_ in range(3) if q_ != d]
            for a in (-1, 1):
                def at(u, v, e, d=d, o=o, a=a): w = [0, 0, 0]; w[d] = a; w[o[0]] = u; w[o[1]] = v; return id_(*w, e)
                quad(at(-1, -1, d), at(1, -1, d), at(1, 1, d), at(-1, 1, d))
                for b in (-1, 1): 
                    if d < o[1]: quad(at(b, -1, d), at(b, 1, d), at(b, 1, o[0]), at(b, -1, o[0])) if d < o[0] else None
                    if d < o[1]: quad(at(-1, b, d), at(1, b, d), at(1, b, o[1]), at(-1, b, o[1]))
        V, N = np.array(V), np.array(N); R = lambda A: np.stack([A[:, 0], A[:, 1] * k[0] - A[:, 2] * k[1], A[:, 1] * k[1] + A[:, 2] * k[0]], 1); return s.add(R(V) + c, R(N), T, m)
    def lathe(s, prof, seg, m, axis="x", at=(0, 0, 0), hard=()):
        """Turns a profile [(radius, along), ...] about an axis, with smooth shading except at the points listed in `hard`."""
        prof = np.array(prof, float); d = np.diff(prof, axis=0); n = np.stack([d[:, 1], -d[:, 0]], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); rows = []
        for i in range(len(prof)):
            a, b = n[max(i - 1, 0)], n[min(i, len(n) - 1)]
            if i in hard and 0 < i < len(prof) - 1: rows += [(prof[i], a, 0), (prof[i], b, 1)]
            else: w = a + b; rows.append((prof[i], w / max(np.linalg.norm(w), 1e-9), 1))
        t = np.arange(seg) / seg * math.tau; c, q = np.cos(t), np.sin(t); V, N, T = [], [], []
        for (r, h), (nr, nh), _ in rows:
            V.append(np.stack([np.full(seg, h), r * c, r * q], 1)); N.append(np.stack([np.full(seg, nh), nr * c, nr * q], 1))
        for i in range(len(rows) - 1):
            if rows[i + 1][2] == 1 and rows[i][2] == 0 and np.allclose(rows[i][0], rows[i + 1][0]): continue
            a = np.arange(seg); b = (a + 1) % seg; T += [np.stack([a + i * seg, b + i * seg, b + (i + 1) * seg], 1), np.stack([a + i * seg, b + (i + 1) * seg, a + (i + 1) * seg], 1)]
        V, N, T = np.concatenate(V), np.concatenate(N), np.concatenate(T); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); bad = np.sum(fn * N[T].sum(1), 1) < 0; T[bad] = T[bad][:, ::-1]
        if axis == "z": V, N = V[:, [1, 2, 0]], N[:, [1, 2, 0]]
        if axis == "y": V, N = V[:, [2, 0, 1]], N[:, [2, 0, 1]]
        return s.add(V + np.array(at), N, T[np.linalg.norm(fn, axis=1) > 1e-10], m)
    def tube(s, pts, r, seg, m):
        P = np.array(pts, float); V, N, T = [], [], []; u = None
        for i in range(len(P)):
            d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]) if u is None else u - d * np.dot(u, d); u = u / np.linalg.norm(u); w = np.cross(d, u)
            for j in range(seg): a = j / seg * math.tau; n = u * math.cos(a) + w * math.sin(a); V.append(P[i] + n * r); N.append(n)
        for i in range(len(P) - 1):
            for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; T += [[a, b, b + seg], [a, b + seg, a + seg]]
        V, N, T = map(np.array, (V, N, T)); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); bad = np.sum(fn * N[T[:, 0]], 1) < 0; T[bad] = T[bad][:, ::-1]; return s.add(V, N, T, m)
    def merge(s, k, at=(0, 0, 0)):
        for P, N, T, M in zip(k.P, k.N, k.T, k.M): base = T.min(); s.P.append(P + np.array(at)); s.N.append(N); s.M.append(M)
        o = 0
        for T in k.T: s.T.append(T + s.n)
        s.n += k.n; return s
    def done(s): return np.concatenate(s.P), np.concatenate(s.N), np.concatenate(s.T), np.concatenate(s.M)

# ---------- the body, cut up and dressed ----------
H = .0125
def wall(P, T, off):
    """Strip from the open edge of a patch to the same edge moved by `off` (both faces)."""
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); k = np.sort(E, 1); u, i, c = np.unique(k, axis=0, return_index=True, return_counts=True); E = E[i[c == 1]]; E = E[~np.all(P[E][:, :, 0] < 1e-6, 1)]; n = len(E); V = np.concatenate([P[E[:, 0]], P[E[:, 1]], off[E[:, 1]], off[E[:, 0]]]); r = np.arange(n); a = np.stack([r, r + n, r + 2 * n], 1); b = np.stack([r, r + 2 * n, r + 3 * n], 1); t = np.concatenate([a, b]); return V, np.concatenate([t, t[:, ::-1]])
def build(rank):
    D = SPEC[rank]; B = Body(D); K = Kit(); f = B.solid; zf, zr, bl = D["zf"], D["zr"], D["belt"]
    P, Q = nets(f, (0, .12, zr - .06), (1.02, D["roof"] + .05, zf + .08), H); T = tris(Q); tag = np.full(len(T), PAINT)
    def mark(s, m, only=None, drop=False):
        nonlocal P, T, tag
        P, T, tag, ins = split(P, T, tag, s)
        if only is not None: ins &= np.isin(tag, only)
        if drop: T, tag = T[~ins], tag[~ins]
        else: tag[ins] = m
    mark(lambda x, y, z: B.raw(x, y, z) + .007, DULL)                                                                 # inside the openings
    mark(lambda x, y, z: y - .205 + .0 * z, DULL, [PAINT])                                                            # underneath
    mark(lambda x, y, z: B.lampF(x, y, z), HEAD, [PAINT]); mark(lambda x, y, z: B.lampR(x, y, z), TAIL, [PAINT])
    for g in (B.front, B.rear, B.side): mark(g, GLOSS, [PAINT]); mark(lambda x, y, z, g=g: g(x, y, z) + (.016 if g != B.side else .011), GLASS, [GLOSS])
    whole = (P, T[~np.isin(tag, [GLASS, HEAD, TAIL])])
    for g in B.gaps():
        mark(lambda x, y, z: g(x, y, z) - .0028, 99, [PAINT]); mark(lambda x, y, z: g(x, y, z) + .0028, PAINT, [99]); T, tag = T[tag != 99], tag[tag != 99]
    mark(lambda x, y, z: y - .262, TRIM, [PAINT])
    N = lambda q: normals(f, q)
    for m in (PAINT, DULL, GLOSS, GLASS, TRIM):
        t = T[tag == m]; p, t = thin(P, t, {PAINT: .115, DULL: .025, GLOSS: .35, GLASS: .07, TRIM: .18}[m]); p[np.abs(p[:, 0]) < 2e-3, 0] = 0; K.add(p, N(p), t, m)
    p, t = thin(*whole, .016); n = N(p); K.add(p - n * .007, n, t, DULL)                                                  # black behind the gaps
    p, t = thin(*whole, .016); c = p[:, 1] > bl - .02; t = t[c[t].all(1)]; n = N(p); K.add(p - n * .016, -n, t[:, ::-1], CABIN)   # roof lining and pillars
    for m, lens, sgn in ((HEAD, LENS, -1), (TAIL, REDLENS, 1)):                                                          # lamps: a clear cover over a deep bowl
        p, t = thin(P, T[tag == m], .25); K.add(p, N(p), t, lens); off = p - N(p) * .046; off[:, 1] += (np.mean(p[:, 1]) - p[:, 1]) * .12; K.add(off, N(p), t, GLOSS); V, t2 = wall(p, t, off); K.flat(V, t2, GLOSS)
    lampsOf(K, B, D); dress(K, B, D, rank); return K, B
def lampsOf(K, B, D):
    k = D["lamp"]; spots = {"box": [(.50, .62, .040), (.645, .62, .040)], "wide": [(.50, .610, .030), (.67, .618, .036)], "round": [(.555, .628, .044), (.695, .630, .044)], "slant": [(.56, .610, .026), (.70, .630, .030)], "slit": [(.52, .602, .018), (.62, .612, .020), (.72, .622, .020)], "blade": [(.54, .588, .018), (.64, .600, .022), (.74, .615, .022)]}[k]
    spots = [(x, y + B.dy, r) for x, y, r in spots]
    for x, y, r in spots:
        z = float(B.nose(x, y)) - .052; K.lathe([(r * 1.32, .030), (r * 1.18, .016), (r * 1.02, .0), (r * .98, .004)], 20, CHROME, "z", (x, y, z)); K.lathe([(r, .0), (r * .86, r * .34), (r * .5, r * .55), (.0005, r * .62)], 20, HEAD, "z", (x, y, z + .002))
    a, b = {"box": (0, 0)}.get(k, (spots[0][0] - .07, spots[-1][0] + .06))
    if b: K.tube([(x, float(-.010 + np.interp(x, [s[0] for s in spots], [s[1] + s[2] for s in spots])), float(B.nose(x, .64)) - .030) for x in np.linspace(a + .03, b - .02, 9)], .0045, 6, HEAD)   # daylight strip
    K.lathe([(.018, 0), (.016, .012), (.0005, .016)], 12, AMBER, "z", (spots[-1][0] + .055, spots[-1][1] - .012, float(B.nose(spots[-1][0] + .055, .6)) - .048))
    t = D["tail"]; zz = lambda x, y: float(B.rump(x, y)) + .030
    ring = lambda x, y, r, w, m=TAIL: K.lathe([(r, 0), (r - w * .2, -.010), (r - w * .8, -.010), (r - w, 0)], 28, m, "z", (x, y, zz(x, y)))
    bar = lambda x0, x1, y, h, m=TAIL: [K.box(((x0 + x1) / 2 + d * (x1 - x0) / 6, y, zz((x0 + x1) / 2 + d * (x1 - x0) / 6, y)), ((x1 - x0) / 3 - .004, h, .012), m) for d in (-2, 0, 2)]
    if t == "box": bar(.50, .72, .690, .045); bar(.50, .72, .625, .030, AMBER); bar(.40, .49, .655, .10, CHROME)
    if t == "bar": bar(.33, .76, .690, .020); bar(.33, .76, .628, .020); bar(.62, .76, .659, .018, AMBER)
    if t == "round": ring(.45, .655, .062, .018); ring(.645, .655, .062, .018); ring(.45, .655, .030, .012); ring(.645, .655, .030, .012, AMBER)
    if t == "quad": ring(.42, .660, .052, .014); ring(.57, .663, .052, .014); ring(.715, .666, .048, .014); ring(.57, .663, .024, .010, AMBER)
    if t == "blade": [K.box((x, .683 + .006 * x, zz(x, .683)), (.040, .016, .012), TAIL) for x in np.arange(.022, .78, .044)]; bar(.60, .77, .662, .012, AMBER)
    if t == "ring": ring(.47, .672, .056, .010); ring(.66, .676, .056, .010); ring(.47, .672, .036, .007); ring(.66, .676, .036, .007); bar(.72, .775, .628, .014, AMBER)
def dress(K, B, D, rank):
    zf, zr, bl, w = D["zf"], D["zr"], D["belt"], D["width"]; X = lambda y, z: float(B.width(np.array(y), np.array(z)))
    # nose: mesh in the lower mouth, number panel, fog lamps, lip
    for i in range(9): K.box((.25, .24 + i * .020, zf - .085), (.46, .005, .008), DULL)
    for i in range(12): K.box((.02 + i * .038, .32, zf - .083), (.005, .18, .008), DULL)
    K.box((.20, .315, zf - .115), (.40, .15, .02), METAL)                                                                # cooler behind it
    if D["lamp"] != "box": K.lathe([(.034, .0), (.030, .012), (.0005, .016)], 16, LENS, "z", (.635, .325, float(B.nose(.635, .32)) - .045)); K.lathe([(.044, .006), (.036, .0)], 16, CHROME, "z", (.635, .325, float(B.nose(.635, .32)) - .046))
    if D["lip"]:   # front lip that follows the plan of the nose
        y0 = .158; far = .045 + .012 * rank; xs = np.concatenate([np.linspace(0, .70 + w, 14)]); e = [(x, float(B.nose(x, .26))) for x in xs]; V, T_ = [], []
        for x, z in e: V += [(x, y0 + .020, z - .16), (x, y0 + .020, z + far * (1 - .5 * (x / .8) ** 2)), (x, y0, z + far * (1 - .5 * (x / .8) ** 2) + .004), (x, y0, z - .16)]
        for i in range(len(e) - 1):
            for a, b in ((0, 1), (1, 2), (2, 3)): p, q, r, s = i * 4 + a, i * 4 + b, i * 4 + 4 + b, i * 4 + 4 + a; T_ += [(p, q, r), (p, r, s)]
        n = len(V) - 4; T_ += [(n, n + 2, n + 1), (n, n + 3, n + 2)]; K.flat(V, T_, TRIM); K.flat(V, [t[::-1] for t in T_], TRIM)
    if D["skirt"]: K.box((X(.24, -.04) - .012 + .008 * rank, .178, -.04), (.055 + .01 * rank, .030, 1.66), TRIM, r=.010)
    # sides: mirror on its stalk, handle, flap, aerial, wipers
    mz = B.screen(.6, bl + .05) - .19; e = lambda x, y, z: smax(smax(smax(np.abs(x - .845) - .088 + .25 * np.abs(y - bl - .105), np.abs(y - bl - .105) - .052, .035), z - mz - .055 + 4.5 * (np.hypot(x - .845, (y - bl - .105) * 1.3)) ** 2, .03), mz - .040 - z, .012)
    K.solid(e, (.72, bl, mz - .07), (.97, bl + .19, mz + .09), .010, PAINT, .4); K.box((.845, bl + .105, mz - .0405), (.150, .078, .004), CHROME); K.tube([(.70, bl + .035, mz + .03), (.77, bl + .055, mz + .012), (.82, bl + .075, mz + .005)], .016, 8, GLOSS)
    K.box((X(.735, -.40) + .002, .735, -.40), (.016, .020, .135), PAINT if rank < 3 else GLOSS, r=.007); 
    for s, x in ((0, .10), (1, .52)): p = [(x + t * .40 - .30 * s * 0, 0, 0) for t in (0, 1)]; a = np.linspace(x - .10, x + .34 - .22 * s, 6); K.tube([(max(0, q), float(bl + .012 + .012 * i), float(B.screen(q, bl + .012 + .012 * i)) + .014) for i, q in enumerate(a)], .0055, 5, DULL)
    # tail: tips of the exhaust, plate light, fins
    pos = {1: [.34], 2: [.20, .33]}[D["pipes"]]
    for x in pos: K.lathe([(.030, .05), (.030, -.06), (.040, -.07), (.043, -.06), (.043, .05)], 20, CHROME, "z", (x, .255, zr + .03), hard=(1, 3)); K.lathe([(.030, .0), (.0005, .0)], 16, DULL, "z", (x, .255, zr + .0))
    K.box((.0, .452, float(B.rump(0, .45)) + .008), (.36, .085, .006), METAL)
    if D["diff"]:
        for x in (.0, .11, .44): K.box((x, .225, zr + .17), (.008, .085, .22), GLOSS)
        K.box((.25, .190, zr + .22), (.50, .010, .26), GLOSS, -.10)
    if D["vents"]:
        for i in range(3 + D["vents"]): z = .96 + i * .085; K.box((.44, float(B.height(np.array(.44), np.array(z))) + .003, z), (.20, .008, .045), GLOSS, .42)
    if D["duct"]:
        K.box((.815 + w, .385, zf - .40), (.10, .008, .20), TRIM, .12); K.box((.80 + w, .47, zf - .43), (.09, .008, .18), TRIM, .12)
    # brass cradle on the roof for the flame: rails, feet and a flat pan (the same on every car)
    r = D["roof"]; ry = lambda z: float(B.rl(z)); y = 1.318
    K.tube([(.27, ry(-.72) - .005, -.72), (.27, y, -.70), (.27, y, -.10), (.27, ry(-.08) - .005, -.08)], .011, 8, BRASS)
    for z in (-.66, -.14): K.tube([(0, y, z), (.27, y, z)], .009, 8, BRASS)
    cabin(K, B, D)
def cabin(K, B, D):
    bl = D["belt"]; z0, z1 = D["back"][0] + .1, .60; w = .63
    V = [(0, .30, z0), (w, .30, z0), (w, bl - .01, z0), (0, bl + .0, z0), (0, .30, z1), (w, .30, z1), (w, bl - .03, z1), (0, bl - .03, z1)]; K.flat(V, [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (1, 5, 6), (1, 6, 2), (0, 4, 5), (0, 5, 1)][:6] + [(0, 5, 1), (0, 4, 5)], CABIN); K.flat(V, [(2, 1, 0), (3, 2, 0), (5, 6, 4), (6, 7, 4), (6, 5, 1), (2, 6, 1)], CABIN)
    K.box((.29, bl - .05, .34), (.58, .11, .30), CABIN, .05, .04); K.box((.26, bl - .005, -1.18), (.52, .02, .36), CABIN)
    bolster = lambda c, q, r: (lambda x, y, z: smax(smax(np.abs(x - c[0]) - q[0], np.abs(y - c[1]) - q[1], r), np.abs(z - c[2]) - q[2], r))
    def seat(x, y, z): zz = z + .25 * (y - .55) + .0; hug = .05 * np.clip((np.abs(x - .32) - .12) / .1, 0, 1) ** 2; a = bolster((.32, .68, -.48), (.23 - .0, .28, .050), .06)(x, y, zz - hug); b = bolster((.32, .44, -.22), (.235, .060, .26), .06)(x, y - hug, z); c = bolster((.32, 1.00, -.47), (.115, .075, .040), .05)(x, y, zz); return smin(smin(a, b, .03), c, .03)
    K.solid(seat, (.05, .36, -.72), (.58, 1.10, .08), .020, CABIN, .18)
def shared():
    """Pieces every car can use: wheels, wings, lantern, steering wheel."""
    O = {}; R = .31; W = .108
    t = Kit(); t.lathe([(.212, -W + .010), (.235, -W), (.275, -W - .004), (.298, -W + .010), (.3085, -W + .030), (R, -.03), (R, .03), (.3085, W - .030), (.298, W - .010), (.275, W + .004), (.235, W), (.212, W - .010)], 48, TYRE)
    t.lathe([(.204, -W + .012), (.216, -W + .010), (.216, -W + .018), (.196, -W + .030), (.186, .02), (.196, W - .030), (.208, W - .018), (.216, W - .004), (.212, W + .001), (.204, W - .003), (.196, W - .018)], 48, RIM, hard=(1, 8)); t.lathe([(.150, -.028), (.152, -.026), (.152, -.010), (.150, -.008), (.075, -.008), (.070, .02), (.0005, .02)], 36, METAL, hard=(1, 2, 4, 5)); O["tyre"] = t
    def rim(kind):
        k = Kit(); n = (6, 10, 5)[kind]; face = lambda r: .088 - (.030 * np.clip(1 - r / .2, 0, 1) ** 1.3 if kind < 2 else .070 * step(.19, .135, r) )
        def f(x, y, z):
            r = np.hypot(y, z); a = (np.arctan2(z, y) / math.tau * n + .5) % 1 - .5; s = a * math.tau / n * r; fx = face(r)
            if kind == 0: arm = np.abs(s) - (.030 - .055 * np.clip(r - .05, 0, .15) + .07 * np.clip(r - .17, 0, .05)); arm = smax(arm, -(np.abs(s) - .0075) + .05 * np.clip(.1 - r, 0, 1) * 9, .006)
            elif kind == 1: arm = np.abs(s) - (.0125 - .02 * np.clip(r - .05, 0, .15) + .09 * np.clip(r - .18, 0, .05))
            else: arm = np.abs(s) - (.040 + .10 * np.clip(r - .07, 0, .1))
            d = smax(arm, x - fx - .004 * np.cos(np.clip(s / .03, -1, 1) * 1.5), .010); d = smax(d, fx - .030 - x, .008); hub = smax(r - .046, x - face(0) - .006, .010); hub = smax(hub, .0 - x, .01); d = smin(d, hub, .014); d = smax(d, r - .200, .004)
            for q in range(5): b = np.hypot(y - .030 * math.cos(q * math.tau / 5 + .3), z - .030 * math.sin(q * math.tau / 5 + .3)); d = smax(d, -np.maximum(b - .0062, face(0) - .004 - x), .004)
            return d
        k.solid(f, (-.01, -.21, -.21), (.115, .21, .21), .0062, RIM, .16); k.lathe([(.0005, .012), (.017, .010), (.020, .0)], 16, METAL, "x", (float(face(0.)) + .002, 0, 0)); return k
    for i in range(3): O["rim%d" % i] = rim(i)
    c = Kit(); c.solid(lambda x, y, z: smax(smax(np.abs(np.hypot(y, z) - .140) - .030, np.abs(x + .018) - .034, .012), np.abs(y) - .075, .02) + np.where(z > 0, 0, 1), (-.07, -.1, .08), (.04, .1, .19), .008, TRIM, .4); O["caliper"] = c
    def blade(half, chord, y, z, m, tilt=.10, thick=.020):
        def f(x, yy, zz): u = (zz - z) / chord; v = yy - y + (zz - z) * tilt - .035 * chord * 4 * (u * u) * 0 + .10 * chord * (1 - 4 * u * u) * .5; t_ = thick * np.sqrt(np.clip(1 - 4 * (u - .0) ** 2, 0, 1)) * (1 + .6 * u) + .002; return smax(smax(np.abs(v) - t_, np.abs(zz - z) - chord / 2, .006), np.abs(x) - half, .008)
        k = Kit(); k.solid(f, (0, y - .09, z - chord / 2 - .02), (half + .03, y + .09, z + chord / 2 + .02), .0095, m, .22, True); return k
    def stand(k, x, y0, y1, z): k.box((x, (y0 + y1) / 2, z), (.010, y1 - y0, .11), DULL, .0, .004)
    def plate(k, x, y0, y1, z, c):   # end plate with a cut corner
        o = poly([(z - c / 2, y0 + .05), (z - c / 2, y1), (z + c / 2 - .05, y1), (z + c / 2, y1 - .05), (z + c / 2, y0 + .02), (z + c / 2 - .10, y0)], .012); k.solid(lambda a, b, d: smax(o(d, b), np.abs(a - x) - .0045, .006), (x - .02, y0 - .02, z - c / 2 - .02), (x + .02, y1 + .02, z + c / 2 + .02), .006, GLOSS, .12)
    w1 = blade(.66, .13, .030, .045, PAINT, .20, .016); w2 = blade(.69, .20, .175, .03, PAINT); stand(w2, .46, -.03, .17, .04); plate(w2, .695, .10, .215, .03, .22)
    w3 = blade(.76, .25, .335, .02, TRIM, .12); stand(w3, .42, -.03, .33, .05); plate(w3, .765, .20, .385, .02, .29)
    w4 = blade(.80, .27, .370, .01, TRIM, .12); w4.merge(blade(.78, .12, .250, .05, TRIM, .18, .012)); stand(w4, .42, -.03, .36, .05); plate(w4, .805, .16, .425, .02, .33)
    for i, k in enumerate((w1, w2, w3, w4)): O["wing%d" % (i + 1)] = k
    b = Kit(); y = 0; b.lathe([(.0005, .010), (.10, .008), (.150, .024), (.172, .052), (.180, .052), (.158, .016), (.10, -.004), (.0005, -.006)], 28, BRASS, "y")
    for q in range(6): a = q * math.tau / 6; c_, s_ = math.cos(a), math.sin(a); b.tube([(c_ * .165, .045, s_ * .165), (c_ * .190, .14, s_ * .190), (c_ * .182, .25, s_ * .182), (c_ * .150, .33, s_ * .150)], .0065, 7, BRASS)
    b.lathe([(.162, .322), (.168, .330), (.162, .338), (.154, .330), (.162, .322)], 28, BRASS, "y"); b.lathe([(.195, .136), (.200, .142), (.195, .148), (.190, .142), (.195, .136)], 28, BRASS, "y"); O["lantern"] = b
    s = Kit(); q = [(math.cos(a) * .165, math.sin(a) * .165 * .93, -math.sin(a) * .165 * .37) for a in np.linspace(0, math.tau, 29)]; s.tube(q, .014, 8, CABIN); s.box((0, 0, 0), (.30, .035, .02), CABIN); s.box((0, -.07, .03), (.035, .14, .02), CABIN); s.tube([(0, 0, 0), (0, -.06, .16)], .03, 8, CABIN); O["steer"] = s
    return O

# ---------- soft shadow baked into every point ----------
def mirrored(P, N, T, M): Q = P.copy(); Q[:, 0] *= -1; n = N.copy(); n[:, 0] *= -1; return np.concatenate([P, Q]), np.concatenate([N, n]), np.concatenate([T, T[:, ::-1] + len(P)]), np.concatenate([M, M])
def bake(P, N, T, M, half, floor=True, rays=24, far=.7):
    A, _, t, m = mirrored(P, N, T, M) if half else (P, N, T, M); t = t[~np.isin(m[t[:, 0]], [GLASS, LENS, REDLENS])]; A = A.tolist(); t = t.tolist()
    if floor: n = len(A); A += [(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)]; t += [(n, n + 1, n + 2), (n, n + 2, n + 3)]
    for x in ((-.79, .79) if floor else ()):   # where the wheels stand
        for z in AX: n = len(A); A += [(x + d, RW + RW * math.sin(a * math.tau / 12), z + RW * math.cos(a * math.tau / 12)) for d in (-.1, .1) for a in range(12)]; t += [(n + a, n + (a + 1) % 12, n + 12 + (a + 1) % 12) for a in range(12)] + [(n + a, n + 12 + (a + 1) % 12, n + 12 + a) for a in range(12)] + [(n + d, n + d + a, n + d + a + 1) for d in (0, 12) for a in range(1, 11)]
    tree = BVHTree.FromPolygons(A, t); g = (1 + 5 ** .5) / 2; i = np.arange(rays) + .5; ph = math.tau * i / g; rr = np.sqrt(i / rays); D = np.stack([rr * np.cos(ph), rr * np.sin(ph), np.sqrt(1 - i / rays)], 1); out = np.zeros(len(P))
    for v in range(len(P)):
        n = N[v]; u = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u) + 1e-9; dirs = D @ np.stack([u, np.cross(n, u), n]); o = Vector(P[v] + n * .004); hit = 0
        for d in dirs:
            h = tree.ray_cast(o, Vector(d), far)[3]
            if h is not None: hit += 1 - (h / far) ** 1.5 * .9
        out[v] = 1 - hit / rays
    return out

# ---------- writing the file, and pictures ----------
def pack(name, K, half, floor=False, extra=None):
    P, N, T, M = K.done(); key = np.concatenate([np.round(P * 8000), np.round(N * 100), M[:, None]], 1); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P, N, M, T = P[i], N[i], M[i], inv.ravel()[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    ao = bake(P, N, T, M, half, floor); return dict(name=name, half=half, verts=len(P), tris=len(T), **(extra or {})), (P, N, T, M, ao)
def parts(ranks, common=True):
    o = [pack("car%d" % r, *(lambda kb: (kb[0], True, True, dict(anchor=[round(float(kb[1].height(np.array(0.), np.array(SPEC[r]["zr"] + .13))), 4), round(SPEC[r]["zr"] + .13, 4)], roof=SPEC[r]["roof"], belt=SPEC[r]["belt"], nose=SPEC[r]["zf"], tail=SPEC[r]["zr"])))(build(r))) for r in ranks]
    return o + ([pack(k, v, k.startswith("wing")) for k, v in shared().items()] if common else [])
def export():
    """Builds the cars in several Blenders at once, then writes them into one file."""
    import subprocess, pickle
    jobs = [subprocess.Popen([bpy.app.binary_path, "-b", "-P", os.path.abspath(__file__), "--", "part", j], stdout=subprocess.DEVNULL) for j in ("05", "14", "23")]; assert not any([j.wait() for j in jobs]), "a car failed to build"
    done = []; [done.extend(pickle.load(open(os.path.join(OUT, "part%s.pkl" % j), "rb"))) for j in ("05", "14", "23")]; head, data = [], b""
    for h, (P, N, T, M, ao) in sorted(done, key=lambda q: q[0]["name"]):
        assert len(P) < 65536 and np.abs(P).max() < 4; head.append(h); print("%-8s %6d points %6d triangles" % (h["name"], len(P), len(T)))
        data += np.round(P * 8000).astype("<i2").tobytes() + bytes(-len(P) * 6 % 4) + np.concatenate([np.round(N * 127).astype("i1"), M[:, None].astype("i1")], 1).tobytes() + np.round(np.clip(ao, 0, 1) * 255).astype("u1").tobytes() + bytes(-len(P) % 4) + T.astype("<u2").tobytes() + bytes(-len(T) * 6 % 4)
    j = json.dumps(head, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4); p = os.path.join(ROOT, "assets", "cars.bin")
    with open(p, "wb") as f: f.write(gzip.compress(struct.pack("<I", len(j)) + j + data, 9, mtime=0))
    print("EXPORT", os.path.getsize(p) // 1024, "kB")
def part(which):
    import pickle; pickle.dump(parts([int(c) for c in which], "0" in which), open(os.path.join(OUT, "part%s.pkl" % which), "wb"))
def still(r, views):
    S = bpy.context.scene; C = lambda c, ro, me=0., cc=0., em=None, al=1: (c, ro, me, cc, em, al); paint = [(.62, .65, .68), (.55, .035, .02), (.02, .08, .38), (.75, .36, .02), (.012, .013, .018), (.16, .19, .25)][r]
    look = {DULL: C((.012,) * 3, .7), PAINT: C(paint, .35, .35, 1), GLASS: C((.01, .015, .02), .03, 0, 0, None, .45), HEAD: C((1, 1, 1), .2, 0, 0, (1, .97, .9, 6)), TAIL: C((.6, .01, .01), .2, 0, 0, (1, .03, .015, 5)), METAL: C((.35,) * 3, .35, 1), GLOSS: C((.008,) * 3, .12), LENS: C((.8,) * 3, .02, 0, 0, None, .12), CABIN: C((.02, .02, .022), .8), TRIM: C((.02, .02, .024), .3), BRASS: C((.75, .45, .16), .25, 1), REDLENS: C((.4, .01, .01), .03, 0, 0, None, .45), RIM: C((.6, .62, .66), .22, 1), TYRE: C((.012,) * 3, .75), CHROME: C((.8,) * 3, .08, 1), AMBER: C((.8, .25, .02), .2, 0, 0, (1, .35, .03, .6))}; mats = []
    for i in range(16):
        c, ro, me, cc, em, al = look[i]; m = bpy.data.materials.new(str(i)); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"].inputs; b["Base Color"].default_value = (*c, 1); b["Roughness"].default_value = ro; b["Metallic"].default_value = me; b["Coat Weight"].default_value = cc; b["Alpha"].default_value = al
        if em: b["Emission Color"].default_value = (*em[:3], 1); b["Emission Strength"].default_value = em[3]
        mats.append(m)
    def put(K, half, at=(0, 0, 0), flip=False):
        P, N, T, M = K.done(); P, N, T, M = mirrored(P, N, T, M) if half else (P, N, T, M); s = -1 if flip else 1; P = P * (s, 1, s) + np.array(at); N = N * (s, 1, s); me = bpy.data.meshes.new("p"); me.from_pydata([(x, -z, y) for x, y, z in P.tolist()], [], T.tolist())
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set("material_index", M[T[:, 0]].astype("i4")); me.polygons.foreach_set("use_smooth", np.ones(len(T), bool)); me.update(); me.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in N.tolist()]); ob = bpy.data.objects.new("p", me); S.collection.objects.link(ob)
    K, B = build(r); O = shared(); put(K, True); D = SPEC[r]
    for z in AX:
        for s in (1, -1): [put(O[k], False, (.79 * s, RW, z), s < 0) for k in ("tyre", "rim%d" % (1, 0, 1, 1, 2, 2)[r], "caliper")]
    wing = (1, 2, 2, 3, 3, 4)[r]; put(O["wing%d" % wing], True, (0, float(B.height(np.array(0.), np.array(D["zr"] + .13))), D["zr"] + .13)); put(O["lantern"], False, (0, 1.322, -.40)); put(O["steer"], False, (.34, D["belt"] + .0, .20))
    print("TRIS", sum(len(t) for t in K.T) * 2, {m: sum(len(t) * 2 for t, q in zip(K.T, K.M) if q[0] == m) for m in range(16)}, {k: sum(len(t) for t in v.T) for k, v in O.items()})
    g = bpy.data.meshes.new("g"); g.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); S.collection.objects.link(bpy.data.objects.new("g", g)); gm = bpy.data.materials.new("g"); gm.use_nodes = True; b = gm.node_tree.nodes["Principled BSDF"].inputs; b["Base Color"].default_value = (.03, .032, .036, 1); b["Roughness"].default_value = .32; g.materials.append(gm)
    def area(at, to, size, e, c): l = bpy.data.lights.new("a", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = size; l.energy = e; l.color = c; o = bpy.data.objects.new("a", l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); S.collection.objects.link(o)
    area((0, 0, 5), (0, 0, 0), (1.2, 7), 260, (.85, .92, 1)); area((-6, 0, 2.4), (0, 0, .6), (8, .7), 170, (1, .62, .32)); area((6, 1, 2.4), (0, 0, .6), (8, .7), 170, (.55, .72, 1)); area((0, -9, 2.5), (0, 0, .6), (5, .8), 180, (.8, .9, 1)); area((0, 9, 2.5), (0, 0, .6), (5, .8), 180, (1, .8, .6))
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.012, .016, .026, 1)
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); S.collection.objects.link(co); S.camera = co; R = S.render; R.engine = "CYCLES"; S.cycles.samples = 14; S.cycles.use_denoising = True; S.cycles.max_bounces = 6; R.resolution_x, R.resolution_y = 900, 506; S.view_settings.view_transform = "AgX"; S.view_settings.look = "AgX - Medium High Contrast"; R.image_settings.file_format = "PNG"
    try: q = bpy.context.preferences.addons["cycles"].preferences; q.compute_device_type = "OPTIX"; q.get_devices(); [setattr(d, "use", True) for d in q.devices]; S.cycles.device = "GPU"
    except Exception as e: print("no graphics card rendering:", e)
    V = dict(front=((3.6, 1.25, 4.9), (.0, .55, .25), 46), rear=((-2.9, 1.35, -5.0), (0, .58, -.25), 46), side=((7.5, .95, 0), (0, .62, 0), 50), top=((.01, 8.5, -.2), (0, 0, 0), 50), lamp=((1.5, .95, 3.9), (.55, .55, 1.7), 60), tail=((-1.6, 1.0, -3.9), (-.35, .6, -1.9), 60), nose=((0, .9, 7), (0, .6, 0), 60), chase=((0, 2.0, -6.2), (0, .8, 2), 32))
    for v in views: at, to, cam.lens = V[v]; A, Q = [Vector((p[0], -p[2], p[1])) for p in (at, to)]; co.location = A; co.rotation_euler = (Q - A).to_track_quat("-Z", "Y").to_euler(); R.filepath = os.path.join(OUT, f"car{r}-{v}.png"); bpy.ops.render.render(write_still=True)
    if "save" in args: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"car{r}.blend"))
bpy.ops.wm.read_factory_settings(use_empty=True)
if args[0] == "export": export()
elif args[0] == "part": part(args[1])
else: [still(int(r), [a for a in args[1:] if a.isalpha() and a != "save"] or ["front", "rear"]) for r in args[1:] if r.isdigit()][:1]
