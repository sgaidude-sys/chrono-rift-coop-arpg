# Chrono-Rift memories

## What plays

- A first hero gets either the existing Cove load or a 6.6 second Rift whisper over that same load. Beach readiness always cuts the whisper short. The split is per browser. Use `cold=on` or `cold=off` in local tests.
- Story Fungaron saves the victory and grants the weapon immediately. The spores carry the name, freeze and reverse. Lyra recognises the moment. **The Last Time** plays once if safe. Escape or Skip returns directly to the reward sequence. Finishing the film gives present-day Lyra time to react before the trail appears.
- Chronicles offers the memory to existing Episode I finishers as well. The first successful viewing or skip grants 50 gold once. Loading failures and unsafe encounters leave it available to watch later. Replays never advance the episode.
- **Those Before You** plays after Grimtooth drops the fifth cloak. The blade and the decision to show or hide it stay playable at Moonwell. The film revisits an earlier cycle. The Whisperwood chapter keeps its old reward ledger. Finishing or skipping leads to Gravekeeper Moss. If the area is unsafe or the film fails to load, Lyra voices the cloak discovery in the world and the film stays available in Chronicles.

## Cast and contact checks

Episode I and Chronicles both use the active hero’s class for the model and voice. The standalone viewer uses `cls=vanguard` by default. Try `vanguard`, `ranger`, `arcanist` and `berserker` with `id=last_time`. The in-game equipment and cosmetics stay outside the memory.

- In **The Last Time**, check the landing from 16 to 19 seconds. Lyra should support the nape and shoulder before the lift at 19.28 seconds. Check the supporting fingers against each shoulder at 42 seconds, especially the Ranger’s lower strap.
- In **Those Before You**, check the grip closing before the sword rises at 11.42 seconds. The free hand should turn from the stone to the flat of the blade. The inscription should be clear at 23 seconds.
- The packaged playback test checks the selected class’s voice requests on both the full and skip paths. It simulates the boss defeat.

## Later story beats

| Moment | Recommendation |
| --- | --- |
| Gravekeeper | Lyra touches the empty sarcophagus and recognises her own recorded message. The warning from the future comes from the heroine. |
| Skullcrusher | Make **The Oath** the next full film. Reuse the Citadel staging with Malakor holding Seraph where Lyra held the hero. Save the revelation until after the tomb. |
| Ylva | A short reverse angle on the dying hero should connect their last breath to the beach whisper. |
| Cyclops and Infernal Rift | Show the shield breaking and Lyra leaving in the playable world. Let her missing signal carry the silence. |
| Malakor | Show the earlier cloaks on approach. Select the final response from the saved ending choice. Pay off Lyra’s promise by whether she remembers the hero. |

## Authoring and tests

The engine is `public/assets/js/mmo_cine.js`. Each script in `public/assets/js/cine/` registers a timeline, assets, shots, direction, sound and overlays. The bridge in `mmo_cine_pilot.js` owns the input lock and player state. Assign a registered scene its Chronicles chapter ID to take over replays. Keep the existing ink sequence until approval. A scene can be disabled with `cine=-last_time`, or all with `cine=0`.

Use `preload(id, cls)` to request assets before the encounter ends. Use `prime(id, cls, heroName)` during the post-fight dialogue to link shaders. Keep uploads and first draws behind the transition after the world stops rendering. Only one prepared scene can be held. Use `discard(id)` if the handoff is cancelled. Keep quest credit independent of playback. Always release the returned overlay in a finally block when using the player directly.

From the repository root with local Chrome, FFmpeg and the tools folder’s Playwright dependency installed, run these commands.

```powershell
node tools/build_offline.js --crazygames --preview
node tools/cine_pilot/test_flow.cjs end ranger
node tools/cine_pilot/test_flow.cjs skip vanguard
node tools/cine_pilot/test_flow.cjs fail arcanist
node tools/cine_pilot/test_flow.cjs off berserker
node tools/cine_pilot/test_flow.cjs end berserker those_before
node tools/cine_pilot/test_flow.cjs skip ranger those_before
node tools/cine_pilot/test_flow.cjs fail arcanist those_before
node tools/test_memory.cjs
```

The browser test uses a temporary profile and localhost only. It enters through the portal picker, jumps to the Fairy Ring or the vault, waits for the story boss, then invokes the defeat callback. It reports animation frame intervals including browser and GPU waits. The film entry sample covers the first 1.5 seconds. For pure film review, serve public on localhost port 3000 and open `/cine.html?notrack=1&here=0&room=TEST-COVE&id=those_before&cls=ranger&name=Aster`. The capture tool takes the scene ID, class, frame rate, width and height. MP4 renders are for review and are never loaded by the player.

## Campaign memories

The standalone viewer loads the nine additional scenes from `public/assets/js/cine/cycle.js`. Use the class and film links at the top. The `name` query parameter supplies the name stitched into the cloaks. For a clean capture the existing capture tool hides the links. Open the viewer using a local HTTP server rooted at `public`.

`http://127.0.0.1:3000/cine.html?notrack=1&here=0&room=TEST-COVE&id=lady_seraph&cls=vanguard&name=Aster`

