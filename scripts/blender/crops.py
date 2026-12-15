"""Low-poly field crops: one clump model per crop, about 1.5 x 1.5 m.

A field in the game is meant to be a crop surface at the crop's height (one coloured,
lumpy sheet, cheap) with these clumps along its edges and scattered through it, so the
stalks show where the rider looks and the far field is just its colour.

    blender -b --factory-startup --python scripts/blender/crops.py -- [--preview DIR] [name ...]

`--preview DIR` renders only (nothing exported):
  crops_wheat.png    a wheat block, three-quarter view (like the reference)
  crops_wheat_side.png
  crops_kinds.png    every crop as a small block: wheat, maize, rapeseed, sunflower,
                     ploughed, meadow with bales
  fields_road.png    a patchwork of fields of different sizes along a road, rider's height
  fields_high.png    the same from above
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

CLUMP = 1.5  # metres square

WHEAT_STEM = C.hex_rgb(0xd0a84c)
WHEAT_EAR = [C.hex_rgb(h) for h in (0xe8c264, 0xefcc6e, 0xdfb85a)]
WHEAT_LEAF = C.hex_rgb(0xc29a46)

MAIZE_STEM = C.hex_rgb(0x6f9a3a)
MAIZE_LEAF = [C.hex_rgb(h) for h in (0x5f8f32, 0x6a9c38, 0x58852e)]
MAIZE_TASSEL = C.hex_rgb(0xc9b46a)
MAIZE_COB = C.hex_rgb(0x9fb45a)

RAPE_GREEN = C.hex_rgb(0x4f7a2a)
RAPE_FLOWER = [C.hex_rgb(h) for h in (0xe9cf2e, 0xf0d83c, 0xdcc128)]

SUN_STEM = C.hex_rgb(0x5f8a34)
SUN_LEAF = [C.hex_rgb(h) for h in (0x557f2e, 0x60903a)]
SUN_PETAL = [C.hex_rgb(h) for h in (0xf0c020, 0xe8b418)]
SUN_DISC = C.hex_rgb(0x4a3020)
SUN_BACK = C.hex_rgb(0x4f7a2c)

HAY = C.hex_rgb(0xc8b06c)
HAY_END = C.hex_rgb(0xd8c27c)
SOIL = C.hex_rgb(0x7a5a3c)
SOIL_DARK = C.hex_rgb(0x664a30)
GRASS = C.hex_rgb(0x7f9e4a)
MEADOW = C.hex_rgb(0x8aa852)
ROAD = C.hex_rgb(0x55575a)


def lit(up=0.12, down=0.25):
    def fn(pts, rgb):
        n = C.face_normal(pts)
        return C.shade(rgb, 1 + up * max(0.0, n.z) - down * max(0.0, -n.z))
    return fn


# ---------------------------------------------------------------- pieces

def frame(a, b):
    """Unit axis from a to b and two unit vectors across it."""
    d = Vector(b) - Vector(a)
    axis = d.normalized()
    side = axis.cross(Vector((0, 0, 1)))
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(axis).normalized()
    return d.length, axis, side, up


def stick(m, a, b, n, r0, r1, colour, jitter=0.04):
    """Open n-sided tapered stick from a to b (no caps: hidden in the ground / an ear)."""
    length, axis, side, up = frame(a, b)
    verts = []
    for t, r in ((0.0, r0), (1.0, r1)):
        c = Vector(a) + axis * (length * t)
        for i in range(n):
            ang = i / n * math.tau
            verts.append(tuple(c + (side * math.cos(ang) + up * math.sin(ang)) * r))
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    faces = [f[::-1] for f in faces] if _inward(verts, faces) else faces
    m.add(verts, faces, colour, jitter=jitter, check=False)


def _inward(verts, faces):
    vs = [Vector(v) for v in verts]
    centre = sum(vs, Vector()) / len(vs)
    pts = [vs[i] for i in faces[0]]
    c = sum(pts, Vector()) / len(pts)
    return C.face_normal(pts).dot(c - centre) < 0


def spindle(m, a, b, r, n, colour, bulge=0.4, jitter=0.06, light=None):
    """Closed n-sided spindle (wheat ear, cob, bud): point, ring at `bulge`, point."""
    length, axis, side, up = frame(a, b)
    c = Vector(a) + axis * (length * bulge)
    verts = [tuple(Vector(a))]
    for i in range(n):
        ang = i / n * math.tau
        verts.append(tuple(c + (side * math.cos(ang) + up * math.sin(ang)) * r))
    verts.append(tuple(Vector(b)))
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append((0, 1 + i, 1 + j))
        faces.append((n + 1, 1 + j, 1 + i))
    m.add(verts, faces, colour, jitter=jitter, colour_fn=light)


def ear(m, a, b, r, colour, light=None):
    """A wheat ear: point, two square rings turned 45 degrees to each other, point. The
    turned rings give the stacked-spikelet zigzag of a real ear. 16 triangles."""
    length, axis, side, up = frame(a, b)
    verts = [tuple(Vector(a))]
    for t, rr, turn in ((0.22, r * 0.9, 0.0), (0.62, r, math.pi / 4)):
        c = Vector(a) + axis * (length * t)
        for i in range(4):
            ang = turn + i / 4 * math.tau
            verts.append(tuple(c + (side * math.cos(ang) + up * math.sin(ang)) * rr))
    verts.append(tuple(Vector(b)))
    faces = []
    for i in range(4):
        j = (i + 1) % 4
        faces.append((0, 1 + i, 1 + j))
        faces.append((1 + i, 5 + i, 1 + j))
        faces.append((1 + j, 5 + i, 5 + j))
        faces.append((9, 5 + j, 5 + i))
    m.add(verts, faces, colour, jitter=0.07, colour_fn=light)


def blade(m, root, direction, length, width, droop, colour, light=None):
    """A leaf: a bent two-segment blade, both faces (back faces are culled in game).
    `direction` is the horizontal heading in radians."""
    dx, dy = math.cos(direction), math.sin(direction)
    sx, sy = -dy, dx
    rx, ry, rz = root
    w = width / 2
    p = [
        (rx + sx * w, ry + sy * w, rz),
        (rx - sx * w, ry - sy * w, rz),
        (rx + dx * length * 0.5 + sx * w, ry + dy * length * 0.5 + sy * w, rz + length * 0.22 - droop * 0.3),
        (rx + dx * length * 0.5 - sx * w, ry + dy * length * 0.5 - sy * w, rz + length * 0.22 - droop * 0.3),
        (rx + dx * length, ry + dy * length, rz + length * 0.1 - droop),
    ]
    one = [(0, 1, 3), (0, 3, 2), (2, 3, 4)]
    # Each side gets its own corners: a face sharing all its corners with another is a
    # duplicate to Blender, which drops it and shifts every later face's colour.
    m.add(p, one, colour, jitter=0.06, check=False, colour_fn=light)
    m.add(p, [f[::-1] for f in one], colour, jitter=0.06, check=False, colour_fn=light)


def grid(rng, n, size, margin=0.12):
    """n points jittered on a grid over a size x size square centred on the origin."""
    k = math.ceil(math.sqrt(n))
    cell = (size - 2 * margin) / k
    pts = []
    for i in range(k):
        for j in range(k):
            pts.append((-size / 2 + margin + (i + 0.5 + rng.uniform(-0.35, 0.35)) * cell,
                        -size / 2 + margin + (j + 0.5 + rng.uniform(-0.35, 0.35)) * cell))
    rng.shuffle(pts)
    return pts[:n]


# ---------------------------------------------------------------- crops

def wheat(far=False):
    """Ripe wheat: five tufts of two or three stalks, about a metre tall, each with a
    fat segmented golden ear (the ears are what reads), a bent leaf on two tufts.
    Far: three tufts, plain spindle ears, no leaves."""
    m = C.Model('crop_wheat' + ('_far' if far else ''), 401)
    rng = m.rng
    light = lit()
    sizes = (3, 2, 2) if far else (3, 3, 3, 2, 2)
    for t, (x, y) in enumerate(grid(rng, len(sizes), CLUMP, margin=0.2)):
        spin = rng.uniform(0, math.tau)
        for k in range(sizes[t]):
            i = t * 3 + k
            a = spin + k * math.tau / sizes[t]
            h = rng.uniform(0.88, 1.05)
            lx, ly = math.cos(a) * 0.13, math.sin(a) * 0.13
            ear0 = (x + lx * (h - 0.22), y + ly * (h - 0.22), h - 0.22)
            stick(m, (x, y, -0.03), ear0, 3, 0.016, 0.012, WHEAT_STEM)
            tip = (ear0[0] + lx * 0.6, ear0[1] + ly * 0.6, h + 0.1)
            if far:
                spindle(m, ear0, tip, 0.05, 4, WHEAT_EAR[i % 3], bulge=0.5, light=light)
            else:
                ear(m, ear0, tip, 0.048, WHEAT_EAR[i % 3], light)
        if not far and t < 2:
            blade(m, (x, y, rng.uniform(0.35, 0.5)), spin + 1.0, rng.uniform(0.28, 0.34), 0.055, 0.15, WHEAT_LEAF)
    return m


def maize(far=False):
    """Maize in late summer: five 2.2 m plants, long arching leaves, a pale tassel on
    top and a cob halfway up. Far: stem, three leaves, tassel."""
    m = C.Model('crop_maize' + ('_far' if far else ''), 402)
    rng = m.rng
    light = lit()
    for i, (x, y) in enumerate(grid(rng, 3 if far else 5, CLUMP, margin=0.3)):
        h = rng.uniform(2.0, 2.35)
        stick(m, (x, y, -0.03), (x, y, h - 0.25), 4 if not far else 3, 0.035, 0.022, MAIZE_STEM)
        spindle(m, (x, y, h - 0.3), (x + rng.uniform(-0.05, 0.05), y, h + 0.12), 0.05, 3, MAIZE_TASSEL, bulge=0.3)
        leaves = 3 if far else 5
        base = rng.uniform(0, math.tau)
        for k in range(leaves):
            z = 0.4 + k * (h - 0.9) / leaves
            blade(m, (x, y, z), base + k * 2.4, rng.uniform(0.65, 0.85), 0.14, 0.45,
                  MAIZE_LEAF[(i + k) % 3], light)
        if not far:
            a = base + 1.2
            c0 = (x + math.cos(a) * 0.04, y + math.sin(a) * 0.04, h * 0.45)
            spindle(m, c0, (c0[0] + math.cos(a) * 0.1, c0[1] + math.sin(a) * 0.1, c0[2] + 0.24), 0.045, 4, MAIZE_COB, bulge=0.4)
    return m


def rapeseed(far=False):
    """Oilseed rape in flower: a green tangle low down, bright yellow flower heads on
    top at about 1.2 m. Far: one green mass, three heads."""
    m = C.Model('crop_rapeseed' + ('_far' if far else ''), 403)
    rng = m.rng
    light = lit(up=0.1, down=0.3)
    for (x, y) in ([(0, 0)] if far else [(-0.4, -0.35), (0.42, 0.05), (-0.1, 0.45)]):
        v, f = C.blob(rng, 0.55 if far else 0.34, scale=(1.4, 1.4, 0.55), wobble=0.15, flat_bottom=0.3)
        m.add(C.xform(v, rot_z=rng.uniform(0, math.tau), offset=(x, y, 0.1)), f, RAPE_GREEN, jitter=0.07, colour_fn=light)
    for i, (x, y) in enumerate(grid(rng, 3 if far else 6, CLUMP, margin=0.25)):
        h = rng.uniform(1.05, 1.3)
        if not far:
            stick(m, (x, y, 0.12), (x, y, h - 0.1), 3, 0.014, 0.01, RAPE_GREEN)
        v, f = C.blob(rng, rng.uniform(0.2, 0.26), scale=(1.1, 1.1, 0.7), wobble=0.22, flat_bottom=0.4)
        m.add(C.xform(v, offset=(x, y, h)), f, RAPE_FLOWER[i % 3], jitter=0.06, colour_fn=light)
    return m


def sunflower(far=False):
    """Sunflowers in bloom: three 1.8 m plants, big leaves, heads facing -Y (the way
    they all face in a field: east). Far: stem and head only."""
    m = C.Model('crop_sunflower' + ('_far' if far else ''), 404)
    rng = m.rng
    light = lit()
    for i, (x, y) in enumerate(grid(rng, 2 if far else 3, CLUMP, margin=0.3)):
        h = rng.uniform(1.6, 1.9)
        stick(m, (x, y, -0.03), (x, y - 0.06, h), 4 if not far else 3, 0.03, 0.022, SUN_STEM)
        if not far:
            for k in range(3):
                blade(m, (x, y, 0.5 + k * 0.38), rng.uniform(0, math.tau), 0.32, 0.22, 0.12, SUN_LEAF[k % 2], light)
        # Head: a flat disc facing -Y, brown middle, a ring of petal points, green back.
        n = 6 if far else 8
        r_disc, r_pet = 0.14, 0.28
        cx, cy, cz = x, y - 0.12, h

        def at(rr, ang, dy=0.0):
            return (cx + math.cos(ang) * rr, cy + dy, cz + math.sin(ang) * rr)

        ring = [at(r_disc, j / n * math.tau) for j in range(n)]
        tips = [at(r_pet, (j + 0.5) / n * math.tau, dy=0.02) for j in range(n)]
        verts = [(cx, cy - 0.04, cz), (cx, cy + 0.05, cz)] + ring + tips
        disc, back, pet = [], [], []
        for j in range(n):
            a, b = 2 + j, 2 + (j + 1) % n
            disc.append((0, b, a))
            back.append((1, a, b))
            pet.append((a, b, 2 + n + j))
        m.add(verts, _facing(verts, disc, -1), SUN_DISC, jitter=0.05, check=False)
        m.add(verts, _facing(verts, back, 1), SUN_BACK, jitter=0.05, check=False)
        m.add(verts, pet, SUN_PETAL[i % 2], jitter=0.06, check=False)
        m.add(verts, [f[::-1] for f in pet], SUN_PETAL[i % 2], jitter=0.06, check=False)
    return m


def _facing(verts, faces, sign_y):
    """Wind each face so its normal points along sign_y * Y."""
    out = []
    for f in faces:
        pts = [Vector(verts[k]) for k in f]
        out.append(f if C.face_normal(pts).y * sign_y >= 0 else f[::-1])
    return out


def hay_bale(far=False):
    """Round bale, 1.5 m across, 1.2 m long, lying on its side along X. 32 triangles: no
    far version, far fields use this one."""
    if far:
        return None
    m = C.Model('hay_bale', 405)
    n = 9
    v, f = C.frustum(n, 0.75, 0.75, -0.6, 0.6, cap_bottom=True, cap_top=True)
    v = C.xform(v, tilt=(0, math.pi / 2), offset=(0, 0, 0.72))
    m.add(v, f, HAY, jitter=0.06,
          colour_fn=lambda pts, rgb: HAY_END if abs(C.face_normal(pts).x) > 0.9 else rgb)
    return m


BUILDERS = {
    'crop_wheat': wheat,
    'crop_maize': maize,
    'crop_rapeseed': rapeseed,
    'crop_sunflower': sunflower,
    'hay_bale': hay_bale,
}

CROP = {
    # name: (builder, carpet height, carpet colour, clump spacing inside, carpet peaks)
    'wheat': (wheat, 0.8, 0xdcb258, 1.5, 0.2),
    'maize': (maize, 1.7, 0x5a8530, 1.8, 0.4),
    'rapeseed': (rapeseed, 1.0, 0xe6cc30, 1.6, 0.14),
    'sunflower': (sunflower, 1.1, 0x557f2e, 1.5, 0.3),
}


# ---------------------------------------------------------------- preview scene

def stamp(dst, src, offset, rot=0.0):
    """Copy a model's faces into dst, turned about Z and moved."""
    base = len(dst.verts)
    for v in C.xform([tuple(v) for v in src.verts], rot_z=rot, offset=offset):
        dst.verts.append(Vector(v))
    for f, rgb in src.faces:
        dst.faces.append((tuple(base + i for i in f), rgb))


