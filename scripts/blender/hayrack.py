"""Low-poly double hayrack (kozolec): two rows of posts with rungs, a shingle gable roof.

Long axis along Blender X (three bays), the two post rows at y = +-ROW, front (-Y) =
three.js +Z. Origin at the ground centre; stone footings go a little below z = 0.

    blender -b --factory-startup --python scripts/blender/hayrack.py -- [--preview DIR]

`--preview DIR` renders only (nothing exported):
  hayrack_3q.png     front three-quarter, with the far model beside it
  hayrack_side.png   gable end
  hayrack_field.png  two hayracks at the edge of a meadow, seen from the road
  hayrack_small.png  the same at about the size they are from the saddle 80 m away
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

POST = C.hex_rgb(0x6e5a44)
WOOD = C.hex_rgb(0x7f6a50)
DARK = C.hex_rgb(0x55432f)
SHINGLE = C.hex_rgb(0x9a8266)
SHINGLE_DARK = C.hex_rgb(0x6c5741)
STONE = C.hex_rgb(0x9a948a)
HAY = C.hex_rgb(0xe2c268)
HAY_DARK = C.hex_rgb(0xb8933f)
GRASS = C.hex_rgb(0x7f9e4a)

POSTS_X = (-3.6, -1.2, 1.2, 3.6)
ROW = 1.1            # half the distance between the two rows of posts
POST_W = 0.26
POST_TOP = 4.2
RUNGS = (0.8, 1.3, 1.8, 2.3, 2.8, 3.3, 3.8)
RUNG_END = 4.05      # rungs stick out past the end posts
EAVE_Y, EAVE_Z = 1.95, 4.45
PITCH = math.radians(40)
RIDGE_Z = EAVE_Z + EAVE_Y * math.tan(PITCH)
ROOF_X = 4.4
COURSES = 5

# (x, row sign, rung index, tufts): hay hung over the rungs, mostly on the front row.
HAY_AT = (
    (-2.4, -1, 1, 2), (0.0, -1, 4, 2), (-0.3, -1, 1, 1), (2.4, -1, 2, 2),
    (-2.2, 1, 4, 2), (1.0, 1, 2, 1),
)
HAY_AT_FAR = ((-2.4, -1, 1, 1), (-0.2, -1, 4, 1), (2.4, -1, 2, 1))


def oriented(m, pts, colour, want, jitter=0.05):
    """A flat polygon, wound so its normal points along `want` (three.js culls back faces)."""
    pts = [Vector(p) for p in pts]
    if C.face_normal(pts).dot(Vector(want)) < 0:
        pts.reverse()
    m.add([tuple(p) for p in pts], [tuple(range(len(pts)))], colour, jitter=jitter, check=False)


def beam(m, a, b, w, h, colour, n=4, jitter=0.05, roll=None):
    """Squared timber (n=4) or a rough pole (n=3) from a to b, open at the ends."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 0, 1)))
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(axis).normalized()
    phase = math.pi / 4 if roll is None else roll
    verts = []
    for c in (a, b):
        for i in range(n):
            ang = phase + i / n * math.tau
            verts.append(tuple(c + side * math.cos(ang) * w * 0.707
                               + up * math.sin(ang) * h * 0.707))
    faces = [(n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n)]
    shade_top = lambda pts, rgb: C.shade(rgb, 1.07) if C.face_normal(pts).z > 0.3 else (
        C.shade(rgb, 0.85) if C.face_normal(pts).z < -0.3 else rgb)
    m.add(verts, faces, colour, jitter=jitter, colour_fn=shade_top)


def footing(m, x, y):
    v, f = C.frustum(4, 0.36, 0.2, -0.25, 0.32, cap_top=False, phase=math.pi / 4)
    m.add(C.xform(v, offset=(x, y, 0)), f, STONE, jitter=0.06)


