## Keep the full-detail GLB as child LOD0 so it is visible in the editor.
## Assign the other two GLBs in the inspector. All three share the same origin.
## Distances are in world units. The small dead zone avoids toggling at a boundary.
extends Node3D

@export var middle_model: PackedScene
@export var far_model: PackedScene
@export_range(0.1, 1000, 0.1, "or_greater") var middle_distance := 10.0
@export_range(0.1, 1000, 0.1, "or_greater") var far_distance := 24.0
@export_range(0, 0.25, 0.01) var hysteresis := 0.04
@export var play_motion := true
@export var automatic := true

var level := -1
var models: Array[Node3D] = []
var _players: Array[AnimationPlayer] = []
var _elapsed := 0.0

func _ready() -> void:
	var full := get_node_or_null("LOD0") as Node3D
	if not full or not middle_model or not far_model:
		push_error("Retrovisor needs a LOD0 child and two assigned GLBs.")
		set_process(false)
		return
	for model: Node3D in [full, middle_model.instantiate(), far_model.instantiate()]:
		model.hide()
		if model != full:
			add_child(model)
		models.append(model)
		var players := model.find_children("*", "AnimationPlayer", true, false)
		var player: AnimationPlayer = null if players.is_empty() else players[0] as AnimationPlayer
		if player:
			for clip in player.get_animation_list():
				if clip != "RESET":
					# One clock drives the visible level. Changing mesh never rewinds the clip.
					player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
					player.play(clip)
					break
		_players.append(player)
	show_level(0)

func _process(delta: float) -> void:
	if level < 0:
		return
	if automatic:
		var camera := get_viewport().get_camera_3d()
		if camera:
			at_distance(global_position.distance_to(camera.global_position))
	if play_motion and _players[level]:
		set_motion_time(_elapsed + delta)

func at_distance(distance: float) -> void:
	var middle := middle_distance * (1.0 - hysteresis if level >= 1 else 1.0 + hysteresis)
	var far := maxf(far_distance, middle_distance) * (1.0 - hysteresis if level == 2 else 1.0 + hysteresis)
	show_level(2 if distance >= far else (1 if distance >= middle else 0))

func show_level(index: int) -> void:
	if index == level or index < 0 or index >= models.size():
		return
	if level >= 0:
		models[level].hide()
	level = index
	models[level].show()
	set_motion_time(_elapsed)

func set_motion_time(seconds: float) -> void:
	_elapsed = seconds
	if level < 0:
		return
	var player := _players[level]
	if player and player.is_playing() and player.current_animation_length > 0.0:
		player.seek(fposmod(seconds, player.current_animation_length), true)
