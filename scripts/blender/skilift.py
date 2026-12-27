"""Low-poly ski lifts: chairlift, cable car and drag lift.

The line runs along Blender X (three.js X); the two ropes run at +-gauge along Y. Towers and
stations have their origin on the ground under the middle of the line; chairs, the cabin and
the drag hanger have it where they grip the rope. Colours are generic lift colours, not any
resort's.

    blender -b --factory-startup --python scripts/blender/skilift.py -- [--preview DIR]

`--preview DIR` renders only (nothing exported): skilift_near.png, skilift_far.png

The rope heights and gauges below are repeated in src/world/skiLifts.ts.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

from mathutils import Vector  # noqa: E402

STEEL = C.hex_rgb(0x9aa3a8)
STEEL_DARK = C.hex_rgb(0x5f676d)
WHEEL = C.hex_rgb(0x2f3438)
CONCRETE = C.hex_rgb(0xa9a59c)
SHELL = C.hex_rgb(0xd8dcde)
STRIPE = C.hex_rgb(0x2f5d8a)
ROOF = C.hex_rgb(0x4d5a63)
WALL = C.hex_rgb(0xb9b2a4)
WOOD = C.hex_rgb(0x8a6a4a)
GLASS = C.hex_rgb(0x2b3f4f)
RED = C.hex_rgb(0xb3332b)
SEAT = C.hex_rgb(0x2a2e33)
DARK = C.hex_rgb(0x24272a)

# Rope height at a tower and in a station, and half the distance between the two sides (m).
CHAIR_TOP, CHAIR_STATION, CHAIR_GAUGE = 10.0, 4.2, 2.6
CABLE_TOP, CABLE_STATION, CABLE_GAUGE = 24.0, 8.0, 5.0
DRAG_TOP, DRAG_STATION, DRAG_GAUGE = 6.5, 4.0, 1.6


def light_top(rgb_top=1.08):
    def fn(pts, rgb):
        return C.shade(rgb, rgb_top) if C.face_normal(pts).z > 0.3 else rgb
    return fn


def box(m, x0, x1, y0, y1, z0, z1, colour, jitter=0.03):
    # Either order of each pair: mirrored parts give them reversed, which turns faces inward.
    x0, x1, y0, y1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    m.add(v, f, colour, jitter=jitter, colour_fn=light_top())


def bar(m, a, b, r, colour, n=4, jitter=0.03, r1=None):
    """A round member from a to b, open ended."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 0, 1)))
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(axis).normalized()
    verts = []
    for c, rr in ((a, r), (b, r if r1 is None else r1)):
        for i in range(n):
            ang = i / n * math.tau + math.pi / n
            verts.append(tuple(c + (side * math.cos(ang) + up * math.sin(ang)) * rr))
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    m.add(verts, faces, colour, jitter=jitter, check=False, colour_fn=light_top())


def disc(m, centre, axis, radius, width, colour, n=8, jitter=0.04):
    """A closed wheel: `axis` 'y' (sheaves) or 'z' (bullwheel, platter)."""
    cx, cy, cz = centre
    verts = []
    for side in (-width / 2, width / 2):
        for i in range(n):
            a = i / n * math.tau
            if axis == 'y':
                verts.append((cx + math.cos(a) * radius, cy + side, cz + math.sin(a) * radius))
            else:
                verts.append((cx + math.cos(a) * radius, cy + math.sin(a) * radius, cz + side))
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    faces.append(tuple(range(n)))
    faces.append(tuple(range(n, 2 * n)))
    # Outward winding whichever way the axis points.
    out = []
    c = Vector(centre)
    for f in faces:
        pts = [Vector(verts[i]) for i in f]
        mid = sum(pts, Vector()) / len(pts)
        out.append(f if C.face_normal(pts).dot(mid - c) >= 0 else tuple(reversed(f)))
    m.add(verts, out, colour, jitter=jitter, check=False)


def hull_part(m, points, colour, jitter=0.03, colour_fn=None):
    v, f = C.hull(points)
    m.add(v, f, colour, jitter=jitter, colour_fn=colour_fn or light_top(), check=False)


# ---------------------------------------------------------------- chairlift

