# vl-blockout-01 — сцена «Высокий луг» по 90 §90.6 (bpy 5.2, без сети)
import bpy, bmesh, math, random, time
from mathutils import Vector, Matrix

T0 = time.time()
random.seed(7)
scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes):
    bpy.data.meshes.remove(m)

U = Vector((0.866025, 0.5, 0.0))     # вдоль бровки, азимут 60
N = Vector((0.5, -0.866025, 0.0))    # к долине, азимут 150

def P(u, t, z=0.0):
    return U * u + N * t + Vector((0, 0, z))

def offU(u):
    return max(-2.5, min(2.5, u / 156.0))

def ground(t, u=0.0):
    if t < 12: b = 38.0
    elif t < 30: b = 38.0 - 2.0 * (t - 12) / 18.0
    elif t <= 100: b = 36.0 - 35.0 * (t - 30) / 70.0
    elif t < 258: b = -2.0
    elif t < 262: b = -2.0 + 3.5 * (t - 258) / 4.0
    else: b = 1.5
    if t < 30: w = 1.0
    elif t < 100: w = 1.0 - (t - 30) / 70.0
    else: w = 0.0
    return b + offU(u) * w

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)

MATS = {}
def mat(name, hexc, rough=0.8, metal=0.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = srgb(hexc)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.diffuse_color = srgb(hexc)
    MATS[name] = m
    return m

mat('M_limestone', '#D9D0C1', 0.85)
mat('M_oak', '#8B6B4A', 0.7)
mat('M_glass', '#46525C', 0.12, 0.0)
mat('M_bronze', '#5A4636', 0.4, 0.6)
mat('M_grass', '#6F8A4A', 0.95)
mat('M_roofgreen', '#5E7A40', 0.95)
mat('M_water', '#5A7180', 0.06)
mat('M_crown', '#3E5A35', 0.9)
mat('M_trunk', '#5B4A3A', 0.9)
mat('M_forest', '#3B5236', 0.95)
mat('M_farland', '#62785A', 0.95)
mat('M_ridge', '#7F9296', 0.95)
mat('M_hedge', '#4A6634', 0.9)

COL = {}
def coll(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    COL[name] = c
    return c
for c in ('ENV', 'HOUSES', 'ROOFHOUSES', 'TOWNHOUSES', 'LANDSCAPE', 'CAMERAS', 'LIGHTS'):
    coll(c)

def obj_from_bm(name, bm, matname, collname):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[matname])
    o = bpy.data.objects.new(name, me)
    COL[collname].objects.link(o)
    return o

def box(bm, M, cx, cy, cz, sx, sy, sz):
    """box in local frame M: center (cx,cy,cz), size (sx,sy,sz); cz — низ"""
    r = bmesh.ops.create_cube(bm, size=1.0)
    vs = r['verts']
    S = Matrix.Diagonal((sx, sy, sz, 1.0))
    Tm = Matrix.Translation((cx, cy, cz + sz / 2.0))
    bmesh.ops.transform(bm, matrix=M @ Tm @ S, verts=vs)

# ---------- рельеф ----------
us = list(range(-3000, -400, 200)) + list(range(-400, 401, 10)) + list(range(600, 3001, 200))
ts = [-3000, -1500, -800, -500, -300, -200, -150, -120, -100, -90, -80, -70, -60, -50, -40, -30, -20, -10,
      0, 5, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30] + list(range(33, 100, 3)) + \
     [100, 102, 130, 160, 200, 230, 258, 262, 300, 400, 600, 1000]
bm = bmesh.new()
grid = {}
for i, t in enumerate(ts):
    for j, u in enumerate(us):
        grid[(i, j)] = bm.verts.new(P(u, t, ground(t, u)))
for i in range(len(ts) - 1):
    for j in range(len(us) - 1):
        bm.faces.new((grid[(i, j)], grid[(i, j + 1)], grid[(i + 1, j + 1)], grid[(i + 1, j)]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
ter = obj_from_bm('ENV_terrain', bm, 'M_grass', 'ENV')

# вода
bm = bmesh.new()
vs = [bm.verts.new(P(u, t, 0.0)) for (u, t) in ((-3000, 99), (3000, 99), (3000, 261), (-3000, 261))]
bm.faces.new(vs)
obj_from_bm('ENV_river', bm, 'M_water', 'ENV')

# лес-прокси на том берегу: полог 18–22 м, t 262…600
bm = bmesh.new()
fu = list(range(-2400, 2401, 12)); ft = list(range(264, 601, 12))
fg = {}
for i, t in enumerate(ft):
    for j, u in enumerate(fu):
        edge = (i == 0) or (i == len(ft) - 1)
        h = 1.5 if edge else 1.5 + random.uniform(18.0, 22.0)
        fg[(i, j)] = bm.verts.new(P(u, t, h))
for i in range(len(ft) - 1):
    for j in range(len(fu) - 1):
        bm.faces.new((fg[(i, j)], fg[(i, j + 1)], fg[(i + 1, j + 1)], fg[(i + 1, j)]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
obj_from_bm('ENV_forest_far', bm, 'M_forest', 'ENV')

# дальняя равнина до 12 км и гряда 80 м в 12 км по 150°, ±8 км
bm = bmesh.new()
vs = [bm.verts.new(P(u, t, 1.5)) for (u, t) in ((-9000, 600), (9000, 600), (9000, 11000), (-9000, 11000))]
bm.faces.new(vs)
obj_from_bm('ENV_far_land', bm, 'M_farland', 'ENV')
bm = bmesh.new()
rt = [11000, 11400, 11700, 12000, 12300, 12700, 13500]
rz = [1.5, 25, 60, 80, 62, 30, 5]
ru = list(range(-8000, 8001, 400))
rg = {}
for i, t in enumerate(rt):
    for j, u in enumerate(ru):
        k = 1.0 - 0.15 * math.sin(u / 900.0) ** 2
        rg[(i, j)] = bm.verts.new(P(u, t, rz[i] * k))
for i in range(len(rt) - 1):
    for j in range(len(ru) - 1):
        bm.faces.new((rg[(i, j)], rg[(i, j + 1)], rg[(i + 1, j + 1)], rg[(i + 1, j)]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
obj_from_bm('ENV_ridge_12km', bm, 'M_ridge', 'ENV')

# ---------- дома Д1–Д5 ----------
HOUSES = {'D1': (-139.1, -71.1, 37.0, 2), 'D2': (-68.5, -37.3, 37.5, 1), 'D3': (0.0, 0.0, 38.0, 1),
          'D4': (66.5, 40.7, 38.5, 1), 'D5': (131.1, 84.9, 39.0, 1)}
L, Dp, FH, NF = 54.0, 20.0, 3.6, 4
HT = FH * NF
ROT = Matrix.Rotation(math.radians(30.0), 4, 'Z')   # локальная X → U, локальная −Y → N (долина)
info = {}
for name, (x, y, z, npav) in HOUSES.items():
    M = Matrix.Translation((x, y, z)) @ ROT
    # корпус, парапет, плиты террас, зелёная кровля
    bm = bmesh.new()
    box(bm, M, 0, 0, 0, L, Dp, HT)
    for (cx, cy, sx, sy) in ((0, -Dp / 2 + 0.15, L, 0.3), (0, Dp / 2 - 0.15, L, 0.3),
                             (-L / 2 + 0.15, 0, 0.3, Dp), (L / 2 - 0.15, 0, 0.3, Dp)):
        box(bm, M, cx, cy, HT, sx, sy, 1.1)
    for f in range(NF):
        zf = f * FH
        box(bm, M, 0, -Dp / 2 - 1.5, zf - 0.3 if f else 0.0, L, 3.0, 0.3)       # плита террасы 3 м к долине
    obj_from_bm(name + '_body', bm, 'M_limestone', 'HOUSES')
    # остекление: окна в пол шагом 3,6 (валли, двор), торцы
    bm = bmesh.new()
    nb = int(L / FH)  # 15 пролётов
    for f in range(NF):
        zf = f * FH + 0.25
        for b in range(nb):
            cx = -L / 2 + FH / 2 + b * FH
            box(bm, M, cx, -Dp / 2 - 0.03, zf, 3.0, 0.06, 3.0)
            box(bm, M, cx, Dp / 2 + 0.03, zf, 3.0, 0.06, 3.0)
        for b in range(4):
            cy = -Dp / 2 + 2.5 + b * 5.0
            box(bm, M, -L / 2 - 0.03, cy, zf, 0.06, 2.4, 3.0)
            box(bm, M, L / 2 + 0.03, cy, zf, 0.06, 2.4, 3.0)
    obj_from_bm(name + '_glass', bm, 'M_glass', 'HOUSES')
    # дубовые ламели — каждый второй пролёт 3,6 м, на всю высоту, обе длинные стороны
    bm = bmesh.new()
    for b in range(1, nb, 2):
        cx0 = -L / 2 + b * FH
        for s in range(6):
            cx = cx0 + 0.35 + s * 0.58
            box(bm, M, cx, -Dp / 2 - 0.16, 0.0, 0.12, 0.2, HT)
            box(bm, M, cx, Dp / 2 + 0.16, 0.0, 0.12, 0.2, HT)
    obj_from_bm(name + '_oak', bm, 'M_oak', 'HOUSES')
    # бронзовые поручни террас + озеленение террас
    bm = bmesh.new()
    for f in range(NF):
        zf = f * FH
        box(bm, M, 0, -Dp / 2 - 2.97, zf + 1.0, L, 0.06, 0.06)
    obj_from_bm(name + '_rail', bm, 'M_bronze', 'HOUSES')
    bm = bmesh.new()
    for f in range(NF):
        zf = f * FH
        for b in range(nb):
            if b % 2 == 0:
                box(bm, M, -L / 2 + FH / 2 + b * FH, -Dp / 2 - 2.55, zf, 2.2, 0.8, 0.55)
    box(bm, M, 0, 0, HT, L - 0.6, Dp - 0.6, 0.12)   # зелёная кровля
    obj_from_bm(name + '_planting', bm, 'M_roofgreen', 'HOUSES')
    # дома на крыше: стекло 14×12×3,6, отступ 3 м от парапета к долине
    pav_x = [-14.0, 14.0] if npav == 2 else [0.0]
    for k, px in enumerate(pav_x):
        pcy = -Dp / 2 + 3.0 + 6.0
        bm = bmesh.new()
        box(bm, M, px, pcy, HT + 0.12, 14.0, 12.0, 3.4)
        obj_from_bm('%s_PAV%d_glass' % (name, k + 1), bm, 'M_glass', 'ROOFHOUSES')
        bm = bmesh.new()
        box(bm, M, px, pcy, HT + 3.52, 15.0, 13.0, 0.3)
        for (cx, cy) in ((-7, -6), (7, -6), (-7, 6), (7, 6)):
            box(bm, M, px + cx * 0.98, pcy + cy * 0.97, HT + 0.12, 0.3, 0.3, 3.4)
        obj_from_bm('%s_PAV%d_frame' % (name, k + 1), bm, 'M_limestone', 'ROOFHOUSES')
    info[name] = {'center': [x, y, z], 'top': z + HT + 1.1, 'pav': len(pav_x)}

# ---------- таунхаусы: 5 рядов 4,4,4,5,5; секция 8×14, 3 эт. × 3,3 ----------
TH = {'T1': (-158.7, -5.0, 4), 'T2': (-115.4, 20.0, 4), 'T3': (-72.1, 45.0, 4), 'T4': (-2.9, 85.0, 5), 'T5': (49.1, 115.0, 5)}
for name, (x, y, k) in TH.items():
    uu = Vector((x, y, 0)).dot(U)
    z = ground(-75.0, uu)
    M = Matrix.Translation((x, y, z)) @ ROT
    bm = bmesh.new(); bg = bmesh.new(); bo = bmesh.new()
    for s in range(k):
        cx = -k * 4.0 + 4.0 + s * 8.0
        step = 0.4 if s % 2 else 0.0
        box(bm, M, cx, step, 0.0, 7.9, 14.0, 9.9)
        box(bm, M, cx, step, 9.9, 7.9, 14.0, 0.6)
        for f in range(3):
            zf = f * 3.3 + 0.3
            for w in (-2.0, 2.0):
                box(bg, M, cx + w, step - 7.03, zf, 2.4, 0.06, 2.6)
                box(bg, M, cx + w, step + 7.03, zf, 2.4, 0.06, 2.6)
        box(bo, M, cx, step - 7.12, 0.0, 0.9, 0.2, 9.9)
    obj_from_bm(name + '_body', bm, 'M_limestone', 'TOWNHOUSES')
    obj_from_bm(name + '_glass', bg, 'M_glass', 'TOWNHOUSES')
    obj_from_bm(name + '_oak', bo, 'M_oak', 'TOWNHOUSES')

# ---------- сад: кроны r 2 на стволах 1,5, шаг 6; t −25…−60, u −170…+170 ----------
bmc = bmesh.new(); bmt = bmesh.new()
ntree = 0
t = -25.0
while t >= -60.0:
    u = -170.0
    while u <= 170.0:
        uj = u + random.uniform(-0.6, 0.6); tj = t + random.uniform(-0.6, 0.6)
        g = ground(tj, uj)
        p = P(uj, tj, g)
        r = bmesh.ops.create_icosphere(bmc, subdivisions=1, radius=2.0)
        bmesh.ops.transform(bmc, matrix=Matrix.Translation(p + Vector((0, 0, 1.5 + 1.8))) @ Matrix.Diagonal((1, 1, 0.9, 1)), verts=r['verts'])
        r = bmesh.ops.create_cube(bmt, size=1.0)
        bmesh.ops.transform(bmt, matrix=Matrix.Translation(p + Vector((0, 0, 0.9))) @ Matrix.Diagonal((0.25, 0.25, 1.8, 1)), verts=r['verts'])
        ntree += 1
        u += 6.0
    t -= 6.0
obj_from_bm('LND_orchard_crowns', bmc, 'M_crown', 'LANDSCAPE')
obj_from_bm('LND_orchard_trunks', bmt, 'M_trunk', 'LANDSCAPE')

# низкие живые изгороди садов первого этажа (к долине)
bm = bmesh.new()
for name, (x, y, z, npav) in HOUSES.items():
    M = Matrix.Translation((x, y, z)) @ ROT
    box(bm, M, 0, -Dp / 2 - 6.0, -0.2, L + 4, 0.9, 1.1)
obj_from_bm('LND_hedges', bm, 'M_hedge', 'LANDSCAPE')

# сосны и берёзы по краям участка (контекст МО)
bm = bmesh.new()
for side in (-1, 1):
    for i in range(70):
        uu = side * random.uniform(215, 330); tt = random.uniform(-140, 18)
        g = ground(tt, uu)
        h = random.uniform(16, 24)
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=random.uniform(2.5, 3.5), radius2=0.3, depth=h * 0.6)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(P(uu, tt, g + h * 0.4 + h * 0.3)), verts=r['verts'])
obj_from_bm('LND_pines_edges', bm, 'M_crown', 'LANDSCAPE')

# ---------- свет ----------
d = Vector((0.978, 0.017, 0.208)).normalized()
sun = bpy.data.lights.new('LGT_key', 'SUN')
sun.energy = 4.0
sun.angle = math.radians(1.5)
so = bpy.data.objects.new('LGT_key', sun)
so.rotation_mode = 'QUATERNION'
so.rotation_quaternion = (-d).to_track_quat('-Z', 'Y')
COL['LIGHTS'].objects.link(so)
w = bpy.data.worlds.new('WORLD_sky') if not scene.world else scene.world
scene.world = w
w.use_nodes = True
bgn = w.node_tree.nodes.get('Background')
bgn.inputs['Color'].default_value = (0.42, 0.55, 0.72, 1.0)
bgn.inputs['Strength'].default_value = 0.9

# ---------- камеры (90 §90.6) ----------
CAMS = {}
def cam(name, x, y, z, az, pitch, lens, res, shift_y=0.0):
    c = bpy.data.cameras.new(name)
    c.lens = lens
    c.sensor_width = 36.0
    c.sensor_fit = 'HORIZONTAL'
    c.clip_start = 0.3
    c.clip_end = 30000.0
    c.shift_y = shift_y
    o = bpy.data.objects.new(name, c)
    o.location = (x, y, z)
    o.rotation_euler = (math.radians(90.0 + pitch), 0.0, math.radians(-az))
    o['res'] = list(res)
    o['az'] = az; o['pitch'] = pitch
    COL['CAMERAS'].objects.link(o)
    CAMS[name] = [x, y, z, az, pitch, lens, list(res), shift_y]
    return o

R169 = (1920, 1080); R32 = (1920, 1280)
cam('CAM_EXT', -5.3, -53.1, 31.0, 320.0, 0.0, 24.0, R169, 0.25)
# альтернатива: косой ракурс с запада вдоль бровки (Д1–Д3, 1-я очередь)
ub, tb = -215.0, 40.0
pb = P(ub, tb, ground(tb, ub) + 1.6)
cam('CAM_EXT_B', pb.x, pb.y, pb.z, 24.0, 0.0, 24.0, R169, 0.25)
cam('CAM_AER', 83.6, -99.6, 168.0, 320.0, -45.0, 35.0, R169)
cam('CAM_YARD', -74.6, -10.8, 40.2, 240.0, 0.0, 24.0, R32)
cam('CAM_TH', -83.8, 15.1, 40.1, 330.0, 0.0, 24.0, R32)
cam('CAM_ROOF', -137.1, -74.5, 53.0, 120.0, 0.0, 24.0, R32)
for b, h in (('low', 43.2), ('high', 50.4), ('roof', 54.0)):
    cam('CAM_VIEW_valley_' + b, 5.2, -9.1, h, 150.0, -5.5, 35.0, R169)
for b, h in (('low', 44.2), ('high', 51.4)):
    cam('CAM_VIEW_meadow_' + b, 154.9, 98.7, h, 60.0, -5.5, 35.0, R169)
for b, h in (('low', 43.2), ('high', 50.4)):
    cam('CAM_VIEW_yard_' + b, -5.2, 9.1, h, 330.0, -5.5, 35.0, R169)
scene.camera = bpy.data.objects['CAM_EXT']

# ---------- рендер ----------
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 16
scene.render.resolution_x, scene.render.resolution_y = R169
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.render.film_transparent = False

result = {'houses': info, 'trees': ntree, 'cams': CAMS, 'objects': len(bpy.data.objects),
          'build_s': round(time.time() - T0, 1)}
