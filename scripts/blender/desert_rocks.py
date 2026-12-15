"""Low-poly sandstone formations for the desert: arches, hoodoos, spires, mushroom and
table rocks, a rubble heap and small stones.

Every formation is built from slabs: convex hulls of a sliced box (rocks.sliced_box),
stacked, leaned and turned, so it reads as layered sandstone that weathered into
blocks. Slabs take a stratum colour from their height (bands of lighter and darker
sandstone) plus the usual lighter tops, darker undersides and per-face jitter.

    blender -b --factory-startup --python scripts/blender/desert_rocks.py -- [--preview DIR] [name ...]

`--preview DIR` renders only (nothing exported):
  desert_lineup.png   every formation in a row, from above like a sheet
  desert_road.png     a few on desert ground, seen from the road
  desert_close.png    the arch and a hoodoo close up
  desert_near_far.png every formation near (front) and far (back)
  road_arch_saddle.png, road_arch_near.png, road_arch_3q.png, road_arch_front.png
                      the road arch over a 7 m road, from the saddle and around
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402
from rocks import rock_light, sliced_box  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

# Sandstone, between the reference's orange and terrainChunk's desert rock (0xc45a38).
STRATA = [C.hex_rgb(0xe08a48), C.hex_rgb(0xd27a3a), C.hex_rgb(0xea9a56), C.hex_rgb(0xd8823f)]
BAND = 1.3   # metres per stratum
SAND = C.hex_rgb(0xe0b45e)        # terrainChunk desert grassLow
SAND_DARK = C.hex_rgb(0xc47a3c)


# While a near model is built, its far version is collected here from the same blocks
# (so the far one has exactly the near one's layout): each block as the hull of its 8
# sliced corners only, blocks under FAR_MIN (1.9 m, the rubble heap 1.5 m) left out,
# the span with half its rings and a four-point section. See build().
FAR_OUT = None
FAR_MIN = 1.9
FAR_MIN_BY = {'desert_rubble': 1.5}


def stratum(z):
    return STRATA[int(math.floor(z / BAND)) % len(STRATA)]


def slab(m, centre, size, yaw=0.0, tilt=(0.0, 0.0), cuts=6, extra=6, sharp=0.5, taper=0.0, colour=None):
    """One block of rock: a sliced box `size` (x, y, z) centred on `centre`, optionally
    narrower at the top (`taper`, fraction lost at the top), tilted then turned."""
    pts = sliced_box(m.rng, size, cuts, extra, sharp)
    hz = size[2] / 2
    if taper:
        pts = [Vector((p.x * (1 - taper * (p.z + hz) / (2 * hz)), p.y * (1 - taper * (p.z + hz) / (2 * hz)), p.z))
               for p in pts]
    pts = C.xform([tuple(p) for p in pts], tilt=tilt, rot_z=yaw, offset=centre)
    v, f = C.hull(pts)
    rgb = colour or stratum(centre[2])
    m.add(v, f, rgb, jitter=0.07, colour_fn=rock_light(up=0.1, down=0.28))
    if FAR_OUT is not None and max(size) >= FAR_MIN:
        v, f = C.hull(pts[:8])
        FAR_OUT.add(v, f, rgb, jitter=0.07, colour_fn=rock_light(up=0.1, down=0.28))


def jit(rng, a):
    return rng.uniform(-a, a)


# ---------------------------------------------------------------- formations

def desert_arch():
    """Natural arch, about 13 m across and 8 m tall: two stacked legs and a span of
    blocks along a flattened arc."""
    m = C.Model('desert_arch', 401)
    r = m.rng
    for sx in (-1, 1):
        z = -0.2
        for k, (w, h) in enumerate(((3.2, 1.4), (2.6, 1.5), (2.3, 1.5))):
            slab(m, (sx * (5.0 - k * 0.15) + jit(r, 0.2), jit(r, 0.2), z + h / 2), (w, w * 0.85, h), yaw=jit(r, 0.5))
            z += h * 0.85
    # Span: blocks on a half-ellipse from one leg top to the other.
    R, H, z0 = 4.8, 4.2, 3.2
    n = 5
    for i in range(n):
        th = math.pi * (1 - (i + 0.5) / n)
        x, z = R * math.cos(th), z0 + H * math.sin(th)
        # Tangent of the ellipse, to lay each chunk along the arc; chunks overlap a third.
        tx, tz = -R * math.sin(th), H * math.cos(th)
        beta = -math.atan2(tz, tx)
        seg = math.hypot(tx, tz) * math.pi / n
        slab(m, (x, jit(r, 0.12), z), (seg * 1.4, 2.3 - 0.4 * math.sin(th), 2.0 - 0.4 * math.sin(th)),
             tilt=(0, beta), yaw=jit(r, 0.1), cuts=5)
    # A couple of fallen blocks at the foot.
    slab(m, (-2.6, 1.2, 0.3), (1.4, 1.1, 0.8), yaw=0.7)
    slab(m, (3.2, -1.3, 0.25), (1.1, 1.0, 0.7), yaw=-0.4)
    return m


# Road arch: the road runs along Y under it. Clear width and height kept free of rock.
ROAD_CLEAR_X = 6.5     # half-width kept clear (7 m road + verges)
ROAD_CLEAR_Z = 7.5     # clearance over that width


def bent_rock(m, path, widths, heights, rng, sides=8, lump=0.22):
    """One long rock bent along `path` (points in the XZ plane, y = 0): an irregular
    ring at every point, depth from `widths`, thickness from `heights`, lumpy, closed at
    both ends. A curved span no convex hull can give."""
    rings, centres = [], []
    for i, p in enumerate(path):
        p = Vector(p)
        a = Vector(path[max(i - 1, 0)])
        b = Vector(path[min(i + 1, len(path) - 1)])
        t = (b - a).normalized()
        nrm = Vector((-t.z, 0, t.x))          # up-ish, in the XZ plane
        if nrm.z < 0:
            nrm = -nrm
        yax = Vector((0, 1, 0))
        ring = []
        for k in range(sides):
            ang = k / sides * math.tau + rng.uniform(-0.12, 0.12)
            ky = 1 + rng.uniform(-lump, lump)
            kn = 1 + rng.uniform(-lump, lump)
            ring.append(p + yax * math.cos(ang) * widths[i] * ky + nrm * math.sin(ang) * heights[i] * kn)
        rings.append(ring)
        centres.append(p)
    for i in range(len(rings) - 1):
        for k in range(sides):
            q = [rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]]
            mid = sum(q, Vector()) / 4
            out = mid - (centres[i] + centres[i + 1]) / 2
            for tri in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                pts = [Vector(v) for v in tri]
                if C.face_normal(pts).dot(out) < 0:
                    pts.reverse()
                m.add([tuple(v) for v in pts], [(0, 1, 2)], stratum(mid.z), jitter=0.07, check=False,
                      colour_fn=rock_light(up=0.1, down=0.28))
    if FAR_OUT is not None:
        keep = list(range(0, len(rings), 2))
        if keep[-1] != len(rings) - 1:
            keep.append(len(rings) - 1)
        far_tube(FAR_OUT, [[rings[i][k] for k in range(0, sides, sides // 4)] for i in keep],
                 [centres[i] for i in keep])
    for i, sgn in ((0, -1), (len(rings) - 1, 1)):
        a = Vector(path[0 if i == 0 else -1]) - Vector(path[1 if i == 0 else -2])
        tip = centres[i] + a.normalized() * 0.6
        for k in range(sides):
            pts = [rings[i][k], rings[i][(k + 1) % sides], tip]
            out = sum(pts, Vector()) / 3 - centres[i]
            if C.face_normal(pts).dot(out) < 0:
                pts.reverse()
            m.add([tuple(v) for v in pts], [(0, 1, 2)], stratum(centres[i].z), jitter=0.07, check=False,
                  colour_fn=rock_light(up=0.1, down=0.28))


def far_tube(m, rings, centres):
    """The span's far version: four-point rings joined, ends closed with a quad."""
    n = len(rings[0])
    for i in range(len(rings) - 1):
        for k in range(n):
            q = [rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]]
            mid = sum(q, Vector()) / 4
            out = mid - (centres[i] + centres[i + 1]) / 2
            pts = [Vector(v) for v in q]
            if C.face_normal(pts).dot(out) < 0:
                pts.reverse()
            m.add([tuple(v) for v in pts], [(0, 1, 2, 3)], stratum(mid.z), jitter=0.07, check=False,
                  colour_fn=rock_light(up=0.1, down=0.28))
    for i, j in ((0, 1), (len(rings) - 1, len(rings) - 2)):
        out = centres[i] - centres[j]
        pts = [Vector(v) for v in rings[i]]
        if C.face_normal(pts).dot(out) < 0:
            pts.reverse()
        m.add([tuple(v) for v in pts], [(0, 1, 2, 3)], stratum(centres[i].z), jitter=0.07, check=False,
              colour_fn=rock_light(up=0.1, down=0.28))


