"""Rattlejaw: a dead saloon car on twelve legs. Modelled, rigged and animated here, in Blender.

  blender -b -P dev/monster/rattlejaw.py -- export     writes assets/rattlejaw.bin for the game (mesh + baked animation)
  blender -b -P dev/monster/rattlejaw.py -- still 9    draws one frame of the run to dev/out/rj-run9.png  (or: still-kill N)
  blender -b -P dev/monster/rattlejaw.py -- kill 1 40  draws the frames of the catch to dev/out/kill/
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

# ---- animation: written into real Blender keyframes, one action per clip ----
def aim(p, q, up_=Vector((0, 0, 1))):            # matrix whose +f axis runs from p to q (game axes)
    f = (q - p).normalized(); x = f.cross(up_).normalized() * -1; u = f.cross(x); x = u.cross(f); return p, f, u
def to_blender(p, f, u):
    P, F, Uu = B(*p), B(*f), B(*u); y = -F; x = y.cross(Uu); m = Matrix((x, y, Uu)).transposed().to_4x4(); m.translation = P; return m
def pose(frame, at, rot, jaw, feet):
    """at: body place, rot: pitch, roll, yaw. jaw: how open, 0 to 1. feet(side, i) gives a foot place."""
    M = Matrix.Translation(B(*at)) @ Euler((rot[0], rot[1], rot[2])).to_matrix().to_4x4(); mats = {Body: M}
    mats[Up] = M @ Matrix.Translation(B(0, .95, .92)) @ Matrix.Rotation(-(.08 + .50 * jaw), 4, "X"); mats[Lo] = M @ Matrix.Translation(B(0, .95, .14)) @ Matrix.Rotation(.06 + .55 * jaw, 4, "X")
    for sd, i, t, s in legs:
        h = M @ B(.98 * sd, HIPS[i], .34); hip = Vector((h.x, -h.y, h.z)); foot = Vector(feet(sd, i)); d = foot - hip; r = min(max(d.length, .9), L1 + L2 - .02); foot = hip + d.normalized() * r; d = foot - hip
        a = (L1 * L1 + r * r - L2 * L2) / (2 * r); hgt = math.sqrt(max(0, L1 * L1 - a * a)); n = d.normalized(); pole = Vector((sd * .5, 0, 1)); pole = (pole - n * pole.dot(n)).normalized(); knee = hip + n * a + pole * hgt
        side_ = Vector((0, 1, 0)); mats[t] = to_blender(*aim(hip, knee, pole)); mats[s] = to_blender(*aim(knee, foot, pole))
    for ob, m in mats.items():
        ob.matrix_world = m; loc, q, _ = m.decompose()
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
KILL = 40
def kill_pose(k):
    t = k / KILL; rear, leap = sm(.05, .38, t) * (1 - sm(.5, .72, t)), sm(.46, .8, t); shake = math.sin(k * 2.4) * .04 * sm(.1, .4, t)
    def foot(sd, i):
        f0 = HIPS[i] * 1.55 + .3; x = sd * (2.5 + .3 * math.sin(i * 1.9)); p = Vector((x, f0 + leap * 2.6, 0)); front = max(0, 1 - i / 2.6)
        high = Vector((sd * (1.6 + .5 * i), 2.6 + .3 * math.sin(k * .9 + i), 3.9 - i * .7 + .25 * math.sin(k * 1.3 + i * 2 + sd))); grab = Vector((sd * (1.15 + .5 * i), 5.6 - i * .6, .8 + .3 * i))
        return p.lerp(high, front * rear).lerp(grab, front * leap)
    pose(k, (shake, leap * 2.5 - rear * .5, 1.35 + rear * .55 - leap * .15), (-.12 * rear + .06 * leap, shake, shake * .6), max(0, .15 + .3 * sm(.1, .42, t) + .6 * sm(.46, .74, t) - 1.1 * sm(.88, .99, t) + .06 * math.sin(k * 3)), foot)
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
        me = ob.data; me.calc_loop_triangles(); kind = me.attributes["kind"].data; ca = me.color_attributes["Col"].data
        for t in me.loop_triangles:
            for l in t.loops: v = me.vertices[me.loops[l].vertex_index].co; pos += [round(q * 2000) for q in (v.x, v.z, -v.y)]; col += [min(255, max(0, round(q ** .4545 * 255))) for q in ca[l].color[:3]] + [kind[t.polygon_index].value]; bone.append(b)
    data = b""
    for name, fn, n in (("run", run_pose, RUN), ("kill", kill_pose, KILL)): clip(fn, n); m = bake(n + 1); clips.append(dict(name=name, frames=n + 1)); data += struct.pack(f"<{len(m)}f", *m)
    head = json.dumps(dict(verts=len(bone), bones=len(parts), stride=2 * STRIDE, clips=clips)).encode(); head += b" " * (-len(head) % 4)
    with open(os.path.join(ROOT, "assets", "rattlejaw.bin"), "wb") as f: f.write(struct.pack("<I", len(head)) + head + data + struct.pack(f"<{len(pos)}h", *pos) + bytes(-len(pos) * 2 % 4) + bytes(col) + bytes(bone))
    print("EXPORT", len(bone) // 3, "triangles,", len(parts), "moving parts,", os.path.getsize(os.path.join(ROOT, "assets", "rattlejaw.bin")) // 1024, "kB")

# ---- lights, fog and camera for pictures ----
def stage(kill):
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
    cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); scene.collection.objects.link(co); scene.camera = co; at, to, cam.lens = ((.35, 7.2, 1.15), (0, 0, 2.0), 22) if kill else ((4.6, 7.2, 1.7), (0, -.2, 1.35), 32); co.location = B(*at); co.rotation_euler = (B(*to) - B(*at)).to_track_quat("-Z", "Y").to_euler()
    if kill:
        r0 = co.rotation_euler.copy()
        for k in range(KILL + 1): a = .022 * sm(.1, .5, k / KILL); co.rotation_euler = (r0[0] + a * math.sin(k * 2.1), r0[1], r0[2] + a * math.sin(k * 1.7 + 1)); co.keyframe_insert("rotation_euler", frame=k)
    R = scene.render; R.engine = next(e for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT") if e in [q.identifier for q in R.bl_rna.properties["engine"].enum_items]); R.resolution_x, R.resolution_y, R.resolution_percentage = 768, 432, 100; scene.eevee.taa_render_samples = 12; scene.view_settings.view_transform = "AgX"; scene.view_settings.exposure = .4
if args[0] == "export": export()
else:
    kill = "kill" in args[0]; clip(*((kill_pose, KILL) if kill else (run_pose, RUN))); stage(kill)
    if "save" in args: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "rattlejaw.blend"))
    frames = range(int(args[1]), int(args[2]) + 1) if args[0] == "kill" else [int(q) for q in args[1:] if q.isdigit()]
    for k in frames: scene.frame_set(k); scene.render.image_settings.file_format = "PNG"; scene.render.filepath = os.path.join(OUT, "kill", f"{k:03d}.png") if args[0] == "kill" else os.path.join(OUT, f"rj-{'kill' if kill else 'run'}{k}.png"); bpy.ops.render.render(write_still=True)