def sheet(dst, rng, x0, y0, w, d, z, colour, peak=0.18, step=0.8):
    """The crop's top as seen over the edge rows: a jagged carpet, a low point at every
    grid corner and a peak in every cell (four facets each), so it reads as a mass of
    ears, flowers or leaves rather than a flat lid. The outer ring of corners drops to
    half height, so the carpet slopes down behind the edge rows instead of ending in a
    wall."""
    nx, ny = max(1, round(w / step)), max(1, round(d / step))
    verts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            edge = i in (0, nx) or j in (0, ny)
            h = z * 0.5 if edge else z - 0.06 + rng.uniform(-0.05, 0.03)
            verts.append((x0 + w * i / nx + rng.uniform(-0.1, 0.1) * (not edge), y0 + d * j / ny + rng.uniform(-0.1, 0.1) * (not edge), h))
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            corners = (a, a + 1, a + nx + 2, a + nx + 1)
            cx = x0 + w * (i + 0.5) / nx + rng.uniform(-0.15, 0.15) * step
            cy = y0 + d * (j + 0.5) / ny + rng.uniform(-0.15, 0.15) * step
            c = len(verts)
            verts.append((cx, cy, z + peak * rng.uniform(0.5, 1.2)))
            for k in range(4):
                faces.append((corners[k], corners[(k + 1) % 4], c))
    rgb = C.hex_rgb(colour)
    dst.add(verts, faces, rgb, jitter=0.12, check=False, colour_fn=lit(up=0.1, down=0.0))