def desert_road_arch():
    """Big sandstone arch that spans the road, after the reference's first arch: one huge
    bent rock lying across two uneven legs: a fat stack of big boulders on one side
    (-X), a thinner, crooked column of smaller ones on the other (+X), loose blocks and
    rubble at the feet. About 26 m across and 14 m tall; the road (|x| < 6.5) keeps
    more than 7.5 m clear (printed by the script)."""
    m = C.Model('desert_road_arch', 411)
    r = m.rng
    # Left leg: few, big, uneven boulders, leaning a little toward the road.
    z = -0.1
    for w, d, h, dx in ((7.2, 6.4, 2.2, -0.4), (6.0, 5.4, 2.0, 0.3), (6.4, 5.0, 1.6, -0.5), (5.2, 4.8, 2.0, 0.4)):
        slab(m, (-10.6 + dx + jit(r, 0.3), jit(r, 0.5), z + h / 2), (w, d, h), yaw=jit(r, 0.6),
             tilt=(jit(r, 0.1), jit(r, 0.1)), cuts=7, extra=8, sharp=0.55)
        z += h * 0.84
    slab(m, (-12.4, 1.6, 1.5), (3.0, 2.6, 3.4), yaw=0.5, tilt=(0.1, 0.22), cuts=7, extra=6, taper=0.3)
    # Right leg: a crooked column of smaller, rounder rocks on a big foot.
    slab(m, (10.6, 0.3, 0.75), (6.0, 5.4, 1.9), yaw=0.4, cuts=7, extra=8, sharp=0.55)
    z = 1.3
    x = 10.2
    for k in range(5):
        w = r.uniform(3.0, 4.0)
        h = r.uniform(1.1, 1.6)
        x += r.uniform(-0.5, 0.4)
        slab(m, (x, jit(r, 0.6), z + h / 2), (w, w * r.uniform(0.8, 1.05), h), yaw=r.random() * 3,
             tilt=(jit(r, 0.18), jit(r, 0.18)), cuts=7, extra=8, sharp=0.6)
        z += h * 0.86
    # The span: one bent rock from the left leg's top to the right one's, overhanging both.
    pts, ws, hs = [], [], []
    n = 11
    zl, zr = 8.4, 8.6
    for i in range(n):
        t = i / (n - 1)
        x = -12.6 + 25.0 * t
        # Heavy over the fat leg (-X), thinning toward the slim one (+X); the crown sits
        # a little toward the thin end, so the two halves never mirror each other.
        tc = t ** 1.25
        zz = zl + (zr - zl) * t + 3.4 * math.sin(math.pi * tc) - 0.9 * (abs(t - 0.5) > 0.42)
        heavy = (1 - t) ** 1.3
        pts.append((x, 0, zz + 0.6 * heavy + jit(r, 0.25)))
        ws.append(2.2 + 1.7 * heavy + jit(r, 0.3))
        hs.append(1.25 + 1.9 * heavy + jit(r, 0.3))
    bent_rock(m, pts, ws, hs, r, lump=0.3)
    # A loose block on top, rubble and fallen blocks at the feet (off the road).
    slab(m, (-3.0, 0.6, 13.6), (2.4, 2.0, 1.2), yaw=0.7, tilt=(0.08, -0.12), cuts=6)
    for x, y, s in ((-13.6, 2.0, 2.0), (-12.8, -2.8, 1.4), (-7.4, 3.2, 1.0), (13.6, -2.2, 1.6), (12.6, 3.0, 1.1),
                    (7.6, -3.0, 0.9), (-14.6, -0.6, 0.9)):
        slab(m, (x, y, s * 0.28), (s, s * r.uniform(0.7, 1.0), s * 0.6), yaw=r.random() * 3,
             tilt=(jit(r, 0.25), jit(r, 0.25)), cuts=5, extra=4)
    return m


