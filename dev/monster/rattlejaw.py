"""Rattlejaw: a dead saloon car on twelve legs. Modelled, rigged and animated here, in Blender.

  blender -b -P dev/monster/rattlejaw.py -- export     writes assets/rattlejaw.bin for the game (mesh + baked animation)
  blender -b -P dev/monster/rattlejaw.py -- still 9    draws one frame of the run to dev/out/rj-run9.png  (or: still-eat N)
  add "save" to keep a .blend you can open

Everything is written as (x left, f forward, u up) and turned into Blender's axes by B()."""
import bpy, sys, math, random, json, struct, os
from mathutils import Vector, Matrix, Euler, noise
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, "dev", "out"); os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["export"]
bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(7); scene = bpy.context.scene; scene.render.fps = 30
B = lambda x, f, u: Vector((x, -f, u))
RUST, DARK, PAINT, BONE, STEEL, RED, EYE = (.36, .16, .08), (.055, .05, .06), (.30, .33, .30), (.80, .72, .55), (.26, .25, .28), (1, .10, .03), (1, .82, .45)
DULL, METAL, GLOW, LAMP = 0, 1, 2, 3

class Part:
    """Collects coloured polygons for one moving piece."""
    def __init__(s, name): s.name = name; s.v = []; s.f = []; s.k = []
    def poly(s, pts, col, mat=DULL):
        n = len(s.v); s.v += [B(*p) for p in pts]; s.f.append(list(range(n, n + len(pts)))); s.k.append((*col, mat))
    def loft(s, rings, col, mat=DULL, caps=True, pick=None):
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]; m = len(a)
            for j in range(m): s.poly([a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]], pick(i, j) if pick else col, mat)
        if caps: s.poly(rings[0][::-1], col, mat); s.poly(rings[-1], col, mat)
    def tube(s, p, q, r0, r1, col, mat=METAL, n=6, bend=0):
        p, q = Vector(p), Vector(q); d = (q - p).normalized(); a = d.orthogonal().normalized(); b = d.cross(a); k = 4 if bend else 1; rings = []
        for i in range(k + 1):
            t = i / k; c = p.lerp(q, t) + Vector((0, 0, bend * math.sin(math.pi * t))); r = r0 + (r1 - r0) * t
            rings.append([tuple(c + (a * math.cos(j / n * math.tau) + b * math.sin(j / n * math.tau)) * max(r, .004)) for j in range(n)])
        s.loft(rings, col, mat)
    def box(s, c, sz, col, mat=DULL):
        (x, f, u), (a, b, h) = c, [q / 2 for q in sz]; s.loft([[(x - a, f - b, u + e), (x + a, f - b, u + e), (x + a, f + b, u + e), (x - a, f + b, u + e)] for e in (-h, h)], col, mat)
    def ball(s, c, r, col, mat, n=8, squash=1):
        s.loft([[(c[0] + math.cos(j / n * math.tau) * r * math.sin(t), c[1] + math.sin(j / n * math.tau) * r * math.sin(t) * squash, c[2] + r * math.cos(t)) for j in range(n)] for t in (.35, .95, 1.57, 2.2, 2.8)], col, mat)
    def make(s):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); me.update(); ob = bpy.data.objects.new(s.name, me); scene.collection.objects.link(ob)
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"); ma = me.attributes.new("kind", "INT", "FACE")
        for p, (r, g, b, m) in zip(me.polygons, s.k):
            ma.data[p.index].value = m; c = p.center; w = 1 if m >= 2 else .7 + .6 * noise.noise(c * 2.3) + .25 * noise.noise(c * 9)
            for l in p.loop_indices: ca.data[l].color = (r * w, g * w, b * w, 1)
        ob.rotation_mode = "QUATERNION"; return ob

def patch(base):   # paint with rust eating through it
    return lambda i, j: RUST if random.random() < .5 else base