def chair_tower(far=False):
    m = C.Model('lift_tower_far' if far else 'lift_tower', 701)
    n = 5 if far else 8
    box(m, -0.8, 0.8, -0.8, 0.8, -1.2, 0.3, CONCRETE)
    bar(m, (0, 0, 0.3), (0, 0, CHAIR_TOP + 0.25), 0.46, STEEL, n=n, r1=0.3)
    g = CHAIR_GAUGE
    box(m, -0.25, 0.25, -g - 0.35, g + 0.35, CHAIR_TOP + 0.2, CHAIR_TOP + 0.55, STEEL_DARK)
    for side in (-1, 1):
        y = side * g
        # The sheave train: a beam along the rope with wheels the rope runs over.
        box(m, -1.7, 1.7, y - 0.1, y + 0.1, CHAIR_TOP - 0.34, CHAIR_TOP - 0.2, STEEL_DARK)
        bar(m, (0, y, CHAIR_TOP - 0.22), (0, y, CHAIR_TOP + 0.25), 0.1, STEEL_DARK, n=4)
        if not far:
            for k in range(6):
                disc(m, (-1.4 + 0.56 * k, y, CHAIR_TOP - 0.2), 'y', 0.2, 0.16, WHEEL, n=6)
            # Service walkway over the wheels, with its rail.
            box(m, -1.6, 1.6, y - side * 0.75, y - side * 0.35, CHAIR_TOP + 0.55, CHAIR_TOP + 0.62, STEEL)
            for x in (-1.5, 0.0, 1.5):
                bar(m, (x, y - side * 0.75, CHAIR_TOP + 0.6), (x, y - side * 0.75, CHAIR_TOP + 1.45), 0.035, STEEL_DARK, n=3)
            bar(m, (-1.5, y - side * 0.75, CHAIR_TOP + 1.45), (1.5, y - side * 0.75, CHAIR_TOP + 1.45), 0.035, STEEL_DARK, n=3)
    if not far:
        for k in range(14):
            z = 1.2 + k * 0.62
            bar(m, (0.42, -0.22, z), (0.42, 0.22, z), 0.03, STEEL_DARK, n=3)
    return m


def chair(far=False):
    """A four-seat chair hanging from its grip at the origin, facing +X."""
    m = C.Model('lift_chair_far' if far else 'lift_chair', 702)
    r = 0.09 if far else 0.065
    n = 3 if far else 5
    bar(m, (0, 0, 0), (-0.5, 0, -0.9), r, STEEL, n=n)
    bar(m, (-0.5, 0, -0.9), (-0.35, 0, -2.3), r, STEEL, n=n)
    bar(m, (-0.35, -1.15, -2.3), (-0.35, 1.15, -2.3), r, STEEL, n=n)
    for side in (-1, 1):
        bar(m, (-0.35, side * 1.15, -2.3), (-0.3, side * 1.15, -3.55), r, STEEL, n=n)
    box(m, -0.3, 0.3, -1.2, 1.2, -3.65, -3.52, SEAT)
    box(m, -0.38, -0.28, -1.2, 1.2, -3.45, -2.95, SEAT)
    if not far:
        box(m, -0.14, -0.06, -0.14, 0.14, -0.16, 0.06, STEEL_DARK)
        # The safety bar in front and its footrest.
        for side in (-1, 1):
            bar(m, (-0.32, side * 1.15, -2.75), (0.5, side * 1.15, -3.2), 0.04, STEEL_DARK, n=3)
        bar(m, (0.5, -1.15, -3.2), (0.5, 1.15, -3.2), 0.04, STEEL_DARK, n=3)
        for y in (-0.6, 0.6):
            bar(m, (0.5, y, -3.2), (0.55, y, -4.15), 0.035, STEEL_DARK, n=3)
            bar(m, (0.55, y - 0.4, -4.15), (0.55, y + 0.4, -4.15), 0.035, STEEL_DARK, n=3)
    return m


def chair_station(far=False):
    """A terminal: the covered drive on two concrete posts, the bullwheel under it. The line
    leaves toward +X."""
    m = C.Model('lift_station_far' if far else 'lift_station', 703)
    g = CHAIR_GAUGE
    for x in (-3.6, 2.6):
        box(m, x - 0.55, x + 0.55, -0.7, 0.7, -2.5, CHAIR_STATION + 0.45, CONCRETE)
    # The cover: a long shell with chamfered shoulders and rounded ends.
    shell = []
    for x, w, z0, z1 in ((-7.0, 2.2, 5.0, 5.7), (-5.6, 3.4, 4.6, 6.4), (4.6, 3.4, 4.6, 6.4), (6.6, 2.4, 4.8, 5.6)):
        shell += [(x, -w, z0), (x, w, z0), (x, -w * 0.62, z1), (x, w * 0.62, z1), (x, -w, (z0 + z1) / 2), (x, w, (z0 + z1) / 2)]
    hull_part(m, shell, SHELL, colour_fn=lambda pts, rgb: C.shade(rgb, 1.06) if C.face_normal(pts).z > 0.5 else rgb)
    for side in (-1, 1):
        box(m, -5.6, 4.6, side * 3.4 - 0.04, side * 3.4 + 0.04, 4.95, 5.4, STRIPE)
    disc(m, (-2.6 if far else -3.0, 0, CHAIR_STATION), 'z', g, 0.22, STEEL_DARK, n=8 if far else 14)
    if not far:
        disc(m, (-3.0, 0, CHAIR_STATION + 0.2), 'z', 0.5, 0.2, WHEEL, n=8)
        # Guide beams out to the line, the loading mat and the attendant's hut.
        for side in (-1, 1):
            box(m, -3.0, 6.6, side * g - 0.09, side * g + 0.09, CHAIR_STATION + 0.2, CHAIR_STATION + 0.34, STEEL_DARK)
            for k in range(5):
                disc(m, (2.6 + k * 0.85, side * g, CHAIR_STATION + 0.12), 'y', 0.16, 0.14, WHEEL, n=6)
        box(m, -1.5, 5.5, -g - 0.7, g + 0.7, -0.6, 0.12, DARK)
        box(m, -1.0, 1.8, 4.3, 6.5, -1.0, 2.5, WOOD)
        box(m, -0.6, 1.4, 4.26, 4.3, 1.1, 2.05, GLASS)
        hull_part(m, [(-1.3, 4.0, 2.5), (2.1, 4.0, 2.5), (-1.3, 6.8, 2.5), (2.1, 6.8, 2.5), (-1.3, 5.4, 3.35), (2.1, 5.4, 3.35)], ROOF)
    return m


