# Chrono-Rift | Art direction

**Anime high fantasy with painterly environments and cinematic light.** The Ranger and Arcanist set the level of detail for the world. Even at combat distance, a player should see who is acting, what is dangerous and where to move. Keep mystery in the story and clarity in the action.

## Creature rollout

Across eight regions, 64 model keys now use the same approach to painted colour and light. This includes shared rigs and fallbacks. The approved Ember Imp and floating Ember Drake are the reference pair. All four Tripo hero files are unchanged.

- **45 Blender updates.** Broader gradients and softer creases replace repeating grain. Eye shapes, fur, feathers, armour and markings vary by family. Fitted pieces follow existing skin weights. The Whelp and elite Brood Mother share `qm/more_dragon`. The floating head is `qm/fly_dragon`.
- **17 material updates.** Retain the detailed meshes, including the live Mycelord Fungaron and Ignaroth. Tune edge light and normal intensity per family. Keep the bosses' reveal effects.
- **Runtime.** Register each rig in `creatureFinish` in `mmo_anime.js`. The existing shader takes the colours and intensity as uniforms. `hasPaintedCreature` lets `mmo_mobfx.js` skip legacy grain and its shader warm-up. The old `?mobfx=ab` switch only tests the fallback on unregistered rigs.
- **Rebuild.** Use Blender 5.2 with clean source and separate staging directories, each rooted at the equivalent of `public/assets/models`. For `blender_characters.py`, take `monster_imp_frost` and `qm/more_dragon` from `ee16a47` and pass the filter arguments `monster_imp_frost more_dragon` after the two paths. For `blender_meadow_creatures.py` and `blender_world_creatures.py`, take the source models from `1255829` and pass just the two paths. Rebuilding from the installed bakes would stack detail.
- **Budget.** The 45 replacements total 14,118,648 bytes (+7,880), 54 primitives (unchanged) and 223,760 triangles (+2.59%). These totals cover one copy of each file. Actual frame cost depends on the encounter and visible instances.

### Shipwreck Cove pilot

- Keep the Tripo Ranger and Arcanist assets unchanged. Compare both beside the Ember Imp and Ember Drake in the same light. Their studio renders are individually framed, while the beach shot shows the relative sizes in play.
- The two enemies use the existing light ramp, fill, edge light and heat controls in `mmo_anime.js`. The Drake bypasses the extra grain and grade in `mmo_mobfx.js`. The Imp uses a lighter tint mix in `mmo_world.js` to preserve its painted metal.
- The Imp's sash samples the torso surface and bone weights at bake time. Armor, eyes and sash use the existing atlas. The Drake uses a broader scale pattern on the head and painted gradients on the wings. Each enemy has one skinned primitive.
- To reproduce this pilot with Blender, use the original Imp from the source revision documented in `scripts/blender_characters.py` and the pre-pass Drake from `1255829`. Pass the two names `monster_imp fly_dragon` after the source and staging roots. The filtered bake leaves the heroines alone.

## Shipwreck Cove and Meadows environment

- **Cove.** Keep the tutorial lane open. Place rye against dry ledges using the existing cliff grid, and draw its contact shade with the other footprints. Use broad sand ripples near the camera, cool shale, a thin line of white water and reflected amber light. The four weather cues and persistent Rift stay separate from the surface treatment.
- **Fields.** Use the existing `uField.x` blend to connect the turf, tips and treetops. Let the clover patches carry the colour beyond the blade fade. Keep the original terrain, town and windmill positions. Check the road approach as well as the view from the mill door.
- **Ashenvale.** Use warm limestone against slate, timber and red clay. Build furniture with the existing `GeoBatcher`. Give objects visible support, such as iron bands on lamp posts, braces under the canvas and battens on crates. Use emissive glass in enclosed lanterns and reserve animated flames for open fires.
- **Streaming.** Prepare camera cutouts when props arrive. The model loader must patch late children added to an already registered root. Keep the beach shader warm-up independent of Ignaroth's download. During the return to town, warm nearby and off-camera world assets while excluding the retired beach.

## Visual anchors

| Ranger | Arcanist | Lyra |
| --- | --- | --- |
| ![Ranger](public/assets/icons/portrait_ranger.webp) | ![Arcanist](public/assets/icons/portrait_arcanist.webp) | ![Lyra](public/assets/icons/portrait_lyra.webp) |
| Leaf shapes, warm leather, restrained gold | Pale hair against violet, precise crescent forms | A dark hood framing a mint signal |

Use the portraits for identity and the animated models in `public/assets/models/heroes/` for proportions, material detail and contrast. Match an enemy to the hero **in the same frame**. A studio close-up alone can make extra surface detail look more valuable than it is during play.

### Colour and light

These are starting swatches for concept work, expressed in sRGB. Judge rendered colours after exposure and tone mapping. Preserve existing gameplay warning colours and shapes.

