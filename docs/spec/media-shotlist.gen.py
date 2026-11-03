# -*- coding: utf-8 -*-
"""Генератор docs/spec/media-shotlist.json для «Окоём» (модуль 90-media).
Собирает полные промпты из блоков §90.8, считает кредиты, пишет JSON и сводную таблицу для md."""
import json, sys, math
from collections import OrderedDict

OUT_JSON = sys.argv[1]
OUT_MD = sys.argv[2]

# ---------- цены (Higgsfield get_cost 01.11.2026, отчёт 05 §5) ----------
CR = {
    "nano_banana_pro": 2.0,       # 2k, рефы цену не меняют
    "3d_jutsu_angles": 2.5,       # 2k
    "gpt_image_2_5": 2.75,        # edit, quality high, 2k
    "kling3_0": 8.75,             # pro, 5 s, sound off
    "image_decompose": 2.0,
    "video_deflicker": 2.0,       # 5 s
    "local:sharp": 0.0,
    "3d_jutsu_scene": 0.0,        # bpy-операции; цена не публикуется — мерить balance
}

SUN_AM = {"az": 89, "alt": 12, "at": "08-25T07:00"}
SUN_DUSK = {"az": 297, "alt": -5, "at": "08-25T20:15"}
SUN_SET = {"az": 284, "alt": 3, "at": "08-25T19:15"}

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

# ---------- блоки промптов (§90.8) ----------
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

EXT_CROPS = ["21:9", "3:2", "4:3", "4:5", "5:3", "1.15:1", "1.91:1"]

shots = []
def add(**kw):
    kw.setdefault("negative", "")
    kw.setdefault("alt", "")
    kw.setdefault("caption", "")
    kw.setdefault("focus", [0.5, 0.5])
    kw.setdefault("horizonY", None)
    kw.setdefault("camera", None)
    kw.setdefault("sun", None)
    kw.setdefault("crops", [])
    kw.setdefault("notes", "")
    kw.setdefault("refs", [])
    kw.setdefault("count", 1)
    kw["mvp"] = kw["priority"] == "P1"
    kw["credits"] = round(CR[kw["model"]] * kw.pop("count"), 2)
    order = ["id", "zhk", "kind", "priority", "mvp", "use", "ratio", "model", "refs", "prompt", "negative",
             "credits", "alt", "caption", "focus", "horizonY", "camera", "sun", "crops", "notes"]
    shots.append(OrderedDict((k, kw[k]) for k in order))

def cam(az, h, lens, pitch=0, dist=None):
    c = OrderedDict([("az", az), ("h", h), ("lens", lens), ("pitch", pitch)])
    if dist is not None:
        c["dist"] = dist
    return c

# ======================= 0. Сцена и борды (0 кр.) =======================
add(id="vl-SCENE", zhk="vl", kind="scene", priority="P1", ratio="16:9", model="3d_jutsu_scene",
    use="Геометрия для vl-EXT (референс массинга) и ракурсов generate_angles; не публикуется",
    prompt=("Blender scene of the vl site per §90.7: terrain with the 38 m bank, five 4-storey houses 54x20 m, six rooftop "
            "pavilions (Д1 x2, Д2–Д5 x1), five townhouse rows (4,4,4,5,5 units), orchard proxies, river plane, far bank "
            "forest, ridge at 12 km; Sun 89°/12°; cameras CAM_EXT, CAM_AER, CAM_YARD, CAM_TH, CAM_ROOF, "
            "CAM_VIEW_{valley,meadow,yard}_{low,high}, CAM_VIEW_valley_roof; EEVEE renders 1920x1080 / 1920x1280."),
    notes="Цена bpy-операций не публикуется: balance до/после первой операции; > 0,5 кр. за операцию — стоп и вопрос Антону. Тайм-бокс 2 итерации правок (§90.7).")

