# -*- coding: utf-8 -*-
"""Генератор docs/spec/media-shotlist.json для «Окоём» (модуль 90-media v1.1, ядро SPEC 1.1).
Собирает полные промпты, считает кредиты, проверяет инварианты §90.8.1, пишет JSON и сводку для md.
Запуск:  python3 -I media-shotlist.gen.py <out.json> <out.md> [--passports media/passports] [--check]
  --passports  читать этажность, construction[].progress и views.horizonKm из media/passports/{zhk}.json
               (их пишет scripts/media/passport.mjs из projects.yaml); без ключа — снимок 10-data на 01.11.2026.
  --check      ничего не писать; exit 1, если собранный JSON не совпадает с <out.json> байт в байт."""
import json, sys, os
from collections import OrderedDict

CHECK = "--check" in sys.argv
PASSPORTS = sys.argv[sys.argv.index("--passports") + 1] if "--passports" in sys.argv else None
ARGS = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith("--") and sys.argv[i - 1] != "--passports"]
OUT_JSON, OUT_MD = ARGS[0], ARGS[1]

# ---------- цены (Higgsfield get_cost 01.11.2026, отчёт 05 §5) ----------
CR = {
    "nano_banana_pro": 2.0,       # 2k, рефы цену не меняют
    "3d_jutsu_angles": 2.5,       # 2k
    "kling3_0": 8.75,             # pro, 5 s, sound off
    "local:sharp": 0.0,
    "3d_jutsu_scene": 0.0,        # bpy-операции; цена не публикуется — мерить balance
}

SUN_AM = {"az": 89, "alt": 12, "at": "08-25T07:00"}

def rel(sun_az, cam_az):
    return ((sun_az - cam_az + 540) % 360) - 180

def sun_phrase(cam_az, view=False):
    r = rel(89, cam_az)
    if r <= -90:
        s = "behind the camera's left shoulder"
        sh = "long soft shadows fall forward and to the right"
    elif r < -15:
        s = "in front of the camera and to the left, outside the frame"
        sh = "soft backlit haze, shadows fall towards the camera and to the right"
    elif r <= 15:
        s = "almost straight ahead but just above and outside the top-left of the frame"
        sh = "soft backlit haze, glowing edges on leaves"
    elif r < 90:
        s = "in front of the camera and to the right, outside the frame"
        sh = "soft backlit haze, shadows fall towards the camera and to the left"
    else:
        s = "behind the camera's right shoulder"
        sh = "long soft shadows fall to the left and away from the camera"
    return f"Late-August morning, 7 a.m.: low sun from the east, 12 degrees high, {s}; {sh}."

def bearing_word(az):
    names = ["north", "north-north-east", "north-east", "east-north-east", "east", "east-south-east",
             "south-east", "south-south-east", "south", "south-south-west", "south-west", "west-south-west",
             "west", "west-north-west", "north-west", "north-north-west"]
    return names[int((az % 360) / 22.5 + 0.5) % 16]

# ---------- данные: снимок 10-data на 01.11.2026 (с --passports — из media/passports) ----------
# Этажность корпусов в кадре (SPEC §2.2 В). id корпусов — как в projects.yaml.
FLOORS = {"tz": {"k1": 9, "k2": 8, "k3": 9, "k4": 9, "k5": 8, "k6": 7},
          "oy": {"k1": 9, "k2": 7, "k3": 6, "k4": 9, "k5": 8, "k6": 6}}
# views.horizonKm по полосам (10 §10.4.2): порядок low, [mid,] high, [roof].
HORIZON = {
 "vl": {"valley": [8, 12, 14], "meadow": [0.4, 1.2, 14], "yard": [0.05, 0.06]},
 "tz": {"water": [1.4, 4, 7], "forest": [0.06, 0.8, 2.5], "yard": [0.05, 0.05, 0.06], "street": [0.1, 0.3, 0.8]},
 "oy": {"ravine": [0.06, 1.5, 3], "park": [0.05, 0.6, 1.2], "yard": [0.05, 0.05, 0.06], "street": [0.1, 0.3, 0.6]},
 "sl": {"park": [0.03, 1.8], "yard": [0.04, 0.04]},
 "sg": {"forest": [0.04, 0.6], "yard": [0.05, 0.05]},
}
BANDS = {"vl": ["low", "high", "roof"], "tz": ["low", "mid", "high"], "oy": ["low", "mid", "high"],
         "sl": ["low", "high"], "sg": ["low", "high"]}
# construction[].progress (10 §10.21): 4 месяца, от раннего к последнему.
def _p(stage, pct, fd=None):
    return {"stage": stage, "pct": pct, "floorsDone": fd}
def _tz(st13, p13, p46):
    return {**{k: _p(st13, p13) for k in ("k1", "k2", "k3")},
            "k4": _p("frame", p46, 9), "k5": _p("frame", p46, 8), "k6": _p("frame", p46, 7)}
def _oy(p13, p46, fd46):
    return {"k1": _p("roof", p13, 9), "k2": _p("roof", p13, 7), "k3": _p("roof", p13, 6),
            **{k: _p("frame", p46, fd) for k, fd in zip(("k4", "k5", "k6"), fd46)}}
CONSTR = {
 "tz": [{"date": "2026-07-25", "progress": _tz("facade", 62, 38)},
        {"date": "2026-08-25", "progress": _tz("facade", 66, 43)},
        {"date": "2026-09-25", "progress": _tz("engineering", 70, 48)},
        {"date": "2026-10-25", "progress": _tz("engineering", 74, 53)}],
 "oy": [{"date": "2026-07-25", "progress": _oy(41, 12, (1, 1, 1))},
        {"date": "2026-08-25", "progress": _oy(46, 16, (2, 2, 1))},
        {"date": "2026-09-25", "progress": _oy(51, 21, (2, 2, 2))},
        {"date": "2026-10-25", "progress": _oy(56, 26, (3, 3, 2))}],
}
if PASSPORTS:
    for z in ("vl", "tz", "oy", "sl", "sg"):
        with open(os.path.join(PASSPORTS, f"{z}.json"), encoding="utf-8") as f:
            pp = json.load(f)
        HORIZON[z] = {k: v for k, v in pp["horizonKm"].items() if k in HORIZON[z]}
        if z in CONSTR:
            FLOORS[z] = {b.split("-")[-1]: n for b, n in pp["floors"].items()}
            ups = sorted(pp["construction"], key=lambda u: u["date"])[-4:]
            CONSTR[z] = [{"date": u["date"], "progress": {p["buildingId"].split("-")[-1]: _p(p["stage"], p["pct"], p.get("floorsDone"))
                                                         for p in u["progress"]}} for u in ups]

def km_of(z, side, band):
    arr = HORIZON[z][side]
    i = BANDS[z].index(band)
    return arr[i] if i < len(arr) else arr[BANDS[z].index("high")]

def dist(km):
    return f"{int(round(km * 1000))} m" if km < 1 else f"{km:g} km"

# ---------- блоки промптов (§90.7) ----------
STYLE_EXT = ("Editorial architectural photography for a premium residential developer, one photographer, "
             "full-frame camera, tilt-shift lens: perfectly vertical lines, natural perspective. True material texture, "
             "believable scale, physically correct soft shadows, natural dynamic range. Moscow region context: Scots pines, "
             "birches, meadows. Warm-neutral white balance, saturation about ten percent lower, slightly lifted blacks, "
             "gentle S-curve, subtle film grain, photorealistic.")
STYLE_INT = ("Editorial interior photography of a finished show apartment by the same photographer: 24mm tilt-shift, "
             "camera 1.2 m, straight verticals, soft window daylight, oak, limestone, linen, bronze, minimal styling, "
             "warm-neutral white balance, saturation about ten percent lower, slightly lifted blacks, subtle film grain, photorealistic.")
NEG_EXT = ("No text, letters, numbers or logos anywhere. No close-up faces. No recognisable real landmarks. "
           "No inconsistent floor count between houses. No curved or leaning vertical lines. No CGI or 3D-render look.")
NEG_INT = ("No text, letters, numbers or logos anywhere, including on screens, books and packaging. No people. "
           "No recognisable real landmarks. No curved or leaning vertical lines. No clutter. No CGI or 3D-render look.")
NEG_VIEW = ("No text, letters, numbers or logos anywhere. No people. No recognisable real landmarks. "
            "No window frame, railing or glass in view. No tilted horizon. No CGI or 3D-render look.")
NEG_FRAME = ("No text or logos. No reflections, gradients or shadows on the green area. No people. "
             "No plants in front of the glass. No curved lines. No CGI look.")
NEG_EDIT = "No new objects. No text, letters, numbers or logos. Do not move any edge of any building."

REF_STYLE = ("Match only the photographic style, light and grading of the reference photograph; "
             "the buildings and the site are different.")
REF_SAME = ("Reference 1 is the same place: keep its massing, floors, materials, window rhythm and colours exactly; "
            "reference 2 shows its materials; change only the camera.")
REF_INT = ("Match only the photographic style and grading of reference 1; reference 2 shows this building's "
           "facade materials and window frames.")
REF_SCENE = ("The scene render defines the camera, layout, footprints, heights and terrain; the photograph of the same "
             "place defines materials, palette, white balance and light. Follow the render's geometry exactly.")

def zones(subject, calm, sky="bright, evenly lit hazy sky"):
    return (f"The {subject} occupy the right 60% of the frame; the lower-left 45% of the width and 50% of the height "
            f"is calm, evenly lit {calm} without high-contrast detail; the top 22% is {sky}.")