def clearance(m):
    """Lowest rock over the road (|x| < ROAD_CLEAR_X, above 0.5 m)."""
    zs = [v.z for v in m.verts if abs(v.x) < ROAD_CLEAR_X and v.z > 0.5]
    return min(zs) if zs else float('inf')


def desert_hoodoo():
    """Hoodoo: a stack of uneven layers under a wide, harder cap, about 9 m."""
    m = C.Model('desert_hoodoo', 402)
    r = m.rng
    z = -0.2
    for w, h in ((3.6, 1.3), (2.8, 1.4), (2.1, 1.2), (2.6, 1.3), (1.9, 1.2), (2.3, 1.1)):
        slab(m, (jit(r, 0.25), jit(r, 0.25), z + h / 2), (w, w * 0.9, h), yaw=jit(r, 0.8))
        z += h * 0.85
    slab(m, (0.3, 0, z + 0.35), (4.0, 3.2, 0.8), yaw=0.4, tilt=(0.06, -0.08), cuts=3, colour=C.shade(STRATA[1], 0.95))
    for a in (0.3, 2.3, 4.2):
        slab(m, (math.cos(a) * 2.4, math.sin(a) * 2.4, 0.2), (1.8, 1.3, 0.7), yaw=a)
    return m


def desert_spire():
    """Tall worn monolith, about 10 m, leaning blocks and rubble at its foot."""
    m = C.Model('desert_spire', 403)
    r = m.rng
    slab(m, (0, 0, 2.0), (3.8, 3.2, 4.6), cuts=7, extra=8, sharp=0.4, taper=0.2)
    slab(m, (0.25, 0.1, 5.2), (3.0, 2.6, 3.6), yaw=0.5, cuts=7, extra=8, sharp=0.45, taper=0.25)
    slab(m, (0.1, 0.25, 8.0), (2.2, 2.0, 3.2), yaw=1.1, cuts=7, extra=6, sharp=0.5, taper=0.45)
    slab(m, (1.6, 0.8, 1.6), (2.0, 1.8, 3.6), yaw=0.6, tilt=(0.0, 0.25), taper=0.3)
    slab(m, (-1.5, -1.0, 1.1), (1.8, 1.6, 2.6), yaw=-0.4, tilt=(0.15, -0.2), taper=0.3)
    for a in (0.8, 2.6, 3.9, 5.4):
        d = 2.6 + jit(r, 0.4)
        slab(m, (math.cos(a) * d, math.sin(a) * d, 0.15), (1.2, 1.0, 0.6), yaw=a)
    return m