def soil(dst, rng, x0, y0, w, d, colour=SOIL):
    nx, ny = max(1, round(w / 2)), max(1, round(d / 2))
    verts = [(x0 + w * i / nx, y0 + d * j / ny, 0.02 + rng.uniform(0, 0.03)) for j in range(ny + 1) for i in range(nx + 1)]
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    dst.add(verts, faces, colour, jitter=0.08, check=False)


def furrows(dst, rng, x0, y0, w, d, along_x=True, pitch=0.9):
    """Ploughed land: low ridges, light and dark sides."""
    soil(dst, rng, x0, y0, w, d, SOIL_DARK)
    n = int((d if along_x else w) / pitch)
    for k in range(n):
        o = (k + 0.5) * pitch
        if along_x:
            a, b = (x0, y0 + o), (x0 + w, y0 + o)
            v = [(a[0], a[1] - pitch * 0.45, 0.03), (b[0], b[1] - pitch * 0.45, 0.03), (b[0], b[1], 0.22), (a[0], a[1], 0.22),
                 (a[0], a[1] + pitch * 0.45, 0.03), (b[0], b[1] + pitch * 0.45, 0.03)]
        else:
            a, b = (x0 + o, y0), (x0 + o, y0 + d)
            v = [(a[0] + pitch * 0.45, a[1], 0.03), (b[0] + pitch * 0.45, b[1], 0.03), (b[0], b[1], 0.22), (a[0], a[1], 0.22),
                 (a[0] - pitch * 0.45, a[1], 0.03), (b[0] - pitch * 0.45, b[1], 0.03)]
        f = [(0, 1, 2, 3), (3, 2, 5, 4)]
        f = [ff if C.face_normal([Vector(v[i]) for i in ff]).z > 0 else ff[::-1] for ff in f]
        dst.add(v, f, SOIL, jitter=0.06, check=False, colour_fn=lit(up=0.25, down=0.0))


