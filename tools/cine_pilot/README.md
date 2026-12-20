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
| Gravekeeper | Let the player touch the sarcophagus. Use Lyra’s voice for the Signal. End on the name Seraph. |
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