# ---- body: floor at u=0, belt line at .95, roof at 1.6 ----
body = Part("body")
side = lambda f, w, top: [(-w * .8, f, 0), (w * .8, f, 0), (w, f, .28), (w * 1.02, f, .62), (w * .93, f, top), (-w * .93, f, top), (-w * 1.02, f, .62), (-w, f, .28)]
body.loft([side(.95, .93, .98), side(.3, .97, .97), side(-1.0, .97, .96), side(-1.9, .95, .98), side(-2.55, .84, .86)], PAINT, METAL, pick=patch(PAINT))
roof = [(-.62, .1, 1.60), (.62, .1, 1.57), (.60, -1.15, 1.52), (-.62, -1.15, 1.60)]; belt = [(-.84, .85, .97), (.84, .85, .97), (.86, -1.9, .97), (-.86, -1.9, .97)]
body.loft([[(x, f, u) for x, f, u in roof], [(x * .96, f, u + .07) for x, f, u in roof]], RUST, METAL)
for i in range(4):
    a, b, c, d = belt[i], belt[(i + 1) % 4], roof[(i + 1) % 4], roof[i]; body.poly([tuple(Vector(p).lerp(Vector((0, -.5, 1.2)), .06)) for p in (a, b, c, d)], (.02, .015, .02)); body.tube(a, d, .06, .05, RUST)
for s in (1, -1): body.tube((.86 * s, -.45, .97), (.62 * s, -.5, 1.57), .05, .045, PAINT); body.box((.99 * s, -.45, .55), (.03, 1.15, .62), (.22, .25, .24), METAL); body.box((1.02 * s, -.85, .72), (.03, .16, .04), STEEL, METAL)
body.poly([(-.7, 1.0, .1), (.7, 1.0, .1), (.62, 1.0, .86), (-.62, 1.0, .86)], RED, GLOW)                                             # throat
for i in range(5): body.tube((-.75, 1.03 + .02 * i, .16 + .15 * i), (.75, 1.03 + .02 * i, .16 + .15 * i), .035, .035, DARK, DULL)
for x, u, r in ((-.42, 1.18, .085), (-.16, 1.30, .06), (.20, 1.22, .10), (.47, 1.33, .055), (.05, 1.08, .05)): body.ball((x, .84 - (u - .97) * 1.15, u), r, EYE, LAMP, 6)   # small eyes behind the broken windscreen
for i in range(9):                                                                                                                      # exhaust-pipe spines
    f = -.1 - i * .29; x = (-1) ** i * random.uniform(.1, .42); u = 1.6 if f > -1.15 else .95; body.tube((x, f, u), (x * 1.9, f - random.uniform(.35, .7), u + random.uniform(.5, .95) * (1 - i * .05)), .075, .03, RUST if i % 2 else STEEL, METAL)
body.box((0, -2.6, .5), (1.5, .1, .22), DARK); [body.box((.62 * s, -2.62, .72), (.3, .06, .16), (.5, .03, .02), GLOW) for s in (1, -1)]
for i in range(4): body.tube((-.5 + .33 * i, -2.5, .1), (-.6 + .4 * i, -3.0 - .25 * (i % 2), -.55), .035, .012, DARK, DULL, 5)      # torn pipes trailing

def teeth(p, rim, sign, n):
    pts = [Vector(q) for q in rim]; L = [0]
    for a, b in zip(pts, pts[1:]): L.append(L[-1] + (b - a).length)
    for i in range(n):
        d = L[-1] * (i + .5) / n; k = max(j for j in range(len(L) - 1) if L[j] <= d); c = pts[k].lerp(pts[k + 1], (d - L[k]) / (L[k + 1] - L[k])); h = random.uniform(.2, .34) * (1.5 if i % 4 == 1 else 1)
        p.tube(c, c + Vector((random.uniform(-.05, .05), random.uniform(-.02, .08), -sign * h)), .062, .004, BONE, DULL, 5)
