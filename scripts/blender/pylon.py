"""Low-poly lattice electricity pylon (double circuit, three crossarms a side).

The line runs along Blender X (three.js X); the crossarms reach out along Y. Origin at
the ground centre between the four legs.

    blender -b --factory-startup --python scripts/blender/pylon.py -- [--preview DIR]

`--preview DIR` renders only (nothing exported):
  pylon_compare.png, pylon_compare_small.png
                   full / medium / light side by side, big and at ~150 m
  pylon_3q.png     the game's pylon (medium), three-quarter view
  pylon_side.png   along the line
  pylon_line.png   three pylons with sagging cables over a field
  pylon_far.png    the far model in the same line
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

STEEL = C.hex_rgb(0x8e979d)
STEEL_DARK = C.hex_rgb(0x7a838a)
PORCELAIN = C.hex_rgb(0x7c4128)
CLAMP = C.hex_rgb(0x9aa0a4)
CONCRETE = C.hex_rgb(0xa9a59c)
CABLE = C.hex_rgb(0x3a3c3e)
GRASS = C.hex_rgb(0x7f9e4a)

HEIGHT = 33.0
BASE = 3.2        # half-width of the leg square at the ground
WAIST = 0.95      # half-width from the lowest arm up
ARM_Z = (19.0, 23.5, 28.0)
ARM_LEN = (4.2, 5.0, 4.2)   # centre to tip
INSULATOR = 1.7   # length of an insulator string
LEVELS = (0.0, 4.2, 8.2, 12.0, 15.6, 19.0, 21.3, 23.5, 25.8, 28.0)


def half_width(z):
    top = LEVELS[-1]
    if z >= top:
        return WAIST * max(0.0, (HEIGHT - z) / (HEIGHT - top))
    if z >= ARM_Z[0]:
        return WAIST
    return BASE + (WAIST - BASE) * (max(z, 0.0) / ARM_Z[0]) ** 0.9


def bar(m, a, b, r, colour, n=3, jitter=0.04):
    """A lattice member: an open n-sided bar from a to b."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 0, 1)))
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(axis).normalized()
    verts = []
    for c in (a, b):
        for i in range(n):
            ang = i / n * math.tau + 0.3
            verts.append(tuple(c + (side * math.cos(ang) + up * math.sin(ang)) * r))
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    m.add(verts, faces, colour, jitter=jitter, check=False,
          colour_fn=lambda pts, rgb: C.shade(rgb, 1.06) if C.face_normal(pts).z > 0.3 else rgb)


def corners(z):
    w = half_width(z)
    return [(-w, -w, z), (w, -w, z), (w, w, z), (-w, w, z)]


# What each detail level keeps. full: the reference look (preview only, 1,804 tris).
# medium: the game's pylon (Domen, 2026-12-15: medium up close), half the panels, one
# zigzag diagonal a face, two-disc insulators. light: the least that still reads as a
# lattice pylon (preview only). far: the game's far model, light with one panel fewer
# and thicker bars (it is seen small).
DETAIL = {
    'full': dict(levels=LEVELS, cross=True, peak_brace=True, arm_webs=2, discs=3, footing=10, radii=(0.15, 0.09, 0.065)),
    'medium': dict(levels=(0.0, 6.2, 12.0, 19.0, 23.5, 28.0), cross=False, peak_brace=False, arm_webs=1, discs=2, footing=8, radii=(0.15, 0.09, 0.07)),
    'light': dict(levels=(0.0, 9.5, 19.0, 23.5, 28.0), cross=False, peak_brace=False, arm_webs=0, discs=0, footing=0, radii=(0.16, 0.1, 0.08)),
    'far': dict(levels=(0.0, 19.0, 23.5, 28.0), cross=False, peak_brace=False, arm_webs=0, discs=0, footing=0, radii=(0.22, 0.14, 0.11)),
}
# Exported names: the game's pylon is the medium level.
EXPORT_NAME = {'medium': 'power_pylon', 'far': 'power_pylon_far'}


