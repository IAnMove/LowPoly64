"""Inspect an embedded GLB exported by Retrovisor in a clean Blender process.

Run with --background --factory-startup --disable-autoexec --python-exit-code 1.
After '--' pass the GLB and optionally a local JSON measurement specification.
The first run lists nodes. The second samples the selected parts of the clip.
Results go in a fresh directory next to the GLB. No scene files are rewritten.
"""

import argparse
import hashlib
import json
import math
import re
import struct
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


if not bpy.app.background:
    raise RuntimeError("Run from the command line in a separate background process.")

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("model", type=Path)
parser.add_argument("checks", type=Path, nargs="?")
args = parser.parse_args(
    sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
)
path = args.model.resolve(strict=True)
if not path.is_file() or path.suffix.lower() != ".glb":
    parser.error("Provide a local GLB file.")
cfg = {}
if args.checks:
    cfg = json.loads(args.checks.read_text(encoding="utf-8-sig"))
    if not isinstance(cfg, dict) or not cfg.get("carrier"):
        parser.error("The check file must specify a non-empty carrier.")
    if "shelf" in cfg and "passage" not in cfg:
        parser.error("A shelf check needs a passage and its fixed shell.")
    if any(
        h.get("limb") not in ("rightHand", "leftHand") for h in cfg.get("hands", [])
    ):
        parser.error("Use rightHand or leftHand.")
data = path.read_bytes()
if (
    len(data) < 20
    or data[:4] != b"glTF"
    or data[16:20] != b"JSON"
    or struct.unpack_from("<II", data, 4) != (2, len(data))
):
    parser.error("Invalid GLB header.")
glb = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
if any(
    "uri" in entry for field in ("buffers", "images") for entry in glb.get(field, [])
):
    parser.error("Only GLBs with embedded binary data are supported.")
if len(glb.get("animations", [])) > 1:
    parser.error("Use a single animation clip for these measurements.")
key = path.stem
output = Path(tempfile.mkdtemp(prefix=key + "-inspection-", dir=path.parent))
print("AUDIT", "results", output)


def save(suffix, obj):
    text = json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False)
    (output / (suffix.lstrip("-") + ".json")).write_text(text + "\n", encoding="utf-8")


if cfg:
    save("checks", cfg)
duration = max(
    (
        glb["accessors"][s["input"]]["max"][0]
        for a in glb.get("animations", [])
        for s in a["samplers"]
    ),
    default=0,
)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 30
sc.render.fps_base = 1.0
assert "FINISHED" in bpy.ops.import_scene.gltf(filepath=str(path))
sc.frame_set(0)
objects = list(sc.objects)
indices = {o: i for i, o in enumerate(objects)}


def xyz(v):
    return [round(c, 7) for c in [v.x, v.z, -v.y]]


def meshes(group):
    return [o for o in [group, *group.children_recursive] if o.type == "MESH"]


def named(name):
    if type(name) is int and 0 <= name < len(objects):
        return objects[name]
    if not isinstance(name, str) or not name:
        raise ValueError(f"Unknown node {name!r}")
    if "/" in name:
        a, b = name.rsplit("/", 1)
        options = named(a).children_recursive
    else:
        b = name
        options = objects
    exact = [o for o in options if o.name == b]
    if not exact:
        exact = [o for o in options if re.sub(r"\.\d{3}$", "", o.name) == b]
    if len(exact) != 1:
        raise Exception(
            "Expected one " + name + " got " + str([o.name for o in exact][:10])
        )
    return exact[0]


save(
    "-nodes",
    [
        dict(
            idx=i,
            name=o.name,
            parent=indices.get(o.parent),
            pos=xyz(o.matrix_world.translation),
            type=o.type,
        )
        for i, o in enumerate(objects)
    ],
)
if not cfg:
    print("AUDIT", key, "mesh list only", len(objects), "seconds", duration)
    sys.exit(0)


def bundle(ids):
    if not isinstance(ids, list):
        ids = [ids]
    return list(dict.fromkeys(m for name in ids for m in meshes(named(name))))


def vertices(o):
    return [o.matrix_world @ v.co for v in o.data.vertices]


def surface(parts):
    coords = []
    polygons = []
    for o in parts:
        n = len(coords)
        coords += vertices(o)
        polygons += [tuple(n + i for i in p.vertices) for p in o.data.polygons]
    if not coords or not polygons:
        raise ValueError("A selected node has no mesh triangles")
    return BVHTree.FromPolygons(coords, polygons), coords