def desert_mushroom():
    """Table (mushroom) rock: a narrow stem on a base boulder under a broad flat cap, 5.5 m."""
    m = C.Model('desert_mushroom', 404)
    slab(m, (0, 0, 0.7), (3.2, 2.8, 1.8), taper=0.35)
    slab(m, (0.1, 0.1, 2.3), (1.5, 1.4, 1.8), yaw=0.5, taper=-0.25)
    slab(m, (0.2, 0, 3.6), (2.2, 2.0, 1.0), yaw=0.2)
    slab(m, (0.3, 0.1, 4.45), (5.2, 4.2, 0.9), yaw=0.3, cuts=4, colour=C.shade(STRATA[1], 0.95))
    return m


def desert_pillar():
    """Short, stout stacked pillar, about 6.5 m, the blocks shifted off each other."""
    m = C.Model('desert_pillar', 405)
    r = m.rng
    z = -0.2
    for w, h in ((3.4, 1.5), (3.0, 1.3), (2.6, 1.4), (2.9, 1.2), (2.2, 1.0)):
        slab(m, (jit(r, 0.45), jit(r, 0.35), z + h / 2), (w, w * 0.85, h), yaw=jit(r, 1.0), tilt=(jit(r, 0.08), jit(r, 0.08)))
        z += h * 0.85
    slab(m, (0.2, 0.1, z + 0.4), (1.6, 1.3, 0.9), yaw=0.9)
    slab(m, (2.4, 0.9, 0.25), (1.6, 1.2, 0.8), yaw=0.3)
    return m


