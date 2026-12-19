"""Run with blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python verify_blender.py"""
import importlib.util
import json
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("retrovisor_example", HERE / "blender_example.py")
rv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rv)


def same(a, b, eps=0.00005):
    return max(abs(x-y) for x, y in zip(a, b, strict=True)) < eps


def bounds(obj):
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return [[func(p[i] for p in pts) for i in range(3)] for func in (min, max)]


def check_bounds(obj, expected):
    low, high = expected["min"], expected["max"]
    actual = bounds(obj)
    assert same(actual[0], (low[0], -high[2], low[1])), (obj.name, actual, expected)
    assert same(actual[1], (high[0], -low[2], high[1])), (obj.name, actual, expected)


def check(name):
    design = json.loads((HERE / "examples" / (name + ".json")).read_text(encoding="utf-8"))
    result, samples = rv.run_requests([
        {"op": "compile", "design": design, "keep": True},
        {"op": "sampleMotion", "options": {"times": [i/24 for i in range(49)]}},
    ])
    _, objects = rv.import_object(result)
    assert len(objects) == result["pieceCount"]
    assert sum(len(obj.data.polygons) for obj in objects.values()) == result["triangles"]
    for row in result["pieces"]:
        obj = objects[row["id"]]
        check_bounds(obj, row["bounds"])
        assert obj["retrovisor_id"] == row["id"]
        assert bool(obj.data.uv_layers) == ("uv" in row["mesh"])
        assert bool(obj.data.color_attributes) == ("colors" in row["mesh"])
        assert len(obj.data.materials) == 1
        tex = next(m for m in result["materials"] if m["id"] == row["material"]).get("texture")
        if tex:
            sampler = next(node for node in obj.data.materials[0].node_tree.nodes if node.type == "TEX_IMAGE")
            filtering = "Linear" if tex.get("filter") == "linear" else "Closest"
            assert sampler.interpolation == filtering and sampler.image.packed_file
            assert tuple(sampler.image.size) == (tex["width"], tex["height"])
            data = list(sampler.image.pixels)
            for x, y in [(0, 0), (1, 3), (tex["width"]//2, tex["height"]//2)]:
                step = 2 if tex["format"] == "indexed8" else 1
                code = tex["rows"][y][x*step:(x+1)*step]
                color = bytes.fromhex(tex["palette"][int(code, 16)][1:])
                start = 4 * (y*tex["width"] + x)
                assert same(data[start:start+3], [v/255.0 for v in color], 0.005), row["id"]
    rest = {k: obj.matrix_world.copy() for k, obj in objects.items()}
    rv.apply_motion(objects, samples, fps=24)
    scene = bpy.context.scene
    for frame in [1, 13, 25, 37, 49]:
        scene.frame_set(frame)
        moved = dict(zip(samples["pieces"], samples["frames"][frame-1]["matrices"], strict=True))
        for key, obj in objects.items():
            wanted = rv.matrix(moved[key]) if key in moved else rest[key]
            assert all(same(row, want) for row, want in zip(obj.matrix_world, wanted)), (key, frame)
        if name == "mount-gap-repaired" and frame == 13:
            tire = objects["tire__tire"].matrix_world
            rotor = tire.to_quaternion() @ rest["tire__tire"].to_quaternion().inverted()
            assert same(rotor @ Vector((0, 1, 0)), (0, 0, 1))
            assert objects["chassis"].animation_data is None
            assert objects["sensor"].animation_data is None
    print("MATCH", name, len(objects), result["triangles"], "moving:", len(samples["pieces"]))


for sample in ("mount-gap-repaired", "stripe-repaired", "print", "flash-trolebus", "flash-gramofono", "flash-pez",
               "flash-quiosco", "flash-quiosco-psx", "radio-fitted", "game-mareas"):
    check(sample)
print("OK Retrovisor API v1 in Blender", bpy.app.version_string)