def distance(shape, hand):
    a, va = shape
    b, vb = hand
    inside = 0
    nearest = math.inf
    for v in vb:
        p, n, i, d = a.find_nearest(v)
        nearest = min(nearest, d)
        if n.dot(v - p) < -1e-6:
            inside = max(inside, d)
    cross = bool(a.overlap(b))
    if cross:
        nearest = 0
    else:
        nearest = min(nearest, min(b.find_nearest(v)[3] for v in va))
    # A distant neighbouring surface can have a misleading closest
    # normal. Only estimate penetration when triangle contact is seen.
    return nearest, inside if cross else 0, cross


def center(points):
    return Vector(
        [
            (max(v[i] for v in points) + min(v[i] for v in points)) * 0.5
            for i in range(3)
        ]
    )


def corners(parts):
    return [o.matrix_world @ Vector(v) for o in parts for v in o.bound_box]


def maxdiff(a, b):
    return max(((v - w).length for v, w in zip(a, b)), default=0)


def mm(d):
    return round(d * 1000, 4)


def travel(path):
    steps = [(p - q).length for p, q in zip(path[1:], path)]
    delta = Vector(
        [max(v[i] for v in path) - min(v[i] for v in path) for i in range(3)]
    )
    return dict(
        start=xyz(path[0]),
        middle=xyz(path[len(path) // 2]),
        spanMm=[mm(abs(v)) for v in xyz(delta)],
        distanceMm=mm(sum(steps)),
        maxFromStartMm=mm(max((v - path[0]).length for v in path)),
        seamMm=mm((path[-1] - path[0]).length),
        maxStepMm=mm(max(steps, default=0)),
    )


def fingers(actor, key):
    nodes = []
    for o in actor.children:
        m = re.match(
            "^(Palma|Base de la mano|Dorso|Dedo|Nudillo|Pulgar|Yema|Pulpejo|Falange|Índice|Eminencia)_([0-9]+)",
            o.name,
        )
        if m:
            nodes.append((int(m[2]), o, m[1]))
    nodes.sort(key=lambda t: t[0])
    palms = [(i, o) for i, o, name in nodes if name == "Palma"]
    assert len(palms) == 2, actor.name + " has " + str(len(palms)) + " palms"
    right = key == "rightHand"
    return palms[0 if right else 1][1], [
        m for i, o, _ in nodes if (i < palms[1][0]) == right for m in meshes(o)
    ]


samples = 120 if duration else 0
# Compare actual vertices of the moving piece to one rigid translation, including
# distal cargo. Measuring the pivot alone would miss a remote lever.
carrier = bundle(cfg["carrier"])
if not carrier:
    raise ValueError("The chosen carrier has no mesh")
anchor = named(cfg["reference"]) if "reference" in cfg else None
moving = bundle(cfg.get("cargo", []))
static = bundle(cfg.get("stationary", []))
if set(static).intersection(carrier + moving):
    raise ValueError("A mesh cannot be both stationary and moving")
feet = list(
    dict.fromkeys(
        m
        for a in cfg.get("people", [])
        for o in named(a).children
        if o.name.startswith("Suela")
        for m in meshes(o)
    )
)
hands = []
for item in cfg.get("hands", []):
    palm, parts = fingers(named(item["actor"]), item["limb"])
    hands.append(
        dict(
            spec=item,
            palm=palm,
            parts=parts,
            contact=bundle(item["touch"]),
            exclude=bundle(item.get("checkAlso", [])),
            positions=[],
            gaps=[],
            depths=[],
            otherGaps=[],
            cross=0,
            steps=0,
            seam=0,
            rel=[],
            hits={},
        )
    )
# Secondary check at the first pose. This is the vertical void above a
# nominated level deck, not proof of load-bearing contact or stability.
deck = bundle(cfg.get("deck", []))
clearance = None
if deck and moving:
    floor = [v for o in deck for v in vertices(o)]
    load = [v for o in moving for v in vertices(o)]
    z = max(v.z for v in floor)
    if cfg.get("innerDeck"):
        # The four walls, rim and bottom are a single mesh. Shoot
        # through the centre of its open top to measure the inner floor.
        origin = center(floor)
        origin.z = z + 0.125
        hit = surface(deck)[0].ray_cast(origin, Vector((0, 0, -1)))[0]
        assert hit is not None and hit.z < z - 0.0001
        z = hit.z
    clearance = dict(
        levelMm=mm(z),
        lowestMm=mm(min(v.z for v in load)),
        gapMm=mm(min(v.z for v in load) - z),
    )
frames = []
carrierPath = []
slip = [0, 0, 0, 0, 0, 0]


def corners_motion(parts):
    return [v for o in parts for v in vertices(o)]


def shifted(points, delta):
    return [v + delta for v in points]


def local(points, matrix):
    return [matrix @ p for p in points]


def part_name(m):
    return str(indices[m.parent or m]) + ": " + (m.parent or m).name


def by_mm(x):
    return [mm(v) for v in xyz(x)]


# Check the area behind the moving panel using the supplied horizontal
# outward normal, in editor X/Z coordinates. Probe only the nominated shell.
def passage_spec(data):
    n = Vector((data["normal"][0], -data["normal"][1], 0)).normalized()
    side = Vector((n.y, -n.x, 0))
    assert n.length > 0.99
    panel = corners_motion(bundle(data["panel"]))
    fixed = bundle(data["shell"])
    assert not set(fixed).intersection(carrier + moving)
    height = min(v.z for v in panel), max(v.z for v in panel)
    # Some clips start with the panel open. Locate the measurement grid
    # at its closed position; never change the exported pose or time.
    if "closedBottom" in data:
        height = data["closedBottom"], data["closedBottom"] + height[1] - height[0]
    edge = min(v.dot(side) for v in panel), max(v.dot(side) for v in panel)
    face = max(v.dot(n) for v in panel)
    lo, hi = edge
    a, b = height
    a = max(a, data.get("bottom", a))
    assert a < b and lo < hi
    cols, rows = 55, 17
    # When a panel also moves outwards, start the rays in front of its
    # most advanced position, keeping the same endpoint behind the opening.
    advance = data.get("advance", 0)

    def ray_origin(x, y):
        return side * x + n * (face + 0.10 + advance) + Vector((0, 0, y))

    probes = [
        [
            ray_origin(
                lo + (hi - lo) * (j + 0.5) / cols,
                a + (b - a) * (0.1 + 0.8 * i / (rows - 1)),
            )
            for i in range(rows)
        ]
        for j in range(cols)
    ]
    # Optional independent probes in the margins outside the panel. Keep
    # the main 55x17 grid unchanged for comparisons with older trials.
    edges = []
    if data.get("openingWidth", 0) > hi - lo:
        margin = (data["openingWidth"] - (hi - lo)) * 0.25
        for x in [lo - margin, hi + margin]:
            edges.extend(ray_origin(x, a + (b - a) * k) for k in [0.2, 0.5, 0.8])
    labels = (
        {indices[named(k)]: surface(bundle(k))[0] for k in data["shell"]}
        if data.get("contactNodes")
        else {}
    )
    wall = surface(fixed)[0]

    def test():
        gate = surface(carrier + moving)[0]
        closed, blocked = 0, 0
        span, clear, free = 0, 0, 0
        for line in probes:
            count = 0
            for origin in line:
                hit = gate.ray_cast(origin, -n, 0.70 + advance)[0] is not None
                stop = wall.ray_cast(origin, -n, 0.70 + advance)[0] is not None
                closed += hit
                blocked += stop
                count += not hit and not stop
            free += count
            clear = clear + 1 if count == rows else 0
            span = max(span, clear)
        hits = bool(gate.overlap(wall))
        extra = (
            dict(nodes=[k for k, s in labels.items() if hits and gate.overlap(s)])
            if labels
            else {}
        )
        if edges:
            extra["uncoveredEdges"] = sum(
                gate.ray_cast(q, -n, 0.70 + advance)[0] is None
                and wall.ray_cast(q, -n, 0.70 + advance)[0] is None
                for q in edges
            )
        return dict(
            openWidthMm=mm(span * (hi - lo) / cols),
            blockedByDoor=closed,
            blockedByShell=blocked,
            freeRays=free,
            cross=hits,
            **extra,
        )

    return dict(
        columns=cols,
        rows=rows,
        rays=cols * rows,
        doorWidthMm=mm(hi - lo),
        distanceBeyondFaceMm=600,
        probeHeightMm=[mm(a + 0.1 * (b - a)), mm(b - 0.1 * (b - a))],
    ), test


if "passage" in cfg:
    probe, inspect_opening = passage_spec(cfg["passage"])
    if "step" in cfg["passage"]:
        stepTop = max(v.z for v in corners_motion(bundle(cfg["passage"]["step"])))
        threshold = min(v.z for v in corners_motion(carrier))
        probe["stepGapMm"] = mm(threshold - stepTop)
if "shelf" in cfg:
    shelfZ = max(p.z for p in corners_motion(bundle(cfg["shelf"]["deck"])))
    shelf = []
    for body, handle in cfg["shelf"]["pairs"]:
        cup = surface(bundle(body))
        grip = surface(bundle(handle))
        gap, _, cross = distance(cup, grip)
        centre = center(cup[1])
        shelf.append(
            dict(
                body=body,
                handle=handle,
                center=xyz(centre),
                bottomGapMm=mm(min(p.z for p in cup[1]) - shelfZ),
                handleGapMm=mm(gap),
                joined=cross,
            )
        )
        if cfg["shelf"].get("hollow"):
            # How far do the handle vertices enter the inner cavity?
            # Only for a vertical hollow surface of revolution, not a closed solid.
            depths = []
            for pt in grip[1]:
                origin = Vector((centre.x, centre.y, pt.z))
                delta = pt - origin
                if delta.length < 1e-6:
                    continue
                hit, normal, _, radius = cup[0].ray_cast(
                    origin, delta.normalized(), 2.0
                )
                if hit is None or normal.dot(delta) >= 0:
                    continue
                depths.append(max(0, radius - delta.length))
            assert depths
            shelf[-1]["insideMm"] = mm(max(depths))
# Additional test driven by an oblique view. Test the actual moving item
# (incl. grips and payload) against the participating actors' torsos.
torsos = {
    a: [m for o in named(a).children if o.name.startswith("Cuerpo_") for m in meshes(o)]
    for a in cfg.get("people", [])
    if hands
}
assert all(torsos.values())
for i in range(samples + 1):
    t = (i / samples if samples else 0) * duration * 30
    sc.frame_set(math.floor(t), subframe=t - math.floor(t))
    points = corners_motion(carrier)
    ctr = sum(points, Vector()) / len(points)
    carrierPath.append(ctr)
    frame = dict(sample=i, time=round(t / 30, 8), center=xyz(ctr), hands=[])
    immobile = corners(static)
    shoes = corners(feet)
    load = corners(moving)
    ref = anchor.matrix_world.inverted() if anchor else None
    if not i:
        home = points
        rest = ctr
        still = immobile
        shoeRest = shoes
        payload = load
        if ref:
            relative = local(load, ref)
    offset = ctr - rest
    slip[0] = max(slip[0], maxdiff(points, shifted(home, offset)))
    slip[1] = max(slip[1], maxdiff(immobile, still))
    slip[2] = max(slip[2], maxdiff(shoes, shoeRest))
    slip[3] = max(slip[3], maxdiff(load, shifted(payload, offset)))
    if ref:
        slip[4] = max(slip[4], maxdiff(local(load, ref), relative))
    if i == samples:
        slip[5] = maxdiff(points, home)
    frame["travelMm"] = by_mm(offset)
    if "passage" in cfg:
        frame["passage"] = inspect_opening()
    if "shelf" in cfg:
        obstacles = surface(carrier + moving + bundle(cfg["passage"]["shell"]))[0]
        clear = 0
        for item in shelf:
            x, y, z = item["center"]
            n = Vector(
                (cfg["passage"]["normal"][0], -cfg["passage"]["normal"][1], 0)
            ).normalized()
            source = Vector((x, -z, y)) + n * 1.5
            if obstacles.ray_cast(source, -n, 1.5)[0] is None:
                clear += 1
        frame["visibleCenters"] = clear
        if "top" in cfg["shelf"]:
            underside = min(v.z for v in points)
            frame["uncoveredMm"] = mm(
                max(0, min(underside, cfg["shelf"]["top"]) - shelfZ)
            )
    if torsos:
        load_shape = surface(carrier + moving)[0]
        frame["torsos"] = [
            a for a, torso in torsos.items() if load_shape.overlap(surface(torso)[0])
        ]
    known = {}
    for hand in hands:
        partsKey = tuple(hand["contact"])
        if partsKey not in known:
            known[partsKey] = surface(partsKey)
        shape = known[partsKey]
        body = surface(hand["parts"])
        d, inside, cross = distance(shape, body)
        hand["positions"].append(hand["palm"].matrix_world.translation.copy())
        hand["gaps"].append(d)
        hand["depths"].append(inside)
        if ref:
            hand["rel"].append(ref @ hand["positions"][-1])
        otherCross = otherDepth = extra = None
        if hand["exclude"]:
            excluded = tuple(hand["exclude"])
            if excluded not in known:
                known[excluded] = surface(excluded)
            extra, otherDepth, otherCross = distance(known[excluded], body)
            hand["otherDepth"] = max(hand.get("otherDepth", 0), otherDepth)
            hand["otherCross"] = hand.get("otherCross", 0) + int(otherCross)
            hand["otherGaps"].append(extra)
        if cross:
            hand["cross"] += 1
            for part in partsKey:
                if body[0].overlap(surface([part])[0]):
                    p = part_name(part)
                    hand["hits"][p] = hand["hits"].get(p, 0) + 1
        if not i:
            hand["initial"] = body[1]
        else:
            hand["steps"] = max(hand["steps"], maxdiff(hand["prev"], body[1]))
            if i == samples:
                hand["seam"] = maxdiff(hand["initial"], body[1])
        hand["prev"] = body[1]
        frame["hands"].append(
            dict(
                palm=xyz(hand["positions"][-1]),
                gapMm=mm(d),
                depthMm=mm(inside),
                overlap=cross,
                otherGapMm=None if extra is None else mm(extra),
                otherOverlap=otherCross,
                otherDepthMm=None if otherDepth is None else mm(otherDepth),
            )
        )
    frames.append(frame)


def contact_report(h):
    return {
        **h["spec"],
        **travel(h["positions"]),
        "maxGapMm": mm(max(h["gaps"])),
        "minGapMm": mm(min(h["gaps"])),
        "meanGapMm": mm(sum(h["gaps"]) / len(h["gaps"])),
        "maxSignedDepthMm": mm(max(h["depths"])),
        "within15mm": sum(1 for g in h["gaps"] if g <= 0.015),
        "crossingFrames": h["cross"],
        "touching": h["hits"],
        "palmDriftLocalMm": travel(h["rel"])["maxFromStartMm"] if h["rel"] else None,
        "otherMaxGapMm": mm(max(h["otherGaps"])) if h["otherGaps"] else None,
        "otherHits": h.get("otherCross"),
        "otherDepthMm": mm(h.get("otherDepth", 0)),
        "maxVertexStepMm": mm(h["steps"]),
        "vertexSeamMm": mm(h["seam"]),
    }


result = dict(
    clearance=clearance,
    sha256=hashlib.sha256(data).hexdigest(),
    version=bpy.app.version_string,
    seconds=duration,
    samples=samples + 1,
    meshCounts=dict(
        carrier=len(carrier), cargo=len(moving), stationary=len(static), soles=len(feet)
    ),
    carrier=travel(carrierPath),
    hands=[contact_report(h) for h in hands],
    maxDeviationFromTranslationMm=mm(slip[0]),
    stationaryDriftMm=mm(slip[1]),
    footDriftMm=mm(slip[2]),
    cargoTranslationErrorMm=mm(slip[3]),
    cargoDriftLocalMm=mm(slip[4]),
    maxCarrierSeamMm=mm(slip[5]),
)
if "passage" in cfg:
    series = [row["passage"] for row in frames]
    opened, closed = (
        (0, samples // 2) if cfg["passage"].get("startsOpen") else (samples // 2, 0)
    )
    result["passage"] = {
        **probe,
        "start": series[0],
        "closed": series[closed],
        "open": series[opened],
        "middle": series[samples // 2],
        "last": series[-1],
        "widestMm": max(p["openWidthMm"] for p in series),
        "crossingFrames": sum(p["cross"] for p in series),
    }
    if cfg["passage"].get("contactNodes"):
        result["passage"]["perNode"] = {
            n: sum(n in p["nodes"] for p in series)
            for n in sorted(set(k for p in series for k in p["nodes"]))
        }
if "shelf" in cfg:
    result["shelf"] = dict(
        parts=shelf,
        topMm=mm(shelfZ),
        visibleClosed=frames[closed]["visibleCenters"],
        visibleOpen=frames[opened]["visibleCenters"],
        openIndex=opened,
        closedIndex=closed,
    )
    if "top" in cfg["shelf"]:
        result["shelf"]["uncoveredMm"] = frames[opened]["uncoveredMm"]
        result["shelf"]["openingHeightMm"] = mm(cfg["shelf"]["top"] - shelfZ)
if torsos:
    result["torsoHits"] = {a: sum(a in row["torsos"] for row in frames) for a in torsos}
save("-audit", result)
save("-samples", frames)
print(
    "AUDIT",
    key,
    "samples",
    samples + 1,
    "travel",
    result["carrier"]["spanMm"],
    "deviation",
    mm(slip[0]),
    "contacts",
    [(h["maxGapMm"], h["crossingFrames"]) for h in result["hands"]],
)