# ---- upper jaw: the bonnet, hinged at the windscreen. Own origin at the hinge (f .95, u .9) ----
up = Part("jawTop")
ring = lambda f, w, lo, hi: [(-w, f, lo), (w, f, lo), (w * 1.02, f, (lo + hi) / 2), (w * .86, f, hi), (-w * .86, f, hi), (-w * 1.02, f, (lo + hi) / 2)]
up.loft([ring(0, .94, -.36, .1), ring(.9, .95, -.34, .08), ring(1.7, .9, -.30, 0), ring(2.02, .78, -.26, -.08)], PAINT, METAL, pick=patch(PAINT))
up.poly([(-.8, .05, -.365), (-.68, 1.9, -.30), (.68, 1.9, -.30), (.8, .05, -.365)], (.45, .05, .04))
teeth(up, [(-.86, .25, -.33), (-.84, 1.6, -.28), (-.66, 1.98, -.25), (.66, 1.98, -.25), (.84, 1.6, -.28), (.86, .25, -.33)], 1, 25)
for s in (1, -1): up.tube((.56 * s, 1.7, -.02), (.56 * s, 2.12, -.03), .27, .25, RUST, METAL, 10); up.ball((.56 * s, 2.1, -.03), .22 if s > 0 else .19, EYE, LAMP, 10, .6); up.tube((.32 * s, 2.13, .13), (.86 * s, 2.10, .27), .05, .035, DARK)
for i in range(5): up.box((-.36 + .18 * i, .8, .1), (.05, .7, .03), DARK)
# ---- lower jaw: bumper and sump. Origin at (f .95, u .12) ----
lo = Part("jawLow")
lo.loft([ring(0, .82, -.2, .08), ring(1.0, .86, -.2, .06), ring(1.75, .8, -.16, .08), ring(1.98, .66, -.1, .06)], RUST, METAL, pick=patch(STEEL))
lo.poly([(.7, .05, .085), (.58, 1.85, .085), (-.58, 1.85, .085), (-.7, .05, .085)], (.42, .05, .04)); teeth(lo, [(-.74, .3, .07), (-.74, 1.5, .07), (-.55, 1.92, .07), (.55, 1.92, .07), (.74, 1.5, .07), (.74, .3, .07)], -1, 23)
lo.tube((-.95, 2.0, -.08), (.95, 2.0, -.08), .09, .09, STEEL, METAL, 6); lo.tube((.1, .3, .1), (-.25, 2.35, .16), .13, .03, (.5, .05, .06), DULL, 6, .16)

# ---- twelve legs, two pieces each: thigh along +f from the hip, shin along +f from the knee ----
L1, L2, HIPS = 1.55, 2.75, [1.15, .52, -.12, -.8, -1.5, -2.2]
def leg_parts(tag, n):
    t = Part("thigh" + tag); t.tube((-.1, 0, 0), (.1, 0, 0), .27, .27, DARK, DULL, 10); t.tube((-.12, 0, 0), (.12, 0, 0), .15, .15, RUST, METAL, 8); t.tube((0, 0, 0), (0, L1, 0), .13, .085, RUST if n % 2 else STEEL, METAL, 6); t.tube((0, .25, .12), (0, L1 - .15, .13), .045, .045, STEEL, METAL, 5)
    for i in range(3): t.tube((0, .45 + .36 * i, .08), (0, .30 + .36 * i, .36), .05, .004, DARK, DULL, 4)
    s = Part("shin" + tag); s.ball((0, 0, 0), .135, DARK, METAL, 7); s.tube((0, 0, 0), (0, L2 * .62, 0), .085, .06, STEEL if n % 2 else RUST, METAL, 6); s.tube((0, L2 * .58, 0), (0, L2, 0), .075, .006, DARK, METAL, 5); s.tube((0, .2, -.09), (0, L2 * .5, -.08), .035, .03, RUST, METAL, 5)
    for i in range(2): s.tube((0, .7 + .5 * i, .04), (0, .55 + .5 * i, .27), .04, .004, DARK, DULL, 4)
    return t.make(), s.make()
Body, Up, Lo = body.make(), up.make(), lo.make(); legs = [(sd, i, *leg_parts(f"{'L' if sd > 0 else 'R'}{i}", i)) for sd in (1, -1) for i in range(6)]
parts = [Body, Up, Lo] + [q for l in legs for q in l[2:]]

# ---- only for the catch: the driver, the open cockpit, and "roof", an empty piece that carries the car's own roof in the game ----
SUIT, TROUSER, HELMET, SKIN, SHOE = (.80, .26, .06), (.07, .09, .16), (.86, .80, .66), (.62, .38, .25), (.75, .75, .72)
def limb(name, l, r0, r1, c, tip=None):
    p = Part(name); p.tube((0, 0, 0), (0, 0, -l), r0, r1, c, DULL, 6)
    if tip: p.ball((0, .05 if tip == SHOE else 0, -l), .085, tip, DULL, 6)
    return p.make()