| Role | Starting colours | Treatment |
| --- | --- | --- |
| Ashenvale | pine `#285447`, sunlit grass `#99AE61`, warm limestone `#D2B98C` | Group foliage into masses of light and shade. Keep the road quiet behind moving feet. |
| Hero accents | antique gold `#D5AF67`, leaf green `#367353`, amethyst `#9371CA` | Place fine detail on clasps, weapon edges and focal ornaments. Keep large fabric panels calm. |
| Lyra and the Signal | deep teal `#123E40`, mint `#74E8C5` | A fine moving thread or a short answering pulse. Never obscure the next interactable. |
| The Rift | ink violet `#271839`, orchid `#AC71E6`, fractured amber `#FFCB7D` | An irregular dark break with small bright edges. Keep the persistent sky fracture visible through the day and night cycle. Reserve its brightest flare for story beats. |

Use a warm key, cool shadow fill and selective edge light. Preserve colour in shadows. Broad value changes should describe form before texture is visible. Keep fine highlights on metal and eyes, soft transitions on skin and cloth, and small pools of reflected colour on wet ground.

## Encounter checks

1. **Make one representative encounter.** Stage the Ranger and then the Arcanist on the prologue beach with the floating Ember Drake (`qm/fly_dragon`) and an Ember Imp. Include Lyra in the wide shot. The Brood Mother currently uses the elite Ember Whelp rig (`qm/more_dragon`). Inspect both whelp variants whenever changing that shared asset. Use the existing beach and capture the same light, camera and animation time for each variant. Keep existing rigs, weapon sockets, hit volumes and attack timing.
2. **Fix the silhouette before adding detail.** Give the drake a tapered jaw and sweeping horns so its head leads its flight. Give the imp a clear hunched attack pose. Keep the Broodmother distinct through wing span and mass. At thumbnail size, hide texture and check that all three can be identified by shape. At full size, group scales into a few painted plates and keep the eye socket clear.
3. **Test transfer to the Meadows.** Pair a hero with a small creature, a painted mob and the live Mycelord Fungaron. Check town cobbles, grass and the distant treeline in the same shot. Soften high-frequency surface contrast around silhouettes first. Keep the current Meadow layout and boss overrides. Repeat at midday, dusk and night before taking the treatment to other zones.
4. **Carry the result across families.** Use the Webspinner's leg arcs, the Matriarch's hood and the Birbling's hooked beak as recognition cues. Vary eyes by anatomy. Use clustered pinpoints for spiders, a narrow slit for vipers and a dark round pupil under a feather brow for the bird. Reserve ornament and additional silhouette mass for elites. Retain distinct biome colours.

### Whisperwood

Check the Glade Birbling, Webspinner, Moss Viper and Venomfang together at combat distance. Keep the Birbling's feather groups distinct from Yeti fur and the Crypt Bat's wings. Check the viper's jaw and the spider's eyes in motion, with the elite ground marker visible.

## Production map

| Area | Files | Direction |
| --- | --- | --- |
| Creature art | `scripts/blender_characters.py`, `scripts/blender_meadow_creatures.py`, `scripts/blender_world_creatures.py` | Rebuild candidates from the documented original inputs into a staging folder. Reduce repeated grain and oversized ridges. Keep broad colour gradients, selective creases and small material highlights. Verify clips and bind matrices before replacing any GLB. |
| In-game shading | `public/assets/js/mmo_anime.js`, `mmo_mobfx.js`, `mmo_world.js` | Compare the cove and open world independently. Check the model profile before changing shared lighting. Keep enough edge separation for night combat. Avoid a full-screen outline pass. |
| Town and terrain | `mmo_realenv.js`, `mmo_architecture.js`, `mmo_terrain.js` | Retain stone and timber structure. Reduce small-scale normal strength and strong seams where they compete with actors. Check grass shimmer in motion and silhouettes against the skyline. |
| Combat and magic | `mmo_skillvfx.js`, `mmo_bossfx.js`, `mmo_riftvfx.js` | Give each attack one dominant shape. Use a legible wind-up, brief impact and quick fade. Test a boss warning beneath two overlapping ultimates. Keep the warning edge, timing and safe ground visible with bloom disabled. |
| Title and selection | `mmo_prologue.js`, `mmo_heroselect.js` | Reuse portrait colours, fine gold ornament and the broken sky motif. Keep all four class names readable during card motion. Check the title, hover, selection, confirmation and back states. |

## Release checks

- [ ] Capture matched shots at normal gameplay distance and close range. Compare idle, attack and recovery on both desktop quality settings. Check the hero's face, weapon, enemy attack direction and ground warning at a glance.
- [ ] Inspect one unlabelled frame at 25% size and in greyscale. The hero and the immediate threat should remain distinct from the scenery.
- [ ] Test one cold start and three matched 30-second fights on the same desktop GPU at 1080p. Record first-fight stalls, median, p95 and worst frame time, draw calls, triangles, programs and transferred bytes. Aim for 60 FPS (16.7 ms per frame). Investigate regressions before expanding the pass.
- [ ] Keep shader variants shared and particles pooled. Check low settings with post-processing off. Compare the actual CrazyGames build on hardware before making FPS claims.
- [ ] Compare the beach and Meadows with Whisperwood, Catacombs, Badlands, Frostpeak, Astral Breach, Infernal Rift and Chrono Citadel. Keep free exploration and story triggers unchanged during visual work.