for z, mats in [("vl", "limestone facade, oak lamella with bronze frame, glazing with reflection, terrace planting"),
                ("tz", "sand brick with lintel, graphite frame with glazing, larch decking of the embankment, birch and pine"),
                ("oy", "light clay brick, dark umber brick with AC screen, graphite frame with glazing, alder foliage"),
                ("sl", "lime plaster with rustication, bronze-toned frame with black railing, gravel, lime foliage"),
                ("sg", "clinker brick with headers, dark-bronze frame with glazing, pine bark, moss and blueberry")]:
    add(id=f"{z}-BOARD", zhk=z, kind="board", priority="P1", ratio="1:1", model="local:sharp", refs=[f"{z}-EXT"],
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
add(id="vl-EXT", zhk="vl", kind="ext", priority="P1", ratio="16:9", model="nano_banana_pro", count=3,
    refs=["vl-SCENE/CAM_EXT"],
    use="Стиль-якорь сайта. T01 hero (≥64em 16:9, 600–1023 3:2, <600 1,15) + постер V1; T03 vl hero (21:9 / 3:2 / 1,15); ZhkCard (T01 б.2 флагман 5:3, T02 4:3, T03 б.14 4:5); мега-меню 4:3; OG ЖК vl; T20 vl-pervye-20; T13 vl",
    prompt=vl_ext_prompt, negative=NEG_EXT,
    alt="Визуализация: клубные дома ЖК «Высокий луг» на высоком берегу Москвы-реки, утро",
    focus=[0.68, 0.55], horizonY=0.62, camera=cam(320, 1.6, 24, 0, 45), sun=SUN_AM, crops=EXT_CROPS,
    notes="count=3 (3 варианта одним запросом), выбрать 1 по §90.15; рендер CAM_EXT загрузить media_import_url → media_id. Цель цвета для всех кадров.")

add(id="vl-AER", zhk="vl", kind="aer", priority="P1", ratio="16:9", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_AER", "vl-EXT"],
    use="T03 vl б.4 «Концепция» и б.5 «Генплан» (иллюстрация), T12 vl лид-кадр, T27 /o-kompanii/ (фолбэк G-MAKET), T13",
    prompt=" ".join([REF_SCENE,
        "Aerial photograph from a drone 130 m above the plateau, 45 degrees down, 35mm, looking north-west (bearing 320°).",
        "Layout from the render: five 4-storey houses along the edge of the high bank, six glazed rooftop pavilions (two on "
        "the left-most house), five short rows of townhouses behind them along the apple orchard, gravel paths, the "
        "meadow sloping down to the Moskva river along the bottom of the frame, the river bend in the lower-right corner.",
        "Late-August morning sun from the east, 12 degrees high, behind the camera's right shoulder; long soft shadows "
        "fall to the left and away from the camera. Light haze.", ARCH["vl"]]),
    negative=NEG_EXT, alt="Визуализация: квартал ЖК «Высокий луг» с высоты, берег Москвы-реки и яблоневый сад",
    focus=[0.5, 0.5], camera=cam(320, 168, 35, -45, 130), sun=SUN_AM, crops=["3:2", "4:5", "21:9"],
    notes="referenceMediaId = загруженный финальный vl-EXT. ≤ 1 ретрая. Полигоны генплана из матрицы CAM_AER — P1 следующей итерации.")

add(id="vl-YARD", zhk="vl", kind="yard", priority="P1", ratio="3:2", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_YARD", "vl-EXT"],
    use="T03 vl б.6 «Двор и холл», T13",
    prompt=" ".join([REF_SCENE,
        "Eye-level photograph in the garden between the houses and the townhouse rows, camera 1.6 m, 24mm tilt-shift, "
        "looking west-south-west (bearing 240°) along a gravel path through the apple orchard: the limestone house on the "
        "left with its ground-floor gardens behind low hedges, townhouse front gardens on the right, the path leading to "
        "an open view of the sky at the end.",
        sun_phrase(240), "Dew on the grass, green apples. Two or three small distant figures seen from behind, under 5% of "
        "the frame height, are allowed.", ARCH["vl"]]),
    negative=NEG_EXT, alt="Визуализация: сад и прогулочная дорожка во дворе ЖК «Высокий луг», утро",
    focus=[0.5, 0.55], camera=cam(240, 1.6, 24), sun=SUN_AM, crops=["4:5", "21:9"],
    notes="≤ 1 ретрая.")

add(id="vl-LOBBY", zhk="vl", kind="lobby", priority="P1", ratio="3:2", model="nano_banana_pro",
    refs=["vl-EXT", "vl-BOARD"],
    use="T03 vl б.6 «Двор и холл», T13",
    prompt=" ".join([
        "Interior photograph of the entrance hall of a club house, camera 1.2 m, 24mm tilt-shift, slight three-quarter view. "
        "A double-height hall with a honed light limestone floor, oiled-oak wall panelling, slim bronze details, a long oak "
        "concierge desk with nobody at it, a bench of oak and linen, and a full-height glazed wall at the far end opening "
        "onto the planted terrace and the valley in morning haze.",
        "Late-August morning, 7 a.m.: low sun enters from the left through the glazing and draws long soft stripes across the floor.",
        "Match only the photographic style, light and grading of reference 1; reference 2 shows the building's materials.",
        STYLE_INT]),
    negative=NEG_INT, alt="Визуализация: входной холл клубного дома ЖК «Высокий луг» с видом на долину",
    focus=[0.5, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5"],
    caption="")

add(id="vl-INT1", zhk="vl", kind="int", priority="P1", ratio="3:2", model="nano_banana_pro",
    refs=["vl-BOARD"],
    use="Стиль-якорь интерьеров. T03 vl б.9 «Отделка» (дизайн-проект), T07 vl (presale) иллюстрация, T13",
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
    negative=NEG_INT, alt="Визуализация: кухня-гостиная с террасой и видом на долину Москвы-реки, ЖК «Высокий луг»",
    caption="Дизайн-проект за доплату. Мебель и декор не входят в стоимость",
    focus=[0.45, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5", "21:9"],
    notes="Якорь стиля интерьеров для tz/oy/sl/sg-INT1.")

# виды vl — generate_angles
VL_VIEWS = [
 ("valley", "low", 150, 43.2, "2nd floor", "the crowns of the terrace planting and the meadow slope in the lower foreground, "
  "the river bend 38 m below partly hidden by trees, the forested far bank, water meadows beyond and a low ridge on the "
  "horizon about 8 km away", 8, "P1"),
 ("valley", "high", 150, 50.4, "4th floor", "the meadow slope and the orchard edge in the lower foreground, the full river "
  "bend 38 m below, the forested far bank, fields and copses, a low ridge on the horizon exactly 12 km away", 12, "P1"),
 ("valley", "roof", 150, 54.0, "rooftop pavilion terrace", "a thin strip of terrace planting at the very bottom edge, the "
  "whole river bend, the far bank, the farmland beyond and a hazy ridge about 14 km away under a wide open sky", 14, "P1"),
 ("meadow", "low", 60, 5.2, "2nd floor", "a gravel path and a low hedge in the foreground, the open 9-hectare meadow with "
  "late-summer grasses before mowing, a forest edge about 0.6 km away; the bank edge falls away on the right", 0.6, "P2"),
 ("meadow", "high", 60, 12.4, "4th floor", "the open 9-hectare meadow seen from above, the edge of the high bank falling to "
  "the river on the right, a forest edge about 0.9 km away", 0.9, "P2"),
 ("yard", "low", 330, 5.2, "2nd floor", "the apple orchard at eye level, gravel paths, the front gardens and facades of "
  "the three-storey townhouses about 45 m away", 0.05, "P2"),
 ("yard", "high", 330, 12.4, "4th floor", "over the orchard crowns to the green roofs of the townhouse rows, fields behind "
  "them and a forest line about 1 km away", 1.0, "P2"),
]
SIDE_RU = {"valley": "на долину", "meadow": "на луг", "yard": "во двор", "water": "на воду", "forest": "на лес",
           "street": "на улицу", "ravine": "на овраг", "park": "на парк"}
BAND_RU = {"low": "нижних этажей", "mid": "средних этажей", "high": "верхних этажей", "roof": "дома на крыше"}
def view_caption(band):
    return f"Иллюстрация вида с {BAND_RU[band]}. Фактический вид может отличаться"

for side, band, az, h, fl, lay, km, prio in VL_VIEWS:
    hh = f"{h} m above the river" if side == "valley" else f"{h} m above the ground"
    add(id=f"vl-VIEW-{side}-{band}", zhk="vl", kind="view", priority=prio, ratio="16:9", model="3d_jutsu_angles",
        refs=[f"vl-SCENE/CAM_VIEW_{side}_{band}", "vl-EXT"],
        use=f"T07 vl (presale) блок «Вид» планировок стороны {side}, полоса {band}; T08 — со старта продаж (композит с G-FRAME-premium); "
            + ("T03 vl блок «Горизонт», " if (side, band) == ("valley", "high") else "")
            + "T13 vl",
        prompt=" ".join([REF_SCENE,
            f"View photograph from the {fl}, eye height {hh}, looking {bearing_word(az)} (bearing {az}°), 35mm, level "
            f"horizon in the upper third, nothing of the building, window or railing in view.",
            f"Layout from the render: {lay}.", sun_phrase(az),
            "Keep the palette and white balance of the photograph. " + STYLE_EXT]),
        negative=NEG_VIEW,
        alt=f"Иллюстрация вида {SIDE_RU[side]} из квартир {BAND_RU[band]} ЖК «Высокий луг»",
        caption=view_caption(band), focus=[0.5, 0.45], horizonY=0.33,
        camera=cam(az, h, 35, -5.5), sun=SUN_AM, crops=["win:3:2", "win:21:9"],
        notes=f"horizonKm ≈ {km} (сверить с медианой view.horizonKm 10-data по стороне/полосе; расхождение > 30 % — правка текста до генерации). ≤ 1 ретрая.")

add(id="V1", zhk="vl", kind="video", priority="P1", ratio="16:9", model="kling3_0", refs=["vl-EXT"],
    use="T01 hero-видео ≥ 64em, после ввода, 3 цикла → кроссфейд в <picture> (40-motion)",
    prompt=("Locked-off camera on a tripod, no camera movement, zoom or rotation. Only nature moves: meadow grass and apple "
            "trees sway gently in a light breeze, thin morning haze drifts slowly over the river, soft clouds drift to the "
            "right. The houses are perfectly rigid and unchanged. No new objects. The last frame is identical to the first. "
            "Photorealistic, calm, 24 fps."),
    negative="", focus=[0.68, 0.55], horizonY=0.62, camera=cam(320, 1.6, 24, 0, 45), sun=SUN_AM,
    notes="mode=pro, duration=5, sound=off, aspect_ratio=16:9; medias: start_image = end_image = финальный vl-EXT (после ретуши, грейда и шума 1 %). Генерировать последним в P1, при balance ≥ 2×8,75+10. ≤ 1 ретрая; «замерший» ролик → только start_image + петля xfade.")
add(id="V1-MASK", zhk="vl", kind="mask", priority="P1", ratio="16:9", model="image_decompose", refs=["vl-EXT"],
    use="Маска «жёстких» зон (фасады, стекло, кровли, павильоны, дорожки) для композита V1",
    prompt="mode=granular on the final vl-EXT; union of the building, pavilion, terrace and path layers → binary mask.",
    notes="Сначала маска движения по дисперсии кадров (0 кр., §90.12); decompose — только если маска движения не даёт SSIM фасада ≥ 0,995. Кредиты заложены.")

# vl P2
add(id="vl-DUSK", zhk="vl", kind="dusk", priority="P2", ratio="16:9", model="gpt_image_2_5", refs=["vl-EXT"],
    use="T01 переключатель «День · Вечер» (≥ 600 px; показывается, только если кадр принят), T13 vl",
    prompt=("Edit this photograph. Keep the camera, composition and every edge of every building, window, terrace, pavilion "
            "and tree exactly where they are. Change only the time of day to blue hour, 20 minutes after sunset: the sun is "
            "5 degrees below the horizon in the west-north-west, in front of the camera and to the left behind the houses; "
            "the sky turns deep clear blue with a faint warm glow low on the left; the facades are lit only by the soft sky; "
            "warm 2700 K light glows in about 40% of the windows and in two of the rooftop pavilions; small warm lights "
            "along the gravel paths; the meadow and the orchard fall into dusk."),
    negative=NEG_EDIT, alt="Визуализация: клубные дома ЖК «Высокий луг» вечером, свет в окнах",
    focus=[0.68, 0.55], horizonY=0.62, camera=cam(320, 1.6, 24, 0, 45), sun=SUN_DUSK, crops=["3:2"],
    notes="quality=high, resolution=2k. Гейт: Canny-diff контуров с vl-EXT ≤ 4 px на 1600w, иначе переключатель не выводим.")
add(id="vl-TH", zhk="vl", kind="th", priority="P2", ratio="3:2", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_TH", "vl-EXT"], use="T07 vl планировки ТХ (presale), T03 vl б.8 «Архитектура», T13",
    prompt=" ".join([REF_SCENE,
        "Eye-level photograph from the apple orchard towards a row of four three-storey townhouses, 20 m away, camera "
        "1.6 m, 24mm tilt-shift, looking north-north-west (bearing 330°): limestone and oak facades, private front gardens "
        "behind low hedges, individual entrances, planted roof terraces.", sun_phrase(330), ARCH["vl"]]),
    negative=NEG_EXT, alt="Визуализация: таунхаусы у яблоневого сада, ЖК «Высокий луг»",
    focus=[0.5, 0.55], camera=cam(330, 1.6, 24), sun=SUN_AM, crops=["4:5"], notes="≤ 1 ретрая.")
add(id="vl-ROOF", zhk="vl", kind="roof", priority="P2", ratio="3:2", model="3d_jutsu_angles",
    refs=["vl-SCENE/CAM_ROOF", "vl-EXT"], use="T07 vl планировки домов на крыше (presale), T03 vl б.8 «Архитектура», T13",
    prompt=" ".join([REF_SCENE,
        "Photograph on the planted roof terrace of the first house, camera 1.6 m above the roof, 24mm tilt-shift, looking "
        "east-south-east (bearing 120°): the single-storey glazed rooftop pavilion with bronze frames on the left, oak "
        "decking, low planting of grasses and lavender along the parapet, an outdoor table, and beyond the parapet the "
        "Moskva river valley in morning haze.", sun_phrase(120), ARCH["vl"]]),
    negative=NEG_EXT, alt="Визуализация: терраса дома на крыше с видом на долину, ЖК «Высокий луг»",
    focus=[0.45, 0.5], camera=cam(120, 53, 24), sun=SUN_AM, crops=["4:5"], notes="≤ 1 ретрая.")
add(id="vl-INT2", zhk="vl", kind="int", priority="P2", ratio="3:2", model="nano_banana_pro", refs=["vl-INT1", "vl-BOARD"],
    use="T03 vl б.9 «Отделка», T13",
    prompt=" ".join([
        "Interior photograph of the master bedroom of the same apartment, 3.6 m ceiling, camera 1.2 m, 24mm tilt-shift: a "
        "low oak bed with linen bedding faces a full-height glazed wall onto the planted terrace and the valley in morning "
        "haze; an oak wardrobe wall with flush doors, a limestone bedside shelf, a wool rug. Low morning sun from the left. "
        "The right third of the frame is calm wall.",
        "Reference 1 is the approved interior of the same apartment: keep its materials, light and grading; reference 2 "
        "shows the building's window frames.", STYLE_INT]),
    negative=NEG_INT, alt="Визуализация: спальня с видом на долину, ЖК «Высокий луг»",
    caption="Дизайн-проект за доплату. Мебель и декор не входят в стоимость",
    focus=[0.45, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5"])

def fin(z, fid, txt, alt, cap, prio="P2"):
    add(id=f"{z}-FIN-{fid}", zhk=z, kind="fin", priority=prio, ratio="3:2", model="nano_banana_pro", refs=[f"{z}-INT1"],
        use=f"T03 {z} б.9 «Отделка»: вариант «{cap.split(':')[0]}»",
        prompt=("Same photograph, same camera, composition and morning light. " + txt + " Change nothing else."),
        negative=NEG_EDIT, alt=alt, caption=cap, focus=[0.45, 0.5], camera=cam(150, 1.2, 24), sun=SUN_AM, crops=["4:5"],
        notes=f"Edit от {z}-INT1 (не от другого FIN). Наложение 50 % с INT1: контуры окон и стен совпадают.")

fin("vl", "pre", "Show this room with the pre-finish handed over by the developer: plastered and primed white walls and "
    "ceiling, a levelled screed floor, installed windows and terrace doors, no kitchen, no furniture, no light fittings.",
    "Визуализация: кухня-гостиная в предчистовой отделке, ЖК «Высокий луг»", "Предчистовая отделка: входит в стоимость")
fin("vl", "final", "Show this room with the standard finish: smooth white painted walls and ceiling, light oak engineered "
    "floor in straight planks, white skirting, simple recessed ceiling lights, installed windows and terrace doors; no "
    "kitchen, no furniture.", "Визуализация: кухня-гостиная в чистовой отделке, ЖК «Высокий луг»",
    "Чистовая отделка: за доплату")
add(id="vl-DET", zhk="vl", kind="det", priority="P2", ratio="4:5", model="nano_banana_pro", refs=["vl-EXT", "vl-BOARD"],
    use="T03 vl б.8 «Архитектура», T13",
    prompt=" ".join([
        "Close architectural detail photograph of the facade, camera 1.6 m, 50mm, looking straight up the corner of a "
        "house: honed limestone panels, a vertical oiled-oak lamella, a slim bronze-anodised window frame, the edge of a "
        "deep planted terrace with grasses spilling over.",
        "Late-August morning sun from the right at a low angle rakes across the limestone and reveals its texture.",
        REF_SAME, STYLE_EXT]),
    negative=NEG_EXT, alt="Визуализация: фрагмент фасада из известняка и дуба, ЖК «Высокий луг»",
    focus=[0.5, 0.5], camera=cam(320, 1.6, 50, 10), sun=SUN_AM)

# vl P3
add(id="vl-SUNSET", zhk="vl", kind="sunset", priority="P3", ratio="16:9", model="gpt_image_2_5", refs=["vl-EXT"],
    use="T13 vl (галерея)",
    prompt=("Edit this photograph. Keep the camera, composition and all geometry exactly. Change only the light to sunset: "
            "the sun sits 3 degrees high just beyond the left edge of the frame in the west; the facades facing the camera "
            "are in soft shadow with warm rim light on their left edges and on the rooftop pavilions; long warm light "
            "crosses the meadow from the left; clear sky with a warm gradient near the left horizon. Do not light the "
            "facades frontally."),
    negative=NEG_EDIT, alt="Визуализация: клубные дома ЖК «Высокий луг» на закате",
    focus=[0.68, 0.55], horizonY=0.62, camera=cam(320, 1.6, 24, 0, 45), sun=SUN_SET, crops=["3:2"],
    notes="quality=high, resolution=2k. Только если пул ретраев позволяет (§90.13).")
add(id="V1-DEFLICKER", zhk="vl", kind="video", priority="P3", ratio="16:9", model="video_deflicker", refs=["V1"],
    use="Страховка V1: мерцание по кромке маски", prompt="input_video = v1-comp.mp4 (5 s)",
    notes="Только если гейт SSIM природы < 0,90 или видно мерцание кромки после растушёвки 8 px.")

# ======================= 2. tz, oy, sl, sg — мастера и производные =======================
EXT_DEF = {
 "tz": dict(camaz=330, h=15, dist=220, horizonY=0.45, calm="still water",
    subj=("Low drone photograph from above the reservoir, 15 m above the water and 220 m from the shore, 24mm tilt-shift, "
          "looking north-north-west (bearing 330°). The waterfront quarter in a slight three-quarter view: the front row of "
          "three buildings along the embankment and, behind them, the back row of three, all six readable; the stone "
          "embankment, the timber pier with small moored sailing boats on the right, birch and pine groups between the buildings."),
    extra="Thin morning mist on the water, a mirror-calm surface, clean empty sky.",
    alt="Визуализация: корпуса ЖК «Тихий затон» на берегу Пестовского водохранилища, утро", subjz="buildings"),
 "oy": dict(camaz=340, h=15, dist=180, horizonY=0.45, calm="alder treetops",
    subj=("Low drone photograph from the far side of the forested ravine, 15 m above its edge and 180 m from the buildings, "
          "24mm tilt-shift, looking north-north-west (bearing 340°). The quarter stands on the opposite edge of the ravine: "
          "the front row of three buildings fully visible and one building of the back row behind them; the alder-filled "
          "ravine with a small stream in the foreground, a footpath and a timber footbridge going down into the ravine."),
    extra="Light mist in the ravine, clean empty sky.",
    alt="Визуализация: корпуса ЖК «Ольховый яр» у лесного оврага, утро", subjz="buildings"),
 "sl": dict(camaz=315, h=1.6, dist=60, horizonY=0.6, calm="gravel alley and lawn",
    subj=("Eye-level architectural photograph from the old lime-tree alley, 60 m from the main building, camera 1.6 m, 24mm "
          "tilt-shift, looking north-west (bearing 315°), slight three-quarter view. The 6-storey neoclassical building fills "
          "the right part of the frame, the 5-storey second building partly visible behind it; the garden pavilion is out of frame."),
    extra="Dew, light haze, long soft shadows of the lime trunks across the gravel, clean empty sky.",
    alt="Визуализация: клубный дом ЖК «Старые липы» в липовом парке, утро", subjz="buildings"),
 "sg": dict(camaz=320, h=1.6, dist=40, horizonY=0.6, calm="forest floor of moss and blueberry",
    subj=("Eye-level architectural photograph inside the pine forest, 40 m from a group of three club houses (two of 4 "
          "storeys and one of 5 storeys), camera 1.6 m, 24mm tilt-shift, looking north-west (bearing 320°). Tall straight "
          "Scots pine trunks frame the houses; the timber-edged forest trail enters from the lower left."),
    extra="Warm light streams between the trunks; light haze between the pines.",
    alt="Визуализация: клубные дома ЖК «Сосновая гряда» в сосновом бору, утро", subjz="houses"),
}
USE_EXT = ("T03 {z} hero (21:9 / 3:2 / 1,15); ZhkCard (T01 б.2 4:5, T02 4:3, T03 б.14 4:5); мега-меню 4:3; OG ЖК {z}; "
           "T08 блок «О ЖК» 3:2; {extra}T13 {z}")
USE_EXTRA = {"tz": "T20 tz-terrasy-5 (фолбэк — tz-INT1); ", "oy": "T20 oy-parking-30 (фолбэк для G-PARK); ",
             "sl": "T03 б.11 «Фото готового ЖК»; ", "sg": "T03 б.11 «Фото готового ЖК»; T27 /vladeltsam/ (фолбэк G-KEYS); "}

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
YARD_ALT = {"tz": "Визуализация: двор без машин в ЖК «Тихий затон», выход к воде",
            "oy": "Визуализация: двор без машин с детской площадкой, ЖК «Ольховый яр»",
            "sl": "Визуализация: липовая аллея в парке ЖК «Старые липы»",
            "sg": "Визуализация: тропа между клубными домами в бору, ЖК «Сосновая гряда»"}

for z in ["tz", "oy", "sl", "sg"]:
    d = EXT_DEF[z]
    add(id=f"{z}-EXT", zhk=z, kind="ext", priority="P1", ratio="16:9", model="nano_banana_pro", refs=["vl-EXT"],
        use=USE_EXT.format(z=z, extra=USE_EXTRA[z]),
        prompt=" ".join([d["subj"],
            zones(d["subjz"], d["calm"], "bright hazy sky seen above the pine crowns" if z == "sg" else "bright, evenly lit hazy sky"),
            "Late August, 7 a.m.: low sun from the east, 12 degrees high, behind the camera's right shoulder, raking across the "
            "facades from the right; long soft shadows fall to the left and away from the camera.", d["extra"],
            REF_STYLE, ARCH[z], STYLE_EXT]),
        negative=NEG_EXT, alt=d["alt"], focus=[0.68, 0.55], horizonY=d["horizonY"],
        camera=cam(d["camaz"], d["h"], 24, -3 if d["h"] > 10 else 0, d["dist"]), sun=SUN_AM, crops=EXT_CROPS,
        notes="Реф vl-EXT — только стиль. Протёк массинг/материалы vl → повтор без рефа (STYLE_EXT держит грейд).")
    add(id=f"{z}-AER", zhk=z, kind="aer", priority="P1", ratio="16:9", model="nano_banana_pro", refs=[f"{z}-EXT", f"{z}-BOARD"],
        use=f"T03 {z} б.4 «Концепция» и б.5 «Генплан» (иллюстрация), T12 {z} лид-кадр, T13; источник плит видов (реф)",
        prompt=" ".join([
            f"Aerial photograph from a drone 130 m above the ground, 45 degrees down, 35mm, looking {bearing_word(d['camaz'])} "
            f"(bearing {d['camaz']}°).", AER_LAYOUT[z],
            "Late-August morning sun from the east, 12 degrees high, behind the camera's right shoulder; long soft shadows "
            "fall to the left and away from the camera. Light haze.", REF_SAME, ARCH[z], STYLE_EXT]),
        negative=NEG_EXT, alt=f"Визуализация: квартал ЖК {NAME[z]} с высоты",
        camera=cam(d["camaz"], 130, 35, -45, 130), sun=SUN_AM, crops=["3:2", "4:5", "21:9"])
    add(id=f"{z}-YARD", zhk=z, kind="yard", priority="P1", ratio="3:2", model="nano_banana_pro", refs=[f"{z}-EXT", f"{z}-BOARD"],
        use=f"T03 {z} б.6 «Двор и холл»" + (", б.11 «Фото готового ЖК»" if z in ("sl", "sg") else "") + ", T13",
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
        "through the glass doors from the left.", "Визуализация: входной холл с ресепшеном, ЖК «Тихий затон»"),
 "oy": ("oy-LOBBY", "lobby", "Interior photograph of a bright entrance vestibule, camera 1.2 m, 24mm tilt-shift: a light "
        "terrazzo floor, walls of light clay brick and white plaster, an oak bench, a row of plain oak-fronted mailboxes "
        "without any numbers, a glazed door to the courtyard and a separate door to a stroller room. Soft morning daylight "
        "from the glazing.", "Визуализация: вестибюль подъезда, ЖК «Ольховый яр»"),
 "sl": ("sl-POOL", "amen", "Interior photograph of the swimming pool inside the classical garden pavilion, camera 1.2 m, "
        "24mm tilt-shift: a calm 20 m pool lined with pale stone, a light limestone surround, tall arched windows with thin "
        "bronze-toned frames along the left wall opening onto the lime park, a coffered white ceiling, two teak loungers, "
        "nobody in the water. Low morning sun enters through the arched windows and draws long patterns on the stone and the water.",
        "Визуализация: бассейн во флигеле в парке, ЖК «Старые липы»"),
}
for z, (sid, kind, txt, alt) in LOBBY.items():
    add(id=sid, zhk=z, kind=kind, priority="P1", ratio="3:2", model="nano_banana_pro", refs=["vl-LOBBY", f"{z}-BOARD"],
        use=f"T03 {z} б.6 «Двор и холл»" + (" (сервис: бассейн)" if z == "sl" else "") + ", T13",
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
        "Визуализация: кухня-гостиная с угловой террасой и видом на водохранилище, ЖК «Тихий затон»",
        "Чистовая отделка за доплату. Мебель и декор не входят в стоимость",
        "T03 tz б.9 «Отделка» (чистовая), T20 tz-terrasy-5 обложка 3:2, T13"),
 "oy": (160, "Interior photograph of the kitchen-living room of a compact two-room apartment with a combined kitchen-living "
        "room, on the 5th floor, 2.95 m ceilings, camera 1.2 m, 24mm tilt-shift. Two 2.1 m-high windows in graphite frames "
        "and a French balcony look into the tops of alder trees in the forested ravine. Finish included in the price: light "
        "oak-look laminate floor, warm white walls, a white kitchen with a wood-look worktop, simple ceiling lights; light "
        "staging: a small dining table, two chairs, a sofa. Soft morning daylight from the left of the windows.",
        "Визуализация: кухня-гостиная с видом на лесной овраг, ЖК «Ольховый яр»",
        "Чистовая отделка входит в стоимость. Мебель и декор не входят",
        "T03 oy б.9 «Отделка» (чистовая в цене), T13"),
 "sl": (135, "Interior photograph of the living room of a three-bedroom apartment on the 5th floor of a neoclassical club "
        "house, 3.4 m ceilings with a fine plaster cornice, camera 1.2 m, 24mm tilt-shift. Three tall 2.8 m windows with "
        "thin bronze-toned frames and French balconies look into the crowns of old lime trees. Design project: wide oak "
        "parquet in a herringbone pattern, warm white walls with simple panel mouldings, a limestone fireplace, linen sofas, "
        "a brass floor lamp, oak bookcases with a few plain books without titles. Morning light from the left of the windows.",
        "Визуализация: гостиная с камином и видом на липовый парк, ЖК «Старые липы»",
        "Дизайн-проект за доплату. Мебель и декор не входят в стоимость",
        "T03 sl б.9 «Отделка» (дизайн-проект), T13"),
 "sg": (110, "Interior photograph of the kitchen-living room of a club house apartment on the 3rd floor, 3.0 m ceilings, "
        "camera 1.2 m, 24mm tilt-shift. A wide 2.4 m-high window in dark-bronze frames looks straight into the trunks and "
        "crowns of tall Scots pines. Finish included in the price: oak engineered floor, warm white walls, an oak-and-white "
        "kitchen with a stone worktop; light staging: a round oak table, four chairs, a linen sofa. Morning sun from the left "
        "streams between the pine trunks and lays soft stripes on the floor.",
        "Визуализация: кухня-гостиная с видом на сосны, ЖК «Сосновая гряда»",
        "Чистовая отделка входит в стоимость. Мебель и декор не входят",
        "T03 sg б.9 «Отделка» (чистовая в цене), T13"),
}
for z, (waz, txt, alt, cap, use) in INT1.items():
    add(id=f"{z}-INT1", zhk=z, kind="int", priority="P1", ratio="3:2", model="nano_banana_pro", refs=["vl-INT1", f"{z}-BOARD"],
        use=use, prompt=" ".join([txt, REF_INT, STYLE_INT]), negative=NEG_INT, alt=alt, caption=cap,
        focus=[0.45, 0.5], camera=cam(waz, 1.2, 24), sun=SUN_AM, crops=["4:5", "21:9"])

INT2 = {
 "tz": "a bedroom of the same apartment: a low oak bed with grey linen facing a tall window onto the reservoir, a white wardrobe wall",
 "oy": "a bedroom of the same apartment: a simple oak bed with white linen, a window onto alder treetops, a light wardrobe",
 "sl": "the master bedroom of the same apartment: an upholstered bed, tall windows with French balconies onto the lime crowns, panel mouldings",
 "sg": "a bedroom of the same apartment: an oak bed with linen bedding, a wide window onto the pine trunks, a wool rug",
}
for z, txt in INT2.items():
    add(id=f"{z}-INT2", zhk=z, kind="int", priority="P3", ratio="3:2", model="nano_banana_pro", refs=[f"{z}-INT1", f"{z}-BOARD"],
        use=f"T03 {z} б.9 «Отделка», T13",
        prompt=" ".join([f"Interior photograph of {txt}; camera 1.2 m, 24mm tilt-shift, soft morning daylight from the left.",
                         "Reference 1 is the approved interior of the same apartment: keep its finish, materials, light and grading.",
                         STYLE_INT]),
        negative=NEG_INT, alt=f"Визуализация: спальня, ЖК {NAME[z]}", caption="Мебель и декор не входят в стоимость",
        focus=[0.45, 0.5], camera=cam(INT1[z][0], 1.2, 24), sun=SUN_AM, crops=["4:5"],
        notes="Только если пул ретраев позволяет (§90.13).")

add(id="sg-TH", zhk="sg", kind="th", priority="P1", ratio="3:2", model="nano_banana_pro", refs=["sg-EXT", "sg-BOARD"],
    use="T08t (3 лота ТХ sg), T07 sg планировки ТХ, T03 sg б.8 «Архитектура», T13",
    prompt=" ".join([
        "Eye-level photograph of a row of six three-storey clinker townhouses at the edge of the pine forest, 25 m away, "
        "camera 1.6 m, 24mm tilt-shift, looking north-west (bearing 320°): individual entrances with small porches, private "
        "front gardens behind low stone walls, flat roofs with green edges, tall pines behind the row.",
        sun_phrase(320), REF_SAME, ARCH["sg"], STYLE_EXT]),
    negative=NEG_EXT, alt="Визуализация: ряд таунхаусов у соснового бора, ЖК «Сосновая гряда»",
    focus=[0.5, 0.55], camera=cam(320, 1.6, 24), sun=SUN_AM, crops=["4:5"])

add(id="tz-PIER", zhk="tz", kind="amen", priority="P2", ratio="3:2", model="nano_banana_pro", refs=["tz-EXT", "tz-BOARD"],
    use="T03 tz б.4 «Концепция» (набережная 900 м, пирс на 24 лодки), T13",
    prompt=" ".join([
        "Eye-level photograph from the embankment promenade, camera 1.6 m, 24mm tilt-shift, looking north-north-east "
        "(bearing 20°) along the timber pier with small moored sailing boats, larch decking and simple steel bollards; the "
        "stone-and-larch embankment curves away, the sand-brick buildings stand softly behind birches on the left.",
        sun_phrase(20), "Thin morning mist on the water. Two or three small distant figures seen from behind, under 5% of the "
        "frame height, are allowed.", REF_SAME, ARCH["tz"], STYLE_EXT]),
    negative=NEG_EXT, alt="Визуализация: набережная и пирс для лодок, ЖК «Тихий затон»",
    focus=[0.5, 0.55], camera=cam(20, 1.6, 24), sun=SUN_AM, crops=["4:5", "21:9"])

fin("tz", "pre", "Show this room with the pre-finish handed over by the developer: plastered and primed white walls and "
    "ceiling, a levelled screed floor, installed windows and the terrace door, no kitchen, no furniture, no light fittings.",
    "Визуализация: кухня-гостиная в предчистовой отделке, ЖК «Тихий затон»", "Предчистовая отделка: входит в стоимость")
fin("sl", "shell", "Show this room in shell condition as handed over without finish: bare concrete walls and ceiling, a rough "
    "concrete floor, installed windows and French balconies, no cornice, no mouldings, no fireplace, no furniture.",
    "Визуализация: квартира без отделки, ЖК «Старые липы»", "Без отделки: так квартира передаётся")

for z in ["sl", "sg"]:
    add(id=f"{z}-RR", zhk=z, kind="rr", priority="P2", ratio="16:9", model="nano_banana_pro", refs=[f"{z}-EXT"],
        use=f"T03 {z} б.11 «Фото готового ЖК»: слайдер M22 «Визуализация до строительства ↔ сейчас» (пара с {z}-EXT)",
        prompt=("Same photograph, same camera and composition. Turn it into the pre-construction marketing visualisation of "
                "the same project: young 3 m trees with thin crowns, freshly laid lawn, spotless new facades, idealised even "
                "light. Do not change the architecture, the camera or the horizon."),
        negative=NEG_EDIT, alt=f"Визуализация до начала строительства, ЖК {NAME[z]}",
        caption="В демо оба кадра созданы ИИ. В реальном проекте — фото сданного дома",
        focus=[0.68, 0.55], horizonY=EXT_DEF[z]["horizonY"], camera=cam(EXT_DEF[z]["camaz"], EXT_DEF[z]["h"], 24),
        sun=SUN_AM, crops=["3:2"], notes="Edit от EXT. Наложение 50 %: контуры зданий совпадают (≤ 4 px на 1600w).")

# ---------- виды tz, oy, sl, sg ----------
FLOORH = {"tz": 3.45, "oy": 3.3, "sl": 3.7, "sg": 3.45}
BAND_FLOOR = {"tz": {"low": 2, "mid": 5, "high": 8}, "oy": {"low": 2, "mid": 5, "high": 8},
              "sl": {"low": 2, "high": 5}, "sg": {"low": 2, "high": 4}}
ORD = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th", 6: "6th", 7: "7th", 8: "8th", 9: "9th"}
VIEWS = {
 "tz": [("water", 120, "P1", {
          "high": ("the embankment promenade and the pier at the bottom of the frame, the whole reservoir with small wooded "
                   "islands, the far shore and low hills about 7 km away", 7),
          "mid": ("over the embankment trees: a bay, the open reservoir and a wooded shore about 4 km away", 4),
          "low": ("between birch trunks on the embankment: a calm bay of the reservoir and its opposite wooded shore about "
                  "1.4 km away", 1.4)}),
        ("forest", 210, "P2", {
          "high": ("over the canopy of a mixed birch-and-pine forest to a distant tree line about 1.5 km away", 1.5),
          "mid": ("the forest edge across a lawn, tops of birches at eye level, deeper forest about 200 m", 0.2),
          "low": ("a lawn and a mixed birch-and-pine forest edge about 80 m away", 0.08)}),
        ("yard", 300, "P2", {
          "high": ("the car-free courtyard far below: lawns, a playground, paths; the roofs of the opposite row and the "
                   "forest beyond", 0.07),
          "mid": ("the courtyard from above: lawns, birch groups, a playground; the sand-brick facade of the opposite "
                  "building about 50 m away", 0.06),
          "low": ("the courtyard at tree level: young birches, a playground with timber equipment, paths; the opposite "
                  "building about 50 m away", 0.05)}),
        ("street", 30, "P2", {
          "high": ("over a quiet residential street to fields and a tree line about 1.5 km away", 1.5),
          "mid": ("the street from above: young lime trees, a wide pavement, a low commercial building opposite, fields "
                  "beyond about 0.5 km", 0.5),
          "low": ("a quiet tree-lined residential street with a wide pavement and young lime trees, ground-floor shop "
                  "windows opposite without any signage, a few distant generic cars without badges", 0.03)})],
 "oy": [("ravine", 160, "P1", {
          "high": ("over the alder canopy filling the 14-hectare ravine to the opposite slope, fields and a distant forest "
                   "line about 3 km away", 3),
          "mid": ("into the ravine at the level of the first alder crowns: the stream glinting below and the opposite "
                  "forested slope about 1.5 km away", 1.5),
          "low": ("the edge of the ravine about 60 m away: alder trunks and undergrowth, the slope dropping away", 0.06)}),
        ("park", 250, "P2", {
          "high": ("over a small public park to low suburban roofs and a tree line about 1 km away", 1.0),
          "mid": ("the park from above: young maples, paths, a playground; a school building with a sports ground about "
                  "400 m away", 0.4),
          "low": ("a small public park with young maples, paths and a playground about 100 m away", 0.1)}),
        ("yard", 340, "P2", {
          "high": ("the car-free courtyard far below with a playground and a sports court; the roofs of the opposite row", 0.07),
          "mid": ("the courtyard from above: playground, sports court, young trees; the two-tone brick facade opposite "
                  "about 50 m away", 0.06),
          "low": ("the courtyard at tree level: playground, benches, young alders; the opposite building about 50 m away", 0.05)}),
        ("street", 70, "P2", {
          "high": ("over the street to a tree line about 1.2 km away", 1.2),
          "mid": ("the street from above: young trees, a wide pavement, shops on the ground floor opposite; fields "
                  "beyond about 0.4 km", 0.4),
          "low": ("a quiet street with young trees and a wide pavement, ground-floor shop windows opposite without any "
                  "signage, a few distant generic cars without badges", 0.03)})],
 "sl": [("park", 135, "P1", {
          "high": ("into and over the crowns of old lime trees: alleys and lawns of the 6-hectare park, meadows and a "
                   "distant tree line about 1.8 km away", 1.8),
          "low": ("the trunks of old lime trees of the alley about 30 m away, gravel, clipped hedges", 0.03)}),
        ("yard", 315, "P2", {
          "high": ("the inner garden court from above: gravel, lawn, topiary; the second building about 40 m away", 0.06),
          "low": ("the inner garden court at eye level: gravel, lawn, topiary, the second building about 40 m away", 0.04)})],
 "sg": [("forest", 110, "P1", {
          "high": ("into the pine crowns at mid-height: straight trunks receding into the forest, glimpses about 600 m deep", 0.6),
          "low": ("Scots pine trunks about 40 m away, a moss and blueberry floor, the timber-edged trail", 0.04)}),
        ("yard", 290, "P2", {
          "high": ("over the path to the green-edged roofs of neighbouring clinker houses between pine crowns", 0.05),
          "low": ("between the club houses: a path, pines and the neighbouring clinker house about 40 m away", 0.04)})],
}
LANDSCAPE = {
 "tz": "Landscape: a wide calm reservoir, wooded shores of birch and pine, morning mist on the water.",
 "oy": "Landscape: a deep ravine filled with alders, a small stream, mixed forest on the opposite slope, fields beyond.",
 "sl": "Landscape: an old lime-tree park with straight alleys and lawns, mature canopy about 22 m high.",
 "sg": "Landscape: a tall Scots pine forest, straight trunks, a moss floor, sunlight between the trunks.",
}
for z, sides in VIEWS.items():
    for side, az, prio, bands in sides:
        order = ["high", "mid", "low"] if "mid" in bands else ["high", "low"]
        for band in order:
            lay, km = bands[band]
            fl = BAND_FLOOR[z][band]
            h = round((fl - 1) * FLOORH[z] + 1.6, 1)
            sid = f"{z}-VIEW-{side}-{band}"
            use = f"T08 вкладка «Вид» лотов {z} стороны {side}, полоса {band} (композит с {FRAME[z]})"
            if prio == "P1" and band == "high":
                use += f"; T03 {z} блок «Горизонт»"
            use += f"; T13 {z}"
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
            add(id=sid, zhk=z, kind="view", priority=prio, ratio="16:9", model="nano_banana_pro", refs=refs, use=use,
                prompt=prompt, negative=NEG_VIEW,
                alt=f"Иллюстрация вида {SIDE_RU[side]} из квартир {BAND_RU[band]} ЖК {NAME[z]}",
                caption=view_caption(band), focus=[0.5, 0.45], horizonY=0.33, camera=cam(az, h, 35, -5.5), sun=SUN_AM,
                crops=["win:3:2", "win:21:9"],
                notes=(f"horizonKm ≈ {km} (сверить с 10-data). " +
                       ("Верхняя полоса: NB Pro по AER." if band == "high" else f"Edit от {z}-VIEW-{side}-high напрямую (не цепочкой mid → low).")))

# ---------- стройка tz, oy ----------
BLD = {
 "tz": {"front": [("K1", 9, 85, 5), ("K2", 8, 80, 5), ("K3", 9, 75, 5)],
        "back": [("K4", 9, 55, 7), ("K5", 8, 50, 7), ("K6", 7, 45, 7)], "hidden": [],
        "site": "the embankment promenade is unfinished, with stacked larch boards and a temporary fence along the water",
        "camaz": 330, "h": 15, "dist": 220},
 "oy": {"front": [("K1", 9, 55, 6), ("K2", 7, 55, 6), ("K3", 6, 60, 6)],
        "back": [("K4", 9, 20, 5)], "hidden": [("K5", 8, 15, 5), ("K6", 6, 10, 5)],
        "site": "the path into the ravine is fenced off; the forest of the ravine is untouched",
        "camaz": 340, "h": 15, "dist": 180},
}
def art(n):
    return "an" if n in (8, 11, 18) else "a"

def stage(p, n):
    if p < 10:
        return "an excavated pit with a concrete foundation slab and rebar starter bars"
    if p < 50:
        k = max(1, min(n, round(n * (p - 10) / 40)))
        if k >= n:
            return f"a bare monolithic concrete frame topped out at {n} storeys, no facade yet"
        return f"a bare monolithic concrete frame at {k} of {n} storeys with formwork on top"
    if p < 65:
        m = round(n * (p - 50) / 15)
        f = (f"brick facade laid on the lower {m} storeys and unglazed window openings above" if m >= 1
             else "no facade brickwork yet and unglazed openings")
        return f"a concrete frame topped out at {n} storeys with {f}, green safety mesh on the scaffolding"
    if p < 80:
        return (f"{art(n)} {n}-storey building with a finished brick facade, windows being glazed and scaffolding with green "
                "safety mesh over the top two storeys")
    if p < 95:
        return f"a finished {n}-storey building with complete facade and glazing, scaffolding removed"
    return f"a completed {n}-storey building"
def cranes(ps):
    c = sum(1 for p in ps if p < 65)
    return 0 if c == 0 else (1 if c <= 2 else 2)

for z, b in BLD.items():
    for m in [4, 3, 2, 1]:
        back = 4 - m
        fr = [stage(p - inc * back, n) for _, n, p, inc in b["front"]]
        bk = [stage(p - inc * back, n) for _, n, p, inc in b["back"]]
        allb = b["front"] + b["back"] + b["hidden"]
        ps = [p - inc * back for _, n, p, inc in allb]
        c = cranes(ps)
        crane = ("no tower cranes" if c == 0 else ("one tower crane with a plain boom" if c == 1
                 else "two tower cranes with plain booms"))
        pct = ", ".join(f"{k} {p - inc * back}%" for k, n, p, inc in allb)
        backtxt = ("The back row — " + "; ".join(bk) + ".") if len(bk) > 1 else ("Behind them, the visible back-row building — " + bk[0] + ".")
        ref2 = ("" if m == 4 else f" Reference 2 shows the same site one month later: keep crane, site cabin and fence "
                f"positions consistent with it; every building must be slightly less complete than in reference 2.")
        prompt = (f"Same photograph, same camera, composition, sky and morning light. Show the construction site: the front "
                  f"row, from left to right — {fr[0]}; {fr[1]}; {fr[2]}. {backtxt} {crane[0].upper() + crane[1:]}; "
                  f"a row of white site cabins near the site road; a neat site fence; bare soil and gravel site roads "
                  f"instead of lawns and paths; {b['site']}. Keep the late-summer trees outside the site, the "
                  f"{'water' if z == 'tz' else 'ravine'} and the sky unchanged." + ref2)
        add(id=f"{z}-BUILD-{m}", zhk=z, kind="build", priority="P1" if m == 4 else "P2", ratio="16:9",
            model="nano_banana_pro", refs=[f"{z}-EXT"] + ([] if m == 4 else [f"{z}-BUILD-{m + 1}"]),
            use=(f"T11 {z} месяц {m} из 4 (1 = самый ранний)" + ("; T03 {z} б.11 «Стройка», T01 б.6 «Стройка», T24 хаб".format(z=z) if m == 4 else "")),
            prompt=prompt, negative=NEG_EDIT,
            alt=f"ИИ-изображение: ход строительства ЖК {NAME[z]}",
            caption="ИИ-изображение, не реальная съёмка",
            focus=[0.6, 0.55], horizonY=EXT_DEF[z]["horizonY"], camera=cam(b["camaz"], b["h"], 24, -3, b["dist"]),
            sun=SUN_AM, crops=["3:2"],
            notes=(f"Готовность по корпусам (умолчание, сверить с ConstructionUpdate 10-data, при расхождении — пересобрать "
                   f"фразы по §90.11): {pct}. Edit от {z}-EXT" + ("" if m == 4 else f", реф 2 — {z}-BUILD-{m + 1}") +
                   ". alt дополняется стадией и датой из данных (зона complex)."))

# ======================= 3. Общие (G-*) =======================
FRAME_TXT = {
 "premium": ("a slim bronze-anodised window frame (#5A4636)", "a light oak window sill", "the edge of a natural linen curtain",
             "Interior edge of a premium living room"),
 "business": ("a graphite window frame (#3A3D3F)", "a light stone window sill (#CFC8BB)", "the edge of a light linen curtain",
              "Interior edge of a bright living room"),
}
for k, (frm, sill, cur, room) in FRAME_TXT.items():
    add(id=f"G-FRAME-{k}", zhk=None, kind="frame", priority="P1", ratio="16:9", model="nano_banana_pro", refs=[],
        use=("Рама для композита «Вид из окна»: " + ("vl, sl" if k == "premium" else "tz, oy, sg") + "; не публикуется отдельно"),
        prompt=(f"{room} at window height, camera 1.4 m, 35mm, straight verticals, looking straight at a floor-to-ceiling "
                f"window. {frm[0].upper() + frm[1:]} runs vertically at the right edge, occupying 8–12% of the frame width, and "
                f"horizontally at the top between 12% and 17% of the frame height; {sill} crosses the bottom between 84% and "
                f"88% of the frame height with a strip of floor below it; {cur} hangs at the left edge, 6–9% of the width. "
                f"Soft morning daylight lights the frame and the sill. Everything seen through the glass — the whole area "
                f"inside the frame — is flat, uniform chroma green (#00FF00) without reflections, gradients or shadows."),
        negative=NEG_FRAME, alt="", focus=[0.58, 0.5], camera=cam(None, 1.4, 35), sun=SUN_AM,
        notes="Ключ #00FF00 → альфа, despill в import-media. Поля рамы держат кропы 21:9 (полоса 11,6–88,4 %) и 3:2 (фокус x 0,58).")

add(id="G-OFFICE", zhk=None, kind="gen", priority="P1", ratio="3:2", model="nano_banana_pro", refs=["vl-LOBBY"],
    use="T27 /kontakty/, /zapis-na-prosmotr/, /partneram/; T01 б.8 и T03 б.13 «Офис и запись»",
    prompt=" ".join([
        "Interior photograph of the Moscow sales office of a residential developer, camera 1.2 m, 24mm tilt-shift: a calm "
        "gallery-like room with a large white architectural model of a riverside quarter on a low oak plinth, without any "
        "labels; a limestone floor, oak shelving with facade material samples, a long oak table with four chairs, a "
        "floor-to-ceiling window onto a quiet boulevard with lime trees. Soft morning daylight from the window on the left. "
        "No people, no screens, no signage.",
        "Match only the photographic style, light and grading of reference 1.", STYLE_INT]),
    negative=NEG_INT, alt="Визуализация: офис продаж «Окоём» с макетом квартала",
    focus=[0.5, 0.5], camera=cam(None, 1.2, 24), sun=SUN_AM, crops=["4:5", "21:9"])

GEN_P2 = [
 ("G-MAKET", "T27 /o-kompanii/ лид-кадр, T01 б.5 «Архитектура и подход»",
  "Close photograph of the hands and forearms of an architect adjusting a white cardboard model of four-storey houses on "
  "a layered contour terrain model, on an oak table; tracing paper with abstract pencil lines (no readable text), a pencil "
  "and a plain scale ruler without numbers; only the hands and forearms are visible, no faces, natural relaxed fingers. "
  "Soft morning daylight from the left, 50mm, shallow depth of field.",
  "Визуализация: руки архитектора и макет квартала", ["vl-LOBBY"], NEG_INT.replace("No people. ", "No faces. ")),
 ("G-PARK", "T26 /parking-i-kladovye/, T20 oy-parking-30 обложка",
  "Photograph of a clean, newly finished underground car park of a residential building, camera 1.4 m, 24mm tilt-shift: "
  "a light grey epoxy floor with painted white parking bay lines without numbers, white columns, linear LED lighting, "
  "two wall-mounted electric-vehicle chargers without any logos, wide driving aisle, no cars. Even, calm light.",
  "Визуализация: подземный паркинг жилого дома", ["vl-LOBBY"], NEG_INT),
 ("G-STOR", "T26 /parking-i-kladovye/ (кладовые)",
  "Photograph of a clean corridor with storage rooms in the basement of a residential building, camera 1.4 m, 24mm "
  "tilt-shift: a row of identical light grey steel doors without numbers or plates, a light grey floor, linear LED "
  "lighting, one door open showing an empty storage room with simple shelving. Even, calm light.",
  "Визуализация: коридор с кладовыми в подземном этаже", ["vl-LOBBY"], NEG_INT),
 ("G-COM", "T25 /kommercheskaya-nedvizhimost/ лид-кадр",
  "Eye-level photograph of a ground-floor commercial unit in a sand-brick residential building, camera 1.6 m, 24mm "
  "tilt-shift: a tall glazed shopfront with graphite frames, an empty bright white-box interior visible through the "
  "glass, a wide paved pavement with young lime trees, no signage, no people. Late-August morning sun from behind the "
  "camera's right shoulder.",
  "Визуализация: коммерческое помещение на первом этаже жилого дома", ["tz-EXT", "tz-BOARD"], NEG_EXT),
]
for sid, use, txt, alt, refs, neg in GEN_P2:
    add(id=sid, zhk=None, kind="gen", priority="P2", ratio="3:2", model="nano_banana_pro", refs=refs, use=use,
        prompt=" ".join([txt, "Match only the photographic style, light and grading of reference 1." if len(refs) == 1
                         else "Reference 1 shows the building's facade; reference 2 its materials.",
                         STYLE_INT if sid != "G-COM" else STYLE_EXT]),
        negative=neg, alt=alt, focus=[0.5, 0.5], camera=cam(None, 1.4, 24 if sid != "G-MAKET" else 50), sun=SUN_AM if sid in ("G-MAKET", "G-COM") else None,
        crops=["4:5"])
add(id="G-KEYS", zhk=None, kind="gen", priority="P3", ratio="3:2", model="nano_banana_pro", refs=["vl-INT1"],
    use="T27 /vladeltsam/ лид-кадр (фолбэк sg-YARD)",
    prompt=" ".join(["Close photograph of a hand holding a set of new apartment keys with a plain leather tag without any "
                     "text above an oak table, a soft window light from the left, 50mm, shallow depth of field; only the "
                     "hand is visible.", "Match only the photographic style, light and grading of reference 1.", STYLE_INT]),
    negative=NEG_INT.replace("No people. ", "No faces. "), alt="Визуализация: ключи от новой квартиры",
    focus=[0.5, 0.5], camera=cam(None, 1.2, 50), sun=SUN_AM, crops=["4:5"], notes="Только если пул позволяет.")

# ---------- проверки ----------
ids = [s["id"] for s in shots]
assert len(ids) == len(set(ids)), "dup ids"
idset = set(ids)
for s in shots:
    for r in s["refs"]:
        base = r.split("/")[0]
        assert base in idset, (s["id"], r)
P = {"P1": 0, "P2": 0, "P3": 0}
for s in shots:
    P[s["priority"]] += s["credits"]
total = sum(P.values())
mvp = sum(s["credits"] for s in shots if s["mvp"])
assert mvp <= 200 and total <= 290, (mvp, total)
views = [s for s in shots if s["kind"] == "view"]
assert len(views) == 39, len(views)
assert sum(1 for s in views if s["priority"] == "P1") == 13

with open(OUT_JSON, "w", encoding="utf-8") as f:
    json.dump(shots, f, ensure_ascii=False, indent=1)
    f.write("\n")

# ---------- сводка для md ----------
lines = []
lines.append(f"P1 {P['P1']} | P2 {P['P2']} | P3 {P['P3']} | total {total} | mvp {mvp} | n={len(shots)}")
cnt = {}
for s in shots:
    cnt.setdefault(s["priority"], 0)
    if s["model"] not in ("local:sharp", "3d_jutsu_scene") and s["kind"] not in ("video", "mask"):
        cnt[s["priority"]] += 1
lines.append(f"stills per prio {cnt}")
bymodel = {}
for s in shots:
    bymodel.setdefault(s["model"], [0, 0])
    bymodel[s["model"]][0] += 1
    bymodel[s["model"]][1] += s["credits"]
lines.append(f"by model {bymodel}")
byz = {}
for s in shots:
    k = (s["zhk"] or "G", s["priority"])
    byz[k] = byz.get(k, 0) + s["credits"]
lines.append(f"by zhk {sorted(byz.items())}")
lines.append("")
for s in shots:
    refs = ", ".join(s["refs"]) if s["refs"] else "—"
    model = {"nano_banana_pro": "NB Pro", "3d_jutsu_angles": "angles", "gpt_image_2_5": "gpt edit", "kling3_0": "Kling pro",
             "image_decompose": "decompose", "video_deflicker": "deflicker", "local:sharp": "sharp", "3d_jutsu_scene": "bpy"}[s["model"]]
    cr = ("%g" % s["credits"]).replace(".", ",")
    lines.append(f"| `{s['id']}` | {s['priority']} | {s['ratio']} | {model} | {refs} | {cr} | {s['use']} |")
with open(OUT_MD, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
print("\n".join(lines[:5]))