def desert_window():
    """Small window arch: two block pillars and a lintel, about 6 m across."""
    m = C.Model('desert_window', 406)
    r = m.rng
    for sx in (-1, 1):
        z = -0.2
        for w, h in ((2.4, 1.3), (1.9, 1.3), (1.7, 1.2)):
            slab(m, (sx * 2.1 + jit(r, 0.15), jit(r, 0.15), z + h / 2), (w, w * 0.85, h), yaw=jit(r, 0.6))
            z += h * 0.85
    slab(m, (0, 0, z + 0.45), (6.2, 2.0, 1.2), yaw=0.05, tilt=(0, 0.05), cuts=4)
    slab(m, (-0.8, 0.1, z + 1.25), (2.4, 1.6, 0.8), yaw=0.4)
    return m


def desert_rubble():
    """Heap of fallen blocks, about 8 m across and 3.5 m tall."""
    m = C.Model('desert_rubble', 407)
    r = m.rng
    slab(m, (0, 0, 1.6), (2.2, 2.0, 3.6), taper=0.5, cuts=5)
    for ring, (rad, n, s, z) in enumerate(((1.4, 5, 1.6, 0.9), (2.6, 7, 1.4, 0.35), (3.7, 6, 1.0, 0.1))):
        for i in range(n):
            a = i / n * math.tau + ring * 0.5 + jit(r, 0.2)
            d = rad + jit(r, 0.3)
            slab(m, (math.cos(a) * d, math.sin(a) * d * 0.8, z), (s, s * 0.8, s * 0.55),
                 yaw=a + jit(r, 0.5), tilt=(jit(r, 0.25), jit(r, 0.25)), cuts=3, extra=2)
    return m


def desert_stones(name='desert_stones', seed=408, count=9, radius=3.0):
    """A spread of small stones, 0.3-1.1 m, as one mesh: ground cover between formations."""
    m = C.Model(name, seed)
    r = m.rng
    for i in range(count):
        a = r.random() * math.tau
        d = radius * math.sqrt(r.random())
        s = r.uniform(0.5, 1.4)
        slab(m, (math.cos(a) * d, math.sin(a) * d, s * 0.18), (s, s * 0.8, s * 0.55),
             yaw=r.random() * 6, cuts=3, extra=2, colour=STRATA[r.randrange(4)])
    return m


# Models with no far version: under 200 triangles, like the boulders, so the near one
# is cheap enough far away too.
NO_FAR = {'desert_stones', 'desert_mushroom', 'desert_pillar', 'desert_window'}


def build(name):
    """(near, far or None). The far model is collected while the near one is built."""
    global FAR_OUT, FAR_MIN
    FAR_OUT = None if name in NO_FAR else C.Model(name + '_far', 7)
    FAR_MIN = FAR_MIN_BY.get(name, 1.9)
    try:
        near = BUILDERS[name]()
    finally:
        far, FAR_OUT = FAR_OUT, None
    return near, far