tor = Part("torso"); tor.loft([[(x * a, y * b, u) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for u, a, b in ((-.02, .15, .11), (.22, .17, .12), (.46, .23, .13), (.56, .12, .09))], SUIT); tor.box((0, .125, .3), (.07, .02, .42), HELMET); Torso = tor.make()
hd = Part("head"); hd.ball((0, 0, .15), .18, HELMET, METAL, 9); hd.box((0, .13, .15), (.24, .12, .11), (.02, .02, .03), METAL); hd.box((0, 0, .335), (.07, .3, .03), SUIT); Head = hd.make()
arms = [(sd, limb(f"arm{sd}", .29, .068, .055, SUIT), limb(f"fore{sd}", .27, .055, .045, SUIT, SKIN)) for sd in (1, -1)]; shanks = [(sd, limb(f"leg{sd}", .42, .095, .07, TROUSER), limb(f"foot{sd}", .42, .07, .055, TROUSER, SHOE)) for sd in (1, -1)]
pit = Part("pit"); pit.poly([(-.70, .62, .905), (.70, .62, .905), (.72, -1.18, .905), (-.72, -1.18, .905)], (.012, .012, .018))
for s in (1, -1): pit.box((.33 * s, -.62, 1.0), (.42, .12, .34), (.10, .11, .15)); pit.box((.33 * s, -.62, 1.21), (.22, .1, .12), (.10, .11, .15))
for i in range(12):
    a = i / 12 * math.tau; pit.tube((.33 + .15 * math.cos(a), .28, 1.0 + .13 * math.sin(a)), (.33 + .15 * math.cos(a + .53), .28, 1.0 + .13 * math.sin(a + .53)), .018, .018, (.05, .05, .06), DULL, 4)
for x, f in ((-.72, .6), (.72, .6), (-.74, -.4), (.74, -.4), (-.72, -1.1), (.72, -1.1)): pit.tube((x, f, .86), (x * .93, f - .06, 1.06), .05, .008, STEEL, METAL, 4)      # torn pillars
Pit = pit.make(); Roof = bpy.data.objects.new("roof", bpy.data.meshes.new("roof")); scene.collection.objects.link(Roof); Roof.rotation_mode = "QUATERNION"
person = [Torso, Head] + [q for a in arms + shanks for q in a[1:]]; extras = person + [Pit, Roof]; parts += extras

# ---- animation: written into real Blender keyframes, one action per clip ----
def aim(p, q, up_=Vector((0, 0, 1))):            # matrix whose +f axis runs from p to q (game axes)
    f = (q - p).normalized(); x = f.cross(up_).normalized() * -1; u = f.cross(x); x = u.cross(f); return p, f, u
def to_blender(p, f, u):
    P, F, Uu = B(*p), B(*f), B(*u); y = -F; x = y.cross(Uu); m = Matrix((x, y, Uu)).transposed().to_4x4(); m.translation = P; return m
def pose(frame, at, rot, jaw, feet, more={}):
    """at: body place, rot: pitch, roll, yaw. jaw: how open, 0 to 1. feet(side, i) gives a foot place."""
    M = Matrix.Translation(B(*at)) @ Euler((rot[0], rot[1], rot[2])).to_matrix().to_4x4(); mats = {Body: M}
    mats[Up] = M @ Matrix.Translation(B(0, .95, .92)) @ Matrix.Rotation(-(.08 + .50 * jaw), 4, "X"); mats[Lo] = M @ Matrix.Translation(B(0, .95, .14)) @ Matrix.Rotation(.06 + .55 * jaw, 4, "X")
    for sd, i, t, s in legs:
        h = M @ B(.98 * sd, HIPS[i], .34); hip = Vector((h.x, -h.y, h.z)); foot = Vector(feet(sd, i)); d = foot - hip; r = min(max(d.length, .9), L1 + L2 - .02); foot = hip + d.normalized() * r; d = foot - hip
        a = (L1 * L1 + r * r - L2 * L2) / (2 * r); hgt = math.sqrt(max(0, L1 * L1 - a * a)); n = d.normalized(); pole = Vector((sd * .5, 0, 1)); pole = (pole - n * pole.dot(n)).normalized(); knee = hip + n * a + pole * hgt
        side_ = Vector((0, 1, 0)); mats[t] = to_blender(*aim(hip, knee, pole)); mats[s] = to_blender(*aim(knee, foot, pole))
    mats.update(more)
    for ob in extras: ob.scale = more[ob].to_scale() if ob in more else (0, 0, 0); ob.keyframe_insert("scale", frame=frame)
    for ob, m in mats.items():
        loc, q, _ = m.decompose()
        if ob.get("q"): q0 = Vector(ob["q"]); q = -q if q0.dot(Vector(q)) < 0 else q
        ob["q"] = list(q); ob.location = loc; ob.rotation_quaternion = q; ob.keyframe_insert("location", frame=frame); ob.keyframe_insert("rotation_quaternion", frame=frame)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
RUN, STRIDE = 24, 3.0        # frames in the loop; metres a foot covers on the ground. One loop carries it 2 * STRIDE forward.
def run_pose(k):
    t = (k % RUN) / RUN; w = math.tau * t
    def foot(sd, i):
        ph = (t + (i % 2) * .5 + (0 if sd > 0 else .5) + i * .055) % 1; f0 = HIPS[i] * 1.55 + .3; x = sd * (2.55 + .35 * math.sin(i * 1.9))
        if ph < .5: return (x, f0 + STRIDE * (.5 - ph * 2), 0)
        q = (ph - .5) * 2; return (x + sd * .25 * math.sin(math.pi * q), f0 + STRIDE * (sm(0, 1, q) - .5), .95 * math.sin(math.pi * q))
    pose(k, (.07 * math.sin(w), 0, 1.30 + .10 * math.sin(2 * w)), (-.05 + .045 * math.sin(2 * w + 1), .05 * math.sin(w), .05 * math.sin(w + 1)), .20 + .13 * math.sin(2 * w) + .06 * math.sin(6 * w), foot)
# ---- the catch. Measured from the middle of the player's car, +f the way it points: lands on the boot, tears the roof off, lifts the driver out, eats them, then goes for the camera ----
EAT, CUE = 116, dict(slam=15, rip=31, grab=45, throw=78, bite=88, chew=94, gulp=99, lunge=103, end=112)
def keys(k, *ks):
    """Smooth travel through (frame, value) pairs; values are numbers or tuples."""
    if k <= ks[0][0]: return ks[0][1]
    for (a, p), (b, q) in zip(ks, ks[1:]):
        if k <= b: e = sm(a, b, k); return tuple(x + (y - x) * e for x, y in zip(p, q)) if isinstance(p, tuple) else p + (q - p) * e
    return ks[-1][1]
def eat_pose(k):
    C = CUE; shake = math.sin(k * 2.3) * .035; rip = sm(24, C["rip"], k)
    f = keys(k, (0, -12.0), (C["slam"], -4.3), (26, -4.1), (33, -4.7), (44, -4.2), (62, -4.6), (76, -4.6), (87, -4.2), (99, -4.5), (103, -4.8), (110, .5), (EAT, .7)); u = keys(k, (0, 1.4), (8, 3.0), (C["slam"], 1.95), (26, 1.95), (33, 2.35), (44, 2.05), (62, 2.35), (76, 2.4), (87, 2.15), (103, 2.3), (110, 1.45), (EAT, 1.35))
    pitch = keys(k, (0, .0), (8, -.22), (C["slam"], .16), (26, .18), (33, -.10), (44, .16), (62, .06), (78, .02), (84, -.16), (88, .10), (92, -.02), (95, .08), (103, -.14), (110, .02)); roll = shake * (1 if k > 15 else 0) + .10 * math.sin(k * .16) * sm(48, 60, k) * (1 - sm(100, 106, k))
    jaw = keys(k, (0, .35), (8, .75), (C["slam"], .25), (30, .15), (34, .55), (44, .25), (62, .35), (72, .8), (84, 1.05), (C["bite"], -.40), (91, .30), (C["chew"], -.38), (97, .16), (C["gulp"], -.40), (103, .25), (109, 1.15), (C["end"], 1.05), (EAT, -.3))
    M = Matrix.Translation(B(.0, f, u)) @ Euler((pitch, roll, 0)).to_matrix().to_4x4(); inmouth = lambda d, h=.42: (lambda p: Vector((p.x, -p.y, p.z)))(M @ B(0, d, h))
    # the driver: seated, dragged up by the chest, held out, thrown in head first
    chest = Vector(keys(k, (C["grab"], (.33, -.42, 1.12)), (50, (.30, -.40, 1.5)), (63, (.10, .15, 2.75)), (C["throw"], (.05, .2, 2.75)), (82, (0, .1, 3.35)))); tip = -1.45 * sm(79, 86, k); mouth = inmouth(keys(k, (86, 2.35), (91, 2.25), (C["gulp"], 1.15))); chest = chest.lerp(mouth, sm(81, 87, k))
    more, kick = {}, sm(C["rip"], 50, k)
    if C["rip"] <= k:
        more[Pit] = Matrix.Identity(4); e = k - C["rip"]; lift = keys(k, (C["rip"], (0, -.4, 1.05)), (36, (.1, -1.0, 2.7)), (41, (1.6, -1.6, 3.3)), (50, (6.5, -4.0, .5)), (56, (8.6, -5, .4))); tumble = min(e, 19)
        more[Roof] = Matrix.Translation(B(*lift)) @ Euler((-.10 * tumble, .24 * tumble, .08 * tumble)).to_matrix().to_4x4() @ Matrix.Translation(B(0, .4, -1.05))
        if k < C["gulp"]:
            sway = .28 * math.sin(k * .33) * sm(50, 60, k) * (1 - sm(78, 84, k)); D = Matrix.Translation(B(*chest)) @ Euler((tip + .22 * sm(50, 60, k) * (1 - sm(78, 82, k)), sway, .25 * math.sin(k * .21) * kick)).to_matrix().to_4x4() @ Matrix.Scale(1.18, 4) @ Matrix.Translation(B(0, 0, -.36)); T = lambda x, a, z: Matrix.Translation(B(x, a, z)); X = lambda a: Matrix.Rotation(a, 4, "X"); Y = lambda a: Matrix.Rotation(a, 4, "Y")
            more[Torso] = D; more[Head] = D @ T(0, 0, .55) @ X(-.45 * sm(31, 38, k) * (1 - sm(80, 86, k)) + .12 * math.sin(k * .9) * kick) @ Matrix.Rotation(.4 * math.sin(k * .55) * kick, 4, "Z")
            for n, (sd, a, b) in enumerate(arms):
                up_ = keys(k, (31, 1.1), (37, 2.5), (48, 2.7), (80, 2.4), (88, .4)); S = D @ T(.22 * sd, 0, .49) @ X(-(up_ + .5 * math.sin(k * .85 + n * 2.1) * kick)) @ Y(sd * (-.35 - .25 * math.sin(k * .6 + n))); more[a] = S; more[b] = S @ T(0, 0, -.28) @ X(-.7 - .5 * math.sin(k * 1.1 + n * 1.7) * kick)
            for n, (sd, a, b) in enumerate(shanks):
                fold = 1 - sm(C["grab"] + 2, 56, k); S = D @ T(.09 * sd, 0, .0) @ X(-(1.5 * fold + (.25 + .75 * math.sin(k * .8 + n * math.pi)) * (1 - fold))) @ Y(-sd * .12); more[a] = S; more[b] = S @ T(0, 0, -.42) @ X((.9 * fold + (.75 + .6 * math.sin(k * .8 + n * math.pi - 1)) * (1 - fold)))
    def foot(sd, i):
        go = sm(103, 110, k); base = keys(k, (0, -12.0), (C["slam"], -4.3)) + go * 5; f0 = HIPS[i] * 1.5 + .2; hop = math.sin(math.pi * min(1, k / C["slam"])) * (1.5 - .1 * i) + math.sin(math.pi * go) * .7
        p = Vector((sd * (2.35 + .3 * math.sin(i * 1.9)), base + f0, max(0, hop)))
        if i == 1: p = p.lerp(Vector((sd * 1.95, -1.0 + go * 3, math.sin(math.pi * go))), sm(9, C["slam"], k))
        if i: return p
        # the two front legs do the work
        grip = Vector((sd * .66, -.35, 1.18)); held = chest + Vector((sd * .24, -.02, .06)); high = Vector((sd * 2.1, -.6, 4.3)); claw = Vector((sd * 1.5, 3.3, 1.2 + .5 * (sd > 0)))
        q = p.lerp(high, sm(3, 11, k)).lerp(grip, sm(11, C["slam"], k)); up_ = Vector(keys(k, (C["rip"] - 7, (0, 0, 0)), (C["rip"], (sd * .1, -.1, .25)), (36, (sd * .25, -.6, 1.6)), (40, (sd * .9, -.5, 1.9))))
        q = (q + up_).lerp(held, sm(40, C["grab"], k)); q = q.lerp(high + Vector((0, 1.4, -.4)), sm(82, 87, k)); return q.lerp(claw, sm(103, 109, k))
    pose(k, (0, f, u), (pitch, roll, 0), jaw, foot, more)
def eat_camera(k):
    """eye, what it looks at, and the lens. x is mirrored in the game, so the camera stays on the open side of the road."""
    eye = keys(k, (0, (2.9, 5.6, 1.0)), (15, (2.7, 5.2, 1.05)), (31, (2.4, 4.7, 1.3)), (50, (1.9, 4.0, 1.75)), (76, (1.35, 3.5, 1.95)), (88, (1.15, 2.3, 2.3)), (100, (.9, 2.6, 2.2)), (110, (.3, 4.1, 1.75))); aim_ = keys(k, (0, (0, -3.5, 1.7)), (15, (0, -1.2, 1.7)), (31, (0, -1, 1.75)), (50, (0, -.7, 2.15)), (64, (0, -.9, 2.6)), (88, (0, -2.0, 2.65)), (104, (0, -2, 2.4)), (110, (0, 0, 1.8)))
    return [round(q, 3) for q in (*eye, *aim_, keys(k, (0, 50), (31, 48), (64, 46), (88, 42), (100, 46), (110, 64)))]
def clip(fn, n):
    for ob in parts:
        ob.animation_data_clear()
        if "q" in ob: del ob["q"]
    for k in range(n + 1): fn(k)
    scene.frame_start, scene.frame_end = 0, n

def bake(n):
    G = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))); Gi = G.inverted(); out = []
    for k in range(n):
        scene.frame_set(k)
        for ob in parts: m = G @ ob.matrix_world @ Gi; out += [m[r][c] for c in range(4) for r in range(3)]
    return out
