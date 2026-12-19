"""Run in a separate Blender process with --background --factory-startup --disable-autoexec."""
import json
from pathlib import Path
import subprocess
import tempfile

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
BRIDGE = HERE / "object-bridge.mjs"
if not BRIDGE.exists():
    BRIDGE = HERE.parent / "object-bridge.mjs"
BASIS = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def close(a, b):
    return max(abs(x - y) for x, y in zip(a, b, strict=True)) < 0.00015


def matrix(values):
    rows = [values[i:i+4] for i in range(0, 16, 4)]
    return BASIS @ Matrix(rows).transposed() @ BASIS.transposed()


def check_batches(objects, compiled, receipt, samples, times):
    # Consult the ranges in the file, independently of Blender's handling
    # of nested extras. Check the real imported vertices at rest and in motion.
    data = Path(receipt["files"]["glb"]).read_bytes()
    doc = json.loads(data[20:20+int.from_bytes(data[12:16], "little")])
    ranges = {n["name"]: n["extras"]["retrovisor_parts"] for n in doc["nodes"] if "mesh" in n}
    parts = {p["id"]: p for p in compiled["pieces"]}
    assert sorted(p["id"] for group in ranges.values() for p in group) == sorted(parts)
    meshes = [o for o in objects if o.type == "MESH"]
    assert len(meshes) == receipt["stats"]["batches"] == len(ranges)
    assert sum(len(o.data.polygons) for o in meshes) == compiled["triangles"]
    assert len({o.active_material for o in meshes}) == 1
    nodes = meshes[0].active_material.node_tree.nodes
    images = [node for node in nodes if node.type == "TEX_IMAGE"]
    assert images and all(n.image.packed_file for n in images)
    if compiled["design"]["finish"] == "ps3":
        assert any(n.type == "NORMAL_MAP" for n in nodes)
    pairs = []
    for ob in meshes:
        assert ob.data.uv_layers
        for item in ranges[ob.name.split(".")[0]]:
            key = item["id"]
            src = parts[key]["mesh"]
            assert item["triangles"] == len(src["triangles"])
            # Include both ends of each range even for repeated copies.
            for j in {0, len(src["triangles"])//2, len(src["triangles"])-1}:
                face = ob.data.polygons[item["firstTriangle"]+j]
                for vi, local in zip(face.vertices, src["triangles"][j], strict=True):
                    x, y, z = src["vertices"][local]
                    pairs.append((ob, vi, key, Vector((x, -z, y))))
    scene = bpy.context.scene
    for sample in samples["frames"]:
        number = round(sample["time"] * scene.render.fps, 6)
        scene.frame_set(int(number), subframe=number % 1)
        poses = dict(zip(samples["pieces"], sample["matrices"], strict=True))
        matrices = {key: matrix(poses.get(key, p["transform"]["matrix"])) for key, p in parts.items()}
        for ob, vi, key, point in pairs:
            assert close(ob.matrix_world @ ob.data.vertices[vi].co, matrices[key] @ point), (key, vi, number)
    print("MATCH GAME", compiled["name"], len(parts), "pieces", len(meshes), "meshes", len(times), "poses")


def check_lods(master, receipts, pieces, times):
    # The silhouette may change. The transform tracks at every distance
    # must still put the moving islands at the exact same world poses.
    scene = bpy.context.scene
    original = {ob.name.split(".")[0]: ob for ob in master if ob.type == "MESH"}
    previous = sum(len(ob.data.polygons) for ob in original.values())
    for lod, receipt in enumerate(receipts, 1):
        scene.frame_set(0)
        existing = set(bpy.data.objects)
        filename = receipt["files"]["glb"]
        assert bpy.ops.import_scene.gltf(filepath=filename) == {"FINISHED"}
        imported = set(bpy.data.objects) - existing
        meshes = {ob.name.split(".")[0]: ob for ob in imported if ob.type == "MESH"}
        assert meshes.keys() == original.keys()
        total = sum(len(ob.data.polygons) for ob in meshes.values())
        assert total == receipt["stats"]["triangles"] <= previous
        assert receipt["stats"]["atlas"] <= 2048 >> lod
        assert receipt["stats"]["pieces"] == len(pieces)
        for t in times:
            frame = round(t * scene.render.fps, 6)
            scene.frame_set(int(frame), subframe=frame % 1)
            for name, ob in meshes.items():
                target = original[name].matrix_world
                assert all(close(r, w) for r, w in zip(ob.matrix_world, target, strict=True))
        print("MATCH LOD", lod, total, "triangles", len(times), "poses")
        previous = total


def check(design, folder, animate=True, game=False):
    # All vertex and matrix lists below are independent test oracles. A model
    # only needs the export request and its small file receipt.
    queries = [
        {"op": "compile", "design": design, "keep": True},
        {"op": "exportGLB", "options": {"animation": animate, "game": game}, "summary": True},
    ]
    with subprocess.Popen(["node", str(BRIDGE), "--output-dir", str(folder)],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True, encoding="utf-8", shell=False) as bridge:
        def request(msg):
            bridge.stdin.write(json.dumps({"version": 1, **msg}) + "\n")
            bridge.stdin.flush()
            out = json.loads(bridge.stdout.readline())
            assert out["ok"], out
            return out
        compiled, receipt = [request(msg) for msg in queries]
        duration = compiled["joints"][0]["seconds"] if compiled["joints"] else 0
        times = [duration * i / 32 for i in range(33)] if animate and duration else [0]
        samples = request({"op": "sampleMotion", "options": {"times": times}})
        levels = []
        if game and duration:
            for lod in (1, 2):
                levels.append(request({"op": "exportGLB", "options": {"game": True, "lod": lod}, "summary": True}))
        bridge.stdin.close()
        assert bridge.wait(timeout=45) == 0

    scene = bpy.context.scene
    scene.render.fps = 160
    scene.render.fps_base = 1
    scene.frame_set(0)
    existing = set(bpy.data.objects)
    assert bpy.ops.import_scene.gltf(filepath=receipt["files"]["glb"]) == {"FINISHED"}
    added = set(bpy.data.objects) - existing
    if game:
        check_batches(added, compiled, receipt, samples, times)
        check_lods(added, levels, compiled["pieces"], times)
        return
    meshes = {ob["retrovisor_id"]: ob for ob in added if ob.type == "MESH"}
    joints = [ob for ob in added if ob.get("retrovisor_role") == "joint"]
    assert len(meshes) == compiled["pieceCount"] == receipt["stats"]["pieces"]
    assert len(joints) == len(compiled["joints"]) == receipt["stats"]["joints"]
    assert sum(len(o.data.polygons) for o in meshes.values()) == compiled["triangles"]
    assert all(bool(o.animation_data and o.animation_data.action) == animate for o in joints)
    rest = {p["id"]: p for p in compiled["pieces"]}
    scene.frame_set(0)
    for control in joints:
        x, y, z = control["retrovisor_pivot"]
        assert close(control.matrix_world.translation, (x, -z, y))
        target = control["retrovisor_target"]
        match = next(j for j in compiled["joints"] if j["target"] == target and close(j["pivot"], (x, y, z)))
        assert match["axis"] == control["retrovisor_axis"]
        assert close(match["range"], control["retrovisor_range"])
        assert set(match["pieces"]) == {o["retrovisor_id"] for o in control.children_recursive if o.type == "MESH"}
    painted = {m["id"] for m in compiled["materials"] if m.get("texture")}
    textured = set()
    for key, ob in meshes.items():
        low, high = (rest[key]["bounds"][k] for k in ("min", "max"))
        points = [ob.matrix_world @ v.co for v in ob.data.vertices]
        assert close([min(p[k] for p in points) for k in range(3)], (low[0], -high[2], low[1])), key
        assert close([max(p[k] for p in points) for k in range(3)], (high[0], -low[2], high[1])), key
        if rest[key]["material"] in painted:
            assert ob.data.uv_layers
            tex = next(n for n in ob.active_material.node_tree.nodes if n.type == "TEX_IMAGE")
            assert tex.image.packed_file and tex.interpolation == "Closest"
            textured.add(tex.image)
    assert len(textured) == receipt["stats"]["textures"]
    for sample in samples["frames"]:
        number = round(sample["time"] * scene.render.fps, 6)
        scene.frame_set(int(number), subframe=number % 1)
        moving = dict(zip(samples["pieces"], sample["matrices"], strict=True))
        for key, ob in meshes.items():
            wanted = matrix(moving.get(key, rest[key]["transform"]["matrix"]))
            assert all(close(r, w) for r, w in zip(ob.matrix_world, wanted, strict=True)), (key, number, ob.matrix_world, wanted)
    print("MATCH GLB", compiled["name"], len(meshes), "pieces", len(joints), "pivots", len(times), "poses")


if __name__ == "__main__":
    assert bpy.app.background, "Run this check in a fresh background process."
    with tempfile.TemporaryDirectory() as output:
        for name in ("locomotive", "walker", "chest", "windmill"):
            check({"template": name}, output)
        display = {"name": "Panel", "program": "style(arcade)\nbody=box(2,2,.4)\nvideo=crt() | front(body) | hinge(2s,y,edge_left,-85)"}
        check(display, output)
        check(display, output, animate=False)
        check({**display, "program": "finish(psx)\n" + display["program"]}, output)
        luna = HERE / "examples" / "flash-luna.json"
        if luna.is_file():
            check(json.loads(luna.read_text(encoding="utf-8")), output)
        else:
            plans = HERE.parents[1] / "src" / "data" / "psx" / "object-plans.json"
            check(json.loads(plans.read_text(encoding="utf-8"))["flash-luna"]["design"], output)
        check({"name": "Lift", "program": "style(aether)\nbase=box(1,.2,1)\ngem=crystal() | on(base) | lift(2s,y,self,.7)"}, output)
        for example_name in ("lamp-motion", "flash-lamp-fold", "flash-fox", "flash-explorer"):
            example = HERE / "examples" / (example_name + ".json")
            if example.is_file():
                print("Checking", example_name)
                check(json.loads(example.read_text(encoding="utf-8")), output)
        for name in ("game-mareas", "game-kestrel", "game-lucerna"):
            example = HERE / "examples" / (name + ".json")
            if example.is_file():
                check(json.loads(example.read_text(encoding="utf-8")), output, game=True)
    print("OK Retrovisor direct GLB", bpy.app.version_string)