def roof(m, detailed=True):
    """Two shingle slopes. Near: COURSES stepped courses, each split into three runs of
    slightly different colour, thin gable edges, a ridge board. Far: one plate a slope."""
    t_k = 0.07  # how far a course butt stands proud of the one above
    for s in (-1, 1):
        def P(t, lift=0.0):
            y = s * EAVE_Y * (1 - t)
            z = EAVE_Z + (RIDGE_Z - EAVE_Z) * t
            n = Vector((0, s * math.sin(PITCH), math.cos(PITCH)))
            return Vector((0, y, z)) + n * lift
        out = (0, s * math.sin(PITCH), math.cos(PITCH))
        if not detailed:
            a, b = P(0, t_k), P(1, t_k)
            oriented(m, [(-ROOF_X, a.y, a.z), (ROOF_X, a.y, a.z), (ROOF_X, b.y, b.z), (-ROOF_X, b.y, b.z)],
                     SHINGLE, out)
            a0, b0 = P(0), P(1)
            oriented(m, [(-ROOF_X, a0.y, a0.z), (ROOF_X, a0.y, a0.z), (ROOF_X, b0.y, b0.z), (-ROOF_X, b0.y, b0.z)],
                     SHINGLE_DARK, (0, -out[1], -out[2]))
            oriented(m, [(-ROOF_X, a0.y, a0.z), (ROOF_X, a0.y, a0.z), (ROOF_X, a.y, a.z), (-ROOF_X, a.y, a.z)],
                     DARK, (0, s, -0.3))
            continue
        for k in range(COURSES):
            t0, t1 = k / COURSES, (k + 1) / COURSES
            lo, hi, base = P(t0, t_k), P(t1, 0.005), P(t0)
            # Three runs of shingles a course, the joints staggered from course to course.
            j = (-1.9, 1.1) if (k + (s > 0)) % 2 else (-0.8, 2.3)
            runs = (-ROOF_X, j[0], j[1], ROOF_X)
            for r, (x0, x1) in enumerate(zip(runs, runs[1:])):
                oriented(m, [(x0, lo.y, lo.z), (x1, lo.y, lo.z), (x1, hi.y, hi.z), (x0, hi.y, hi.z)],
                         C.shade(SHINGLE, 0.9 if (r + k) % 2 else 1.0), out, jitter=0.06)
            oriented(m, [(-ROOF_X, base.y, base.z), (ROOF_X, base.y, base.z), (ROOF_X, lo.y, lo.z), (-ROOF_X, lo.y, lo.z)],
                     SHINGLE_DARK, (0, s, -0.4))
            for x, sx in ((-ROOF_X, -1), (ROOF_X, 1)):
                oriented(m, [(x, base.y, base.z), (x, lo.y, lo.z), (x, hi.y, hi.z)], SHINGLE_DARK, (sx, 0, 0))
        a0, b0 = P(0), P(1)
        oriented(m, [(-ROOF_X, a0.y, a0.z), (ROOF_X, a0.y, a0.z), (ROOF_X, b0.y, b0.z), (-ROOF_X, b0.y, b0.z)],
                 SHINGLE_DARK, (0, -out[1], -out[2]), jitter=0.03)
        # Ridge board: lies on the top course, a little proud.
        r_lo = P(0.86, t_k + 0.02)
        oriented(m, [(-ROOF_X - 0.05, r_lo.y, r_lo.z), (ROOF_X + 0.05, r_lo.y, r_lo.z),
                     (ROOF_X + 0.05, 0, RIDGE_Z + 0.16), (-ROOF_X - 0.05, 0, RIDGE_Z + 0.16)], DARK, out)


def truss(m, x):
    """Gable-end truss under the roof: rafters, king post, two struts."""
    zt = 4.62
    under = lambda y: EAVE_Z + (EAVE_Y - abs(y)) * math.tan(PITCH) - 0.1
    for s in (-1, 1):
        beam(m, (x, s * 1.8, under(1.8)), (x, 0, RIDGE_Z - 0.1), 0.16, 0.16, DARK)
        beam(m, (x, 0, zt + 0.25), (x, s * 0.85, under(0.85)), 0.13, 0.13, WOOD, n=4)
    beam(m, (x, 0, zt), (x, 0, RIDGE_Z - 0.12), 0.16, 0.16, WOOD)


def tuft(m, x, y, z, rng, w=0.42):
    """One bundle of hay folded over a rung: narrow at the rung, both halves hanging
    and spreading, the bottom edge uneven. A convex hull of 14 points, about 24 triangles."""
    pts = [(-0.7 * w, 0, 0.1), (0.7 * w, 0, 0.1)]
    for s in (-1, 1):
        for fx in (-1.0, 0.0, 1.0):
            pts.append((fx * w * 1.0 + rng.uniform(-0.04, 0.04), s * 0.24, -0.28 + rng.uniform(-0.05, 0.05)))
            pts.append((fx * w * 1.08 + rng.uniform(-0.06, 0.06), s * 0.17, -0.78 + rng.uniform(-0.14, 0.1)))
    v, f = C.hull(C.xform(pts, rot_z=rng.uniform(-0.12, 0.12), offset=(x, y, z)))
    m.add(v, f, HAY, jitter=0.09,
          colour_fn=lambda p, rgb: C.shade(HAY_DARK, 0.95) if C.face_normal(p).z < -0.3 else (
              C.shade(rgb, 1.08) if C.face_normal(p).z > 0.5 else rgb))