def insulator_string(m, top, discs):
    """Hangs from `top`: porcelain discs, a clamp at the bottom. Returns the cable point."""
    x, y, z = top
    if discs == 0:
        bar(m, top, (x, y, z - INSULATOR), 0.1, PORCELAIN, n=3)
        return (x, y, z - INSULATOR)
    # Fat porcelain sheds on a thin core: what reads from the road.
    prof = [(0.0, 0.0), (0.06, 0.12)]
    gap = 1.26 / discs
    for k in range(discs):
        z0 = 0.34 + k * gap
        prof += [(0.27, z0), (0.06, z0 + min(0.2, gap * 0.5))]
    prof += [(0.0, INSULATOR - 0.2)]
    v, f = C.lathe(prof, 5 if discs > 2 else 4, m.rng)
    v = [(vx + x, vy + y, z - vz) for vx, vy, vz in v]
    m.add(v, [ff[::-1] for ff in f], PORCELAIN, jitter=0.06, check=False)
    bar(m, (x, y, z - INSULATOR + 0.22), (x, y, z - INSULATOR), 0.05, CLAMP, n=3)
    if discs > 2:
        # Clamp yoke along the line.
        bar(m, (x - 0.35, y, z - INSULATOR), (x + 0.35, y, z - INSULATOR), 0.05, CLAMP, n=3)
    return (x, y, z - INSULATOR)


def pylon(detail='full', name=None):
    d = DETAIL[detail]
    m = C.Model(name or EXPORT_NAME.get(detail, 'pylon_' + detail), 501)
    leg_r, ring_r, brace_r = d['radii']

    # Concrete footings under the legs.
    if d['footing']:
        for cx, cy, _ in corners(0.0):
            v, f = C.frustum(4, 0.75, 0.6, -0.3, 0.45, phase=math.pi / 4, cap_top=d['footing'] > 8)
            m.add(C.xform(v, offset=(cx, cy, 0)), f, CONCRETE, jitter=0.05)

    levels = d['levels']
    for p, (z0, z1) in enumerate(zip(levels, levels[1:])):
        lo, hi = corners(z0 - (0.3 if z0 == 0 else 0)), corners(z1)
        for k in range(4):
            j = (k + 1) % 4
            bar(m, lo[k], hi[k], leg_r, STEEL)                       # leg
            bar(m, hi[k], hi[j], ring_r, STEEL)                      # horizontal
            if d['cross']:
                bar(m, lo[k], hi[j], brace_r, STEEL_DARK)            # X bracing on each face
                bar(m, lo[j], hi[k], brace_r, STEEL_DARK)
            elif p % 2:                                              # one diagonal, zigzagging
                bar(m, lo[k], hi[j], brace_r, STEEL_DARK)
            else:
                bar(m, lo[j], hi[k], brace_r, STEEL_DARK)
    # Peak: legs to the apex.
    top = corners(LEVELS[-1])
    apex = (0, 0, HEIGHT)
    for k in range(4):
        bar(m, top[k], apex, leg_r * 0.9, STEEL)
        if d['peak_brace']:
            j = (k + 1) % 4
            mid = tuple((Vector(top[k]) + Vector(apex)) * 0.5)
            bar(m, top[j], mid, brace_r, STEEL_DARK)

    # Crossarms: a flat triangle of two bottom chords from the tower corners to the tip,
    # a top chord from higher on the tower, and webs between them. An insulator string
    # hangs from each tip, as in the reference.
    cable_points = []
    for z, length in zip(ARM_Z, ARM_LEN):
        w = half_width(z)
        for side in (-1, 1):
            tip = (0, side * length, z)
            b0, b1 = (-w, side * w, z), (w, side * w, z)
            wt = half_width(z + 2.0)
            t0 = (0, side * wt, z + 2.0)
            bar(m, b0, tip, ring_r, STEEL)
            bar(m, b1, tip, ring_r, STEEL)
            bar(m, t0, tip, ring_r, STEEL)
            if d['arm_webs']:
                bar(m, (-wt, side * wt, z + 2.0), (wt, side * wt, z + 2.0), ring_r, STEEL)
            for t in ((0.35, 0.68) if d['arm_webs'] == 2 else (0.45,) if d['arm_webs'] else ()):
                py = side * (w + (length - w) * t)
                pz = z + 2.0 * (1 - t)
                hw = w * (1 - t)
                if d['arm_webs'] == 2:
                    bar(m, (-hw, py, z), (hw, py, z), brace_r, STEEL_DARK)
                    bar(m, (-hw, py, z), (0, py, pz), brace_r, STEEL_DARK)
                bar(m, (hw, py, z), (0, py, pz), brace_r, STEEL_DARK)
            cable_points.append(insulator_string(m, tip, d['discs']))
    # Earth wire clamp on the apex.
    cable_points.append(apex)
    return m, cable_points