ARCH = {
 "vl": ("A premium club quarter of five 4-storey houses with 3.6 m floor-to-floor height on the edge of a high bank "
        "38 m above the Moskva river, a wide meadow sloping down towards the river. Six single-storey glazed rooftop "
        "pavilions with planted terraces: two on the first house and one on each of the other four, each set back 3 m "
        "from the parapet. Honed light limestone facades (#D9D0C1) with vertical oiled-oak lamellas (#8B6B4A) on every "
        "second 3.6 m bay; floor-to-ceiling windows in slim bronze-anodised frames (#5A4636); a deep planted terrace for "
        "every apartment. Flat green roofs, ground-floor gardens behind low hedges, 22 three-storey townhouses in five "
        "short rows behind the houses along an apple orchard. Meadow grasses, gravel paths, a car-free site."),
 "tz": ("A business-class waterfront quarter of six residential buildings, 7 to 9 storeys with 3.45 m floor-to-floor "
        "height, on the shore of a wide reservoir among birches and pines. Front row along the water: three buildings "
        "of 9, 8 and 9 storeys; back row: 9, 8 and 7 storeys. Warm sand-coloured brick facades (#C9B28E) in a fine "
        "stretcher bond with light-grey precast lintels, regular 2.4 m-high windows in graphite frames (#3A3D3F), loggias "
        "and deep corner terraces on the upper floors, flat roofs with a thin parapet. A 900 m stone-and-larch embankment "
        "promenade along the water and a timber pier with small moored sailing boats; car-free landscaped courtyards."),
 "oy": ("A business-class quarter of six residential buildings, 6 to 9 storeys with 3.3 m floor-to-floor height, on the "
        "edge of a 14-hectare forested ravine with alders and a small stream. Front row: 9, 7 and 6 storeys; back row: "
        "9, 8 and 6 storeys. Facades in two tones of brick: light clay (#D8C3A5) on the main volumes, dark umber "
        "(#6E4E3A) on the plinth and the recessed top floor; regular 2.1 m-high windows in graphite frames, French "
        "balconies, identical neat perforated-metal air-conditioner screens aligned on the facade, flat roofs. A "
        "two-storey kindergarten at the edge of the site, car-free courtyards with playgrounds, a footpath down into the ravine."),
 "sl": ("A premium club residence of two neoclassical buildings of 6 and 5 storeys with 3.7 m floor-to-floor height in "
        "a 6-hectare park of old lime trees. Smooth warm-white lime plaster facades (#EDE6DA) with restrained rustication "
        "on the ground floor, slender pilasters and a crisp cornice; tall 2.8 m windows with thin bronze-toned frames and "
        "French balconies with simple black steel railings; a set-back top floor with terraces. A single-storey classical "
        "garden pavilion with tall arched windows holds a swimming pool. Gravel alleys of mature lime trees, clipped "
        "hedges, a car-free site."),
 "sg": ("A business-plus club quarter of fourteen 4- and 5-storey houses with 3.45 m floor-to-floor height scattered in a "
        "38-hectare Scots pine forest, plus six rows of three-storey townhouses. Terracotta clinker brick facades (#A5583A) "
        "with darker headers, deep window reveals, 2.4 m windows in dark-bronze frames (#4A3B30), recessed loggias, flat "
        "roofs with green edges. The houses stand among tall straight pines on a forest floor of moss, blueberry and "
        "needles; a 4 km timber-edged walking trail runs through the forest; low stone garden walls, car-free paths. "
        "Mature, lived-in landscaping."),
}

NAME = {"vl": "«Высокий луг»", "tz": "«Тихий затон»", "oy": "«Ольховый яр»", "sl": "«Старые липы»", "sg": "«Сосновая гряда»"}
FRAME = {"vl": "G-FRAME-premium", "sl": "G-FRAME-premium", "tz": "G-FRAME-business", "oy": "G-FRAME-business", "sg": "G-FRAME-business"}

# Кропы — суффиксы id манифеста `{id}~{suffix}` (§90.15.3).
EXT_CROPS = ["21x9", "3x2", "4x3", "4x5", "5x3", "m115", "og", "1x1"]
CROP = {"21:9": "21x9", "3:2": "3x2", "4:3": "4x3", "4:5": "4x5", "5:3": "5x3", "1.15:1": "m115", "1.91:1": "og",
        "win:3:2": "win-3x2", "win:21:9": "win-21x9", "win:4:5": "win-4x5"}
SUFFIXES = {"21x9", "3x2", "4x3", "4x5", "5x3", "m115", "og", "1x1", "16x9", "win-3x2", "win-21x9", "win-4x5"}
# Обложки Article.image (D95 п. 3): 16x9, 4x3, 1x1 по focus.
COVER = {"vl-EXT", "tz-EXT", "oy-EXT", "sl-EXT", "sg-EXT", "vl-YARD", "tz-YARD", "oy-YARD", "sl-YARD", "sg-YARD",
         "vl-AER", "tz-INT1", "oy-INT1"} | {f"{z}-BUILD-{m}" for z in ("tz", "oy") for m in (1, 2, 3, 4)}
ALT_PREFIX = {"view": "ИИ-иллюстрация вида ", "build": "ИИ-изображение: "}   # прочие с ai: true — «ИИ-визуализация: » (D80)
NOT_PUBLISHED = {"scene", "board", "frame", "video"}
GALLERY = ["ext", "aer", "yard", "lobby", "amen", "th", "roof", "det", "int", "fin", "view"]

shots = []
def add(**kw):
    kw.setdefault("negative", "")
    kw.setdefault("alt", "")
    kw.setdefault("caption", None)
    kw.setdefault("focus", [0.5, 0.5])
    kw.setdefault("horizonY", None)
    kw.setdefault("camera", None)
    kw.setdefault("sun", None)
    kw.setdefault("crops", [])
    kw.setdefault("notes", "")
    kw.setdefault("refs", [])
    kw.setdefault("count", 1)
    if kw["caption"] == "":
        kw["caption"] = None
    assert kw["tier"] in ("A", "B", "C"), kw["id"]
    kw["mvp"] = kw["tier"] == "A"
    kw["credits"] = round(CR[kw["model"]] * kw.pop("count"), 2)
    u = kw["use"]
    kw["use"] = list(u) if isinstance(u, (list, tuple)) else [x.strip() for x in u.split(";") if x.strip()]
    crops = [CROP.get(c, c) for c in kw["crops"]]
    if kw["id"] in COVER:
        kw["use"].append("cover")
        need = ["4x3", "1x1"] + (["16x9"] if kw["ratio"] != "16:9" else [])
        crops += [c for c in need if c not in crops]
    kw["crops"] = crops
    order = ["id", "zhk", "kind", "ratio", "model", "refs", "prompt", "negative", "tier", "mvp", "credits", "alt",
             "caption", "focus", "horizonY", "camera", "sun", "use", "crops", "notes"]
    shots.append(OrderedDict((k, kw[k]) for k in order))

def cam(az, h, lens, pitch=0, dist=None):
    c = OrderedDict([("az", az), ("h", h), ("lens", lens), ("pitch", pitch)])
    if dist is not None:
        c["dist"] = dist
    return c

D82 = ("Визуализация 1-й очереди. Дома 2-й очереди показаны условно: проект на стадии проектирования, "
       "продажи не ведутся")

# ======================= 0. Сцена и борды (0 кр.) =======================
add(id="vl-SCENE", zhk="vl", kind="scene", tier="A", ratio="16:9", model="3d_jutsu_scene",
    use="Геометрия для vl-EXT (референс массинга) и ракурсов generate_angles; не публикуется",
    prompt=("Blender scene of the vl site per §90.6: terrain with the 38 m bank, five 4-storey houses 54x20 m, six rooftop "
            "pavilions (Д1 x2, Д2–Д5 x1), five townhouse rows (4,4,4,5,5 units), orchard proxies, river plane, far bank "
            "forest, ridge at 12 km; Sun 89°/12°; cameras CAM_EXT, CAM_AER, CAM_YARD, CAM_TH, CAM_ROOF, "
            "CAM_VIEW_{valley,meadow,yard}_{low,high}, CAM_VIEW_valley_roof; EEVEE renders 1920x1080 / 1920x1280."),
    notes="Цена bpy-операций не публикуется: balance до/после первой операции; > 0,5 кр. за операцию — стоп и вопрос Антону. Тайм-бокс 2 итерации правок (§90.6).")

for z, mats in [("vl", "limestone facade, oak lamella with bronze frame, glazing with reflection, terrace planting"),
                ("tz", "sand brick with lintel, graphite frame with glazing, larch decking of the embankment, birch and pine"),
                ("oy", "light clay brick, dark umber brick with AC screen, graphite frame with glazing, alder foliage"),
                ("sl", "lime plaster with rustication, bronze-toned frame with black railing, gravel, lime foliage"),
                ("sg", "clinker brick with headers, dark-bronze frame with glazing, pine bark, moss and blueberry")]:
    add(id=f"{z}-BOARD", zhk=z, kind="board", tier="A", ratio="1:1", model="local:sharp", refs=[f"{z}-EXT"],
        use="Референс 2 во все производные NB Pro этого ЖК; не публикуется",
        prompt=f"Board 1024x1024: four 512x512 patches cut from the approved {z}-EXT master: {mats}.",
        notes="tools.mjs board; координаты патчей — в media/boards/" + z + "-BOARD.json. 0 кр.")

# ======================= 1. vl — флагман =======================
vl_ext_prompt = " ".join([
    "Eye-level architectural photograph of the club quarter from the meadow below the houses, 45 m away, camera 1.6 m "
    "above the slope, 24mm tilt-shift, slight three-quarter view, looking north-west (bearing 320°).",
    "Reference 1 is a massing render from this exact camera: follow its footprints, heights, rooftop pavilions and terrain exactly.",
    "Three of the five houses are fully visible standing on the edge of the high bank above the meadow; their rooftop "
    "pavilions read clearly against the sky.",
    zones("houses", "meadow grass"),
    "Late August, 7 a.m.: low sun from the east, 12 degrees high, behind the camera's right shoulder, raking across the "
    "facades from the right; long soft shadows fall to the left and away from the camera. Light haze over the valley, dew "
    "on the grass, green apples in the orchard behind the houses, clean empty sky.",
    "The frame must work as the first and last frame of a locked-off video where only nature moves.",
    ARCH["vl"], STYLE_EXT])