| Scene ID | Length | Story placement |
| --- | ---: | --- |
| lady_seraph | 40 s | Gronk's warning at the Sunken Crypt |
| the_oath | 54 s | The memory in Skullcrusher's totem. The two leads are Seraph and a human Malakor. |
| the_signal | 34 s | Ylva's Frostpeak vision. Each class has its own warning. |
| take_my_light | 30 s | The Astral Breach. The shared Moonwell blade receives Lyra's light. |
| into_the_storm | 30 s | The Gate of Cinders plays a message from the relic. |
| architect | 36 s | The confrontation before the final fight |
| shatter | 30 s | Breaker of Cycles |
| anchor | 30 s | Sovereign of the Rift |
| revive | 35 s | Keeper of the Signal, available with all seven fragments |

The game preloads only the current encounter. Episodes III–VII play on the first nearby story boss win. The Citadel film runs on a safe approach before aggro. A missed or unsafe handoff leaves a replay in Chronicles. The epilogue follows the saved decision, with the third ending requiring all seven fragments. Later restoration of Lyra keeps the original throne choice. The chapter and its one-time gold reward are shared by all three endings.

Run `node tools/cine_pilot/test_campaign.cjs ranger` against the packaged preview. It drives the story callbacks in an isolated browser profile using simulated boss events. Set `CR_FULL_FILM` to a film ID to let it complete instead of skipping. The test reports the 95th percentile and maximum frame interval for entry, playback and return.

## Pose and contact review

Work from the repository root with local Chrome, Playwright, the cached GLTF loader and the CrazyGames preview fonts available. The probe starts its own loopback server, samples the actual skinned geometry before vertex shaders and writes the measurements into the ignored `tools/cine_pilot/out` folder. Positions in `mid` and `lo` are in millimetres. The detailed `poses` records also contain the skin matrices in game units.

```
node tools/cine_pilot/pose_probe.cjs final vanguard all-plan 3
node tools/cine_pilot/pose_probe.cjs final ranger,arcanist,berserker heroes-plan 3
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/cine_pilot/pose_book.py
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/cine_pilot/verify_poses.py
```

The last argument to the probe is the sampling interval in 30 fps frames. A scene ID can replace the plan for a single scene. Open `out/Chrono-Rift-Contact-Studies.blend` in Blender 5.2. Step through the 25 labelled frames individually. Each is an independent study with editable rigs, a sword proxy and a reference plane. Reveal the armatures in the Outliner for pose editing. Each mesh has a toggleable floor modifier after skinning to check fabric against the plane. View the rendered films for the shape of the pool and the cloth simulation.

To recalibrate after replacing a model, first capture both plans with the tag `before` using the original, uncorrected poses. Preserve the original captures separately. Running `blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/cine_pilot/bake_contacts.py` fits the boots, measures the hands and solves the fallen knight on those reference poses. Review `out/contacts.json` against `fitted` in `mmo_cine.js` and `out/knight-pose.json` against the corrections in `cine/last_time.js`. Applying a second calibration to an already corrected pose would double-count the offsets. These scripts never export over the gameplay models.

## Armor and glove checks

The four game GLBs contain the repaired pauldrons. No bake is required to play.
To repeat the bake on an original, unmodified set of the packed models, use
Blender 5.2 for the UV layout and Python with NumPy and OpenCV for WebP packing.

```
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/cine_pilot/armor_uv.py
python tools/cine_pilot/armor_uv.py
```

The script keeps source copies in `out/armor-original`. Each cap uses the same
radial surface on its own hero's atlas. Paint colors still come from the vertex
colors. Only UVs, shoulder normals and the three existing image maps change.
`out/Chrono-Rift-Armor-UV.blend` contains the four unrigged UV studies.

Use the following from the project root to test the animated surfaces at 30 fps.
Choose a fresh tag in place of `contacts` for each run to isolate the results.
The last command fails if any pair of tested surfaces intersects. These checks
run offline and add no collision detection to the game.

```
node tools/cine_pilot/pose_probe.cjs contacts vanguard the_oath 1 hands
node tools/cine_pilot/pose_probe.cjs contacts vanguard,ranger,arcanist,berserker anchor 1 hands
node tools/cine_pilot/pose_probe.cjs contacts vanguard,ranger,arcanist,berserker revive 1 hands
node tools/cine_pilot/pose_probe.cjs contacts vanguard,ranger,arcanist,berserker last_time 1 hands
node tools/cine_pilot/pose_probe.cjs contacts vanguard,ranger,arcanist,berserker the_signal 1 hands
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/cine_pilot/hand_overlap.py -- contacts strict near
```

The Oath always uses Seraph and mortal Malakor. The endings check both
characters' hands. The Last Time and The Signal check Lyra's supporting
glove against the upper arm, pauldron and clavicle. The Signal hides Lyra
at the beach cut. The optional `near` flag reports sampled vertex-to-surface
distances in millimetres. Only the triangle overlap test is a pass criterion.

## Signal and trailer

The heroine sends the early Signal back in time. Lyra is Seraph, the person being warned. Her message at the tomb is separate. The three base audio IDs use Vanguard. Other heroines have a class suffix. Select the take in `mmo_prologue.js` before the speech queue measures it. Use `signal_voices.py` only for a new voice pass. Listen to the staged takes and revise their pause trims before using `--publish`.

The YouTube teaser uses 19 independently timed shots in `teaser.json`. Start frames and dissolve lengths use a 30 fps timeline. Render on a workstation with local Chrome, Playwright, the preview fonts, FFmpeg, NumPy and SciPy. The final MP4, JPEG and optional English SRT go under `out/trailer`. They are separate from the game build.

```
node tools/cine_pilot/teaser.cjs
node tools/cine_pilot/teaser.cjs poster
python tools/cine_pilot/teaser_sound.py
python tools/cine_pilot/teaser_edit.py
```
