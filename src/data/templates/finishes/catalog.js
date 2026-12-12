// Opt in by family and ID. A new JSON file in a catalog directory must keep
// its authored geometry, palette and motion even if its names match our kits.
const stock = (ids) => new Set(ids.trim().split(/\s+/));

export const finishedModels = {
  Mobiliario: stock(`
    altar bed bench bookshelf cabinet chair desk stool table
  `),
  Naturaleza: stock(`
    bush cactus cave_entrance_cliff crystal_cluster flower giant_mushroom log mushroom palm_tree
    river_segment_corner river_segment_straight river_segment_t_junction rock stump tree
    waterfall_cliff
  `),
  Arquitectura: stock(`
    archway barn blacksmith bridge chapel column cottage dojo door fence floating_platform floor_tile
    gate gatehouse guard_tower house house_kit_corner house_kit_door house_kit_roof house_kit_wall
    house_kit_window inn library lighthouse manor observatory road_segment_corner
    road_segment_crossroad road_segment_straight road_segment_t_junction rotating_bridge shop stairs
    star_door tavern temple tower townhouse wall wall_kit_corner wall_kit_gate wall_kit_straight
    wall_kit_tower warehouse warp_pipe watermill well windmill window wizard_tower
  `),
  Props: stock(`
    barrel bomb breakable_tablet bumper button campfire cannon car_cm checkpoint chest coin crate
    crystal_switch item_box key ladder lamp-post lever portal potion pressure_plate question_block
    red_coin shield signpost spike_trap spring_pad star_pickup sword torch treasure_pile
  `),
  Comida: stock(`
    baguette banana bread_loaf burger burrito cheese_wedge cheese_wheel cherries_pair club_sandwich
    coconut croissant cupcake dragonfruit_half fig_half fried_egg grapes_bunch green_apple hot_dog
    ice_cream_cone kiwi_half lemon lime mango orange pancake_stack peach pear pineapple pink_donut
    pizza_slice plum pomegranate pretzel ramen_bowl red_apple salmon_nigiri strawberry sushi_maki taco
    watermelon_slice
  `),
  Videojuegos: stock(`
    atari_2600_console dreamcast_console dreamcast_controller dreamcast_vmu ds_cartridge
    dualshock_2_controller game_boy_advance game_boy_cartridge game_boy_color_handheld
    game_boy_handheld gamecube_console gamecube_controller gamecube_disc genesis_controller
    n64_cartridge n64_console n64_controller nes_cartridge nes_console nes_controller nintendo_3ds
    nintendo_ds ps_vita_handheld ps1_console ps1_controller ps1_memory_card ps2_console ps3_console
    psp_handheld sega_genesis_console sega_saturn_console snes_cartridge snes_console snes_controller
    switch_handheld wii_console wii_remote xbox_360_console xbox_console xbox_duke_controller
  `),
  Efectos: stock(`
    bubble_burst dust_trail energy_orb explosion_burst fire_blast ghost_trail healing_aura hit_flash
    ice_shard_burst lava_geyser lightning_strike magic_shield poison_cloud shockwave slash_arc
    smoke_puff snow_flurry sparkle_ring teleport_column water_splash
  `),
  Personajes: stock(`
    archer archer_cm bomber capture_humanoid cat chicken_cm dog guard hero knight knight_horse mage
    merchant mocap_human mouse old-sage rat squirrel star_ranger starlight_princess swordsman_cm
    villager
  `),
  PSX: stock(`
    psx_barret_ff7_reference_cm psx_black_mage_cm psx_body_mold_cm psx_cloud_ff7_kimi_cm
    psx_cloud_ff7_reference_cm psx_dragoon psx_drake_pup_cm psx_guard_v2_cm psx_hero_v2_cm
    psx_humanoid_chibi_mold_cm psx_humanoid_heavy_mold_cm psx_humanoid_heroic_mold_cm
    psx_humanoid_mold_cm psx_humanoid_slim_mold_cm psx_mecha_unit_cm psx_revenant psx_slim_guard_cm
    psx_spyro_study_cm psx_warrior
  `),
  N64: stock(`
    n64_bobomb_reference_cm n64_body_mold_cm n64_bomberman_reference_cm n64_boo_reference_cm
    n64_bub_reference_cm n64_bulbasaur_reference_cm n64_cactuar_reference_cm
    n64_charmander_reference_cm n64_chibi_ninja_cm n64_chocobo_reference_cm
    n64_cover_mascot_head_study_cm n64_cover_mascot_v1_cm n64_cover_mascot_v2_cm n64_elf_hero_cm
    n64_fenix_chick_cm n64_frogger_reference_cm n64_goemon_reference_cm n64_goomba_reference_cm
    n64_humanoid_classic_mold_cm n64_humanoid_mold_cm n64_humanoid_round_mold_cm
    n64_jigglypuff_reference_cm n64_kirby_reference_cm n64_koopa_reference_cm n64_mascot_mold_cm
    n64_moogle_reference_cm n64_pacman_reference_cm n64_pikachu_reference_cm n64_qbert_reference_cm
    n64_simple_villager_cm n64_skull_knight_cm n64_slime_reference_cm n64_snorlax_reference_cm
    n64_squirtle_reference_cm n64_toad_reference_cm n64_yoshi_reference_cm n64_yoshi_voxel_test_cm
  `),
  Monstruos: stock(`
    bat bomb_snail bone_hound crab_snapper eye_turret ghost ice_beetle jelly_floater lantern_wisp
    lava_toad masked_critter mole_driller mushroom_hopper rock_mimic shell_runner skeleton slime
    spiked_beetle spore_blob thorn_pod totem_idol
  `),
};