def crop_field(dst, rng, kind, x0, y0, w, d, models, full=True):
    """A field. `full` (near the rider): soil and clumps over the whole field, nothing
    else. Otherwise (far): the crop carpet in the crop's colour with one row of clumps
    round it, which is all that reads at that distance. The game would pick by distance."""
    _, top, colour, spacing, peak = CROP[kind]
    clump = models[kind]
    soil(dst, rng, x0, y0, w, d)

    def put(px, py):
        rot = 0.0 if kind == 'sunflower' else rng.choice((0, math.pi / 2, math.pi, -math.pi / 2))
        stamp(dst, clump, (px, py, 0), rot)

    if full:
        pitch = CLUMP * 0.62
        nx, ny = max(1, int(w / pitch)), max(1, int(d / pitch))
        for i in range(nx):
            for j in range(ny):
                put(x0 + (i + 0.5) * w / nx + rng.uniform(-0.15, 0.15), y0 + (j + 0.5) * d / ny + rng.uniform(-0.15, 0.15))
        return
    inset = 1.2
    sheet(dst, rng, x0 + inset, y0 + inset, w - 2 * inset, d - 2 * inset, top, colour, peak=peak * 0.5)
    for (ax, ay, bx, by) in ((x0, y0, x0 + w, y0), (x0 + w, y0, x0 + w, y0 + d), (x0 + w, y0 + d, x0, y0 + d), (x0, y0 + d, x0, y0)):
        length = math.hypot(bx - ax, by - ay)
        n = max(1, int(length / (CLUMP * 0.9)))
        ex, ey = (by - ay) / length, -(bx - ax) / length  # outward normal (corners run anticlockwise)
        for k in range(n):
            t = (k + 0.5) / n
            put(ax + (bx - ax) * t - ex * 0.75, ay + (by - ay) * t - ey * 0.75)


