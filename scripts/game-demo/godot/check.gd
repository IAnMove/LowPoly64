# Optional local check after import. Run "godot --headless --script check.gd".
extends SceneTree

var failures := 0

func _initialize() -> void:
	call_deferred("_verify")

func _require(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)

func _verify() -> void:
	var catalog: Array = JSON.parse_string(FileAccess.get_file_as_string("res://catalog.json"))
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.current = true
	_require(catalog.size() == 4, "Expected four workshop examples")
	for item: Dictionary in catalog:
		var id: String = item.id
		var packed: PackedScene = load("res://retrovisor/" + id + ".tscn")
		if not packed:
			_require(false, id + " failed to import")
			continue
		var asset = packed.instantiate()
		root.add_child(asset)
		asset.play_motion = false
		_require(asset.models.size() == 3, id + " missing a distance")
		var master: Array[Transform3D] = []
		for lod in 3:
			var model: Node3D = asset.models[lod]
			var data: Dictionary = item.stats[lod]
			var meshes := model.find_children("*", "MeshInstance3D", true, false)
			var triangles := 0
			for mesh: MeshInstance3D in meshes:
				for surface in mesh.mesh.get_surface_count():
					var arrays := mesh.mesh.surface_get_arrays(surface)
					var indices = arrays[Mesh.ARRAY_INDEX]
					triangles += int((indices.size() if indices else arrays[Mesh.ARRAY_VERTEX].size()) / 3.0)
					var material := mesh.get_active_material(surface) as StandardMaterial3D
					_require(material != null and material.albedo_texture != null, id + " color")
					if material:
						_require(material.albedo_texture.get_width() == int(data.atlas), id + " texture size")
						_require(material.normal_enabled and material.normal_texture != null, id + " normals")
						_require(material.roughness_texture != null and material.metallic_texture != null, id + " ORM")
			_require(meshes.size() == int(data.batches), id + " mesh count")
			_require(triangles == int(data.triangles), id + " triangle count")
			var joints := model.find_children("rv_joint_*", "Node3D", true, false)
			_require(joints.size() == (2 if data.animations else 0), id + " pivots")
			asset.show_level(lod)
			asset.set_motion_time(0.0)
			var base: Array[Transform3D] = []
			for joint: Node3D in joints:
				base.append(joint.global_transform)
			asset.set_motion_time(0.33)
			for i in joints.size():
				var pose: Transform3D = joints[i].global_transform
				_require(pose.origin.is_equal_approx(base[i].origin), id + " moving pivot")
				_require(not pose.basis.is_equal_approx(base[i].basis), id + " static joint")
				if lod == 0:
					master.append(pose)
				else:
					_require(pose.is_equal_approx(master[i]), id + " inconsistent pose")
			print(id, " LOD", lod, "  ", triangles, " triangles, ", meshes.size(), " meshes, ", joints.size(), " pivots")
		var mid: float = asset.middle_distance
		var far: float = asset.far_distance
		for sample in [[0.1,0],[mid * 1.01,0],[mid * 1.1,1],[mid * .99,1],[far * 1.1,2],[far * .99,2],[0.1,0]]:
			camera.position.z = sample[0]
			asset._process(0.0)
			_require(asset.level == sample[1], id + " camera distance")
			for i in 3:
				_require(asset.models[i].visible == (sample[1] == i), id + " visibility")
		asset.free()
	camera.free()
	var studio = load("res://studio.tscn").instantiate()
	root.add_child(studio)
	for i in catalog.size():
		studio.choices[i].pressed.emit()
		_require(studio.selection == i and studio.asset.level == 0, "Sample selection")
		for index in 3:
			studio.overrides[index + 1].pressed.emit()
			_require(studio.asset.level == index, "Manual level")
			_require(studio.status.text.begins_with("LOD " + str(index)), "Level label")
		studio.overrides[0].pressed.emit()
		studio._zoom(4.0)
		_require(studio.asset.level == 2, "Automatic far view")
		studio._reset_view()
		_require(studio.asset.level == 0, "Reset near view")
		if studio.motion.visible:
			studio.motion.pressed.emit()
			_require(not studio.asset.play_motion, "Pause")
	studio.free()
	print("Retrovisor - failed checks: ", failures)
	quit(1 if failures else 0)