BUILDERS = {
    'desert_arch': desert_arch,
    'desert_road_arch': desert_road_arch,
    'desert_hoodoo': desert_hoodoo,
    'desert_spire': desert_spire,
    'desert_mushroom': desert_mushroom,
    'desert_pillar': desert_pillar,
    'desert_window': desert_window,
    'desert_rubble': desert_rubble,
    'desert_stones': desert_stones,
}


# ---------------------------------------------------------------- preview only

def ground(m, sx, sy, step=3.0, ox=0.0, oy=0.0, hill=None):
    rng = m.rng
    nx, ny = max(1, int(sx / step)), max(1, int(sy / step))
    verts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = ox - sx / 2 + sx * i / nx, oy - sy / 2 + sy * j / ny
            z = -0.05 + rng.uniform(-0.1, 0.1) * step / 3 + (hill(x, y) if hill else 0)
            verts.append((x, y, z))
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    m.add(verts, faces, SAND, jitter=0.05, check=False,
          colour_fn=lambda p, rgb: C.mix(rgb, SAND_DARK, 0.25 * rng.random()))


def stamp(dst, src, offset, yaw=0.0, scale=1.0):
    base = len(dst.verts)
    c, s = math.cos(yaw), math.sin(yaw)
    for v in src.verts:
        x, y = v.x * scale, v.y * scale
        dst.verts.append(Vector((x * c - y * s + offset[0], x * s + y * c + offset[1], v.z * scale + offset[2])))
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
    sh.shadow_intensity = 0.4
    scene.display.light_direction = (0.45, -0.35, 0.82)
    scene.world = bpy.data.worlds.new('w')
    scene.world.color = (0.32, 0.32, 0.32)
    sh.background_type = 'WORLD'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.62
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


def preview(out, models):
    os.makedirs(out, exist_ok=True)
    by = {m.name: m for m in models}
    # Lineup like a sheet, in two rows.
    line = C.Model('lineup', 1)
    big = ['desert_arch', 'desert_hoodoo', 'desert_spire', 'desert_pillar', 'desert_mushroom']
    small = ['desert_window', 'desert_rubble', 'desert_stones']
    x = 0.0
    for n in big:
        lo, hi = by[n].bounds()
        stamp(line, by[n], (x - lo[0], 0, 0))
        x += hi[0] - lo[0] + 3
    w_big = x
    x = 6.0
    for n in small:
        lo, hi = by[n].bounds()
        stamp(line, by[n], (x - lo[0], -16, 0))
        x += hi[0] - lo[0] + 6
    pad = C.Model('pad', 2)
    ground(pad, w_big + 30, 50, step=4, ox=w_big / 2, oy=-8)
    cx = w_big / 2
    render([line, pad], os.path.join(out, 'desert_lineup.png'), (cx - 14, -52, 26), (cx, -6, 2.5), lens=30, width=1800, height=1000)

    # From the road: a gentle rise with formations scattered, stones in between.
    scene = C.Model('road', 3)
    hill = lambda x, y: 6 * math.exp(-((y - 90) / 70) ** 2) + 0.02 * y
    ground(scene, 400, 260, step=8, oy=110, hill=hill)
    rnd = random.Random(5)
    place = [('desert_arch', -40, 70, 0.3, 1.3), ('desert_hoodoo', 18, 48, 0.0, 1.0), ('desert_spire', 60, 110, 0.0, 1.6),
             ('desert_pillar', -6, 34, 1.0, 0.9), ('desert_mushroom', 34, 30, 0.6, 1.0), ('desert_rubble', -18, 26, 0.0, 1.0),
             ('desert_window', 95, 70, -0.4, 1.2), ('desert_hoodoo', -85, 120, 1.2, 1.4), ('desert_pillar', 130, 150, 0.0, 1.8)]
    for n, x, y, yaw, s in place:
        stamp(scene, by[n], (x, y, hill(x, y) - 0.1), yaw, s)
    for _ in range(14):
        x, y = rnd.uniform(-90, 120), rnd.uniform(14, 120)
        stamp(scene, by['desert_stones'], (x, y, hill(x, y)), rnd.random() * 6, rnd.uniform(0.8, 1.4))
    render([scene], os.path.join(out, 'desert_road.png'), (0, -12, 2.2), (10, 60, 5), lens=26, width=1600, height=820)

    close = C.Model('close', 4)
    stamp(close, by['desert_arch'], (0, 0, 0))
    stamp(close, by['desert_hoodoo'], (13, 4, 0))
    pad2 = C.Model('pad', 5)
    ground(pad2, 45, 30, step=3, ox=6)
    render([close, pad2], os.path.join(out, 'desert_close.png'), (-8, -26, 6), (6, 0, 4.2), lens=30, width=1600, height=900)


