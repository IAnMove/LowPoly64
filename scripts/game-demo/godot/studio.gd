## The scene and its lighting are independent of the three exported meshes.
## See retrovisor/game_asset.gd to reuse the distance switch in a game.
extends Node3D

const MINT := Color("78efd3")
const ICE := Color("eaf3ff")
const MUTED := Color("a8bfd6")
const SLATE := Color("213044")

var catalog: Array
var item: Dictionary
var asset
var camera := Camera3D.new()
var plinth := Node3D.new()
var label := Label.new()
var stats := Label.new()
var status := Label.new()
var motion: Button
var choices: Array[Button] = []
var overrides: Array[Button] = []
var yaw: float
var pitch: float
var distance := 2.45
var selection := -1
var last_level := -1

func _ready() -> void:
	catalog = JSON.parse_string(FileAccess.get_file_as_string("res://catalog.json"))
	_stage()
	_controls()
	select_asset(0)

func select_asset(index: int) -> void:
	if asset:
		asset.free()
	item = catalog[index]
	selection = index
	choices[index].button_pressed = true
	label.text = item.label
	asset = load("res://retrovisor/" + item.id + ".tscn").instantiate()
	add_child(asset)
	plinth.scale = Vector3.ONE * item.scale
	motion.visible = item.stats[0].animations > 0
	motion.text = "Pausar"
	last_level = -1
	force_detail(-1)
	_reset_view()

func force_detail(index: int) -> void:
	overrides[index + 1].button_pressed = true
	asset.automatic = index == -1
	if index != -1:
		asset.show_level(index)
	_update_camera()

func _reset_view() -> void:
	yaw = item.yaw
	pitch = item.pitch
	distance = 2.45
	_update_camera()

func _update_camera() -> void:
	var target := Vector3.UP * float(item.height) * 0.47
	var direction := Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
	camera.position = target + direction * distance * float(item.scale)
	camera.look_at(target)
	if asset.automatic:
		asset.at_distance(asset.global_position.distance_to(camera.global_position))
	_refresh()

func _refresh() -> void:
	if last_level == asset.level:
		return
	last_level = asset.level
	var data: Dictionary = item.stats[last_level]
	stats.text = "%d triángulos    ·    %d %s    ·    1 material" % [
		data.triangles, data.batches, "malla" if data.batches == 1 else "mallas"]
	status.text = "LOD %d    /    %d px" % [last_level, data.atlas]

func _zoom(factor: float) -> void:
	distance = clampf(distance * factor, 1.2, 9.5)
	_update_camera()

func _pause() -> void:
	asset.play_motion = not asset.play_motion
	motion.text = "Pausar" if asset.play_motion else "Reanudar"

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		yaw -= event.relative.x * 0.008
		pitch = clampf(pitch + event.relative.y * 0.007, 0.04, 1.35)
		_update_camera()
	elif event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			_zoom(0.9)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_zoom(1.0 / 0.9)
	elif event is InputEventMagnifyGesture and event.factor > 0.0:
		_zoom(1.0 / event.factor)
	elif event is InputEventKey and event.pressed and not event.echo:
		if event.keycode >= KEY_1 and event.keycode <= KEY_4:
			select_asset(event.keycode - KEY_1)
		elif event.keycode == KEY_R:
			_reset_view()

func _stage() -> void:
	camera.fov = 32
	add_child(camera)
	camera.current = true
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("849dbb")
	sky_material.sky_horizon_color = Color("ecf5ff")
	sky_material.ground_horizon_color = Color("c2d4ed")
	sky_material.ground_bottom_color = Color("283545")
	var env := Environment.new()
	env.sky = Sky.new()
	env.sky.sky_material = sky_material
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("111c2c")
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("dce9ff")
	env.ambient_light_energy = 0.34
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	_light(Vector3(-48, -32, 0), Color("fff3dc"), 0.51, true)
	_light(Vector3(-20, 54, 0), Color("bad9ff"), 0.19)
	_light(Vector3(-30, 152, 0), Color("cbe4ff"), 0.38)
	add_child(plinth)
	_disc(0.86, 0.061, 0, Color("1e2b40"))
	_disc(0.852, 0.009, -0.061, MINT)
	_disc(0.86, 0.063, -0.07, Color("172232"))

