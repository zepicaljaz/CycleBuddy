"""Low-poly vineyard: a trained grapevine on a two-wire trellis.

One model is one bay of a row: a post at -X, the two wires running to the next post
(+X, the next bay's post or a `vine_post` at the row's end), and one vine whose two
cordon arms run along the lower wire with a hedge of leaves above and grape bunches
hanging under it. Bays tile along X every BAY metres. Row direction is Blender X =
three.js X.

    blender -b --factory-startup --python scripts/blender/vineyard.py -- [--preview DIR] [name ...]

Preview sheets: `vine_views.png` (three-quarter and side view of one bay, like the
reference), `vine_row.png` (a few rows on a slope), `vine_far.png` (the far models).
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

import bpy  # noqa: E402

BAY = 2.4           # post to post, metres
POST_H = 1.95       # post top above ground
WIRE_LO = 0.85      # cordon wire
WIRE_HI = 1.55      # canopy wire

POST = C.hex_rgb(0x6b4c32)
POST_TOP = C.hex_rgb(0x7d5b3d)
WIRE = C.hex_rgb(0x8c8c88)
BARK = C.hex_rgb(0x5a4130)
BARK_DARK = C.hex_rgb(0x4a3427)
LEAVES = [C.hex_rgb(h) for h in (0x79a83a, 0x6c9c34, 0x86b444, 0x5f8f2e)]
GRAPES = [C.hex_rgb(h) for h in (0x4b2a63, 0x55306f, 0x40245a)]


def leaf_light(up=0.12, down=0.22):
    """Lighter faces on top, darker underneath, as the trees do."""
    def fn(pts, rgb):
        n = C.face_normal(pts)
        return C.shade(rgb, 1 + up * max(0.0, n.z) - down * max(0.0, -n.z))
    return fn


def tube(m, a, b, n, r0, r1, colour, jitter=0.05, cap=False, phase=0.0, overlap=0.0):
    """A tapered n-sided stick from point a to point b. `overlap` runs it that far past
    both ends, so bent pieces of one branch leave no gap at the joints."""
    ax, ay, az = a
    bx, by, bz = b
    dx, dy, dz = bx - ax, by - ay, bz - az
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    v, f = C.frustum(n, r0, r1, -overlap, length + overlap, cap_top=cap, phase=phase)
    # Point +Z along (dx, dy, dz): tilt about Y by the polar angle, then spin about Z.
    tilt = math.acos(max(-1.0, min(1.0, dz / length)))
    spin = math.atan2(dy, dx)
    m.add(C.xform(v, tilt=(0, tilt), rot_z=spin, offset=a), f, colour, jitter=jitter)


def post(m, x, lean=0.0):
    v, f = C.frustum(4, 0.065, 0.06, -0.1, POST_H, phase=math.pi / 4, cap_top=True)
    v = C.xform(v, tilt=(lean, 0), offset=(x, 0, 0))
    m.add(v, f, POST, jitter=0.06,
          colour_fn=lambda pts, rgb: POST_TOP if C.face_normal(pts).z > 0.9 else rgb)


def wires(m, x0, x1):
    for z in (WIRE_LO, WIRE_HI):
        tube(m, (x0, 0, z), (x1, 0, z), 3, 0.011, 0.011, WIRE, jitter=0.0)


def vine(m, far=False):
    rng = m.rng
    # Gnarled trunk: three bent pieces from the ground to the cordon wire.
    lean = (rng.uniform(-0.08, 0.08), rng.uniform(-0.05, 0.05))
    pts = [(0.0, 0.0, -0.05), (lean[0], lean[1], 0.32), (-lean[0] * 0.6, lean[1] * 0.4, 0.6), (0.0, 0.0, WIRE_LO - 0.04)]
    radii = [0.075, 0.06, 0.055, 0.05]
    sides = 4
    for i in range(len(pts) - 1):
        tube(m, pts[i], pts[i + 1], sides, radii[i], radii[i + 1], BARK, phase=i * 0.7, overlap=0.03)
    if not far:
        # Root flare.
        v, f = C.frustum(5, 0.13, 0.07, -0.02, 0.1, cap_top=False)
        m.add(v, f, BARK_DARK, jitter=0.05)

    # Two cordon arms along the low wire, dipping a little between spurs.
    reach = BAY / 2 - 0.25
    for side in (-1, 1):
        x_prev, z_prev = 0.0, WIRE_LO - 0.04
        segs = 1 if far else 2
        for k in range(1, segs + 1):
            x = side * reach * k / segs
            z = WIRE_LO - 0.01 + rng.uniform(-0.03, 0.02)
            r0 = 0.045 * (1 - 0.25 * (k - 1))
            tube(m, (x_prev, 0, z_prev), (x, 0, z), 4, r0, r0 * 0.8, BARK, phase=0.3 * k, overlap=0.03)
            x_prev, z_prev = x, z

    canopy(m, far)

    # Grape bunches under the cordon, on both faces of the row.
    if far:
        for x in (-0.6, 0.6):
            v, f = C.lathe([(0, -0.26), (0.09, -0.08), (0, 0.0)], 3, rng)
            m.add(C.xform(v, offset=(x, 0, WIRE_LO - 0.02)), f, GRAPES[0])
    else:
        spots = [-0.85, -0.4, 0.35, 0.8]
        for i, x in enumerate(spots):
            x += rng.uniform(-0.08, 0.08)
            y = (0.16 if i % 2 else -0.16) + rng.uniform(-0.03, 0.03)
            s = rng.uniform(0.85, 1.15)
            prof = [(0, -0.3 * s), (0.095 * s, -0.13 * s), (0.075 * s, -0.01 * s), (0, 0.02)]
            v, f = C.lathe(prof, 4, rng, wobble=0.15, phase=rng.uniform(0, 1))
            m.add(C.xform(v, tilt=(rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15)),
                          offset=(x, y, WIRE_LO - 0.03)),
                  f, GRAPES[i % len(GRAPES)], jitter=0.1)


def canopy(m, far=False):
    """The leaves: clumps that touch, a lower row of four between the wires and three on
    top sitting on the top wire, so the vine reads as one leafy mass (no clump floats on
    a bare shoot). The end clumps reach the posts, so a row reads as continuous."""
    rng = m.rng
    light = leaf_light()
    if far:
        clumps = [((-0.5, 1.25), 0.62, (1.2, 0.55, 0.85)), ((0.5, 1.3), 0.62, (1.2, 0.55, 0.85))]
    else:
        clumps = [((-0.82, 1.14), 0.37, (1.05, 0.8, 0.9)), ((-0.28, 1.12), 0.39, (1.05, 0.8, 0.9)),
                  ((0.28, 1.16), 0.38, (1.05, 0.8, 0.9)), ((0.83, 1.13), 0.37, (1.05, 0.8, 0.9)),
                  ((-0.56, 1.6), 0.32, (1, 0.85, 0.9)), ((0.02, 1.64), 0.33, (1, 0.85, 0.9)),
                  ((0.58, 1.6), 0.31, (1, 0.85, 0.9))]
    for i, ((x, z), r, scale) in enumerate(clumps):
        x += rng.uniform(-0.05, 0.05)
        z += rng.uniform(-0.04, 0.04)
        y = rng.uniform(-0.05, 0.05)
        v, f = C.blob(rng, r * rng.uniform(0.94, 1.06), scale=scale, wobble=0.18, flat_bottom=0.5)
        # Far clumps are stretched along the row: keep them pointing along it.
        spin = rng.uniform(-0.1, 0.1) if far else rng.uniform(0, math.tau)
        m.add(C.xform(v, rot_z=spin, offset=(x, y, z)), f,
              LEAVES[i % len(LEAVES)], jitter=0.06, colour_fn=light)


def vine_bay(name, seed, far=False):
    m = C.Model(name + ('_far' if far else ''), seed)
    post(m, -BAY / 2, lean=m.rng.uniform(-0.02, 0.02))
    if not far:
        wires(m, -BAY / 2, BAY / 2)
    vine(m, far)
    return m


def vine_post(far=False):
    """Row-end post (the last bay's +X end). 10 triangles: no far version, far rows use
    this one."""
    if far:
        return None
    m = C.Model('vine_post', 301)
    post(m, 0)
    return m


BUILDERS = {
    'vine_a': lambda far=False: vine_bay('vine_a', 311, far),
    'vine_b': lambda far=False: vine_bay('vine_b', 312, far),
    'vine_post': vine_post,
}


# ---------------------------------------------------------------- preview

def _ground(width, depth, slope=0.0, x0=0.0, y0=0.0):
    """Low-poly grass slab for the preview only (the game has its own terrain)."""
    m = C.Model('ground', 5)
    nx, ny = max(2, int(width / 0.8)), max(2, int(depth / 0.8))
    verts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = x0 - width / 2 + width * i / nx
            y = y0 - depth / 2 + depth * j / ny
            verts.append((x, y, -0.02 + m.rng.uniform(-0.03, 0.03) + slope * y))
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2))
            faces.append((a, a + nx + 2, a + nx + 1))
    m.add(verts, faces, C.hex_rgb(0x7f9e4a), jitter=0.07, check=False)
    return m


def _scene(placed, ground):
    C.reset_scene()
    for model, loc in placed:
        obj = C.to_object(model)
        obj.location = loc
    g = C.to_object(ground)
    return g


def _render(path, cam_loc, target, lens=50, width=1400, height=820):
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
    sh.show_cavity = False
    scene.display.light_direction = (0.45, -0.35, 0.82)
    scene.world = bpy.data.worlds.new('w')
    scene.world.color = (0.32, 0.32, 0.32)
    sh.background_type = 'WORLD'
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = lens
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_loc
    d = [t - c for t, c in zip(target, cam_loc)]
    from mathutils import Vector
    cam.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)


def preview(out, near, far):
    os.makedirs(out, exist_ok=True)
    va = near['vine_a']
    end = near['vine_post']
    # One bay with both posts, as in the reference: three-quarter and side.
    bay = [(va, (0, 0, 0)), (end, (BAY / 2, 0, 0))]
    _scene(bay, _ground(3.4, 1.6))
    _render(os.path.join(out, 'vine_3q.png'), (3.3, -4.4, 2.3), (0, 0, 0.95), lens=50, width=1000, height=820)
    _scene(bay, _ground(3.4, 1.6))
    _render(os.path.join(out, 'vine_side.png'), (0, -5.6, 1.1), (0, 0, 1.0), lens=50, width=1000, height=820)

    # A small vineyard: five rows of six bays on a gentle slope, rows 2.5 m apart.
    rows = []
    for r in range(5):
        y = (r - 2) * 2.5
        for b in range(6):
            x = (b - 3) * BAY + BAY / 2
            model = near['vine_a'] if (b + r) % 2 == 0 else near['vine_b']
            rows.append((model, (x, y, 0.12 * y)))
        rows.append((end, (3 * BAY, y, 0.12 * y)))
    _scene(rows, _ground(17, 14, slope=0.12))
    _render(os.path.join(out, 'vine_row.png'), (12, -14, 7), (0, 0, 0.6), lens=40, width=1400, height=820)

    # Far models in the same rows.
    rows = []
    for r in range(5):
        y = (r - 2) * 2.5
        for b in range(6):
            x = (b - 3) * BAY + BAY / 2
            rows.append((far['vine_a'] if (b + r) % 2 == 0 else far['vine_b'], (x, y, 0.12 * y)))
        rows.append((far['vine_post'], (3 * BAY, y, 0.12 * y)))  # the near post
    _scene(rows, _ground(17, 14, slope=0.12))
    _render(os.path.join(out, 'vine_far.png'), (12, -14, 7), (0, 0, 0.6), lens=40, width=1400, height=820)


def main():
    a = C.args()
    out = None
    if '--preview' in a:
        i = a.index('--preview')
        out = a[i + 1]
        del a[i:i + 2]
    names = a or list(BUILDERS)
    near = {n: BUILDERS[n](False) for n in names}
    far = {n: BUILDERS[n](True) or near[n] for n in names}
    if out:
        # Preview only: look before anything is written to src/assets/models.
        for m in list(near.values()) + [m for n, m in far.items() if m is not near[n]]:
            print(f'{m.name:14s} {m.tris():4d} tris')
        preview(out, near, far)
    else:
        C.export_models(list(near.values()) + [m for n, m in far.items() if m is not near[n]])


if __name__ == '__main__':
    main()