# ---------------------------------------------------------------- cable car

def cable_tower(far=False):
    m = C.Model('cable_tower_far' if far else 'cable_tower', 704)
    top = CABLE_TOP
    g = CABLE_GAUGE
    n = 4 if far else 6
    for side in (-1, 1):
        if not far:
            box(m, -1.6, 1.6, side * 6.2 - 1.0, side * 6.2 + 1.0, -2.0, 0.4, CONCRETE)
        for x in (-1, 1):
            bar(m, (x * 1.4, side * 6.2, -0.4), (x * 0.35, side * 2.2, top - 0.6), 0.34 if far else 0.28, STEEL, n=n)
    levels = () if far else (6.0, 12.0, 18.0)
    for z in levels:
        k = z / top
        y = 6.2 - 4.0 * k
        x = 1.4 - 1.05 * k
        for side in (-1, 1):
            bar(m, (-x, side * y, z), (x, side * y, z), 0.14, STEEL_DARK, n=3)
        for xs in (-1, 1):
            bar(m, (xs * x, -y, z), (xs * x, y, z), 0.14, STEEL_DARK, n=3)
    # The crosshead and the saddle shoes the two pairs of track ropes lie on.
    box(m, -0.6, 0.6, -g - 1.1, g + 1.1, top - 0.85, top - 0.2, STEEL_DARK)
    for side in (-1, 1):
        for off in (0.0,) if far else (-0.55, 0.55):
            y = side * g + off
            hull_part(m, [(-2.6, y - 0.1, top - 0.45), (-2.6, y + 0.1, top - 0.45), (2.6, y - 0.1, top - 0.45), (2.6, y + 0.1, top - 0.45),
                          (-0.8, y - 0.1, top), (-0.8, y + 0.1, top), (0.8, y - 0.1, top), (0.8, y + 0.1, top)], STEEL)
    return m


def cabin(far=False):
    """A cable car cabin under its carriage; the origin is on the track ropes."""
    m = C.Model('cable_cabin_far' if far else 'cable_cabin', 705)
    box(m, -1.5, 1.5, -0.65, 0.65, -0.05, 0.35, STEEL_DARK)
    if not far:
        for x in (-1.1, -0.4, 0.4, 1.1):
            for y in (-0.55, 0.55):
                disc(m, (x, y, 0.16), 'y', 0.18, 0.1, WHEEL, n=6)
    bar(m, (0, 0, 0), (0, 0, -3.6), 0.17 if far else 0.14, STEEL, n=4 if far else 6)

    def ring(z, sx, sy, cut):
        return [(sx, sy - cut, z), (sx - cut, sy, z), (-sx + cut, sy, z), (-sx, sy - cut, z),
                (-sx, -sy + cut, z), (-sx + cut, -sy, z), (sx - cut, -sy, z), (sx, -sy + cut, z)]

    hull_part(m, ring(-6.6, 2.5, 1.55, 0.7) + ring(-5.65, 2.65, 1.65, 0.75), RED)
    hull_part(m, ring(-5.65, 2.62, 1.62, 0.75) + ring(-4.3, 2.55, 1.58, 0.72), GLASS, colour_fn=lambda pts, rgb: rgb)
    hull_part(m, ring(-4.3, 2.66, 1.66, 0.76) + ring(-3.6, 1.9, 1.1, 0.55), SHELL)
    if not far:
        for x in (-2.55, -0.85, 0.85, 2.55):
            for y in (-1.66, 1.66):
                if abs(x) < 2:
                    bar(m, (x, y, -5.68), (x, y * 0.98, -4.28), 0.05, SHELL, n=3)
    return m