func _light(angles: Vector3, tint: Color, energy: float, shadows := false) -> void:
	var light := DirectionalLight3D.new()
	light.rotation_degrees = angles
	light.light_color = tint
	light.light_energy = energy
	light.shadow_enabled = shadows
	light.directional_shadow_max_distance = 55
	light.shadow_bias = 0.04
	add_child(light)

func _disc(radius: float, height: float, top: float, tint: Color) -> void:
	var cylinder := CylinderMesh.new()
	cylinder.radial_segments = 120
	cylinder.top_radius = radius
	cylinder.bottom_radius = radius
	cylinder.height = height
	var surface := StandardMaterial3D.new()
	surface.albedo_color = tint
	surface.roughness = 0.83
	cylinder.material = surface
	var mesh := MeshInstance3D.new()
	mesh.mesh = cylinder
	mesh.position.y = top - height / 2.0
	plinth.add_child(mesh)

func _controls() -> void:
	var canvas := CanvasLayer.new()
	add_child(canvas)
	var ramp := GradientTexture2D.new()
	ramp.fill_to = Vector2.DOWN
	ramp.height = 512
	ramp.gradient = Gradient.new()
	ramp.gradient.offsets = PackedFloat32Array([0.0, 0.08, 0.26, 0.77, 0.87, 1.0])
	ramp.gradient.colors = PackedColorArray([
		Color("0b1626cc"), Color("0b162668"), Color("0b162600"),
		Color("0b162600"), Color("0b16268f"), Color("0b1626ee"),
	])
	var shade := TextureRect.new()
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.texture = ramp
	shade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	canvas.add_child(shade)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var stack := VBoxContainer.new()
	canvas.add_child(stack)
	stack.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 32)
	stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stack.add_theme_constant_override("separation", 12)
	var top := _row(stack)
	_text(top, Label.new(), "RETROVISOR", 24, MINT)
	_text(top, Label.new(), "   /   GODOT 4", 15, MUTED)
	top.add_spacer(false)
	var group := ButtonGroup.new()
	for i in catalog.size():
		choices.append(_button(top, catalog[i].label, select_asset.bind(i), group))
	_text(stack, label, "", 32, ICE)
	_text(stack, stats, "", 17, MUTED)
	stack.add_spacer(false).mouse_filter = Control.MOUSE_FILTER_IGNORE
	var lower := _row(stack)
	_text(lower, status, "", 19, MINT)
	lower.add_spacer(false)
	motion = _button(lower, "Pausar", _pause)
	_button(lower, "Centrar", _reset_view)
	var footer := _row(stack)
	_text(footer, Label.new(), "Arrastra para girar    ·    Rueda para acercar o alejar", 16, MUTED)
	footer.add_spacer(false)
	var details := ButtonGroup.new()
	for i in 4:
		overrides.append(_button(footer, ["Auto", "Cerca", "Media", "Lejos"][i], force_detail.bind(i-1), details))

func _row(stack: VBoxContainer) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	stack.add_child(row)
	return row

func _text(parent: Control, field: Label, value: String, size: int, color: Color) -> void:
	field.text = value
	field.add_theme_color_override("font_color", color)
	field.add_theme_font_size_override("font_size", size)
	parent.add_child(field)

func _button(row: HBoxContainer, title: String, action: Callable, group: ButtonGroup = null) -> Button:
	var button := Button.new()
	button.text = title
	button.toggle_mode = group != null
	button.button_group = group
	button.pressed.connect(action)
	button.add_theme_font_size_override("font_size", 17)
	for state in ["normal", "hover", "pressed", "hover_pressed"]:
		var active: bool = state.ends_with("pressed")
		var style := StyleBoxFlat.new()
		style.bg_color = MINT if active else (Color("314967") if state == "hover" else SLATE)
		style.set_corner_radius_all(7)
		style.content_margin_top = 9
		style.content_margin_bottom = 9
		style.content_margin_left = 17
		style.content_margin_right = 17
		button.add_theme_stylebox_override(state, style)
		var key: String = "font_color" if state == "normal" else "font_" + state + "_color"
		button.add_theme_color_override(key, Color("0d1e2b") if active else ICE)
	row.add_child(button)
	return button