def meadow(dst, rng, x0, y0, w, d, bale, bales=5):
    soil(dst, rng, x0, y0, w, d, MEADOW)
    for _ in range(bales):
        stamp(dst, bale, (x0 + rng.uniform(3, w - 3), y0 + rng.uniform(3, d - 3), 0), rng.uniform(0, math.pi))


def ground(dst, rng, x0, y0, w, d, step=6.0, colour=GRASS):
    nx, ny = max(1, round(w / step)), max(1, round(d / step))
    verts = [(x0 + w * i / nx, y0 + d * j / ny, -0.05 + rng.uniform(-0.04, 0.02)) for j in range(ny + 1) for i in range(nx + 1)]
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    dst.add(verts, faces, colour, jitter=0.06, check=False)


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


def preview(out, near):
    os.makedirs(out, exist_ok=True)
    models = {k: near['crop_' + k] for k in CROP}
    bale = near['hay_bale']

    # 1. A corner of a wheat field as the game would build it: soil, the crop sheet,
    # clumps along the edges and through it.
    m = C.Model('wheat_block', 7)
    rng = m.rng
    ground(m, rng, -6, -6, 12, 12, step=2)
    crop_field(m, rng, 'wheat', -3.4, -3.4, 6.8, 6.8, models)
    render([m], os.path.join(out, 'crops_wheat.png'), (6.5, -8.5, 4.6), (0, 0, 0.5), lens=45, width=1100, height=820)
    render([m], os.path.join(out, 'crops_wheat_side.png'), (0, -10, 1.6), (0, 0, 0.6), lens=45, width=1100, height=820)

    # 2. Every kind as a small block, in a row.
    m = C.Model('kinds', 8)
    rng = m.rng
    size = 6.0
    x = 0.0
    for kind in ('wheat', 'maize', 'rapeseed', 'sunflower'):
        crop_field(m, rng, kind, x, 0, size, size, models)
        x += size + 1.2
    furrows(m, rng, x, 0, size, size, along_x=False, pitch=0.75)
    x += size + 1.2
    meadow(m, rng, x, 0, size, size, bale, bales=0)
    stamp(m, bale, (x + size / 2, size / 2, 0.02), 0.3)
    x += size
    ground(m, rng, -2, -3, x + 4, size + 6, step=3)
    render([m], os.path.join(out, 'crops_kinds.png'), (x / 2 + 6, -26, 11), (x / 2, size / 2, 0.4), lens=35, width=1800, height=700)

    # 3. A patchwork of fields of different sizes along a road (road along X at y = 0).
    m = C.Model('fields', 9)
    rng = m.rng
    ground(m, rng, -130, -110, 260, 230)
    road = [(-130, -3.2, 0.03), (130, -3.2, 0.03), (130, 3.2, 0.03), (-130, 3.2, 0.03)]
    m.add(road, [(0, 1, 2, 3)], ROAD, check=False)
    plots = [  # (kind, x0, y0, w, d); left of the road is -y
        ('wheat', -95, 8, 46, 30),
        ('sunflower', -45, 8, 22, 18),
        ('ploughed', -20, 8, 38, 52),
        ('wheat', 22, 8, 28, 20),
        ('maize', 53, 8, 40, 34),
        ('rapeseed', -95, 42, 46, 40),
        ('meadow', -45, 30, 22, 50),
        ('wheat', 22, 32, 71, 46),
        ('maize', -85, -48, 30, 40),
        ('wheat', -52, -36, 60, 28),
        ('meadow', 12, -30, 34, 22),
        ('rapeseed', 50, -40, 44, 32),
        ('sunflower', 12, -70, 34, 36),
        ('ploughed', -52, -78, 60, 38),
    ]
    for kind, x0, y0, w, d in plots:
        if kind == 'ploughed':
            furrows(m, rng, x0, y0, w, d, along_x=rng.random() < 0.5)
        elif kind == 'meadow':
            meadow(m, rng, x0, y0, w, d, bale)
        else:
            # Near the camera's stretch of road: filled with clumps; the rest: carpet.
            near = min(abs(y0), abs(y0 + d)) < 25 and x0 + w > -75 and x0 < 40
            crop_field(m, rng, kind, x0, y0, w, d, models, full=near)
    print('fields scene', m.tris(), 'tris')
    render([m], os.path.join(out, 'fields_road.png'), (-60, -1.5, 3.0), (10, 8, 0.0), lens=28, width=1600, height=800)
    render([m], os.path.join(out, 'fields_high.png'), (60, -125, 75), (-5, 0, 0), lens=32, width=1600, height=900)


def main():
    a = C.args()
    out = None
    if '--preview' in a:
        i = a.index('--preview')
        out = a[i + 1]
        del a[i:i + 2]
    names = a or list(BUILDERS)
    near = {n: BUILDERS[n](False) for n in names}
    far = {n: BUILDERS[n](True) for n in names}
    far = {n: m for n, m in far.items() if m is not None}
    for m in list(near.values()) + list(far.values()):
        print(f'{m.name:20s} {m.tris():4d} tris')
    if out:
        # Preview only: look before anything is written to src/assets/models.
        preview(out, near)
    else:
        C.export_models(list(near.values()) + list(far.values()))


if __name__ == '__main__':
    main()