add(id="vl-EXT", zhk="vl", kind="ext", tier="A", ratio="16:9", model="nano_banana_pro", count=3,
    refs=["vl-SCENE/CAM_EXT"],
    use=["Стиль-якорь сайта", "T01 hero: ≥ 64em мастер 16:9, 37.5–64em 3x2, < 37.5em m115; постер V1",
         "T03 vl hero: 21x9 / 3x2 / m115", "ZhkCard feature (T01), list (T02), compact, menu", "OG zhk-vysokiy-lug и default",
         "T20 vl-pervye-20 (OfferCard)", "ApartmentComplex.image, фиды", "T13 vl"],
    prompt=vl_ext_prompt, negative=NEG_EXT, caption=D82,
    alt="ИИ-визуализация: клубные дома ЖК «Высокий луг» на высоком берегу Москвы-реки, утро",
    focus=[0.68, 0.55], horizonY=0.62, camera=cam(320, 1.6, 24, 0, 45), sun=SUN_AM, crops=EXT_CROPS,
    notes="count=3 (3 варианта одним запросом), выбор — §90.14; рендер CAM_EXT загрузить media_import_url → media_id. Цель цвета для всех кадров. Д4 на кадре — vl-2: подпись D82, перегенерации нет.")

add(id="vl-AER", zhk="vl", kind="aer", tier="A", ratio="16:9", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_AER", "vl-EXT"],
    use=["T03 vl B04 «Концепция», B05 «Генплан» (рендер `concept` vl-2, D10)", "T27 /o-kompanii/ — фолбэк G-MAKET",
         "ApartmentComplex.image", "GalleryStrip, T13 vl"], caption=D82,
    prompt=" ".join([REF_SCENE,
        "Aerial photograph from a drone 130 m above the plateau, 45 degrees down, 35mm, looking north-west (bearing 320°).",
        "Layout from the render: five 4-storey houses along the edge of the high bank, six glazed rooftop pavilions (two on "
        "the left-most house), five short rows of townhouses behind them along the apple orchard, gravel paths, the "
        "meadow sloping down to the Moskva river along the bottom of the frame, the river bend in the lower-right corner.",
        "Late-August morning sun from the east, 12 degrees high, behind the camera's right shoulder; long soft shadows "
        "fall to the left and away from the camera. Light haze.", ARCH["vl"]]),
    negative=NEG_EXT, alt="ИИ-визуализация: квартал ЖК «Высокий луг» с высоты, берег Москвы-реки и яблоневый сад",
    focus=[0.5, 0.5], camera=cam(320, 168, 35, -45, 130), sun=SUN_AM, crops=["3:2", "4:5", "21:9"],
    notes="referenceMediaId = загруженный финальный vl-EXT. ≤ 1 ретрая. Полигоны генплана из матрицы CAM_AER — P1 ядра (§90.16).")

add(id="vl-YARD", zhk="vl", kind="yard", tier="A", ratio="3:2", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_YARD", "vl-EXT"],
    use=["T03 vl B04 «Двор и холлы»", "ApartmentComplex.image, фиды", "GalleryStrip, T13 vl"],
    prompt=" ".join([REF_SCENE,
        "Eye-level photograph in the garden between the houses and the townhouse rows, camera 1.6 m, 24mm tilt-shift, "
        "looking west-south-west (bearing 240°) along a gravel path through the apple orchard: the limestone house on the "
        "left with its ground-floor gardens behind low hedges, townhouse front gardens on the right, the path leading to "
        "an open view of the sky at the end.",
        sun_phrase(240), "Dew on the grass, green apples. Two or three small distant figures seen from behind, under 5% of "
        "the frame height, are allowed.", ARCH["vl"]]),
    negative=NEG_EXT, alt="ИИ-визуализация: сад и прогулочная дорожка во дворе ЖК «Высокий луг», утро",
    focus=[0.5, 0.55], camera=cam(240, 1.6, 24), sun=SUN_AM, crops=["4:5", "21:9"],
    notes="≤ 1 ретрая.")