def hayrack(far=False):
    name = 'hayrack_far' if far else 'hayrack'
    m = C.Model(name, 61 if far else 60)
    rng = m.rng
    for x in POSTS_X:
        for s in (-1, 1):
            y = s * ROW
            if not far:
                footing(m, x, y)
            beam(m, (x, y, 0.1 if not far else -0.2), (x, y, POST_TOP), POST_W, POST_W, POST, jitter=0.06)
        # Tie beam across the pair, carrying the eaves.
        beam(m, (x, -1.8, 4.52), (x, 1.8, 4.52), 0.2, 0.2, DARK)
    for s in (-1, 1):
        y = s * ROW
        # Top plate along each row.
        beam(m, (-4.0, y, 4.31), (4.0, y, 4.31), 0.22, 0.22, DARK)
        rungs = RUNGS if not far else RUNGS[::2]
        for z in rungs:
            beam(m, (-RUNG_END, y + s * 0.0, z), (RUNG_END, y, z), 0.13 if not far else 0.17, 0.13 if not far else 0.17,
                 WOOD, n=3, jitter=0.07, roll=0.0)
        if not far:
            # Knee braces from each post up to the plate.
            for x in POSTS_X:
                for d in (-1, 1):
                    if abs(x + d * 0.8) > 4.0:
                        continue
                    beam(m, (x, y, 3.45), (x + d * 0.75, y, 4.22), 0.12, 0.12, WOOD, n=3)
    if not far:
        for x in (POSTS_X[0], POSTS_X[-1]):
            truss(m, x)
            for s in (-1, 1):
                beam(m, (x, s * ROW, 3.55), (x, s * 0.4, 4.42), 0.12, 0.12, WOOD, n=3)
            beam(m, (x, -ROW, 2.55), (x, ROW, 2.55), 0.14, 0.14, WOOD)
    roof(m, detailed=not far)
    for x, s, k, n in (HAY_AT_FAR if far else HAY_AT):
        z = RUNGS[k]
        if n == 1:
            tuft(m, x, s * ROW, z, rng, w=0.5 if not far else 0.85)
        else:
            tuft(m, x - 0.45, s * ROW, z, rng)
            tuft(m, x + 0.45, s * ROW, z, rng)
    return m


# ---------------------------------------------------------------- preview only

def ground(m, sx, sy, step=1.5, colour=GRASS, ox=0.0, oy=0.0):
    rng = m.rng
    nx, ny = max(1, int(sx / step)), max(1, int(sy / step))
    verts = [(ox - sx / 2 + sx * i / nx, oy - sy / 2 + sy * j / ny, -0.04 + rng.uniform(-0.05, 0.05))
             for j in range(ny + 1) for i in range(nx + 1)]
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    m.add(verts, faces, colour, jitter=0.06, check=False)


def stamp(dst, src, offset, rot=0.0):
    base = len(dst.verts)
    c, s = math.cos(rot), math.sin(rot)
    for v in src.verts:
        dst.verts.append(Vector((v.x * c - v.y * s + offset[0], v.x * s + v.y * c + offset[1], v.z + offset[2])))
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
    cam_data.clip_end = 2000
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
    pad = C.Model('pad', 3)
    ground(pad, 24, 7, ox=5.5)
    pair = C.Model('pair', 4)
    stamp(pair, near, (0, 0, 0))
    stamp(pair, far, (11, 0, 0))
    render([pair, pad], os.path.join(out, 'hayrack_3q.png'), (-6, -17, 5.5), (5.5, 0, 2.8), lens=32, width=1700, height=900)
    pad2 = C.Model('pad', 3)
    ground(pad2, 10, 7)
    render([near, pad2], os.path.join(out, 'hayrack_side.png'), (-15, -2.5, 3.0), (0, 0, 3.0), lens=40, width=900, height=1000)

    field = C.Model('field', 5)
    ground(field, 140, 90, step=6, oy=30)
    stamp(field, near, (-6, 12, 0), rot=0.05)
    stamp(field, near, (14, 30, 0), rot=-0.25)
    render([field], os.path.join(out, 'hayrack_field.png'), (-14, -14, 1.6), (6, 20, 2.5), lens=30, width=1600, height=820)
    farscene = C.Model('farscene', 6)
    ground(farscene, 200, 200, step=10, oy=60)
    stamp(farscene, near, (0, 80, 0), rot=0.3)
    stamp(farscene, far, (16, 80, 0), rot=0.3)
    render([farscene], os.path.join(out, 'hayrack_small.png'), (8, 0, 1.6), (8, 80, 2.5), lens=50, width=700, height=360)


def main():
    a = C.args()
    out = None
    if '--preview' in a:
        i = a.index('--preview')
        out = a[i + 1]
    near, far = hayrack(), hayrack(far=True)
    for m in (near, far):
        lo, hi = m.bounds()
        print(f'{m.name:14s} {m.tris():4d} tris  w {hi[0] - lo[0]:.1f} d {hi[1] - lo[1]:.1f} h {hi[2] - lo[2]:.1f} zmin {lo[2]:+.2f}')
    if out:
        preview(out, near, far)
    else:
        C.export_models([near, far])


if __name__ == '__main__':
    main()