# ---------------------------------------------------------------- preview

def catenary(m, a, b, sag, r=0.035, segs=16):
    a, b = Vector(a), Vector(b)
    pts = []
    for i in range(segs + 1):
        t = i / segs
        p = a.lerp(b, t)
        p.z -= sag * 4 * t * (1 - t)
        pts.append(p)
    for p, q in zip(pts, pts[1:]):
        bar(m, tuple(p), tuple(q), r, CABLE, n=3, jitter=0.0)


def ground(m, size, step=8.0, colour=GRASS):
    rng = m.rng
    n = int(size / step)
    verts = [(-size / 2 + size * i / n, -size / 2 + size * j / n, -0.05 + rng.uniform(-0.15, 0.15))
             for j in range(n + 1) for i in range(n + 1)]
    faces = []
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + 1, a + n + 2))
            faces.append((a, a + n + 2, a + n + 1))
    m.add(verts, faces, colour, jitter=0.06, check=False)


def stamp(dst, src, offset):
    base = len(dst.verts)
    for v in src.verts:
        dst.verts.append(Vector((v.x + offset[0], v.y + offset[1], v.z + offset[2])))
    for f, rgb in src.faces:
        dst.faces.append((tuple(base + i for i in f), rgb))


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
    scene.view_settings.exposure = 0.55
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = lens
    cam_data.clip_end = 3000
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)


def preview(out, near, far):
    os.makedirs(out, exist_ok=True)
    p, pts = near
    pf, pts_far = far
    base = C.Model('pad', 3)
    ground(base, 16, step=2)
    render([p, base], os.path.join(out, 'pylon_3q.png'), (-32, -40, 14), (0, 0, 15), lens=40, width=1000, height=1200)
    render([p, base], os.path.join(out, 'pylon_side.png'), (-60, 0, 15), (0, 0, 16), lens=40, width=1000, height=1200)

    # A short line: three pylons 120 m apart (real spans are 250-400 m) with sagging cables.
    for model, cps, name in ((p, pts, 'pylon_line.png'), (pf, pts_far, 'pylon_far.png')):
        scene = C.Model('line', 4)
        ground(scene, 420, step=14)
        span = 120.0
        xs = (-span, 0.0, span)
        for x in xs:
            stamp(scene, model, (x, 0, 0))
        for x0, x1 in zip(xs, xs[1:]):
            for cp in cps:
                sag = 3.0 if cp[2] < HEIGHT - 0.1 else 2.2
                catenary(scene, (x0 + cp[0], cp[1], cp[2]), (x1 + cp[0], cp[1], cp[2]), sag, r=0.05 if name == 'pylon_line.png' else 0.08)
        render([scene], os.path.join(out, name), (-30, -250, 16), (0, 0, 15), lens=30, width=1600, height=820)


def compare(out, models):
    """The detail levels side by side, big and at roughly the size a pylon is from
    the saddle 150 m away."""
    scene = C.Model('compare', 6)
    for i, mm in enumerate(models):
        stamp(scene, mm, (i * 16.0, 0, 0))
    pad = C.Model('pad', 3)
    ground(pad, 80, step=5)
    for v in pad.verts:
        v.x += 16.0
    cx = 16.0 * (len(models) - 1) / 2
    render([scene, pad], os.path.join(out, 'pylon_compare.png'), (cx - 75, -150, 22), (cx, 0, 16), lens=75, width=1800, height=1000)
    render([scene, pad], os.path.join(out, 'pylon_compare_small.png'), (cx - 75, -150, 22), (cx, 0, 16), lens=75, width=360, height=200)


def main():
    a = C.args()
    out = None
    if '--preview' in a:
        i = a.index('--preview')
        out = a[i + 1]
        del a[i:i + 2]
    built = {k: pylon(k) for k in ('full', 'medium', 'light', 'far')}
    for m, _ in built.values():
        lo, hi = m.bounds()
        print(f'{m.name:20s} {m.tris():5d} tris  w {hi[0] - lo[0]:.1f} d {hi[1] - lo[1]:.1f} h {hi[2] - lo[2]:.1f}')
    if out:
        preview(out, built['medium'], built['far'])
        compare(out, [built[k][0] for k in ('full', 'medium', 'light')])
    else:
        C.export_models([built['medium'][0], built['far'][0]])


if __name__ == '__main__':
    main()