def preview_road_arch(out, arch):
    os.makedirs(out, exist_ok=True)
    scene = C.Model('roadarch', 11)
    ground(scene, 160, 220, step=5, oy=20)
    stamp(scene, arch, (0, 0, 0))
    # The road: 7 m of asphalt along Y with pale edge lines.
    road = C.Model('road', 12)
    asphalt, line = C.hex_rgb(0x55524e), C.hex_rgb(0xe8e2d0)
    for x0, x1, col, z in ((-3.5, 3.5, asphalt, 0.16), (-3.3, -3.15, line, 0.17), (3.15, 3.3, line, 0.17)):
        road.add([(x0, -90, z), (x1, -90, z), (x1, 130, z), (x0, 130, z)], [(0, 1, 2, 3)], col, check=False)
    render([scene, road], os.path.join(out, 'road_arch_saddle.png'), (1.2, -42, 1.7), (0, 0, 6.5), lens=24, width=1600, height=900)
    render([scene, road], os.path.join(out, 'road_arch_near.png'), (1.0, -16, 1.7), (0, 0, 8.0), lens=20, width=1600, height=900)
    render([scene, road], os.path.join(out, 'road_arch_3q.png'), (-34, -38, 14), (0, 0, 5.5), lens=30, width=1600, height=900)
    render([scene, road], os.path.join(out, 'road_arch_front.png'), (0, -60, 6.5), (0, 0, 6.5), lens=45, width=1600, height=900)


def main():
    a = C.args()
    out = None
    if '--preview' in a:
        i = a.index('--preview')
        out = a[i + 1]
        del a[i:i + 2]
    names = a or list(BUILDERS)
    built = [build(n) for n in names]
    models = [nm for nm, _ in built]
    fars = [fm for _, fm in built if fm is not None]
    for m in models + fars:
        lo, hi = m.bounds()
        print(f'{m.name:18s} {m.tris():4d} tris  w {hi[0] - lo[0]:.1f} d {hi[1] - lo[1]:.1f} h {hi[2] - lo[2]:.1f} zmin {lo[2]:+.2f}')
        if m.name == 'desert_road_arch':
            print(f'  clear over the road (|x| < {ROAD_CLEAR_X} m): {clearance(m):.2f} m (need {ROAD_CLEAR_Z})')
    if out:
        by = {m.name: m for m in models}
        if 'desert_road_arch' in by:
            preview_road_arch(out, by['desert_road_arch'])
        if len(models) > 1:
            preview(out, [m for m in models if m.name != 'desert_road_arch'])
            far_sheet = C.Model('farsheet', 9)
            x = 0.0
            for nm, fm in built:
                for k, mm in enumerate((nm, fm or nm)):
                    lo, hi = mm.bounds()
                    stamp(far_sheet, mm, (x - lo[0], k * 40.0, 0))
                x += max(nm.bounds()[1][0] - nm.bounds()[0][0], 4) + 4
            pad = C.Model('pad', 8)
            ground(pad, x + 20, 100, step=6, ox=x / 2, oy=20)
            render([far_sheet, pad], os.path.join(out, 'desert_near_far.png'), (x / 2, -70, 30), (x / 2, 20, 2), lens=28,
                   width=1800, height=900)
    else:
        C.export_models(models + fars)


if __name__ == '__main__':
    main()
