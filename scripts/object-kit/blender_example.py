"""Receive a Retrovisor v1 result in Blender without clearing the open scene.

Use import_object(result) in a controller. Apply sampleMotion frames only
when desired. Blender still owns the timeline, lights and render settings.
"""
import json
from pathlib import Path
import subprocess

import bpy
from mathutils import Matrix

HERE = Path(__file__).resolve().parent
# Proper rotation. No flipped winding or reflection. Convert local data and
# conjugate world transforms once so Blender +Z corresponds to Retrovisor +Y.
BASIS = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def z_up(point):
    return (point[0], -point[2], point[1])


def matrix(values):
    world = Matrix([values[i:i+4] for i in range(0, 16, 4)]).transposed()
    return BASIS @ world @ BASIS.transposed()


def linear(byte):
    s = byte / 255.0
    return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4


def indexed_texture(material, spec):
    # First row belongs at v=0. Store sRGB bytes in a packed, self-contained image.
    image = bpy.data.images.new(material.name, width=spec["width"], height=spec["height"], alpha=False)
    image.colorspace_settings.name = "sRGB"
    colors = [tuple(b / 255.0 for b in bytes.fromhex(c[1:])) + (1.0,) for c in spec["palette"]]
    step = 2 if spec["format"] == "indexed8" else 1
    image.pixels.foreach_set([v for row in spec["rows"] for i in range(0, len(row), step)
                              for v in colors[int(row[i:i+step], 16)]])
    image.update()
    image.pack()
    sample = material.node_tree.nodes.new("ShaderNodeTexImage")
    sample.image = image
    sample.interpolation = "Linear" if spec.get("filter") == "linear" else "Closest"
    return sample.outputs["Color"]


def make_material(piece, description):
    texture = description.get("texture")
    color = tuple(linear(b) for b in bytes.fromhex(piece["color"][1:])) + (1.0,)
    material = bpy.data.materials.new(piece["material"])
    material.diffuse_color = color
    material.use_nodes = True
    tree = material.node_tree
    bsdf = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = description.get("roughness", 0.85)
    bsdf.inputs["Metallic"].default_value = description.get("metalness", 0.0)
    surface = indexed_texture(material, texture) if texture else None
    if "colors" in piece["mesh"]:
        attr = tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Retrovisor"
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1.0
        mix.inputs[1].default_value = color
        if surface is not None:
            tree.links.new(surface, mix.inputs[1])
        tree.links.new(attr.outputs["Color"], mix.inputs[2])
        surface = mix.outputs[0]
    if surface is not None:
        tree.links.new(surface, bsdf.inputs["Base Color"])
        if description.get("emission", 0) > 0 and "Emission Color" in bsdf.inputs:
            tree.links.new(surface, bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = description["emission"]
    return material


def import_object(result, collection=None):
    """Import one successful compile() result. Return a parent and a stable ID map."""
    if not (result.get("ok") and result.get("version") == 1 and result.get("operation") == "compile"):
        raise ValueError("Expected a complete, successful Retrovisor v1 compilation.")
    if collection is None:
        collection = bpy.data.collections.new("Retrovisor")
        bpy.context.scene.collection.children.link(collection)
    root = bpy.data.objects.new(result["name"], None)
    root.empty_display_size = 0.2
    collection.objects.link(root)
    root["retrovisor_joints"] = json.dumps(result["joints"])
    result_map, materials = {}, {}
    descriptions = {m["id"]: m for m in result["materials"]}
    for piece in result["pieces"]:
        key, src = piece["id"], piece["mesh"]
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata([z_up(p) for p in src["vertices"]], [], src["triangles"])
        mesh.update()
        if "uv" in src:
            uv = mesh.uv_layers.new(name="UVMap")
            for loop in mesh.loops:
                uv.data[loop.index].uv = src["uv"][loop.vertex_index]
        if "colors" in src:
            tint = mesh.color_attributes.new(name="Retrovisor", type="FLOAT_COLOR", domain="POINT")
            for i, rgb in enumerate(src["colors"]):
                tint.data[i].color = (*rgb[:3], 1.0)
        desc = descriptions[piece["material"]]
        if desc.get("flatShading") is False and "normals" in src:
            for poly in mesh.polygons:
                poly.use_smooth = True
            mesh.normals_split_custom_set_from_vertices([z_up(p) for p in src["normals"]])
        mat_key = (piece["material"], "colors" in src)
        if mat_key not in materials:
            materials[mat_key] = make_material(piece, desc)
        mesh.materials.append(materials[mat_key])
        obj = bpy.data.objects.new(key, mesh)
        collection.objects.link(obj)
        obj.parent = root
        obj.rotation_mode = "QUATERNION"
        obj.matrix_basis = matrix(piece["transform"]["matrix"])
        # Blender may truncate long names or disambiguate duplicate display names.
        obj["retrovisor_id"] = key
        obj["retrovisor_part"] = piece["part"]
        result_map[key] = obj
    bpy.context.view_layer.update()
    return root, result_map


def apply_motion(objects, samples, frame_start=1.0, fps=None):
    """Key the sampled local transforms relative to the imported parent only."""
    if not (samples.get("ok") and samples.get("version") == 1 and samples.get("operation") == "sampleMotion"):
        raise ValueError("Expected a successful Retrovisor v1 sampleMotion result.")
    render = bpy.context.scene.render
    fps = fps if fps is not None else render.fps / render.fps_base
    previous = {}
    for row in sorted(samples["frames"], key=lambda r: r["time"]):
        frame = frame_start + row["time"] * fps
        for key, transform in zip(samples["pieces"], row["matrices"], strict=True):
            obj = objects[key]
            location, q, scale = matrix(transform).decompose()
            if key in previous:
                q.make_compatible(previous[key])
            previous[key] = q.copy()
            obj.location, obj.rotation_quaternion, obj.scale = location, q, scale
            for prop in ("location", "rotation_quaternion"):
                obj.keyframe_insert(data_path=prop, frame=frame)
    bpy.context.view_layer.update()


def run_requests(messages):
    """Small batch example. For a live controller reuse the pipe in example.py."""
    data = "".join(json.dumps({"version": 1, **m}) + "\n" for m in messages)
    proc = subprocess.run(["node", str(HERE / "object-bridge.mjs")], input=data, text=True,
                          encoding="utf-8", capture_output=True, check=True, timeout=90, shell=False)
    results = [json.loads(line) for line in proc.stdout.splitlines()]
    if len(results) != len(messages):
        raise RuntimeError("Incomplete bridge response.")
    for result in results:
        if result.get("ok") is False:
            raise ValueError(result["issues"])
    return results


def main():
    recipe = json.loads((HERE / "examples" / "mount-gap.json").read_text(encoding="utf-8"))
    report, result, samples = run_requests([
        {"op": "repair", "design": recipe, "keep": True, "compact": True},
        {"op": "compile"},
        {"op": "sampleMotion", "options": {"times": [frame/24 for frame in range(49)]}},
    ])
    root, objects = import_object(result)
    apply_motion(objects, samples, fps=24)
    print("Retrovisor", root.name, result["triangles"], "triangles", len(report["changes"]), "adjustments")


if __name__ == "__main__":
    main()