add(id="vl-LOBBY", zhk="vl", kind="lobby", tier="A", ratio="3:2", model="nano_banana_pro",
    refs=["vl-EXT", "vl-BOARD"],
    use=["T03 vl B04 «Двор и холлы»", "GalleryStrip, T13 vl"],
    prompt=" ".join([
        "Interior photograph of the entrance hall of a club house, camera 1.2 m, 24mm tilt-shift, slight three-quarter view. "
        "A double-height hall with a honed light limestone floor, oiled-oak wall panelling, slim bronze details, a long oak "
        "concierge desk with nobody at it, a bench of oak and linen, and a full-height glazed wall at the far end opening "
        "onto the planted terrace and the valley in morning haze.",
        "Late-August morning, 7 a.m.: low sun enters from the left through the glazing and draws long soft stripes across the floor.",
        "Match only the photographic style, light and grading of reference 1; reference 2 shows the building's materials.",
        STYLE_INT]),
    negative=NEG_INT, alt="ИИ-визуализация: входной холл клубного дома ЖК «Высокий луг» с видом на долину",
    focus=[0.5, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5"],
    caption="")

add(id="vl-INT1", zhk="vl", kind="int", tier="A", ratio="3:2", model="nano_banana_pro",
    refs=["vl-BOARD"],
    use=["Стиль-якорь интерьеров", "T03 vl B04 «Отделка» (дизайн-проект)", "T07 vl presale — иллюстрация",
         "GalleryStrip, T13 vl"],
    prompt=" ".join([
        "Interior photograph of the kitchen-living room of a three-bedroom apartment on the 4th floor of a club house, "
        "3.6 m ceilings, camera 1.2 m, 24mm tilt-shift, slight three-quarter view towards the window wall. A full-height "
        "glazed wall with slim bronze-anodised frames opens onto a deep planted terrace; beyond it, the Moskva river valley "
        "in morning haze with a low ridge on the horizon.",
        "Design finish: wide oak herringbone floor, a honed limestone kitchen island with oak cabinetry and integrated "
        "appliances, warm white lime-plaster walls, a linen sofa, an oak dining table with six chairs, one ceramic vase.",
        "Late-August morning, 7 a.m.: low sun from the left side of the window draws long soft stripes of light across the "
        "floor. The room reads calm and spacious; the right third of the frame is quiet wall and window.",
        "Reference 1 shows the building's materials and window frames.", STYLE_INT]),
    negative=NEG_INT, alt="ИИ-визуализация: кухня-гостиная с террасой и видом на долину Москвы-реки, ЖК «Высокий луг»",
    caption="Дизайн-проект за доплату. Мебель и декор не входят в стоимость",
    focus=[0.45, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5", "21:9"],
    notes="Якорь стиля интерьеров для tz/oy/sl/sg-INT1.")

# виды vl — generate_angles; расстояние {d} — из views.horizonKm (10 §10.4.2)
VL_VIEWS = [
 ("valley", "low", 150, 43.2, "2nd floor", "the crowns of the terrace planting and the meadow slope in the lower foreground, "
  "the river bend 38 m below partly hidden by trees, the forested far bank, water meadows beyond and a low ridge on the "
  "horizon about {d} away", "A"),
 ("valley", "high", 150, 50.4, "4th floor", "the meadow slope and the orchard edge in the lower foreground, the full river "
  "bend 38 m below, the forested far bank, fields and copses, a low ridge on the horizon exactly {d} away", "A"),
 ("valley", "roof", 150, 54.0, "rooftop pavilion terrace", "a thin strip of terrace planting at the very bottom edge, the "
  "whole river bend, the far bank, the farmland beyond and a hazy ridge about {d} away under a wide open sky", "A"),
 ("meadow", "low", 60, 5.2, "2nd floor", "a gravel path and a low hedge in the foreground, the open 9-hectare meadow with "
  "late-summer grasses before mowing, a forest edge about {d} away; the bank edge falls away on the right", "B"),
 ("meadow", "high", 60, 12.4, "4th floor", "the open 9-hectare meadow seen from above, the edge of the high bank falling to "
  "the river on the right, a forest edge about {d} away", "B"),
 ("yard", "low", 330, 5.2, "2nd floor", "the apple orchard at eye level, gravel paths, the front gardens and facades of "
  "the three-storey townhouses about {d} away", "B"),
 ("yard", "high", 330, 12.4, "4th floor", "over the orchard crowns to the planted roofs and facades of the townhouse rows "
  "about {d} away", "B"),
]
SIDE_RU = {"valley": "на долину", "meadow": "на луг", "yard": "во двор", "water": "на воду", "forest": "на лес",
           "street": "на улицу", "ravine": "на овраг", "park": "на парк"}
BAND_RU = {"low": "нижних этажей", "mid": "средних этажей", "high": "верхних этажей", "roof": "дома на крыше"}
MAIN = {"vl": "valley", "tz": "water", "oy": "ravine", "sl": "park", "sg": "forest"}
CAP_BAND = {"low": "с нижних этажей", "mid": "со средних этажей", "high": "с верхних этажей", "roof": "из дома на крыше"}
def view_caption(band):   # текст — 01 §5.6, владелец формулировки — 70-legal (D97)
    return f"Иллюстрация вида {CAP_BAND[band]}. Фактический вид может отличаться"
def view_use(z, side, band):
    u = [(f"T07 vl presale: блок «Вид» планировок стороны {side}, полоса {band}" if z == "vl" else
          f"T08 вкладка «Вид» лотов {z}: сторона {side}, полоса {band} (D65)")]
    if side == MAIN[z] and band == "high":
        u.append(f"T03 {z} B02 «Сколько видно из окон» (#gorizont)")
        if z == "vl":
            u.append("T01 «Сколько видно из окон» (D89 п. 1)")
    u.append(f"GalleryStrip, T13 {z}")
    return u
VIEW_CROPS = ["win-3x2", "win-21x9", "win-4x5"]

for side, band, az, h, fl, lay, tier in VL_VIEWS:
    km = km_of("vl", side, band)
    hh = f"{h} m above the river" if side == "valley" else f"{h} m above the ground"
    add(id=f"vl-VIEW-{side}-{band}", zhk="vl", kind="view", tier=tier, ratio="16:9", model="3d_jutsu_angles",
        refs=[f"vl-SCENE/CAM_VIEW_{side}_{band}", "vl-EXT"], use=view_use("vl", side, band),
        prompt=" ".join([REF_SCENE,
            f"View photograph from the {fl}, eye height {hh}, looking {bearing_word(az)} (bearing {az}°), 35mm, level "
            f"horizon in the upper third, nothing of the building, window or railing in view.",
            f"Layout from the render: {lay.format(d=dist(km))}.", sun_phrase(az),
            "Keep the palette and white balance of the photograph. " + STYLE_EXT]),
        negative=NEG_VIEW,
        alt=f"ИИ-иллюстрация вида {SIDE_RU[side]} из квартир {BAND_RU[band]} ЖК «Высокий луг»",
        caption=view_caption(band), focus=[0.5, 0.45], horizonY=0.33,
        camera=cam(az, h, 35, -5.5), sun=SUN_AM, crops=VIEW_CROPS,
        notes=f"horizonKm {km:g} — views.horizonKm 10 §10.4.2 (в тексте — из паспорта). Композит с G-FRAME-premium при импорте. ≤ 1 ретрая.")

add(id="V1", zhk="vl", kind="video", tier="A", ratio="16:9", model="kling3_0", refs=["vl-EXT"],
    use=["T01 hero-видео ≥ 64em, только по клику ▶ (PUBLIC_HERO_VIDEO=click), 3 цикла → кроссфейд в <picture> (D39)"],
    prompt=("Locked-off camera on a tripod, no camera movement, zoom or rotation. Only nature moves: meadow grass and apple "
            "trees sway gently in a light breeze, thin morning haze drifts slowly over the river, soft clouds drift to the "
            "right. The houses are perfectly rigid and unchanged. No new objects. The last frame is identical to the first. "
            "Photorealistic, calm, 24 fps."),
    negative="", caption=D82, focus=[0.68, 0.55], horizonY=0.62, camera=cam(320, 1.6, 24, 0, 45), sun=SUN_AM,
    notes="mode=pro, duration=5, sound=off, aspect_ratio=16:9; start_image = end_image = финальный vl-EXT (после ретуши, грейда и шума 1 %). Последним в tier A, при balance ≥ 2 × 8,75 + 10. Без композита (P1, D39): обрезка → av1-1080 + h264-1080 → QA §90.11. ≤ 1 ретрая, затем фолбэк «без видео».")

# vl — tier B
add(id="vl-TH", zhk="vl", kind="th", tier="B", ratio="3:2", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_TH", "vl-EXT"], use=["T07 vl presale: планировки ТХ", "T03 vl B04 «Архитектура»", "GalleryStrip, T13 vl"],
    prompt=" ".join([REF_SCENE,
        "Eye-level photograph from the apple orchard towards a row of four three-storey townhouses, 20 m away, camera "
        "1.6 m, 24mm tilt-shift, looking north-north-west (bearing 330°): limestone and oak facades, private front gardens "
        "behind low hedges, individual entrances, planted roof terraces.", sun_phrase(330), ARCH["vl"]]),
    negative=NEG_EXT, alt="ИИ-визуализация: таунхаусы у яблоневого сада, ЖК «Высокий луг»",
    focus=[0.5, 0.55], camera=cam(330, 1.6, 24), sun=SUN_AM, crops=["4:5"], notes="≤ 1 ретрая.")
add(id="vl-ROOF", zhk="vl", kind="roof", tier="B", ratio="3:2", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_ROOF", "vl-EXT"], use=["T07 vl presale: планировки домов на крыше", "T03 vl B04 «Архитектура»", "GalleryStrip, T13 vl"],
    prompt=" ".join([REF_SCENE,
        "Photograph on the planted roof terrace of the first house, camera 1.6 m above the roof, 24mm tilt-shift, looking "
        "east-south-east (bearing 120°): the single-storey glazed rooftop pavilion with bronze frames on the left, oak "
        "decking, low planting of grasses and lavender along the parapet, an outdoor table, and beyond the parapet the "
        "Moskva river valley in morning haze.", sun_phrase(120), ARCH["vl"]]),
    negative=NEG_EXT, alt="ИИ-визуализация: терраса дома на крыше с видом на долину, ЖК «Высокий луг»",
    focus=[0.45, 0.5], camera=cam(120, 53, 24), sun=SUN_AM, crops=["4:5"], notes="≤ 1 ретрая.")
add(id="vl-INT2", zhk="vl", kind="int", tier="B", ratio="3:2", model="nano_banana_pro", refs=["vl-INT1", "vl-BOARD"],
    use=["T03 vl B04 «Отделка»", "GalleryStrip, T13 vl"],
    prompt=" ".join([
        "Interior photograph of the master bedroom of the same apartment, 3.6 m ceiling, camera 1.2 m, 24mm tilt-shift: a "
        "low oak bed with linen bedding faces a full-height glazed wall onto the planted terrace and the valley in morning "
        "haze; an oak wardrobe wall with flush doors, a limestone bedside shelf, a wool rug. Low morning sun from the left. "
        "The right third of the frame is calm wall.",
        "Reference 1 is the approved interior of the same apartment: keep its materials, light and grading; reference 2 "
        "shows the building's window frames.", STYLE_INT]),
    negative=NEG_INT, alt="ИИ-визуализация: спальня с видом на долину, ЖК «Высокий луг»",
    caption="Дизайн-проект за доплату. Мебель и декор не входят в стоимость",
    focus=[0.45, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5"])

def fin(z, fid, txt, alt, cap, tier="B"):
    add(id=f"{z}-FIN-{fid}", zhk=z, kind="fin", tier=tier, ratio="3:2", model="nano_banana_pro", refs=[f"{z}-INT1"],
        use=[f"T03 {z} B04 «Отделка»: вариант «{cap.split(':')[0]}»", f"GalleryStrip, T13 {z}"],
        prompt=("Same photograph, same camera, composition and morning light. " + txt + " Change nothing else."),
        negative=NEG_EDIT, alt=alt, caption=cap, focus=[0.45, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5"],
        notes=f"Edit от {z}-INT1 (не от другого FIN). Наложение 50 % с INT1: контуры окон и стен совпадают.")

fin("vl", "pre", "Show this room with the pre-finish handed over by the developer: plastered and primed white walls and "
    "ceiling, a levelled screed floor, installed windows and terrace doors, no kitchen, no furniture, no light fittings.",
    "ИИ-визуализация: кухня-гостиная в предчистовой отделке, ЖК «Высокий луг»", "Предчистовая отделка: входит в стоимость")
fin("vl", "final", "Show this room with the standard finish: smooth white painted walls and ceiling, light oak engineered "
    "floor in straight planks, white skirting, simple recessed ceiling lights, installed windows and terrace doors; no "
    "kitchen, no furniture.", "ИИ-визуализация: кухня-гостиная в чистовой отделке, ЖК «Высокий луг»",
    "Чистовая отделка: за доплату")
add(id="vl-DET", zhk="vl", kind="det", tier="B", ratio="4:5", model="nano_banana_pro", refs=["vl-EXT", "vl-BOARD"],
    use=["T03 vl B04 «Архитектура»", "GalleryStrip, T13 vl"],
    prompt=" ".join([
        "Close architectural detail photograph of the facade, camera 1.6 m, 50mm, looking straight up the corner of a "
        "house: honed limestone panels, a vertical oiled-oak lamella, a slim bronze-anodised window frame, the edge of a "
        "deep planted terrace with grasses spilling over.",
        "Late-August morning sun from the right at a low angle rakes across the limestone and reveals its texture.",
        REF_SAME, STYLE_EXT]),
    negative=NEG_EXT, alt="ИИ-визуализация: фрагмент фасада из известняка и дуба, ЖК «Высокий луг»",
    focus=[0.5, 0.5], camera=cam(320, 1.6, 50, 10), sun=SUN_AM, crops=["3x2"],
    notes="Мастер 4:5; 3x2 — для сетки T13 на десктопе.")

# ======================= 2. tz, oy, sl, sg — мастера и производные =======================
EXT_DEF = {
 "tz": dict(camaz=330, h=15, dist=220, horizonY=0.45, calm="still water",
    subj=("Low drone photograph from above the reservoir, 15 m above the water and 220 m from the shore, 24mm tilt-shift, "
          "looking north-north-west (bearing 330°). The waterfront quarter in a slight three-quarter view: the front row of "
          "three buildings along the embankment and, behind them, the back row of three, all six readable; the stone "
          "embankment, the timber pier with small moored sailing boats on the right, birch and pine groups between the buildings."),
    extra="Thin morning mist on the water, a mirror-calm surface, clean empty sky.",
    alt="ИИ-визуализация: корпуса ЖК «Тихий затон» на берегу Пестовского водохранилища, утро", subjz="buildings"),
 "oy": dict(camaz=340, h=15, dist=180, horizonY=0.45, calm="alder treetops",
    subj=("Low drone photograph from the far side of the forested ravine, 15 m above its edge and 180 m from the buildings, "
          "24mm tilt-shift, looking north-north-west (bearing 340°). The quarter stands on the opposite edge of the ravine: "
          "the front row of three buildings fully visible and one building of the back row behind them; the alder-filled "
          "ravine with a small stream in the foreground, a footpath and a timber footbridge going down into the ravine."),
    extra="Light mist in the ravine, clean empty sky.",
    alt="ИИ-визуализация: корпуса ЖК «Ольховый яр» у лесного оврага, утро", subjz="buildings"),
 "sl": dict(camaz=315, h=1.6, dist=60, horizonY=0.6, calm="gravel alley and lawn",
    subj=("Eye-level architectural photograph from the old lime-tree alley, 60 m from the main building, camera 1.6 m, 24mm "
          "tilt-shift, looking north-west (bearing 315°), slight three-quarter view. The 6-storey neoclassical building fills "
          "the right part of the frame, the 5-storey second building partly visible behind it; the garden pavilion is out of frame."),
    extra="Dew, light haze, long soft shadows of the lime trunks across the gravel, clean empty sky.",
    alt="ИИ-визуализация: клубный дом ЖК «Старые липы» в липовом парке, утро", subjz="buildings"),
 "sg": dict(camaz=320, h=1.6, dist=40, horizonY=0.6, calm="forest floor of moss and blueberry",
    subj=("Eye-level architectural photograph inside the pine forest, 40 m from a group of three club houses (two of 4 "
          "storeys and one of 5 storeys), camera 1.6 m, 24mm tilt-shift, looking north-west (bearing 320°). Tall straight "
          "Scots pine trunks frame the houses; the timber-edged forest trail enters from the lower left."),
    extra="Warm light streams between the trunks; light haze between the pines.",
    alt="ИИ-визуализация: клубные дома ЖК «Сосновая гряда» в сосновом бору, утро", subjz="houses"),
}
def use_ext(z):
    u = [f"T03 {z} hero: 21x9 / 3x2 / m115", "ZhkCard grid (T01), list (T02), compact, menu",
         f"OG zhk-{SLUG[z]}", "ApartmentComplex.image, фиды"]
    u += {"tz": [], "oy": ["T20 oy-parking-30 — фолбэк G-PARK"], "sl": ["B09 «Фото готового ЖК»"],
          "sg": ["B09 «Фото готового ЖК»"]}[z]
    return u + [f"T13 {z}"]
SLUG = {"vl": "vysokiy-lug", "tz": "tihiy-zaton", "oy": "olhovyy-yar", "sl": "starye-lipy", "sg": "sosnovaya-gryada"}

AER_LAYOUT = {
 "tz": "The whole quarter is visible: two rows of three buildings along the reservoir shore, the car-free green courtyards "
       "between them, the 900 m embankment promenade and the timber pier with 24 berths in the lower part of the frame, the "
       "wide reservoir and the far wooded shore beyond.",
 "oy": "The whole quarter on the edge of the 14-hectare forested ravine: two rows of three buildings, courtyards with "
       "playgrounds, the two-storey kindergarten at the edge of the site, the ravine with its stream curving through the "
       "lower-left part of the frame.",
 "sl": "Both buildings and the single-storey garden pavilion in the 6-hectare lime park: gravel alleys in a geometric "
       "pattern, lawns, clipped hedges, mature lime crowns all around the site.",
 "sg": "Several of the fourteen club houses scattered among tall pines, rows of three-storey townhouses at the forest edge, "
       "the 4 km trail as a thin path between the trunks; pine canopy all around the houses.",
}
YARD_DESC = {
 "tz": "Inside the car-free courtyard between two buildings: lawns, groups of birches and pines, a playground with timber "
       "equipment, wide paths and benches; between the buildings the courtyard opens to a glimpse of the water.",
 "oy": "Inside the car-free courtyard: a playground and a small sports court with soft surfacing, young alders and maples, "
       "benches, and a path at the far end that leads down into the forested ravine.",
 "sl": "Inside the park: a straight gravel alley of old lime trees with clipped hedges and benches leads to the neoclassical "
       "facade at the end of the alley.",
 "sg": "On the forest path between the club houses: tall pines, moss and blueberry, the start of the timber-edged trail, a "
       "clinker house on the left among the trunks.",
}
YARD_ALT = {"tz": "ИИ-визуализация: двор без машин в ЖК «Тихий затон», выход к воде",
            "oy": "ИИ-визуализация: двор без машин с детской площадкой, ЖК «Ольховый яр»",
            "sl": "ИИ-визуализация: липовая аллея в парке ЖК «Старые липы»",
            "sg": "ИИ-визуализация: тропа между клубными домами в бору, ЖК «Сосновая гряда»"}

for z in ["tz", "oy", "sl", "sg"]:
    d = EXT_DEF[z]
    add(id=f"{z}-EXT", zhk=z, kind="ext", tier="A", ratio="16:9", model="nano_banana_pro", refs=["vl-EXT"],
        use=use_ext(z),
        prompt=" ".join([d["subj"],
            zones(d["subjz"], d["calm"], "bright hazy sky seen above the pine crowns" if z == "sg" else "bright, evenly lit hazy sky"),
            "Late August, 7 a.m.: low sun from the east, 12 degrees high, behind the camera's right shoulder, raking across the "
            "facades from the right; long soft shadows fall to the left and away from the camera.", d["extra"],
            REF_STYLE, ARCH[z], STYLE_EXT]),
        negative=NEG_EXT, alt=d["alt"], focus=[0.68, 0.55], horizonY=d["horizonY"],
        camera=cam(d["camaz"], d["h"], 24, -3 if d["h"] > 10 else 0, d["dist"]), sun=SUN_AM, crops=EXT_CROPS,
        notes="Реф vl-EXT — только стиль. Протёк массинг/материалы vl → повтор без рефа (STYLE_EXT держит грейд).")
    add(id=f"{z}-AER", zhk=z, kind="aer", tier="A", ratio="16:9", model="nano_banana_pro", refs=[f"{z}-EXT", f"{z}-BOARD"],
        use=[f"T03 {z} B04 «Концепция»", "ApartmentComplex.image",
             f"GalleryStrip, T13 {z}", "реф плит вида high"],
        prompt=" ".join([
            f"Aerial photograph from a drone 130 m above the ground, 45 degrees down, 35mm, looking {bearing_word(d['camaz'])} "
            f"(bearing {d['camaz']}°).", AER_LAYOUT[z],
            "Late-August morning sun from the east, 12 degrees high, behind the camera's right shoulder; long soft shadows "
            "fall to the left and away from the camera. Light haze.", REF_SAME, ARCH[z], STYLE_EXT]),
        negative=NEG_EXT, alt=f"ИИ-визуализация: квартал ЖК {NAME[z]} с высоты",
        camera=cam(d["camaz"], 130, 35, -45, 130), sun=SUN_AM, crops=["3:2", "4:5", "21:9"])
    add(id=f"{z}-YARD", zhk=z, kind="yard", tier="A", ratio="3:2", model="nano_banana_pro", refs=[f"{z}-EXT", f"{z}-BOARD"],
        use=[f"T03 {z} B04 «Двор и холлы»", "ApartmentComplex.image, фиды"]
            + (["B09 «Фото готового ЖК»"] if z in ("sl", "sg") else [])
            + (["T27 /vladelcam/ — фолбэк G-KEYS"] if z == "sg" else []) + [f"GalleryStrip, T13 {z}"],
        prompt=" ".join([
            "Eye-level photograph, camera 1.6 m, 24mm tilt-shift, looking west-south-west (bearing 240°). " + YARD_DESC[z],
            "Late-August morning, 7 a.m.: the sun from the east is low behind the camera's left shoulder; it lights the upper "
            "floors of the buildings, while the ground rests in luminous open shade with long soft shadows falling forward "
            "and to the right. Two or three small distant figures seen from behind, under 5% of the frame height, are allowed.",
            REF_SAME, ARCH[z], STYLE_EXT]),
        negative=NEG_EXT, alt=YARD_ALT[z], focus=[0.5, 0.55], camera=cam(240, 1.6, 24), sun=SUN_AM, crops=["4:5", "21:9"])

LOBBY = {
 "tz": ("tz-LOBBY", "lobby", "Interior photograph of the entrance hall with a reception desk, camera 1.2 m, 24mm tilt-shift: "
        "a light terrazzo floor, walls of the same sand brick as the facade, a warm larch slatted ceiling, an oak reception "
        "desk with nobody at it, armchairs, and glass doors at the far end onto the green courtyard. Morning daylight "
        "through the glass doors from the left.", "ИИ-визуализация: входной холл со стойкой консьержа, ЖК «Тихий затон»"),
 "oy": ("oy-LOBBY", "lobby", "Interior photograph of a bright entrance vestibule, camera 1.2 m, 24mm tilt-shift: a light "
        "terrazzo floor, walls of light clay brick and white plaster, an oak bench, a row of plain oak-fronted mailboxes "
        "without any numbers, a glazed door to the courtyard and a separate door to a stroller room. Soft morning daylight "
        "from the glazing.", "ИИ-визуализация: вестибюль подъезда, ЖК «Ольховый яр»"),
 "sl": ("sl-POOL", "amen", "Interior photograph of the swimming pool inside the classical garden pavilion, camera 1.2 m, "
        "24mm tilt-shift: a calm 20 m pool lined with pale stone, a light limestone surround, tall arched windows with thin "
        "bronze-toned frames along the left wall opening onto the lime park, a coffered white ceiling, two teak loungers, "
        "nobody in the water. Low morning sun enters through the arched windows and draws long patterns on the stone and the water.",
        "ИИ-визуализация: бассейн во флигеле в парке, ЖК «Старые липы»"),
}
for z, (sid, kind, txt, alt) in LOBBY.items():
    add(id=sid, zhk=z, kind=kind, tier="A", ratio="3:2", model="nano_banana_pro", refs=["vl-LOBBY", f"{z}-BOARD"],
        use=[f"T03 {z} B04 «Двор и холлы»" + (", «Сервис» (бассейн)" if z == "sl" else "")]
            + (["B09 «Фото готового ЖК»"] if z == "sl" else []) + [f"GalleryStrip, T13 {z}"],
        prompt=" ".join([txt, "Match only the photographic style, light and grading of reference 1; reference 2 shows this "
                         "building's materials.", STYLE_INT]),
        negative=NEG_INT, alt=alt, focus=[0.5, 0.5], camera=cam(240, 1.2, 24), sun=SUN_AM, crops=["4:5"])

INT1 = {
 "tz": (120, "Interior photograph of the kitchen-living room of a two-bedroom apartment on the 7th floor, 3.0 m ceilings, "
        "camera 1.2 m, 24mm tilt-shift. Tall 2.4 m windows in graphite frames and a glazed door open onto a deep corner "
        "terrace with larch decking and planters; beyond, the wide calm reservoir and the far wooded shore in morning mist. "
        "Finish option: light oak engineered floor, smooth white walls, a simple handleless light-grey kitchen with a quartz "
        "worktop, a compact dining table, a grey sofa, minimal styling. Low morning sun from the left of the windows lays "
        "soft light patches on the floor.",
        "ИИ-визуализация: кухня-гостиная с угловой террасой и видом на водохранилище, ЖК «Тихий затон»",
        "Чистовая отделка за доплату. Мебель и декор не входят в стоимость",
        ["T03 tz B04 «Отделка» (чистовая)", "T20 tz-terrasy-5 (OfferCard)", "GalleryStrip, T13 tz"]),
 "oy": (160, "Interior photograph of the kitchen-living room of a compact two-room apartment with a combined kitchen-living "
        "room, on the 5th floor, 2.95 m ceilings, camera 1.2 m, 24mm tilt-shift. Two 2.1 m-high windows in graphite frames "
        "and a French balcony look into the tops of alder trees in the forested ravine. Finish included in the price: light "
        "oak-look laminate floor, warm white walls, a white kitchen with a wood-look worktop, simple ceiling lights; light "
        "staging: a small dining table, two chairs, a sofa. Soft morning daylight from the left of the windows.",
        "ИИ-визуализация: кухня-гостиная с видом на лесной овраг, ЖК «Ольховый яр»",
        "Чистовая отделка входит в стоимость. Мебель и декор не входят",
        ["T03 oy B04 «Отделка» (чистовая в цене)", "GalleryStrip, T13 oy"]),
 "sl": (135, "Interior photograph of the living room of a three-bedroom apartment on the 5th floor of a neoclassical club "
        "house, 3.4 m ceilings with a fine plaster cornice, camera 1.2 m, 24mm tilt-shift. Three tall 2.8 m windows with "
        "thin bronze-toned frames and French balconies look into the crowns of old lime trees. Design project: wide oak "
        "parquet in a herringbone pattern, warm white walls with simple panel mouldings, a limestone fireplace, linen sofas, "
        "a brass floor lamp, oak bookcases with a few plain books without titles. Morning light from the left of the windows.",
        "ИИ-визуализация: гостиная с камином и видом на липовый парк, ЖК «Старые липы»",
        "Дизайн-проект за доплату. Мебель и декор не входят в стоимость",
        ["T03 sl B04 «Отделка» (дизайн-проект)", "GalleryStrip, T13 sl"]),
 "sg": (110, "Interior photograph of the kitchen-living room of a club house apartment on the 3rd floor, 3.0 m ceilings, "
        "camera 1.2 m, 24mm tilt-shift. A wide 2.4 m-high window in dark-bronze frames looks straight into the trunks and "
        "crowns of tall Scots pines. Finish included in the price: oak engineered floor, warm white walls, an oak-and-white "
        "kitchen with a stone worktop; light staging: a round oak table, four chairs, a linen sofa. Morning sun from the left "
        "streams between the pine trunks and lays soft stripes on the floor.",
        "ИИ-визуализация: кухня-гостиная с видом на сосны, ЖК «Сосновая гряда»",
        "Чистовая отделка входит в стоимость. Мебель и декор не входят",
        ["T03 sg B04 «Отделка» (чистовая в цене)", "GalleryStrip, T13 sg"]),
}
for z, (waz, txt, alt, cap, use) in INT1.items():
    add(id=f"{z}-INT1", zhk=z, kind="int", tier="A", ratio="3:2", model="nano_banana_pro", refs=["vl-INT1", f"{z}-BOARD"],
        use=use, prompt=" ".join([txt, REF_INT, STYLE_INT]), negative=NEG_INT, alt=alt, caption=cap,
        focus=[0.45, 0.5], camera=cam(waz, 1.2, 24), sun=SUN_AM, crops=["4:5", "21:9"])

INT2 = {
 "tz": "a bedroom of the same apartment: a low oak bed with grey linen facing a tall window onto the reservoir, a white wardrobe wall",
 "oy": "a bedroom of the same apartment: a simple oak bed with white linen, a window onto alder treetops, a light wardrobe",
 "sl": "the master bedroom of the same apartment: an upholstered bed, tall windows with French balconies onto the lime crowns, panel mouldings",
 "sg": "a bedroom of the same apartment: an oak bed with linen bedding, a wide window onto the pine trunks, a wool rug",
}
for z, txt in INT2.items():
    add(id=f"{z}-INT2", zhk=z, kind="int", tier="C", ratio="3:2", model="nano_banana_pro", refs=[f"{z}-INT1", f"{z}-BOARD"],
        use=[f"T03 {z} B04 «Отделка»", f"GalleryStrip, T13 {z}"],
        prompt=" ".join([f"Interior photograph of {txt}; camera 1.2 m, 24mm tilt-shift, soft morning daylight from the left.",
                         "Reference 1 is the approved interior of the same apartment: keep its finish, materials, light and grading.",
                         STYLE_INT]),
        negative=NEG_INT, alt=f"ИИ-визуализация: спальня, ЖК {NAME[z]}", caption="Мебель и декор не входят в стоимость",
        focus=[0.45, 0.5], camera=cam(INT1[z][0], 1.2, 24), sun=SUN_AM, crops=["4:5"],
        notes="Только если остаток пула позволяет (§90.12).")

add(id="sg-TH", zhk="sg", kind="th", tier="A", ratio="3:2", model="nano_banana_pro", refs=["sg-EXT", "sg-BOARD"],
    use=["T08t (лоты ТХ sg)", "T07 sg планировки ТХ", "T03 sg B04 «Архитектура»", "B09 «Фото готового ЖК»",
         "GalleryStrip, T13 sg"],
    prompt=" ".join([
        "Eye-level photograph of a row of six three-storey clinker townhouses at the edge of the pine forest, 25 m away, "
        "camera 1.6 m, 24mm tilt-shift, looking north-west (bearing 320°): individual entrances with small porches, private "
        "front gardens behind low stone walls, flat roofs with green edges, tall pines behind the row.",
        sun_phrase(320), REF_SAME, ARCH["sg"], STYLE_EXT]),
    negative=NEG_EXT, alt="ИИ-визуализация: ряд таунхаусов у соснового бора, ЖК «Сосновая гряда»",
    focus=[0.5, 0.55], camera=cam(320, 1.6, 24), sun=SUN_AM, crops=["4:5"])

add(id="tz-PIER", zhk="tz", kind="amen", tier="B", ratio="3:2", model="nano_banana_pro", refs=["tz-EXT", "tz-BOARD"],
    use=["T03 tz B04 «Концепция» (набережная 900 м, пирс на 24 лодки)", "GalleryStrip, T13 tz"],
    prompt=" ".join([
        "Eye-level photograph from the embankment promenade, camera 1.6 m, 24mm tilt-shift, looking north-north-east "
        "(bearing 20°) along the timber pier with small moored sailing boats, larch decking and simple steel bollards; the "
        "stone-and-larch embankment curves away, the sand-brick buildings stand softly behind birches on the left.",
        sun_phrase(20), "Thin morning mist on the water. Two or three small distant figures seen from behind, under 5% of the "
        "frame height, are allowed.", REF_SAME, ARCH["tz"], STYLE_EXT]),
    negative=NEG_EXT, alt="ИИ-визуализация: набережная и пирс для лодок, ЖК «Тихий затон»",
    focus=[0.5, 0.55], camera=cam(20, 1.6, 24), sun=SUN_AM, crops=["4:5", "21:9"])

fin("tz", "pre", "Show this room with the pre-finish handed over by the developer: plastered and primed white walls and "
    "ceiling, a levelled screed floor, installed windows and the terrace door, no kitchen, no furniture, no light fittings.",
    "ИИ-визуализация: кухня-гостиная в предчистовой отделке, ЖК «Тихий затон»", "Предчистовая отделка: входит в стоимость")
fin("sl", "shell", "Show this room in shell condition as handed over without finish: bare concrete walls and ceiling, a rough "
    "concrete floor, installed windows and French balconies, no cornice, no mouldings, no fireplace, no furniture.",
    "ИИ-визуализация: квартира без отделки, ЖК «Старые липы»", "Без отделки: так квартира передаётся")

# ---------- виды tz, oy, sl, sg; {d} — из views.horizonKm ----------
FLOORH = {"tz": 3.45, "oy": 3.3, "sl": 3.7, "sg": 3.45}
BAND_FLOOR = {"tz": {"low": 2, "mid": 5, "high": 8}, "oy": {"low": 2, "mid": 5, "high": 8},
              "sl": {"low": 2, "high": 5}, "sg": {"low": 2, "high": 4}}
ORD = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th", 6: "6th", 7: "7th", 8: "8th", 9: "9th"}
VIEWS = {
 "tz": [("water", 120, "A", {
          "high": "the embankment promenade and the pier at the bottom of the frame, the whole reservoir with small wooded "
                  "islands, the far shore and low hills about {d} away",
          "mid": "over the embankment trees: a bay, the open reservoir and a wooded shore about {d} away",
          "low": "between birch trunks on the embankment: a calm bay of the reservoir and its opposite wooded shore about "
                 "{d} away"}),
        ("forest", 210, "B", {
          "high": "over the canopy of a mixed birch-and-pine forest to a distant tree line about {d} away",
          "mid": "over the first birch crowns: a forest clearing and deeper mixed forest about {d} away",
          "low": "a lawn and a mixed birch-and-pine forest edge about {d} away"}),
        ("yard", 300, "B", {
          "high": "the car-free courtyard far below: lawns, a playground, paths; the sand-brick facade and roof of the "
                  "opposite building about {d} away",
          "mid": "the courtyard from above: lawns, birch groups, a playground; the sand-brick facade of the opposite "
                 "building about {d} away",
          "low": "the courtyard at tree level: young birches, a playground with timber equipment, paths; the opposite "
                 "building about {d} away"}),
        ("street", 30, "B", {
          "high": "over a quiet residential street to fields and a tree line about {d} away",
          "mid": "the street from above: young lime trees, a wide pavement, a low commercial building opposite and fields "
                 "beyond about {d} away",
          "low": "a quiet tree-lined residential street with a wide pavement and young lime trees, ground-floor shop "
                 "windows without any signage in a low building about {d} away, a few distant generic cars without badges"})],
 "oy": [("ravine", 160, "A", {
          "high": "over the alder canopy filling the 14-hectare ravine to the opposite slope, fields and a distant forest "
                  "line about {d} away",
          "mid": "into the ravine at the level of the first alder crowns: the stream glinting below and the opposite "
                 "forested slope about {d} away",
          "low": "the edge of the ravine about {d} away: alder trunks and undergrowth, the slope dropping away"}),
        ("park", 250, "B", {
          "high": "over a small public park to low suburban roofs and a tree line about {d} away",
          "mid": "the park from above: young maples, paths, a playground; a school building with a sports ground about "
                 "{d} away",
          "low": "a small public park with young maples, paths and a playground about {d} away"}),
        ("yard", 340, "B", {
          "high": "the car-free courtyard far below with a playground and a sports court; the two-tone brick facade "
                  "opposite about {d} away",
          "mid": "the courtyard from above: playground, sports court, young trees; the two-tone brick facade opposite "
                 "about {d} away",
          "low": "the courtyard at tree level: playground, benches, young alders; the opposite building about {d} away"}),
        ("street", 70, "B", {
          "high": "over the street to a tree line about {d} away",
          "mid": "the street from above: young trees, a wide pavement, shops on the ground floor opposite; fields "
                 "beyond about {d} away",
          "low": "a quiet street with young trees and a wide pavement, ground-floor shop windows without any signage in "
                 "a building about {d} away, a few distant generic cars without badges"})],
 "sl": [("park", 135, "A", {
          "high": "into and over the crowns of old lime trees: alleys and lawns of the 6-hectare park, meadows and a "
                  "distant tree line about {d} away",
          "low": "the trunks of old lime trees of the alley about {d} away, gravel, clipped hedges"}),
        ("yard", 315, "B", {
          "high": "the inner garden court from above: gravel, lawn, topiary; the second building about {d} away",
          "low": "the inner garden court at eye level: gravel, lawn, topiary, the second building about {d} away"})],
 "sg": [("forest", 110, "A", {
          "high": "into the pine crowns at mid-height: straight trunks receding into the forest, glimpses about {d} deep",
          "low": "Scots pine trunks about {d} away, a moss and blueberry floor, the timber-edged trail"}),
        ("yard", 290, "B", {
          "high": "over the path to the green-edged roofs of neighbouring clinker houses between pine crowns about {d} away",
          "low": "between the club houses: a path, pines and the neighbouring clinker house about {d} away"})],
}
LANDSCAPE = {
 "tz": "Landscape: a wide calm reservoir, wooded shores of birch and pine, morning mist on the water.",
 "oy": "Landscape: a deep ravine filled with alders, a small stream, mixed forest on the opposite slope, fields beyond.",
 "sl": "Landscape: an old lime-tree park with straight alleys and lawns, mature canopy about 22 m high.",
 "sg": "Landscape: a tall Scots pine forest, straight trunks, a moss floor, sunlight between the trunks.",
}
for z, sides in VIEWS.items():
    for side, az, tier, bands in sides:
        order = ["high", "mid", "low"] if "mid" in bands else ["high", "low"]
        for band in order:
            km = km_of(z, side, band)
            lay = bands[band].format(d=dist(km))
            fl = BAND_FLOOR[z][band]
            h = round((fl - 1) * FLOORH[z] + 1.6, 1)
            sid = f"{z}-VIEW-{side}-{band}"
            if band == "high":
                prompt = " ".join([
                    f"View photograph from an apartment window on the {ORD[fl]} floor, eye height {h} m above the ground, "
                    f"looking {bearing_word(az)} (bearing {az}°), 35mm, level horizon in the upper third, nothing of the "
                    f"building, window or railing in view.", f"In view: {lay}.", LANDSCAPE[z], sun_phrase(az, True),
                    "Reference 1 shows the quarter from above: keep its layout, buildings, trees and colours consistent.",
                    STYLE_EXT])
                refs = [f"{z}-AER"]
            else:
                prompt = " ".join([
                    f"Same view direction and the same morning light as the reference photograph, but the camera is lower: "
                    f"eye height {h} m, the {ORD[fl]} floor, looking {bearing_word(az)} (bearing {az}°), 35mm.",
                    f"In view: {lay}.", "Keep the landscape, buildings, colours and light consistent with the reference; "
                    "nothing of the building, window or railing in view; level horizon in the upper third.", STYLE_EXT])
                refs = [f"{z}-VIEW-{side}-high"]
            add(id=sid, zhk=z, kind="view", tier=tier, ratio="16:9", model="nano_banana_pro", refs=refs,
                use=view_use(z, side, band), prompt=prompt, negative=NEG_VIEW,
                alt=f"ИИ-иллюстрация вида {SIDE_RU[side]} из квартир {BAND_RU[band]} ЖК {NAME[z]}",
                caption=view_caption(band), focus=[0.5, 0.45], horizonY=0.33, camera=cam(az, h, 35, -5.5), sun=SUN_AM,
                crops=VIEW_CROPS,
                notes=(f"horizonKm {km:g} — views.horizonKm 10 §10.4.2. Композит с {FRAME[z]} при импорте. " +
                       ("Верхняя полоса: NB Pro по AER." if band == "high" else f"Edit от {z}-VIEW-{side}-high напрямую (не цепочкой mid → low).")))

# ---------- стройка tz, oy (D47, D95): стадии и проценты — только construction[].progress ----------
BLD = {
 "tz": {"front": ["k1", "k2", "k3"], "back": ["k4", "k5", "k6"], "hidden": [],
        "site": "the embankment promenade is unfinished, with stacked larch boards and a temporary fence along the water",
        "camaz": 330, "h": 15, "dist": 220},
 "oy": {"front": ["k1", "k2", "k3"], "back": ["k4"], "hidden": ["k5", "k6"],
        "site": "the path into the ravine is fenced off; the forest of the ravine is untouched",
        "camaz": 340, "h": 15, "dist": 180},
}
STAGE_RU = {"pit": "котлован", "frame": "каркас", "roof": "кровля", "facade": "фасад", "engineering": "инженерия",
            "finishing": "отделка", "landscaping": "благоустройство"}
def art(n):
    return "an" if n in (8, 11, 18) else "a"

def stage(p, n):
    """Фраза кадра = функция stage и floorsDone записи progress (10 §10.21). pct в кадр не идёт."""
    s, fd = p["stage"], p["floorsDone"]
    if s == "pit":
        return "an excavated pit with a concrete foundation slab and rebar starter bars"
    if s == "frame":
        if fd is None or fd >= n:
            return f"a bare monolithic concrete frame topped out at {n} storeys, no facade yet"
        return f"a bare monolithic concrete frame at {fd} of {n} storeys with formwork on top"
    if s == "roof":
        return (f"a concrete frame topped out at {n} storeys with roofing works on top, no facade brickwork yet and "
                "unglazed window openings")
    if s == "facade":
        return (f"{art(n)} {n}-storey building with the brick facade being laid on the upper storeys, windows being glazed "
                "and scaffolding with green safety mesh over the top two storeys")
    if s == "engineering":
        return f"{art(n)} {n}-storey building with a finished brick facade and glazing, scaffolding removed"
    if s == "finishing":
        return f"a finished {n}-storey building with complete facade and glazing, entrance canopies being installed"
    if s == "landscaping":
        return f"a completed {n}-storey building, the ground around it being landscaped"
    raise ValueError(s)

def cranes(ps):
    c = sum(1 for p in ps if p["stage"] in ("pit", "frame", "roof"))
    return 0 if c == 0 else (1 if c <= 2 else 2)

for z, b in BLD.items():
    ups = CONSTR[z]
    assert len(ups) == 4, (z, len(ups))
    n = FLOORS[z]
    for m in [4, 3, 2, 1]:
        upd = ups[m - 1]
        pr = upd["progress"]
        fr = [stage(pr[k], n[k]) for k in b["front"]]
        bk = [stage(pr[k], n[k]) for k in b["back"]]
        c = cranes([pr[k] for k in b["front"] + b["back"] + b["hidden"]])
        crane = ("no tower cranes" if c == 0 else ("one tower crane with a plain boom" if c == 1
                 else "two tower cranes with plain booms"))
        backtxt = ("The back row — " + "; ".join(bk) + ".") if len(bk) > 1 else ("Behind them, the visible back-row building — " + bk[0] + ".")
        ref2 = ("" if m == 4 else " Reference 2 shows the same site one month later: keep crane, site cabin and fence "
                "positions consistent with it; every building must be slightly less complete than in reference 2.")
        prompt = (f"Same photograph, same camera, composition, sky and morning light. Show the construction site: the front "
                  f"row, from left to right — {fr[0]}; {fr[1]}; {fr[2]}. {backtxt} {crane[0].upper() + crane[1:]}; "
                  f"a row of white site cabins near the site road; a neat site fence; bare soil and gravel site roads "
                  f"instead of lawns and paths; {b['site']}. Keep the late-summer trees outside the site, the "
                  f"{'water' if z == 'tz' else 'ravine'} and the sky unchanged." + ref2)
        pct = ", ".join(f"{k} {STAGE_RU[pr[k]['stage']]} {pr[k]['pct']} %" +
                        (f" ({pr[k]['floorsDone']}/{n[k]} эт.)" if pr[k]["floorsDone"] is not None else "")
                        for k in b["front"] + b["back"] + b["hidden"])
        use = [f"T11 {z}: месяц {upd['date'][:7]} (ConstructionUpdate.media)"]
        if m == 4:
            use += [f"T03 {z} B08 «Ход строительства»", "T01 B08 «Ход строительства»", "T24"]
        add(id=f"{z}-BUILD-{m}", zhk=z, kind="build", tier="A" if m == 4 else "B", ratio="16:9",
            model="nano_banana_pro", refs=[f"{z}-EXT"] + ([] if m == 4 else [f"{z}-BUILD-{m + 1}"]),
            use=use, prompt=prompt, negative=NEG_EDIT,
            alt=f"ИИ-изображение: ход строительства ЖК {NAME[z]}",
            focus=[0.6, 0.55], horizonY=EXT_DEF[z]["horizonY"], camera=cam(b["camaz"], b["h"], 24, -3, b["dist"]),
            sun=SUN_AM, crops=["3x2"],
            notes=(f"Источник — construction[{upd['date']}].progress (10 §10.21): {pct}. Стадии — stage(progress), "
                   f"проценты в кадр не идут. Edit от {z}-EXT" + ("" if m == 4 else f", реф 2 — {z}-BUILD-{m + 1}") +
                   ". alt дополняет complex: стадия и месяц из данных; метка — aiLabel=photo."))

# ======================= 3. Общие (G-*) =======================
FRAME_TXT = {
 "premium": ("a slim bronze-anodised window frame (#5A4636)", "a light oak window sill", "the edge of a natural linen curtain",
             "Interior edge of a premium living room"),
 "business": ("a graphite window frame (#3A3D3F)", "a light stone window sill (#CFC8BB)", "the edge of a light linen curtain",
              "Interior edge of a bright living room"),
}
for k, (frm, sill, cur, room) in FRAME_TXT.items():
    add(id=f"G-FRAME-{k}", zhk=None, kind="frame", tier="A", ratio="16:9", model="nano_banana_pro", refs=[],
        use=["Рама композита «Вид из окна»: " + ("vl, sl" if k == "premium" else "tz, oy, sg"), "не публикуется"],
        prompt=(f"{room} at window height, camera 1.4 m, 35mm, straight verticals, looking straight at a floor-to-ceiling "
                f"window. {frm[0].upper() + frm[1:]} runs vertically at the right edge, occupying 8–12% of the frame width, and "
                f"horizontally at the top between 12% and 17% of the frame height; {sill} crosses the bottom between 84% and "
                f"88% of the frame height with a strip of floor below it; {cur} hangs at the left edge, 6–9% of the width. "
                f"Soft morning daylight lights the frame and the sill. Everything seen through the glass — the whole area "
                f"inside the frame — is flat, uniform chroma green (#00FF00) without reflections, gradients or shadows."),
        negative=NEG_FRAME, alt="", focus=[0.58, 0.5], camera=cam(None, 1.4, 35), sun=SUN_AM,
        notes="Ключ #00FF00 → альфа, despill в import-media. Поля рамы держат кропы win-21x9 (полоса 11,6–88,4 %), win-3x2 (фокус x 0,58) и win-4x5 (по правому краю).")

add(id="G-OFFICE", zhk=None, kind="gen", tier="A", ratio="3:2", model="nano_banana_pro", refs=["vl-LOBBY"],
    use=["T27 /kontakty/, /zapis-na-prosmotr/, /partneram/", "B14 «Офис и запись» (T01, T03, T06, T10, T12): карточка офиса"],
    prompt=" ".join([
        "Interior photograph of the Moscow sales office of a residential developer, camera 1.2 m, 24mm tilt-shift: a calm "
        "gallery-like room with a large white architectural model of a riverside quarter on a low oak plinth, without any "
        "labels; a limestone floor, oak shelving with facade material samples, a long oak table with four chairs, a "
        "floor-to-ceiling window onto a quiet boulevard with lime trees. Soft morning daylight from the window on the left. "
        "No people, no screens, no signage.",
        "Match only the photographic style, light and grading of reference 1.", STYLE_INT]),
    negative=NEG_INT, alt="ИИ-визуализация: офис продаж «Окоём» с макетом квартала",
    focus=[0.5, 0.5], camera=cam(None, 1.2, 24), sun=SUN_AM, crops=["4:5", "21:9"])

GEN_B = [
 ("G-MAKET", "T27 /o-kompanii/ лид-кадр",
  "Close photograph of the hands and forearms of an architect adjusting a white cardboard model of four-storey houses on "
  "a layered contour terrain model, on an oak table; tracing paper with abstract pencil lines (no readable text), a pencil "
  "and a plain scale ruler without numbers; only the hands and forearms are visible, no faces, natural relaxed fingers. "
  "Soft morning daylight from the left, 50mm, shallow depth of field.",
  "ИИ-визуализация: руки архитектора и макет квартала", ["vl-LOBBY"], NEG_INT.replace("No people. ", "No faces. ")),
 ("G-PARK", "T26 /parking-i-kladovye/; T20 oy-parking-30 (OfferCard)",
  "Photograph of a clean, newly finished underground car park of a residential building, camera 1.4 m, 24mm tilt-shift: "
  "a light grey epoxy floor with painted white parking bay lines without numbers, white columns, linear LED lighting, "
  "two wall-mounted electric-vehicle chargers without any logos, wide driving aisle, no cars. Even, calm light.",
  "ИИ-визуализация: подземный паркинг жилого дома", ["vl-LOBBY"], NEG_INT),
 ("G-STOR", "T26 /parking-i-kladovye/ (кладовые)",
  "Photograph of a clean corridor with storage rooms in the basement of a residential building, camera 1.4 m, 24mm "
  "tilt-shift: a row of identical light grey steel doors without numbers or plates, a light grey floor, linear LED "
  "lighting, one door open showing an empty storage room with simple shelving. Even, calm light.",
  "ИИ-визуализация: коридор с кладовыми в подземном этаже", ["vl-LOBBY"], NEG_INT),
 ("G-COM", "T25 /kommercheskaya-nedvizhimost/ лид-кадр",
  "Eye-level photograph of a ground-floor commercial unit in a sand-brick residential building, camera 1.6 m, 24mm "
  "tilt-shift: a tall glazed shopfront with graphite frames, an empty bright white-box interior visible through the "
  "glass, a wide paved pavement with young lime trees, no signage, no people. Late-August morning sun from behind the "
  "camera's right shoulder.",
  "ИИ-визуализация: коммерческое помещение на первом этаже жилого дома", ["tz-EXT", "tz-BOARD"], NEG_EXT),
]
for sid, use, txt, alt, refs, neg in GEN_B:
    add(id=sid, zhk=None, kind="gen", tier="B", ratio="3:2", model="nano_banana_pro", refs=refs, use=use,
        prompt=" ".join([txt, "Match only the photographic style, light and grading of reference 1." if len(refs) == 1
                         else "Reference 1 shows the building's facade; reference 2 its materials.",
                         STYLE_INT if sid != "G-COM" else STYLE_EXT]),
        negative=neg, alt=alt, focus=[0.5, 0.5], camera=cam(None, 1.4, 24 if sid != "G-MAKET" else 50), sun=SUN_AM if sid in ("G-MAKET", "G-COM") else None,
        crops=["4:5"])
add(id="G-KEYS", zhk=None, kind="gen", tier="C", ratio="3:2", model="nano_banana_pro", refs=["vl-INT1"],
    use=["T27 /vladelcam/ лид-кадр (фолбэк sg-YARD)"],
    prompt=" ".join(["Close photograph of a hand holding a set of new apartment keys with a plain leather tag without any "
                     "text above an oak table, a soft window light from the left, 50mm, shallow depth of field; only the "
                     "hand is visible.", "Match only the photographic style, light and grading of reference 1.", STYLE_INT]),
    negative=NEG_INT.replace("No people. ", "No faces. "), alt="ИИ-визуализация: ключи от новой квартиры",
    focus=[0.5, 0.5], camera=cam(None, 1.2, 50), sun=SUN_AM, crops=["4:5"], notes="Только если пул позволяет.")

# ---------- проверки (их же выполняет passport.mjs --lint, §90.8.1) ----------
ids = [s["id"] for s in shots]
assert len(ids) == len(set(ids)), "dup ids"
idset = set(ids)
for s in shots:
    for r in s["refs"]:
        assert r.split("/")[0] in idset, (s["id"], r)
    assert set(s["crops"]) <= SUFFIXES, (s["id"], s["crops"])
    if s["kind"] not in NOT_PUBLISHED:
        pre = ALT_PREFIX.get(s["kind"], "ИИ-визуализация: ")
        assert s["alt"].startswith(pre) and len(s["alt"]) <= 125, (s["id"], s["alt"])
    if "cover" in s["use"]:
        need = {"4x3", "1x1"} | ({"16x9"} if s["ratio"] != "16:9" else set())
        assert need <= set(s["crops"]), (s["id"], s["crops"])
    if s["kind"] in GALLERY:
        f45 = s["ratio"] == "4:5" or bool({"4x5", "win-4x5"} & set(s["crops"]))
        f32 = s["ratio"] == "3:2" or bool({"3x2", "win-3x2"} & set(s["crops"]))
        assert f45 and f32, (s["id"], "gallery forms")
assert {s["id"] for s in shots if "cover" in s["use"]} == COVER
for z in ("tz", "oy"):   # этажность в ARCH = паспорт
    f = FLOORS[z]
    assert f"{f['k1']}, {f['k2']} and {f['k3']} storeys" in ARCH[z], z
    assert f"{f['k4']}, {f['k5']} and {f['k6']} storeys" in ARCH[z], z
T = {"A": 0, "B": 0, "C": 0}
for s in shots:
    T[s["tier"]] += s["credits"]
total = sum(T.values())
mvp = sum(s["credits"] for s in shots if s["mvp"])
assert mvp <= 200 and total <= 290, (mvp, total)
views = [s for s in shots if s["kind"] == "view"]
assert len(views) == 39, len(views)
assert sum(1 for s in views if s["tier"] == "A") == 13

out = json.dumps(shots, ensure_ascii=False, indent=1) + "\n"
if CHECK:
    with open(OUT_JSON, encoding="utf-8") as f:
        same = f.read() == out
    print("media-shotlist.json: " + ("совпадает с данными" if same else "расходится с данными — пересобрать до генерации"))
    sys.exit(0 if same else 1)
with open(OUT_JSON, "w", encoding="utf-8") as f:
    f.write(out)

# ---------- сводка для md ----------
lines = []
lines.append(f"A {T['A']} | B {T['B']} | C {T['C']} | total {total} | mvp {mvp} | n={len(shots)}")
cnt, npos = {}, {}
for s in shots:
    npos[s["tier"]] = npos.get(s["tier"], 0) + 1
    if s["model"] not in ("local:sharp", "3d_jutsu_scene") and s["kind"] != "video":
        cnt[s["tier"]] = cnt.get(s["tier"], 0) + 1
lines.append(f"positions per tier {npos}; stills per tier {cnt}")
bymodel = {}
for s in shots:
    bymodel.setdefault(s["model"], [0, 0])
    bymodel[s["model"]][0] += 1
    bymodel[s["model"]][1] += s["credits"]
lines.append(f"by model {bymodel}")
byz = {}
for s in shots:
    k = (s["zhk"] or "G", s["tier"])
    byz[k] = byz.get(k, 0) + s["credits"]
lines.append(f"by zhk {sorted(byz.items())}")
lines.append(f"cover {sorted(COVER)}")
lines.append("")
for s in shots:
    refs = ", ".join(s["refs"]) if s["refs"] else "—"
    model = {"nano_banana_pro": "NB Pro", "3d_jutsu_angles": "angles", "kling3_0": "Kling pro",
             "local:sharp": "sharp", "3d_jutsu_scene": "bpy"}[s["model"]]
    cr = ("%g" % s["credits"]).replace(".", ",")
    lines.append(f"| `{s['id']}` | {s['tier']} | {s['ratio']} | {model} | {refs} | {cr} | {'; '.join(s['use'])} |")
with open(OUT_MD, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
print("\n".join(lines[:5]))
