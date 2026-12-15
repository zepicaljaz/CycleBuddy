"""Low-poly railway: an electric locomotive, a passenger coach and a piece of track.

The track runs along Blender X (three.js X). Track: origin at the ground centre of a
12 m piece that tiles end to end; the rail tops are at RAIL_TOP. Locomotive and coach:
origin on the rail tops at the middle of the vehicle, so they stand on a track placed
RAIL_TOP lower. Same red, white and grey livery on both.

    blender -b --factory-startup --python scripts/blender/railway.py -- [--preview DIR]

`--preview DIR` renders only (nothing exported):
  rail_loco.png, rail_coach.png   three-quarter views
  rail_side.png                   both in side view
  rail_track.png                  the track piece close up
  rail_train.png                  a locomotive and two coaches on a line, from the road
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

RED = C.hex_rgb(0xdc4236)
RED_DOOR = C.hex_rgb(0xc4392f)
WHITE = C.hex_rgb(0xeeeeea)
DARK = C.hex_rgb(0x3d4245)
GREY = C.hex_rgb(0x70767a)
ROOF = C.hex_rgb(0x666c70)
GLASS = C.hex_rgb(0x2c3a42)
GLASS_LIGHT = C.hex_rgb(0x8f9ea6)
STEEL = C.hex_rgb(0x9aa1a6)
RAIL_HEAD = C.hex_rgb(0xc4c9cc)
LAMP = C.hex_rgb(0xf3e6b0)
SLEEPER = C.hex_rgb(0x6b4a33)
BALLAST = C.hex_rgb(0x948e86)
EARTH = C.hex_rgb(0xa89c88)
GRASS = C.hex_rgb(0x7f9e4a)

GAUGE = 1.435
RAIL_TOP = 0.59
TRACK_LEN = 12.0


# ---------------------------------------------------------------- helpers

def poly(m, pts, colour, want, jitter=0.03):
    """A flat convex polygon wound so its normal points along `want`."""
    pts = [Vector(p) for p in pts]
    if C.face_normal(pts).dot(Vector(want)) < 0:
        pts.reverse()
    m.add([tuple(p) for p in pts], [tuple(range(len(pts)))], colour, jitter=jitter, check=False)


def box(m, x0, x1, y0, y1, z0, z1, colour, bottom=False, jitter=0.03, skip=()):
    faces = {
        'top': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)),
        'bottom': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)),
        '-x': ([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0)),
        '+x': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
        '-y': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
        '+y': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)),
    }
    for k, (pts, want) in faces.items():
        if k in skip or (k == 'bottom' and not bottom):
            continue
        rgb = C.shade(colour, 1.06) if k == 'top' else colour
        poly(m, pts, rgb, want, jitter)


def cyl(m, a, b, r, n, colour, cap_a=False, cap_b=True, phase=0.0, jitter=0.03):
    """n-sided cylinder from a to b, outward faces, caps optional."""
    a, b = Vector(a), Vector(b)
    ax = (b - a).normalized()
    side = ax.cross(Vector((0, 0, 1)))
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(ax).normalized()
    ring = lambda c: [c + (side * math.cos(phase + i / n * math.tau) + up * math.sin(phase + i / n * math.tau)) * r
                      for i in range(n)]
    ra, rb = ring(a), ring(b)
    mid = (a + b) / 2
    for i in range(n):
        j = (i + 1) % n
        q = [ra[i], ra[j], rb[j], rb[i]]
        poly(m, q, colour, sum(q, Vector()) / 4 - mid, jitter)
    if cap_a:
        poly(m, ra, C.shade(colour, 0.92), -ax, jitter)
    if cap_b:
        poly(m, rb, C.shade(colour, 0.92), ax, jitter)


def bar(m, a, b, r, colour, n=3):
    cyl(m, a, b, r, n, colour, cap_a=False, cap_b=False, phase=0.3, jitter=0.0)


def clip(poly2, a, b, c, keep_le=True):
    """Sutherland-Hodgman: the part of a convex 2D polygon with a*x + b*z <= c
    (or >= c)."""
    s = 1 if keep_le else -1
    inside = lambda p: s * (a * p[0] + b * p[1] - c) <= 1e-9
    out = []
    for i, p in enumerate(poly2):
        q = poly2[(i + 1) % len(poly2)]
        ip, iq = inside(p), inside(q)
        if ip:
            out.append(p)
        if ip != iq:
            dp = a * p[0] + b * p[1] - c
            dq = a * q[0] + b * q[1] - c
            t = dp / (dp - dq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out if len(out) >= 3 else []


def area(p2):
    return abs(sum(p2[i][0] * p2[(i + 1) % len(p2)][1] - p2[(i + 1) % len(p2)][0] * p2[i][1]
                   for i in range(len(p2)))) / 2


def painted_side(m, outline, y, sign, lines, paint):
    """A flat side panel at `y` (facing sign*Y): the outline (x, z) cut by every livery
    line into convex cells, each painted by `paint(x, z)` at its centre."""
    cells = [outline]
    for a, b, c in lines:
        nxt = []
        for cell in cells:
            for keep in (True, False):
                part = clip(cell, a, b, c, keep)
                if part and area(part) > 1e-4:
                    nxt.append(part)
        cells = nxt
    for cell in cells:
        cx = sum(p[0] for p in cell) / len(cell)
        cz = sum(p[1] for p in cell) / len(cell)
        poly(m, [(x, y, z) for x, z in cell], paint(cx, cz), (0, sign, 0), jitter=0.02)


def hull_body(m, points, lines, paint, end_paint):
    """Convex body from points; its flat sides (normal +-Y) get the livery, every
    other face is coloured by end_paint(centre, normal)."""
    v, f = C.hull(points)
    for face in f:
        pts = [Vector(v[i]) for i in face]
        n = C.face_normal(pts)
        if abs(n.y) > 0.97:
            y = sum(p.y for p in pts) / len(pts)
            painted_side(m, [(p.x, p.z) for p in pts], y, 1 if n.y > 0 else -1, lines, paint)
        else:
            c = sum(pts, Vector()) / len(pts)
            m.add([tuple(p) for p in pts], [tuple(range(len(pts)))], end_paint(c, n), jitter=0.03, check=False)


def bogie(m, x, r, frame_y=1.05, far=False):
    """Two axles: four wheels (eight-sided, outer face and tread) behind side frames.
    Far: six-sided outer wheel faces only, plain side frames."""
    for ax in (-1.05, 1.05):
        for s in (-1, 1):
            if far:
                ring = [(x + ax + r * math.cos(i / 6 * math.tau), s * 0.82, r + r * math.sin(i / 6 * math.tau))
                        for i in range(6)]
                poly(m, ring, DARK, (0, s, 0), 0.03)
            else:
                cyl(m, (x + ax, s * 0.66, r), (x + ax, s * 0.82, r), r, 8, DARK, cap_b=True, phase=math.pi / 8)
    for s in (-1, 1):
        box(m, x - 1.55, x + 1.55, s * frame_y - 0.07, s * frame_y + 0.07, r - 0.12, r + 0.38, DARK,
            skip=('-x', '+x') if far else ())
        if not far:
            box(m, x - 0.45, x + 0.45, s * frame_y - 0.1, s * frame_y + 0.1, r - 0.3, r - 0.12, GREY)
    if not far:
        box(m, x - 0.5, x + 0.5, -frame_y, frame_y, r + 0.2, r + 0.4, DARK, skip=('-y', '+y'))


def buffers(m, xend, sign, z=1.05):
    for s in (-1, 1):
        cyl(m, (xend, s * 0.87, z), (xend + sign * 0.42, s * 0.87, z), 0.17, 6, GREY, cap_b=True, phase=math.pi / 6)
    box(m, *sorted((xend, xend + sign * 0.12)), -0.25, 0.25, z - 0.25, z + 0.12, DARK)


# ---------------------------------------------------------------- locomotive

LOCO_L = 19.0
LOCO_PIVOT = LOCO_L / 2 - 4.2     # bogie pivots at +-LOCO_PIVOT along the body
LOCO_WHEEL_R = 0.62
COACH_L = 24.0
COACH_PIVOT = COACH_L / 2 - 3.6
COACH_WHEEL_R = 0.46


def locomotive(far=False):
    """Body only: the two bogies are their own model (train_bogie_loco), placed at
    +-LOCO_PIVOT and turned to the track on their own, as on a real locomotive."""
    m = C.Model('train_loco_far' if far else 'train_loco', 701)
    h = LOCO_L / 2
    pts = []
    for sx in (-1, 1):
        # Cab end: a low nose with its corners cut in plan, one windscreen plane leaning
        # back across the full width, the roof starting further in.
        for y in (-1.5, 1.5):
            pts += [(sx * (h - 0.35), y, 1.15), (sx * (h - 0.35), y, 2.3), (sx * (h - 1.25), y, 3.55)]
        for y in (-1.15, 1.15):
            pts += [(sx * h, y, 1.15), (sx * h, y, 2.1), (sx * (h - 1.5), y, 3.95)]
    for y in (-1.5, 1.5):
        pts += [(0, y, 1.15), (0, y, 3.55)]
    for y in (-1.15, 1.15):
        pts += [(0, y, 3.95)]

    k = 0.55   # slope of the white kicks

    def paint(x, z):
        ax = abs(x)
        if z < 1.45:
            return DARK
        u = ax - k * (z - 1.95)
        if 1.95 < z < 2.4 and ax < h - 0.6:
            return WHITE
        if z >= 1.95 and z < 3.4 and 5.7 < u < 6.4:
            return WHITE
        if 2.4 < z < 2.95 and 4.9 < u < 5.7:
            return DARK
        return RED

    lines = [(0, 1, z) for z in (1.45, 1.95, 2.4, 2.95, 3.4)]
    for c in (4.9, 5.7, 6.4):
        for sx in (-1, 1):
            lines.append((sx, -k, c - k * 1.95))
    lines += [(1, 0, h - 0.6), (-1, 0, h - 0.6)]
    if far:
        # Far: the skirt and the long white band only.
        lines = [(0, 1, z) for z in (1.45, 1.95, 2.4)] + [(1, 0, h - 0.6), (-1, 0, h - 0.6)]
        paint_near = paint

        def paint(x, z):
            c = paint_near(x, z)
            return c if c != WHITE or 1.95 < z < 2.4 else RED

    def end_paint(c, n):
        if n.z < -0.5:
            return DARK
        if 2.25 < c.z < 3.5 and abs(n.x) > 0.3 and n.z > 0.3:
            return GLASS
        if n.z > 0.5:
            return ROOF
        if c.z < 1.45:
            return DARK
        return RED

    hull_body(m, pts, lines, paint, end_paint)
    # Frame, bogies, buffers and the boxes between the bogies.
    box(m, -h + 0.2, h - 0.2, -1.45, 1.45, 0.95, 1.15, DARK)
    box(m, -2.6, 2.6, -1.2, 1.2, 0.55, 0.95, GREY)
    for sx in (-1, 1):
        # Windscreen split in two panes by a red pillar, with a red sill under it.
        nx, nz = 1.25 / 1.54, 0.9 / 1.54
        lo, hi = (sx * (h - 0.35), 2.3), (sx * (h - 1.25), 3.55)
        off = lambda p, t: (p[0] + sx * nx * t, p[1] + nz * t)
        for y0, y1, z_from, z_to in ((-0.09, 0.09, 0.0, 1.0), (-1.5, 1.5, 0.0, 0.12)):
            a0 = (lo[0] + (hi[0] - lo[0]) * z_from, lo[1] + (hi[1] - lo[1]) * z_from)
            a1 = (lo[0] + (hi[0] - lo[0]) * z_to, lo[1] + (hi[1] - lo[1]) * z_to)
            p0, p1 = off(a0, 0.012), off(a1, 0.012)
            poly(m, [(p0[0], y0, p0[1]), (p0[0], y1, p0[1]), (p1[0], y1, p1[1]), (p1[0], y0, p1[1])],
                 RED, (sx * nx, 0, nz), 0)
        if not far:
            buffers(m, sx * h, sx)
        # Lamps in the nose and a white band across it.
        for y in (-0.75, 0.75):
            poly(m, [(sx * (h + 0.005), y - 0.17, 1.62), (sx * (h + 0.005), y + 0.17, 1.62),
                     (sx * (h + 0.005), y + 0.17, 1.82), (sx * (h + 0.005), y - 0.17, 1.82)], LAMP, (sx, 0, 0), 0)
    for s in (-1, 1):
        y = s * 1.515
        for sx in (-1, 1):
            if far:
                x0 = sx * (h - 1.55)
                poly(m, [(x0, y, 2.6), (x0 + sx * 0.5, y, 2.6), (x0 + sx * 0.5, y, 3.25), (x0, y, 3.25)], GLASS,
                     (0, s, 0), 0)
                continue
            # Cab side window, door with its window, handrails each side of the door.
            x0 = sx * (h - 1.55)
            poly(m, [(x0, y, 2.6), (x0 + sx * 0.5, y, 2.6), (x0 + sx * 0.5, y, 3.25), (x0, y, 3.25)], GLASS, (0, s, 0), 0)
            d0, d1 = sx * (h - 2.55), sx * (h - 1.85)
            poly(m, [(d0, y, 1.5), (d1, y, 1.5), (d1, y, 3.3), (d0, y, 3.3)], RED_DOOR, (0, s, 0), 0.02)
            poly(m, [(d0 + sx * 0.15, y + s * 0.005, 2.65), (d1 - sx * 0.15, y + s * 0.005, 2.65),
                     (d1 - sx * 0.15, y + s * 0.005, 3.1), (d0 + sx * 0.15, y + s * 0.005, 3.1)], GLASS, (0, s, 0), 0)
            for xr in (d0 - sx * 0.12, d1 + sx * 0.12):
                bar(m, (xr, s * 1.58, 1.7), (xr, s * 1.58, 3.0), 0.035, STEEL)
        # Machine-room grilles mid side.
        for x in (() if far else (-2.2, 2.2)):
            poly(m, [(x - 0.6, y, 2.55), (x + 0.6, y, 2.55), (x + 0.6, y, 3.0), (x - 0.6, y, 3.0)], DARK, (0, s, 0), 0)
    # Roof: two grille boxes and the pantographs, one up and one folded.
    for x in (-2.3, 2.3):
        box(m, x - 1.6, x + 1.6, -0.9, 0.9, 3.95, 4.18, DARK)
    if far:
        return m
    for x0, up in ((-h + 3.0, False), (h - 3.0, True)):
        box(m, x0 - 0.5, x0 + 0.5, -0.5, 0.5, 3.95, 4.15, GREY)
        if up:
            knee, head = (x0 - 1.1, 0, 4.85), (x0 - 0.1, 0, 5.75)
        else:
            knee, head = (x0 - 1.4, 0, 4.4), (x0 - 0.1, 0, 4.55)
        bar(m, (x0, 0, 4.15), knee, 0.05, DARK)
        bar(m, knee, head, 0.04, DARK)
        bar(m, (head[0], -0.95, head[2]), (head[0], 0.95, head[2]), 0.05, DARK)
    bar(m, (-h + 3.0, 0.6, 4.2), (h - 3.0, 0.6, 4.2), 0.03, RED)
    return m


# ---------------------------------------------------------------- coach

def coach(far=False):
    """Body only: bogies are train_bogie_coach, at +-COACH_PIVOT."""
    m = C.Model('train_coach_far' if far else 'train_coach', 702)
    h = COACH_L / 2
    prof = [(1.45, 1.2), (1.45, 3.45), (1.3, 3.78), (0.9, 3.98), (0.0, 4.05)]
    pts = []
    for sx in (-1, 1):
        for y, z in prof:
            for sy in ((-1, 1) if y else (1,)):
                pts.append((sx * h, sy * y, z))
    sl = 0.95  # slope of the white band's edges

    def paint(x, z):
        if z < 1.42:
            return DARK
        u = x - sl * (z - 1.42)
        return WHITE if -4.8 < u < 3.4 else RED

    lines = [(0, 1, 1.42), (1, -sl, -4.8 - sl * 1.42), (1, -sl, 3.4 - sl * 1.42)]

    def end_paint(c, n):
        if n.z > 0.3:
            return ROOF
        if n.z < -0.5:
            return DARK
        return DARK if c.z < 1.42 else RED

    hull_body(m, pts, lines, paint, end_paint)
    box(m, -h + 0.3, h - 0.3, -1.4, 1.4, 0.95, 1.2, DARK)
    for x in ((0.4,) if far else (-3.0, 0.4, 3.4)):
        box(m, x - 1.1, x + 1.1, -1.1, 1.1, 0.55, 0.95, GREY)
    for sx in (-1, 1):
        if far:
            xe = sx * (h + 0.005)
            poly(m, [(xe, -0.5, 1.3), (xe, 0.5, 1.3), (xe, 0.5, 3.3), (xe, -0.5, 3.3)], DARK, (sx, 0, 0), 0)
            continue
        buffers(m, sx * h, sx)
        # End: gangway door and the bellows frame round it.
        xe = sx * (h + 0.005)
        poly(m, [(xe, -0.5, 1.3), (xe, 0.5, 1.3), (xe, 0.5, 3.3), (xe, -0.5, 3.3)], DARK, (sx, 0, 0), 0)
        box(m, *sorted((sx * h, sx * (h + 0.18))), -0.75, 0.75, 3.3, 3.45, DARK)
        for y in (-0.7, 0.7):
            box(m, *sorted((sx * h, sx * (h + 0.18))), y - 0.06, y + 0.06, 1.25, 3.45, DARK)
    for s in (-1, 1):
        y = s * 1.465
        if far:
            # One window band and the two doors.
            poly(m, [(-8.25, y, 2.25), (8.25, y, 2.25), (8.25, y, 3.2), (-8.25, y, 3.2)], GLASS, (0, s, 0), 0)
            for sx in (-1, 1):
                d0, d1 = sx * (h - 1.75), sx * (h - 0.85)
                poly(m, [(d0, y, 1.35), (d1, y, 1.35), (d1, y, 3.35), (d0, y, 3.35)], RED_DOOR, (0, s, 0), 0.02)
            continue
        # Six big windows and two small ones by the doors, a door near each end.
        for i in range(6):
            x = -7.2 + i * 2.88
            poly(m, [(x - 1.05, y, 2.25), (x + 1.05, y, 2.25), (x + 1.05, y, 3.2), (x - 1.05, y, 3.2)], GLASS, (0, s, 0), 0)
            # A pale pane edge on top makes the window read as glass.
            poly(m, [(x - 1.05, y + s * 0.005, 3.05), (x + 1.05, y + s * 0.005, 3.05), (x + 1.05, y + s * 0.005, 3.2),
                     (x - 1.05, y + s * 0.005, 3.2)], GLASS_LIGHT, (0, s, 0), 0)
        for sx in (-1, 1):
            x = sx * (h - 3.1)
            poly(m, [(x - 0.35, y, 2.3), (x + 0.35, y, 2.3), (x + 0.35, y, 3.2), (x - 0.35, y, 3.2)], GLASS_LIGHT, (0, s, 0), 0)
            d0, d1 = sx * (h - 1.75), sx * (h - 0.85)
            poly(m, [(d0, y + s * 0.005, 1.35), (d1, y + s * 0.005, 1.35), (d1, y + s * 0.005, 3.35),
                     (d0, y + s * 0.005, 3.35)], RED_DOOR, (0, s, 0), 0.02)
            poly(m, [(d0 + sx * 0.18, y + s * 0.01, 2.5), (d1 - sx * 0.18, y + s * 0.01, 2.5),
                     (d1 - sx * 0.18, y + s * 0.01, 3.15), (d0 + sx * 0.18, y + s * 0.01, 3.15)], GLASS, (0, s, 0), 0)
            for xr in (d0 - sx * 0.1, d1 + sx * 0.1):
                bar(m, (xr, s * 1.52, 1.6), (xr, s * 1.52, 2.9), 0.03, STEEL)
    # Roof vents.
    for x in (-8.0, 0.0, 8.0):
        box(m, x - 0.9, x + 0.9, -0.55, 0.55, 3.98, 4.2, GREY)
    return m


def bogie_model(kind, far=False):
    """A bogie on its own: origin at its pivot on the rail tops, axles along X."""
    r, fy = (LOCO_WHEEL_R, 1.05) if kind == 'loco' else (COACH_WHEEL_R, 1.0)
    m = C.Model(f'train_bogie_{kind}' + ('_far' if far else ''), 710 + (kind == 'loco'))
    bogie(m, 0.0, r, frame_y=fy, far=far)
    return m


# ---------------------------------------------------------------- track

TRACK_SEG = 2.0   # rails and bed are cut every 2 m, so a piece can be bent along a curve


def track(far=False):
    """12 m of ballasted track that tiles along X: an embankment with a gravel top,
    eighteen wooden sleepers and two rails, open at the ends so pieces join. Rails and
    bed are cut every TRACK_SEG so the game can bend a piece along a curve (each vertex
    moved to its arc length along the line and its offset across it). Far: the bed as
    three strips, each rail as its top and outer side, no sleepers."""
    m = C.Model('rail_track_far' if far else 'rail_track', 703)
    h = TRACK_LEN / 2
    n = int(TRACK_LEN / TRACK_SEG)
    xs = [-h + TRACK_LEN * i / n for i in range(n + 1)]
    # Embankment: earth slopes, gravel top in three strips (two shoulders, the bed).
    if far:
        ys, zs = (-2.4, -1.6, 1.6, 2.4), (-0.05, 0.32, 0.32, -0.05)
    else:
        ys, zs = (-2.4, -1.7, -0.6, 0.6, 1.7, 2.4), (-0.05, 0.3, 0.33, 0.33, 0.3, -0.05)
    for i in range(n):
        x0, x1 = xs[i], xs[i + 1]
        for j in range(len(ys) - 1):
            col = EARTH if j in (0, len(ys) - 2) else BALLAST
            poly(m, [(x0, ys[j], zs[j]), (x1, ys[j], zs[j]), (x1, ys[j + 1], zs[j + 1]), (x0, ys[j + 1], zs[j + 1])],
                 col, (0, -1 if j == 0 else (1 if j == len(ys) - 2 else 0), 1), jitter=0.14 if col == BALLAST else 0.06)
    if not far:
        # Sleepers, half buried in the gravel.
        count = 18
        for i in range(count):
            x = -h + (i + 0.5) * TRACK_LEN / count
            box(m, x - 0.13, x + 0.13, -1.3, 1.3, 0.27, 0.42, SLEEPER, jitter=0.08)
    # Rails: a flat-bottom profile (foot, web and head in one taper) extruded along X.
    g = GAUGE / 2 + 0.036
    prof = [(-0.07, 0.42), (0.07, 0.42), (0.036, 0.555), (0.036, RAIL_TOP), (-0.036, RAIL_TOP), (-0.036, 0.555)]
    for s in (-1, 1):
        for k in range(len(prof)):
            (y0, z0), (y1, z1) = prof[k], prof[(k + 1) % len(prof)]
            if z0 == z1 == 0.42:
                continue  # underside, on the sleepers
            out = (0, z1 - z0, -(y1 - y0))
            if far and not (z0 == z1 == RAIL_TOP or out[1] * s > 0):
                continue  # far: top and the outer side only
            col = RAIL_HEAD if z0 == z1 == RAIL_TOP else STEEL
            for i in range(n):
                a, b = xs[i], xs[i + 1]
                poly(m, [(a, s * g + y0, z0), (b, s * g + y0, z0), (b, s * g + y1, z1), (a, s * g + y1, z1)], col, out, 0)
    return m


# ---------------------------------------------------------------- preview only

def ground(m, sx, sy, step=6.0, ox=0.0, oy=0.0):
    rng = m.rng
    nx, ny = max(1, int(sx / step)), max(1, int(sy / step))
    verts = [(ox - sx / 2 + sx * i / nx, oy - sy / 2 + sy * j / ny, -0.06 + rng.uniform(-0.05, 0.05))
             for j in range(ny + 1) for i in range(nx + 1)]
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    m.add(verts, faces, GRASS, jitter=0.06, check=False)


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


def place(dst, src, pos, yaw=0.0, pitch=0.0, roll=0.0):
    """Copy src into dst turned (roll about X, then pitch about Y nose-up, then yaw about Z)
    and moved to pos. Positive roll leans the top toward +Y."""
    cr, sr = math.cos(roll), math.sin(roll)
    cp, sp = math.cos(pitch), math.sin(pitch)
    cy, sy = math.cos(yaw), math.sin(yaw)
    base = len(dst.verts)
    for v in src.verts:
        x, y, z = v.x, v.y * cr - v.z * sr, v.y * sr + v.z * cr
        x, z = x * cp - z * sp, x * sp + z * cp
        x, y = x * cy - y * sy, x * sy + y * cy
        dst.verts.append(Vector((x + pos[0], y + pos[1], z + pos[2])))
    for f, rgb in src.faces:
        dst.faces.append((tuple(base + i for i in f), rgb))


def vehicle(dst, body, bog, pivot, x):
    """A vehicle on straight track with its middle at x: body plus its two bogies."""
    place(dst, body, (x, 0, RAIL_TOP))
    for sx in (-1, 1):
        place(dst, bog, (x + sx * pivot, 0, RAIL_TOP))


def line_of_track(m, t, x0, x1):
    x = x0
    while x < x1:
        stamp(m, t, (x + TRACK_LEN / 2, 0, 0))
        x += TRACK_LEN


class Arc:
    """Preview of the game's rules (src/world/trainMotion.ts) on a plain arc: a straight
    along +X, then a curve of radius R turning toward +Y, with the cant ramping in over
    `ramp` metres from s = 0."""

    def __init__(self, R, cant, ramp=60.0):
        self.R, self.cant, self.ramp = R, cant, ramp

    def at(self, s):
        if s <= 0:
            return Vector((s, 0, 0)), 0.0, 0.0
        a = s / self.R
        roll = -self.cant * min(1.0, s / self.ramp)
        return Vector((self.R * math.sin(a), self.R - self.R * math.cos(a), 0)), a, roll

    def bend(self, dst, src, s0):
        base = len(dst.verts)
        for v in src.verts:
            p, h, r = self.at(s0 + v.x)
            y, z = v.y, v.z
            if z > 0.25:   # sleepers, rails and the gravel top lean with the cant
                dz = z - 0.33
                y, z = v.y * math.cos(r) - dz * math.sin(r), 0.33 + v.y * math.sin(r) + dz * math.cos(r)
            dst.verts.append(Vector((p.x - math.sin(h) * y, p.y + math.cos(h) * y, z)))
        for f, rgb in src.faces:
            dst.faces.append((tuple(base + i for i in f), rgb))

    def vehicle(self, dst, body, bog, pivot, s):
        ends = []
        for ds in (-pivot, pivot):
            p, h, r = self.at(s + ds)
            place(dst, bog, (p.x, p.y, RAIL_TOP), h, 0, -r)
            ends.append((p, r))
        (a, ra), (b, rb) = ends
        mid = (a + b) / 2
        place(dst, body, (mid.x, mid.y, RAIL_TOP), math.atan2(b.y - a.y, b.x - a.x), 0, -(ra + rb) / 2)


def preview(out, loco, car, t, bl, bc):
    os.makedirs(out, exist_ok=True)
    LP, CP = LOCO_PIVOT, COACH_PIVOT
    base = C.Model('base', 1)
    line_of_track(base, t, -36, 36)
    ground(base, 90, 30)
    one = C.Model('one', 2)
    vehicle(one, loco, bl, LP, 0)
    stamp(one, base, (0, 0, 0))
    render([one], os.path.join(out, 'rail_loco.png'), (-20, -17, 7), (-1, 0, 2.2), lens=32, width=1600, height=900)
    two = C.Model('two', 3)
    vehicle(two, car, bc, CP, 0)
    stamp(two, base, (0, 0, 0))
    render([two], os.path.join(out, 'rail_coach.png'), (-24, -19, 8), (-1, 0, 2.2), lens=32, width=1600, height=900)
    side = C.Model('side', 4)
    vehicle(side, loco, bl, LP, -13.5)
    vehicle(side, car, bc, CP, 9.0)
    stamp(side, base, (0, 0, 0))
    render([side], os.path.join(out, 'rail_side.png'), (-2, -60, 3.0), (-2, 0, 2.4), lens=38, width=1800, height=700)

    piece = C.Model('piece', 5)
    stamp(piece, t, (0, 0, 0))
    pad = C.Model('pad', 6)
    ground(pad, 20, 12, step=2)
    render([piece, pad], os.path.join(out, 'rail_track.png'), (-8, -7, 4.2), (0, 0, 0.3), lens=32, width=1600, height=900)

    # A train going into a 190 m curve (the tightest a line should have), cant 0.1 rad.
    arc = Arc(190.0, math.asin(0.15 / 1.5))
    curve = C.Model('curve', 8)
    s0 = -60.0
    while s0 < 200:
        arc.bend(curve, t, s0 + TRACK_LEN / 2)
        s0 += TRACK_LEN
    ground(curve, 320, 320, step=10, ox=60, oy=90)
    head = 150.0
    for body, bog, L, pv in ((loco, bl, LOCO_L + 0.84, LP), (car, bc, COACH_L + 0.84, CP), (car, bc, COACH_L + 0.84, CP),
                             (car, bc, COACH_L + 0.84, CP)):
        arc.vehicle(curve, body, bog, pv, head - L / 2)
        head -= L + 0.1
    # Cameras round the coupling between the locomotive and the first coach.
    cp, ch, _ = arc.at(head + COACH_L * 3 + 0.84 * 3 + 0.3)
    out_dir = Vector((math.sin(ch), -math.cos(ch), 0))
    fwd = Vector((math.cos(ch), math.sin(ch), 0))
    look = cp + Vector((0, 0, 2.0))
    render([curve], os.path.join(out, 'rail_curve.png'), cp + out_dir * 42 - fwd * 10 + Vector((0, 0, 2.5)),
           look - fwd * 8, lens=30, width=1600, height=820)
    render([curve], os.path.join(out, 'rail_curve_top.png'), cp + out_dir * 6 + Vector((0, 0, 34)), cp,
           lens=32, width=1600, height=900)
    render([curve], os.path.join(out, 'rail_curve_in.png'), cp - out_dir * 22 + fwd * 4 + Vector((0, 0, 1.8)),
           look, lens=30, width=1600, height=820)

    scene = C.Model('scene', 7)
    line_of_track(scene, t, -180, 180)
    ground(scene, 400, 260, step=10, oy=60)
    x = 20.0
    for mm, bog, L, pv in ((loco, bl, LOCO_L, LP), (car, bc, COACH_L, CP), (car, bc, COACH_L, CP)):
        vehicle(scene, mm, bog, pv, x - L / 2)
        x -= L + 1.0
    render([scene], os.path.join(out, 'rail_train.png'), (30, -45, 1.7), (-10, 0, 2.5), lens=28, width=1600, height=820)


def main():
    a = C.args()
    out = a[a.index('--preview') + 1] if '--preview' in a else None
    near = [locomotive(), coach(), bogie_model('loco'), bogie_model('coach'), track()]
    far = [locomotive(True), coach(True), bogie_model('loco', True), bogie_model('coach', True), track(True)]
    for m in near + far:
        lo, hi = m.bounds()
        print(f'{m.name:22s} {m.tris():5d} tris  l {hi[0] - lo[0]:.1f} w {hi[1] - lo[1]:.1f} h {hi[2] - lo[2]:.1f} '
              f'zmin {lo[2]:+.2f}')
    if out:
        loco, car, bl, bc, t = near
        preview(out, loco, car, t, bl, bc)
    else:
        C.export_models(near + far)


if __name__ == '__main__':
    main()