def cable_station(far=False):
    """The cable car's terminal building, open toward +X where the ropes come in."""
    m = C.Model('cable_station_far' if far else 'cable_station', 706)
    w, h = 7.5, CABLE_STATION + 2.0
    box(m, -9.0, 2.0, -w, w, -3.0, 4.2, WALL)
    for side in (-1, 1):
        box(m, 2.0, 9.0, side * (w - 0.9), side * w, -3.0, h, WALL)
    box(m, -9.0, -8.0, -w, w, 4.2, h, WALL)
    for side in (-1, 1):
        box(m, -8.0, 2.0, side * (w - 0.6), side * w, 4.2, h, WALL)
    hull_part(m, [(-9.8, -w - 0.7, h), (9.8, -w - 0.7, h), (-9.8, w + 0.7, h), (9.8, w + 0.7, h), (-9.8, 0, h + 2.6), (9.8, 0, h + 2.6)], ROOF)
    if not far:
        # The dark bay the cabins dock in, windows and a deck along the front.
        box(m, 2.0, 2.3, -w + 0.9, w - 0.9, 0.0, CABLE_STATION - 0.2, DARK)
        for side in (-1, 1):
            for x in (-7.4, -5.2, -3.0, -0.8):
                box(m, x, x + 1.3, side * w - 0.03, side * w + 0.04, 1.2, 3.0, GLASS)
                box(m, x, x + 1.3, side * w - 0.03, side * w + 0.04, 5.2, 6.6, GLASS)
        box(m, 2.0, 9.6, -w + 0.9, w - 0.9, 0.4, 0.8, CONCRETE)
        for side in (-1, 1):
            box(m, 2.0, 9.6, side * (CABLE_GAUGE + 0.55) - 0.14, side * (CABLE_GAUGE + 0.55) + 0.14, CABLE_STATION - 0.1, CABLE_STATION + 0.2, STEEL_DARK)
            box(m, 2.0, 9.6, side * (CABLE_GAUGE - 0.55) - 0.14, side * (CABLE_GAUGE - 0.55) + 0.14, CABLE_STATION - 0.1, CABLE_STATION + 0.2, STEEL_DARK)
    return m


# ---------------------------------------------------------------- drag lift

def drag_tower(far=False):
    m = C.Model('drag_tower_far' if far else 'drag_tower', 707)
    top = DRAG_TOP
    if not far:
        box(m, -0.45, 0.45, -0.45, 0.45, -0.8, 0.2, CONCRETE)
    bar(m, (0, 0, 0.0), (0, 0, top + 0.15), 0.2, STEEL, n=4 if far else 6, r1=0.14)
    g = DRAG_GAUGE
    box(m, -0.12, 0.12, -g - 0.1, g + 0.1, top + 0.1, top + 0.3, STEEL_DARK)
    for side in (-1, 1):
        if far:
            box(m, -0.4, 0.4, side * g - 0.08, side * g + 0.08, top - 0.2, top + 0.1, STEEL_DARK)
        else:
            for x in (-0.25, 0.25):
                disc(m, (x, side * g, top - 0.18), 'y', 0.18, 0.12, WHEEL, n=6)
            bar(m, (0, side * g, top - 0.18), (0, side * g, top + 0.15), 0.06, STEEL_DARK, n=3)
    return m


def drag_hanger():
    """The pole and platter that hangs from a drag lift's rope (parked: straight down)."""
    m = C.Model('drag_hanger', 708)
    bar(m, (0, 0, 0), (0, 0, -4.4), 0.035, STEEL, n=4)
    box(m, -0.09, 0.09, -0.09, 0.09, -0.3, 0.0, STEEL_DARK)
    disc(m, (0, 0, -4.4), 'z', 0.24, 0.08, RED, n=8)
    return m


NEAR = [chair_tower, chair, chair_station, cable_tower, cabin, cable_station, drag_tower]


def main():
    a = C.args()
    out = a[a.index('--preview') + 1] if '--preview' in a else None
    near = [f() for f in NEAR]
    far = [f(True) for f in NEAR]
    hanger = drag_hanger()
    if out:
        os.makedirs(out, exist_ok=True)
        C.render_sheet(near + [hanger], os.path.join(out, 'skilift_near.png'), width=2400, height=900, elevation=14, gap=3.0, label=False)
        C.render_sheet(far, os.path.join(out, 'skilift_far.png'), width=2400, height=900, elevation=14, gap=3.0, label=False)
        for m in near + far + [hanger]:
            print(m.name, m.tris())
        return
    C.export_models(near + far + [hanger])


main()