def export():
    pos, col, bone, clips = [], [], [], []
    for b, ob in enumerate(parts):
        me = ob.data
        if not len(me.polygons): continue
        me.calc_loop_triangles(); kind = me.attributes["kind"].data; ca = me.color_attributes["Col"].data
        for t in me.loop_triangles:
            for l in t.loops: v = me.vertices[me.loops[l].vertex_index].co; pos += [round(q * 2000) for q in (v.x, v.z, -v.y)]; col += [min(255, max(0, round(q ** .4545 * 255))) for q in ca[l].color[:3]] + [kind[t.polygon_index].value]; bone.append(b)
    data = b""
    for name, fn, n in (("run", run_pose, RUN), ("eat", eat_pose, EAT)): clip(fn, n); m = bake(n + 1); clips.append(dict(name=name, frames=n + 1)); data += struct.pack(f"<{len(m)}f", *m)
    head = json.dumps(dict(verts=len(bone), bones=len(parts), stride=2 * STRIDE, clips=clips, bone={"pit": parts.index(Pit), "roof": parts.index(Roof)}, cue=CUE, camera=[eat_camera(k) for k in range(EAT + 1)])).encode(); head += b" " * (-len(head) % 4)
    with open(os.path.join(ROOT, "assets", "rattlejaw.bin"), "wb") as f: f.write(struct.pack("<I", len(head)) + head + data + struct.pack(f"<{len(pos)}h", *pos) + bytes(-len(pos) * 2 % 4) + bytes(col) + bytes(bone))
    print("EXPORT", len(bone) // 3, "triangles,", len(parts), "moving parts,", os.path.getsize(os.path.join(ROOT, "assets", "rattlejaw.bin")) // 1024, "kB")

# ---- lights, fog and camera for pictures ----
def stage(eat):
    mat = bpy.data.materials.new("wreck"); mat.use_nodes = True; nt = mat.node_tree; N, Lk = nt.nodes, nt.links; N.clear(); o = N.new("ShaderNodeOutputMaterial"); p = N.new("ShaderNodeBsdfPrincipled"); c = N.new("ShaderNodeAttribute"); c.attribute_name = "Col"; k = N.new("ShaderNodeAttribute"); k.attribute_name = "kind"
    nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 9; nz.inputs["Detail"].default_value = 6; mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = .75; rp = N.new("ShaderNodeValToRGB"); rp.color_ramp.elements[0].position = .35; rp.color_ramp.elements[1].position = .62; rp.color_ramp.elements[0].color = (.18, .1, .07, 1); rp.color_ramp.elements[1].color = (1, 1, 1, 1)
    Lk.new(nz.outputs[0], rp.inputs[0]); Lk.new(c.outputs["Color"], mx.inputs[6]); Lk.new(rp.outputs[0], mx.inputs[7]); Lk.new(mx.outputs[2], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .55; p.inputs["Metallic"].default_value = .25
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .5; Lk.new(nz.outputs[0], bp.inputs["Height"]); Lk.new(bp.outputs[0], p.inputs["Normal"])
    gt = N.new("ShaderNodeMath"); gt.operation = "GREATER_THAN"; gt.inputs[1].default_value = 1.5; ml = N.new("ShaderNodeMath"); ml.operation = "MULTIPLY"; ml.inputs[1].default_value = 3.2; Lk.new(k.outputs["Fac"], gt.inputs[0]); Lk.new(gt.outputs[0], ml.inputs[0]); Lk.new(c.outputs["Color"], p.inputs["Emission Color"]); Lk.new(ml.outputs[0], p.inputs["Emission Strength"]); Lk.new(p.outputs[0], o.inputs[0])
    for ob in parts: ob.data.materials.append(mat)
    def light(kind, at, energy, colr, size=1, to=None):
        l = bpy.data.lights.new(kind, kind); l.energy = energy; l.color = colr; ob = bpy.data.objects.new(kind, l); ob.location = B(*at); scene.collection.objects.link(ob)
        if kind == "AREA": l.size = size
        if to: ob.rotation_euler = (B(*to) - B(*at)).to_track_quat("-Z", "Y").to_euler()
        return ob
    light("AREA", (-5, -4, 7), 210, (.40, .58, 1), 3, (0, 0, 1.6)); light("AREA", (5, -6, 4), 420, (.42, .55, 1), 3, (0, 0, 1.8)); light("AREA", (0, 8.5, .5), 120, (1, .20, .08), 1.2, (0, 2, 2.2)); light("AREA", (2.2, 7.5, 3.2), 55, (1, .78, .55), .6, (0, 1.5, 2.2))
    g = bpy.data.meshes.new("road"); g.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new("road", g); scene.collection.objects.link(go); gm = bpy.data.materials.new("road"); gm.use_nodes = True; b = gm.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.018, .02, .03, 1); b.inputs["Roughness"].default_value = .8; g.materials.append(gm)
    w = bpy.data.worlds.new("night"); scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.0025, .004, .010, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 1
    cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); scene.collection.objects.link(co); scene.camera = co; at, to, cam.lens = ((2.4, 4.7, 1.5), (0, -.8, 2.2), 26) if eat else ((4.6, 7.2, 1.7), (0, -.2, 1.35), 32); co.location = B(*at); co.rotation_euler = (B(*to) - B(*at)).to_track_quat("-Z", "Y").to_euler()
    R = scene.render; R.engine = next(e for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT") if e in [q.identifier for q in R.bl_rna.properties["engine"].enum_items]); R.resolution_x, R.resolution_y, R.resolution_percentage = 768, 432, 100; scene.eevee.taa_render_samples = 12; scene.view_settings.view_transform = "AgX"; scene.view_settings.exposure = .4
if args[0] == "export": export()
else:
    eat = "eat" in args[0]; clip(*((eat_pose, EAT) if eat else (run_pose, RUN))); stage(eat)
    if "save" in args: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "rattlejaw.blend"))
    for k in [int(q) for q in args[1:] if q.isdigit()]: scene.frame_set(k); scene.render.image_settings.file_format = "PNG"; scene.render.filepath = os.path.join(OUT, f"rj-{'eat' if eat else 'run'}{k}.png"); bpy.ops.render.render(write_still=True)
