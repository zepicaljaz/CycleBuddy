"""Low-poly wind turbine: a tower with its nacelle, and a separate rotor that turns.

Two models (plus far versions) so the game can spin the rotor like the windmill sails
in src/world/farms.ts:
  wind_turbine        tower, base, door, nacelle. Origin at the ground centre of the tower.
  wind_turbine_rotor  spinner and three blades. Origin at the hub centre; it turns about
                      Blender Y (three.js Z). Place it at HUB (Blender) on the tower.
The rotor faces Blender -Y = three.js +Z, like every other prop's front.

    blender -b --factory-startup --python scripts/blender/turbine.py -- [--preview DIR]

`--preview DIR` renders only (nothing exported):
  turbine_3q.png, turbine_side.png   near model, front three-quarter and side
  turbine_far.png                    near and far side by side
  turbine_farm.png                   three on a ridge seen from the road
  turbine_spin.gif                   the rotor turning at the game's speed (a third of a
                                     turn, looped). Blender's Python has no PIL, so the
                                     frames stay as _spin_NN.png: join them with Pillow.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

WHITE = C.hex_rgb(0xe6e9eb)
WHITE_SHADE = C.hex_rgb(0xd3d7da)
TIP = C.hex_rgb(0x9a9fa4)
METAL = C.hex_rgb(0x8e979d)
CONCRETE = C.hex_rgb(0xa9a59c)
DOOR = C.hex_rgb(0x7d868c)
GRASS = C.hex_rgb(0x7f9e4a)

TOWER_H = 40.0
TOWER_R0, TOWER_R1 = 2.3, 1.45
NACELLE_Z = TOWER_H + 2.2            # nacelle centre line
HUB = (0.0, -4.3, NACELLE_Z)         # rotor origin on the tower model (Blender)
BLADE = 22.0                         # hub centre to blade tip
SPIN = 1.0                           # rad/s, about 10 rpm: big rotors turn slowly


def oriented(m, pts, colour, want, jitter=0.04):
    pts = [Vector(p) for p in pts]
    if C.face_normal(pts).dot(Vector(want)) < 0:
        pts.reverse()
    m.add([tuple(p) for p in pts], [tuple(range(len(pts)))], colour, jitter=jitter, check=False)


def lit(rgb):
    """White paint: faces turned down a touch darker, so the facets read."""
    return lambda pts, c: C.shade(WHITE_SHADE, 0.95) if C.face_normal(pts).z < -0.3 else c


# ---------------------------------------------------------------- tower + nacelle

def tower(far=False):
    m = C.Model('wind_turbine_far' if far else 'wind_turbine', 80 + far)
    sides = 6 if far else 10
    bands = (0.0, TOWER_H) if far else (0.0, 14.0, 28.0, TOWER_H)
    z_base = -0.3 if far else 0.45
    for z0, z1 in zip(bands, bands[1:]):
        lo = z_base if z0 == 0 else z0
        r = lambda z: TOWER_R0 + (TOWER_R1 - TOWER_R0) * z / TOWER_H
        v, f = C.frustum(sides, r(lo), r(z1), lo, z1, cap_top=False, phase=math.pi / sides)
        m.add(v, f, WHITE, jitter=0.03)
    if not far:
        # Concrete foundation ring, bedded in, and the door with a little step.
        v, f = C.frustum(10, 3.3, 3.05, -0.3, 0.45, cap_top=True, phase=math.pi / 10)
        m.add(v, f, CONCRETE, jitter=0.05)
        y = -TOWER_R0 * math.cos(math.pi / sides) - 0.04
        oriented(m, [(-0.5, y, 0.5), (0.5, y, 0.5), (0.5, y + 0.08, 2.6), (-0.5, y + 0.08, 2.6)], DOOR, (0, -1, 0.04))
    # Nacelle: a faceted capsule, longer behind the tower than in front.
    L0, L1, W, H = -3.3, 6.6, 2.1, 2.25
    zc = NACELLE_Z
    if far:
        pts = [(x, y, zc + z) for x in (-W, W) for y in (L0, L1) for z in (-H * 0.9, H)]
    else:
        pts = []
        for y, k in ((L0, 0.82), (L0 + 1.2, 1.0), (L1 - 1.0, 1.0), (L1, 0.8)):
            for sx, sz in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
                pts.append((sx * W * k, y, zc + (H * k if sz > 0 else -H * 0.88 * k)))
            for sx in (1, -1):
                pts.append((sx * W * k * 1.08, y, zc + 0.25))
    v, f = C.hull(pts)
    m.add(v, f, WHITE, jitter=0.04, colour_fn=lit(WHITE))
    if not far:
        # Yaw ring under the nacelle and the anemometer masts on top at the back.
        v, f = C.frustum(10, TOWER_R1 + 0.12, TOWER_R1 + 0.12, TOWER_H - 0.1, TOWER_H + 0.3, cap_top=False, phase=0.3)
        m.add(v, f, METAL, jitter=0.03)
        for x in (-0.7, 0.7):
            v, f = C.frustum(3, 0.06, 0.04, zc + H * 0.8 - 0.1, zc + H + 1.2, cap_top=False)
            m.add(C.xform(v, offset=(x, L1 - 0.8, 0)), f, METAL, jitter=0.0)
    return m


# ---------------------------------------------------------------- rotor

def blade(m, a, far=False):
    """One blade along direction a (0 = straight up) in the XZ plane. The section is a
    flat diamond (leading edge, back, trailing edge, face), widest near the root and
    twisted toward the tip. Root is hidden inside the spinner."""
    d = Vector((math.sin(a), 0, math.cos(a)))      # along the blade
    t = Vector((math.cos(a), 0, -math.sin(a)))     # direction of travel (leading edge)
    ax = Vector((0, 1, 0))                         # rotor axis, back toward the nacelle
    # (radius, chord, thickness, twist degrees)
    if far:
        stations = [(1.0, 1.4, 1.0, 20), (6.0, 2.6, 0.5, 12), (BLADE * 0.94, 0.7, 0.14, 0)]
    else:
        stations = [(1.0, 1.2, 1.0, 22), (2.6, 2.1, 0.75, 18), (6.0, 2.8, 0.5, 12),
                    (13.0, 1.9, 0.32, 5), (BLADE * 0.88, 1.0, 0.16, 1), (BLADE * 0.97, 0.65, 0.12, 0)]
    rings, centres = [], []
    for r, chord, thick, tw in stations:
        c = d * r
        ca, sa = math.cos(math.radians(tw)), math.sin(math.radians(tw))
        ring = []
        for u, v in ((0.35 * chord, 0), (0, -thick / 2), (-0.65 * chord, 0), (0, thick / 2)):
            uu, vv = u * ca - v * sa, u * sa + v * ca
            ring.append(c + t * uu + ax * vv)
        rings.append(ring)
        centres.append(c)
    tip = d * BLADE + t * (-0.15)
    n = 4
    for i, (lo, hi) in enumerate(zip(rings, rings[1:])):
        colour = TIP if i == len(rings) - 2 and not far else WHITE
        for k in range(n):
            q = [lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k]]
            mid = sum(q, Vector()) / 4
            out = mid - (centres[i] + centres[i + 1]) / 2
            out -= d * out.dot(d)
            oriented(m, q, colour, out)
    for k in range(n):
        q = [rings[-1][k], rings[-1][(k + 1) % n], tip]
        mid = sum(q, Vector()) / 3
        out = mid - centres[-1]
        oriented(m, q, TIP, out)


def rotor(far=False):
    m = C.Model('wind_turbine_rotor_far' if far else 'wind_turbine_rotor', 90 + far)
    # Spinner: a blunt cone pointing forward (-Y), its back closed against the nacelle.
    prof = [(0.0, -0.6), (1.8, -0.6), (1.8, 0.7), (1.1, 1.9), (0.0, 2.9)] if not far else \
        [(0.0, -0.6), (1.8, -0.6), (1.8, 0.5), (0.0, 2.8)]
    v, f = C.lathe(prof, 6 if far else 8, m.rng)
    m.add(C.xform(v, tilt=(math.pi / 2, 0)), f, WHITE, jitter=0.03, colour_fn=lit(WHITE))
    for i in range(3):
        blade(m, i * math.tau / 3, far)
    return m


# ---------------------------------------------------------------- preview only

def ground(m, sx, sy, step=3.0, colour=GRASS, ox=0.0, oy=0.0, hill=None):
    rng = m.rng
    nx, ny = max(1, int(sx / step)), max(1, int(sy / step))
    verts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = ox - sx / 2 + sx * i / nx, oy - sy / 2 + sy * j / ny
            z = -0.05 + rng.uniform(-0.08, 0.08) * step / 3
            if hill:
                z += hill(x, y)
            verts.append((x, y, z))
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    m.add(verts, faces, colour, jitter=0.06, check=False)


def stamp(dst, src, offset, yaw=0.0, spin=0.0, pivot=(0, 0, 0)):
    """Copy src into dst: spun about its own Y axis through `pivot` (the rotor), turned
    by yaw about Z, then moved."""
    base = len(dst.verts)
    cs, ss = math.cos(spin), math.sin(spin)
    cy, sy = math.cos(yaw), math.sin(yaw)
    for v in src.verts:
        x, y, z = v.x, v.y, v.z
        x, z = x * cs - z * ss, x * ss + z * cs
        x, y, z = x + pivot[0], y + pivot[1], z + pivot[2]
        x, y = x * cy - y * sy, x * sy + y * cy
        dst.verts.append(Vector((x + offset[0], y + offset[1], z + offset[2])))
    for f, rgb in src.faces:
        dst.faces.append((tuple(base + i for i in f), rgb))


def turbine(dst, t, r, offset, yaw=0.0, spin=0.0):
    stamp(dst, t, offset, yaw)
    stamp(dst, r, offset, yaw, spin, HUB)


def render(models, path, cam_loc, target, lens=50, width=1400, height=820):
    C.reset_scene()
    for mm in models:
        C.to_object(mm)
    scene = bpy.context.scene
    try:
        scene.render.engine = 'BLENDER_WORKBENCH'
    except TypeError:
        scene.render.engine = 'BLENDER_WORKBENCH_NEXT'
    sh = scene.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'VERTEX'
    sh.show_object_outline = False
    sh.show_backface_culling = True
    sh.show_shadows = True
    sh.shadow_intensity = 0.35
    scene.display.light_direction = (0.45, -0.35, 0.82)
    scene.world = bpy.data.worlds.new('w')
    scene.world.color = (0.32, 0.32, 0.32)
    sh.background_type = 'WORLD'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.5
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = lens
    cam_data.clip_end = 4000
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)


def preview(out, t, r, tf, rf):
    os.makedirs(out, exist_ok=True)
    one = C.Model('one', 1)
    turbine(one, t, r, (0, 0, 0), spin=0.35)
    pad = C.Model('pad', 2)
    ground(pad, 30, 30, step=3)
    render([one, pad], os.path.join(out, 'turbine_3q.png'), (-50, -68, 22), (0, 0, 29), lens=40, width=1000, height=1200)
    render([one, pad], os.path.join(out, 'turbine_side.png'), (-85, 0, 25), (0, 0, 29), lens=40, width=1000, height=1200)

    pair = C.Model('pair', 3)
    turbine(pair, t, r, (0, 0, 0), spin=0.35)
    turbine(pair, tf, rf, (60, 0, 0), spin=0.35)
    pad2 = C.Model('pad', 4)
    ground(pad2, 110, 34, step=5, ox=30)
    render([pair, pad2], os.path.join(out, 'turbine_far.png'), (30, -165, 32), (30, 0, 28), lens=40, width=1600, height=1000)

    # Three on a ridge, seen from a road in the valley.
    farm = C.Model('farm', 5)
    hill = lambda x, y: 30 * math.exp(-((y - 260) / 160) ** 2)
    ground(farm, 1400, 900, step=40, oy=300, hill=hill)
    for i, x in enumerate((-160, 0, 170)):
        y = 260 + (i - 1) * 25
        turbine(farm, t, r, (x, y, hill(x, y) - 0.3), yaw=-0.25, spin=0.5 + i * 0.7)
    render([farm], os.path.join(out, 'turbine_farm.png'), (-60, -120, 3.0), (0, 260, 32), lens=32, width=1600, height=820)

    # The rotor turning at SPIN rad/s. It has three blades, so a third of a turn loops.
    frames = []
    fps = 15
    n = round(math.tau / 3 / SPIN * fps)
    for k in range(n):
        f = C.Model('spin', 6)
        turbine(f, t, r, (0, 0, 0), spin=k * SPIN / fps)
        p = os.path.join(out, f'_spin_{k:02d}.png')
        render([f, pad], p, (-56, -78, 18), (0, 0, 28), lens=38, width=480, height=600)
        frames.append(p)
    try:
        from PIL import Image
        imgs = [Image.open(p).convert('P', palette=Image.ADAPTIVE) for p in frames]
        imgs[0].save(os.path.join(out, 'turbine_spin.gif'), save_all=True, append_images=imgs[1:],
                     duration=round(1000 / fps), loop=0)
        for p in frames:
            os.remove(p)
    except ImportError:
        print('PIL not in Blender\'s Python: frames left as _spin_*.png')


def main():
    a = C.args()
    out = a[a.index('--preview') + 1] if '--preview' in a else None
    t, r, tf, rf = tower(), rotor(), tower(far=True), rotor(far=True)
    for m in (t, r, tf, rf):
        lo, hi = m.bounds()
        print(f'{m.name:24s} {m.tris():4d} tris  w {hi[0] - lo[0]:.1f} d {hi[1] - lo[1]:.1f} h {hi[2] - lo[2]:.1f} zmin {lo[2]:+.2f}')
    if out:
        preview(out, t, r, tf, rf)
    else:
        C.export_models([t, tf, r, rf])


if __name__ == '__main__':
    main()
