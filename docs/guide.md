# StepCoda user guide

[StepCoda home](../README.md) · [Get help or contribute](../CONTRIBUTING.md)

Open a local MP3, OGG or WAV recording, check the beat against the recording, and generate full-length singles charts for any combination of Classic 1–10 or Modern 1–19 meters on one four-arrow pad. The app also includes **Signal Relay**, an original 16-second demo with four hand-authored charts for testing selection and timing.

StepCoda was previously called DDR Song Creator. Existing projects, packs and styles still open. The file extensions are unchanged. If you use the standalone app, export any styles saved in the old browser page and import them in StepCoda.

## Quick start

[Open StepCoda in desktop Chrome](https://dev0x42.github.io/StepCoda/). Your browser processes the music on your device. For offline use, [download StepCoda.html](https://github.com/dev0x42/StepCoda/releases/latest/download/StepCoda.html) and open the saved file. Neither option needs an account or a local server.

The website and downloaded file have separate browser storage. To switch between them, save your project, keep the original media and export any [saved styles](#save-and-reuse-a-style) you want to transfer.

- **Try the demo.** Signal Relay is the 16-second demo song. Press **▶ Play** to watch the included charts, or choose **Generate demo steps** to try the full editor. You can save and reopen a demo project without finding an MP3.
- **Make your own song.** Choose **Open audio**, select a recording and listen to the generated steps. **Download ZIP** creates a playable song. **Save project** keeps an editable copy. Keep your original recording alongside the project.
- **Edit existing steps.** Choose [Import chart](#import-existing-charts) for SM, SSC, single-song ZIP or StepCoda sharing files.
- **Browse a collection.** Choose **Library → Choose folder**. The website and offline file ask you to select the folder again after reopening. To scan a local `Songs/` folder automatically, use the local server below.

## Run locally

From a source checkout or source ZIP, install Node.js 24.12 or newer and run these commands in the folder containing `package.json`.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. To make a standalone copy for someone else, run `npm run portable` after `npm ci` to create `release/StepCoda.html`. When sharing a build, provide the [corresponding source files](encoder.md) too. The portable file is a build output. Downloading the source code alone gives you the files to build it.

## Import existing charts

1. Choose **Import chart** and select a UTF-8 `.sm` or `.ssc` file up to 4 MB. You can also select a ZIP containing one score and its recording in the same folder. For extracted songs, **Library → Preview → Edit charts** uses the recording named by `#MUSIC`.
2. Review the song, meters, arrow count, tempo segments, beat zero and any skipped layouts. StepCoda reads **dance-single** charts. Doubles, solo and other layouts in the same file stay out of the import. Keep your original files for those charts, game-specific settings, artwork and videos.
3. Choose **Classic** or **Modern** if every meter is 10 or lower and the file has no StepCoda scale marker. A meter above 10 identifies a Modern set. For a loose score, choose the matching recording. The filename in `#MUSIC` must be a plain MP3, OGG or WAV filename. Loose scores have no audio fingerprint, so listen to confirm the match.
4. Choose **Import for editing**. The editor keeps the chart rows, holds, offset, BPM changes and numeric meters. It infers contacts from the panels and assigns game difficulty slots by meter. Use **Save project** to keep working or **Download ZIP** to play the revised charts. Export writes SSC even if the original used SM.

Use one chart per meter and one shared 4/4 timing map starting at beat 0. Each measure may contain any number of evenly spaced rows that divides 192. Taps, jumps, hand steps and holds are supported. Existing fine rows such as triplets can be selected directly. New placements snap to the editor grid. The editor reports unsupported events such as mines, rolls, stops, warps and chart-specific BPM changes before opening the song. No part of the current song is replaced if the import fails.

## Share charts

Choose **Share charts** in the editor. Check the title, artist and meters, then select **Download .stepcoda**. This saves a file locally. The default file contains the accepted charts at original speed, title, artist, scale, timing and a SHA-256 fingerprint of the recording. Check the song details first because the title and artist may come from your filename. The file omits the recording, visual attachments, local paths, bookmarks, editing settings and drafts.

To include audio, select **Include the original recording** for that download. This includes the original bytes and embedded metadata, which may contain artwork. Only include recordings you have permission to distribute. Recordings over 100 MB must travel separately. The checkbox starts clear each time. For game installation with attached pictures and video, use **Download ZIP**.

To open a shared file, choose **Import chart** and select the `.stepcoda` file. If prompted, choose the original recording. Renamed copies work. Re-encoding or changing tags changes the fingerprint. You can retry with another recording or cancel. The browser checks the fingerprint even when the recording is included.

## Generate your first charts

Choose **Open audio** and select a mono or stereo MP3, OGG or WAV. The browser decodes the recording locally. Codec support varies by browser and game. The app reads common MP3 title and artist tags and uses the filename (`Title - Artist.mp3`) for missing fields and for OGG or WAV recordings. **Edit song details** lets you correct both and preview the export name. The original audio file stays unchanged.

1. If the detector flags a passage, listen to the **Beat click** there. When timing looks reliable the app opens the chart directly. Expand **Chart settings** above the meter selector to see the beat waveform. Click its heading again to close it. If the song has no charts yet, choose **Generate charts** first.
2. Select a tempo section to seek to just before it. Use the 10 ms controls to shift all beats, or Half and Double to change the counting rate across the song.
3. To correct a change in speed, enter its starting beat and BPM, then choose **Set from beat**. This lasts until the next tempo marker. Use × to remove a spurious change. For drift, pause, click an accent in the waveform, check the beat number, and choose **Pin to playhead**. Pinning a later beat adjusts the intervening span while preserving earlier pins.
4. Under **Meters to generate**, choose a **Difficulty scale**. Classic starts with 7, 8, 9 and 10. Modern starts with 10, 11, 13 and 15. Select any levels on that scale. Use **Generate charts** for a new set or **Preview changes** to review replacements. Switching scales generates fresh steps even when a number appears on both scales. Choose **Discard changes** to cancel. Switch **Preview meter** during playback to compare the same passage. Rows/s counts a jump as one landing.
5. By default **Download ZIP** includes all generated charts in one SSC, the tempo map and your original recording. Extract it into the game's Songs directory and reload songs. For the default set, look for Easy 7, Medium 8, Hard 9 and Challenge 10. These slot names depend on the selected charts. The numbers are the difficulty ratings. For more than five charts, the app identifies which meters use Edit slots. Simply Love can hide those from the normal list. Select up to five meters to keep all of them visible.
6. **Back to demo** restores the four hand-authored charts at meters 4, 5, 6 and 7. Their ZIP uses the same ratings. **Generate demo steps** creates fresh charts with the regular generation defaults.

Choose **Show estimates** or [rate the chart on a pad](#rate-a-chart-on-a-pad) to reveal [estimates on both scales](difficulty.md#modern-119) for the same steps. You can check the other estimate without regenerating. Each song uses one scale. Projects and StepCoda ZIPs remember it, including Modern sets entirely below 11. Older projects open as Classic. Style overrides follow the number you entered, so an override for 9 applies to either scale when 9 is selected.

The detector weighs repeated audio attacks and fits tempo segments. When the pulse is uncertain it can [check for quieter percussion](playtesting.md#timing-recheck) across frequency bands. Busy percussion, long pauses, and half-time passages can give ambiguous counts. Listen before exporting, especially across transitions. The charts share an eight-beat phrase map. Each meter adjusts step spacing, subdivisions, jumps and breaks to the local tempo. On Classic, starting at meter 6, a free foot can tap during a hold. Meter 7 adds several taps and jumps into holds. At 8 and above, the free foot can play shorter holds inside a longer one. Use **Pattern counts & stamina** to jump to examples. A two-foot check verifies lane and hold availability. Difficulty remains an estimate, especially on slow songs and at the highest levels of each scale.

## Find a chart tool

In the chart studio, expand **Chart settings** above **Preview meter** to change the song. Tools for individual passages and steps sit below the meter selector.

| To do this | Open |
| --- | --- |
| Choose difficulty levels, customize patterns or adjust the beat | **Chart settings** |
| Find, loop, rename or resize a section on every meter | **Song sections** |
| Protect or copy steps on just the selected meter | **Beat ranges** while paused in **Edit** |
| See which foot lands or practice a tricky passage | **Chart inspector** |
| Check how often a pattern appears or find the longest run | **Pattern counts & stamina** |

On a generated chart, a reroll takes effect immediately. Both **Reroll loop** and a whole-meter reroll open [both versions side by side](#reroll-and-compare). A review bar appears for charts marked as edited, imported steps and previews of a new chart set. If you try a blocked action, the bar highlights the choices again.

## Review song sections

In a generated song, open **Song sections** in the list below **Preview meter**. The overview shows the whole recording. Pick a section on the waveform or in the list, then choose **Loop section**. Use **End repeat** to continue playing. To try it on another meter, change **Preview meter** while it loops. On the generated Signal Relay demo, section B starts at beat 16, exactly 8.50 seconds into the song.

Repeated letters such as A, B, A mark similar passages. The percentage measures how closely the rhythm, energy and likely sung accents match. Listen to the entrance and exit before relying on it. A repeating backing track can sound like a hook to the detector. It can also miss short hooks, pickups or a return with different instrumentation.

1. Select a section, type a new **Section name** below the picker and choose **Rename** or press Enter. The name changes on every meter. Renaming keeps the section’s beat range, repeat grouping and active loop.
2. Choose **Edit beats** to adjust the start or end, then **Apply changes**. Moving a boundary also resizes the neighboring section. The first section starts at beat zero and the last ends with the recording. **Cancel beat edit** restores the original beat fields. **Detect again** resets the map to automatic detection.
3. In **Chart settings**, section changes are part of the settings draft. Use **Apply settings** to keep the map with existing steps, or review any other changes with **Preview changes**. **Undo** under **Adjust timing** steps back through timing and section edits. **Save project** keeps the map. Playable ZIPs omit it.
4. To hear new steps with the revised map, try a meter reroll, or check **Regenerate all selected meters** and choose **Preview changes**. Compare the hook on each meter before choosing **Keep new set**. **Discard changes** returns to the accepted charts and settings.

On a strong repeat, the generator favors the opening rhythm and panel choices from the first occurrence. Left and right can mirror to suit the incoming foot. It leaves at least the last four beats open for a different ending. Tempo, available feet, sung pickups, quieter phrases, pattern settings and stamina limits can change what fits. When the match is uncertain or **Vocal focus** is zero, generation follows the original eight-beat phrases.

## Add pictures and video

Open a recording or choose **Generate demo steps**. Expand **Pictures & video** under the title. A song can have one of each of these optional files, shared across all meters.

| Slot | Where it appears | File |
| --- | --- | --- |
| Banner | Song selection and the top of the song card | Wide PNG or JPEG, up to 12 MB |
| Background | Behind the arrows, including before and after the video | PNG or JPEG, up to 12 MB |
| Video | Plays once behind the steps, with the song recording as the soundtrack | MP4, WebM, MPG or MPEG, up to 256 MB |

Seek to the first frame's musical cue and choose **Start at playhead**, or type a start time in original song seconds. Set **End** to switch back to the picture at a specific time. Leave it blank to let the video run. A short clip plays once. Speed-adjusted exports keep the original movie bytes and specify the playback rate and cue beats in the SSC. Codec support varies. If your browser cannot play an older MPG, the warning only affects preview. The file still goes into the ZIP. Try H.264 MP4 for browser playback.

Use **Replace** or **×** to change or remove a file. Choose **Update pack song** when editing a pack. The playable ZIP includes your visuals. Check the contents before sharing. Editable projects save names, fingerprints and cue times. Keep your originals and use **Relink** for a single song or **Link files** for a pack. The library can match originals in the selected folder by name and fingerprint. Resolve missing files before downloading.

## Browse the local song library

Opening a song reads it where it is. To keep music available between sessions, create a folder named `Songs` beside `package.json` and copy your files there. In the single-song view choose **Library**. Search by name or subfolder. Reopen the library or choose **Refresh** to pick up new files.

| Put in Songs | What you can do |
| --- | --- |
| MP3, OGG or WAV files | Choose **Generate** to analyze a recording and make charts. |
| A song or pack ZIP exported by StepCoda | Choose **Open ZIP**. For a pack, select a song to watch or practice. Playback starts muted. |
| An SM or SSC beside its recording | Choose **Preview** to play its existing steps, **Edit charts** to revise them or **Generate** on the audio for a fresh chart. |
| A `.ddr.json` or `.ddrpack.json` project and its original recordings | Choose **Edit song** or **Edit pack** to resume work. Keep the original audio filenames. The app checks matching recordings by fingerprint and prompts for any missing audio. |

The library reads files without changing them. **Save project** and **Save pack project** still download copies. Move a saved copy into `Songs` to reopen it later. For ZIPs over 512 MB, extract the pack into a subfolder and select individual charts. The same format restrictions as the single-song preview apply.

The automatic folder scan runs with `npm run dev` or `npm run preview` on localhost. The local server lists supported filenames and reads files on selection. It skips hidden files and symbolic links. Git and release packages exclude `Songs/`. On a static site, use **Choose folder** to browse a folder from your device for the session. Select it again to see new files.

## Edit, Play and Create

Open a recording and generate charts, or reopen a saved project. The chart opens in **Edit**. Press ▶ to watch. Press Pause or grab the moving lanes to bring back the editable grid. A click to pause leaves the notes unchanged. Drag either margin to scrub. The grid starts at beat zero. Use the song slider to cue audio before that beat. Press Escape during a drag to return to where you started. Switch to **Play** for keyboard or dance pad scoring or **Create** to record a section. Switching modes pauses at the current song time. Resolve any pending variation or chart set comparison before editing. The demo and ZIP preview are read-only.

- **Add a tap** by clicking an empty cell or dragging a palette arrow to the desired lane. Clicking a palette button places that direction at the cursor's beat.
- **Move an arrow** by dragging its head up or down in time or across lanes. The preview shows the snapped direction, beat and subdivision. Drop outside the grid or press Escape during a drag to cancel. Moving an existing hold preserves its length in beats, even across a tempo change.
- **Create a hold** by selecting a tap and dragging the white handle on the bottom of its selection box down to the release beat. The coloured bar shows how long to keep that panel pressed. Drag the handle at the end to resize it, or drag it back to the head to restore a tap. Shift+↓ extends and Shift+↑ shortens the selected step by one grid row. These keys also let you extend a hold beyond the visible grid. A free foot can still tap a different panel during a hold.
- **Add a hand step** by placing three or four arrows on different lanes at the same snapped time. The editor keeps the step and warns that you may need hands. Active holds count through their release beat, so a jump during a hold can also trigger the warning. The chart summary shows the hand-step count. Automatic generation still uses two feet.
- **Remove a step** by selecting its head and choosing **Remove** or pressing Delete. Removing a hold removes both ends. A panel already occupied by another arrow or hold is blocked. Check any crossover or quick same-foot warning on a pad.
- **Navigate** by dragging the empty space on either side of the four lanes. Drag up to go forward or down to go back. Crossing into a lane during this gesture leaves the arrows alone. Press Escape during a drag to return to the starting position. You can also use the position slider, the beat buttons or the scroll wheel over the grid. The green line marks the playhead. Use **Snap** to switch between 1/16 and 1/32. The finer grid zooms in to show two beats. The editor starts at 1/16 and selects 1/32 for charts with finer steps until you choose a setting. Playback and editing use the same colours. Half notes are red, other quarters blue, other eighths yellow, other sixteenths green and intervening 32nds purple. Both arrows of a jump share the same colour. A hold keeps its head colour through the release. Quarter-note guides are emphasized, with the strongest lines on half notes.
- **Use the keyboard** with the grid focused. Arrow keys move the cursor. Enter adds or selects an arrow. Arrow keys then move the selected step. Escape clears selection. Use **Undo** and **Redo**, or Ctrl/⌘+Z and Ctrl/⌘+Shift+Z. Each meter has its own session history.

Edits apply immediately to the selected meter. **Save project** preserves your changes for later. **Download ZIP** exports the same steps. Regenerating a meter or changing shared settings prompts you to review any replacement of manual edits.

## Lock a beat range

1. Pause in **Edit** and select the meter you want to protect. Open **Beat ranges** below **Song sections**.
2. Choose a section in **Song sections** and click **Use section**, choose **Use loop** for the current loop, or type **From beat** and **To beat**. A range from 4 to 8 includes beat 4 and stops just before beat 8.
3. Choose **Lock range**. The orange band marks protected arrows and rests in that meter. It stays visible while you edit, play or compare steps. A hold touching the range stays whole, along with any other arrows on its starting row. Select a **Locked** entry to jump back to it.
4. Reroll the meter or a loop and compare the result. You can also preview regenerating the set. If StepCoda cannot fit new steps around the locks, the current charts stay intact.

Locks stay at their original beats even if you rename or move a section. Editing, undo, paste and recording respect them. Choose **Unlock** beside a range to change the protected notes. Unlock the affected meters before changing timing, switching scales or removing a locked meter. Projects and pack projects remember locks.

## Copy and paste arrows

In **Beat ranges**, select the beats you want and choose **Copy range**. You can copy locked steps. Holds crossing either boundary and their starting rows stay out of the copy.

1. Stay on this meter or select another in the same song. Enter **Paste at beat** or choose **Use playhead** to snap to the nearest eighth of a beat. Arrows keep their spacing and hold lengths in beats, so a pattern takes less time at a faster tempo.
2. Choose **Merge into free panels** to keep existing arrows or **Replace range** to clear the destination first. Both preserve crossing holds. The entire destination must fit inside the song and outside locks.
3. Choose **Preview paste**. Review the numbers of arrows to add, remove and skip. Check the examples of occupied panels and any warning about hand steps. The preview leaves the chart unchanged.
4. Choose **Apply paste**. One **Undo** restores the previous chart, including any replaced arrows. You can paste again or choose **Clear copy**. The copy lasts only while this song is open.

## Save a project and pick up later

1. After opening a recording, choose **Save project** in the chart studio or the timing view. Finish any pending review first. You can save the current version during a side-by-side comparison of an accepted reroll. Each save downloads a new `.ddr.json` snapshot. Keep it alongside the original recording.
2. Choose **Open project**, select the snapshot, then **Choose matching audio**. You can rename or move the recording. Its bytes must match, so editing tags or re-encoding it requires the original file to reopen that project. The browser checks a SHA-256 fingerprint locally. A mismatch lets you retry or cancel while your current work stays open.
3. Edit resumes paused at your saved meter and position. A timing draft reopens with its pins and requested meters. If you saved a draft while revising existing charts, **Cancel changes** restores the last accepted set.
4. To play in StepMania or ITG, use **Download ZIP**. To keep revising later, save the project again before leaving the page.

Projects store the title and artist, timing map, pins, pattern choices, meter selection, exact steps and intended feet, generation versions and variation counters. Reopening plays the saved steps directly. Undo history and practice scores last for the current session. Project files contain no audio. Use localhost or HTTPS for fingerprint checking. The project file limit is 16 MB.

## Recover a song

**Autosave locally** starts on each time you open a song. After a change, look for **Saved locally**. Recovery includes the accepted steps, locks and settings drafts. It leaves out audio, image and video files, unaccepted variations, live takes and undo history. When editing a song from a pack, recovery covers that song alone. Use **Save pack project** to keep the whole pack.

After a reload or **Back to demo**, choose a song and time under **Recover a song**. Choose **Restore** and select the original recording when prompted. The demo relinks automatically. Choose **Discard** to remove the selected snapshot from this browser.

On a shared computer, clear **Autosave locally** before editing to pause recovery for this session. Existing snapshots remain until discarded or browser data is cleared. Browser storage can be blocked or fill up, and a different browser or copy of the offline file may use separate storage. Keep regular **Save project** downloads with your original media.

## Build a song pack

1. Choose **Song Packs** at the top of the app and enter a name, or choose **Add to pack** from an open song. **New pack** starts a separate collection. The app warns before replacing unsaved pack work.
2. Expand **New recordings** to set the scale, starting meters and patterns. A pack can contain both Classic and Modern songs. **Add audio** accepts several files at once. The app analyzes one song at a time. Later changes to these defaults apply to future additions. **Add song projects** imports existing `.ddr.json` files with their exact steps.
3. Use **Review** to check uncertain timing, generate a draft or retry missing meters. **Use available** accepts just the successful meters. If you cancel a batch, finished songs stay in the pack. **Retry** resumes an unfinished entry. Remove an unreadable recording and add a working copy.
4. Choose **Edit** to use Edit, Play or Create. **Update pack song** copies the current song into its pack entry. **Back to pack** offers to update, discard or stay when you've made changes. Pack edits leave standalone project files untouched. Reorder songs with ↑ and ↓ for review. **Remove** and **Undo removal** only affect the current list. The game may sort songs differently.
5. **Save pack project** downloads a `.ddrpack.json` snapshot with the name, ordered entries, drafts, settings and exact charts. Save again after making changes. Keep your original recordings. To resume, choose **Song Packs → Open pack project**, then **Link audio**. You can select the originals together, in any order. Renaming is fine. Re-encoding or changing audio tags changes the fingerprint. You can edit linked entries while looking for a missing file.
6. Check **ZIP contents**, then choose **Download pack ZIP** when every song is ready. Duplicate folder names receive an artist or number suffix. Extract the ZIP directly into the game's `Songs` directory. For example, `Songs/Friday Night/Signal Relay/` should contain the MP3 and SSC. Reload songs in the game. To update an installed pack, first move the previous group folder outside `Songs` as a backup so removed or renamed songs do not linger.

The pack ZIP includes the music and attached visuals. The editable pack project keeps just the song data and fingerprints. Use **Open ZIP** for a single song or **Library** for a pack ZIP. Use **Open pack project** to revisit a collection. Large packs are subject to browser memory and standard ZIP size limits. Split a large collection if the browser runs short of memory.

## Record a loop

1. In a generated song or pack entry, choose a meter, **Loop Start** and **Loop End**. The end is exclusive. Select **Create**, set **Snap** to 1/16 or 1/32 and choose a comfortable **Song speed**.
2. Choose **Record**. Playback begins eight beats before **Loop Start**, or at the beginning of the song if less music is available. Unmute audio to hear the lead-in. If less than a beat is available, three count-in clicks help you start. Capture begins at **Loop Start**. Play ← ↓ ↑ → and watch each arrow appear in its snapped color. Close presses form jumps. Hold for one beat to make a freeze. Releasing up to ⅛ beat early rounds up to a full quarter note when it fits. Shorter presses become taps. Try a positive recording offset if the keyboard consistently lands late. This offset is separate from Play scoring.
3. The draft repeats for review. Pause to place, drag or resize arrows inside the loop. Check hand-step warnings and any skipped collisions or trimmed keys. Holds crossing the edges and rows with outgoing holds are protected.
4. Choose **Stop take** to finish early. If you stop or lose focus, **Save take** keeps the recorded part and leaves the rest of the loop intact, including holds across the cut. Empty takes cannot be saved. **Replay** starts a fresh take. **Revert** exits without changing the original. A saved take is one undoable edit. Use **Save project** or **Update pack song** afterwards to keep your work.

## Change song speed

Set **Song speed** from 75% to 125% in 1% steps. Preview preserves pitch, scales the BPM at each tempo change and shows a separate effort estimate after you reveal the chart estimates. The **100%** button restores the original playback rate. Timing correction uses original-speed audio. Use it to line up the chart with an existing recording.

ZIPs default to the untouched recording. For a faster or slower copy, set a speed, wait for the audio to be ready and check **Export at …%**. The chosen percentage stays fixed across all meters, even if you later change practice speed. Clear the checkbox for original speed, or clear it and select a new export speed. The project stores the export choice. Update the pack song before downloading a pack.

Adjusted export runs locally and can be cancelled. The app renders from the original, encodes a new MP3, adjusts every tempo and the offset for encoder delay, and retains all notes and holds at their original beats. Listen for artifacts, especially at the speed limits. Keep the original recording to reopen the project.

## Practice without ITG

Use **Open ZIP** to play a single song directly in your browser. Leave the ZIP intact. The preview reads its SM or SSC, tempo changes and recording locally. It starts muted. Choose **Edit charts** to [review the singles for editing](#import-existing-charts). For a pack, choose a song through **Library**.

Select a meter and press ▶ to watch. For hands-on practice choose **Play** mode, then start playback. Use the arrow keys or set up a pad. Play works in the demo, ZIP preview and chart studio. **Create** still records with the arrow keys.

### Set up a dance pad

1. In **Play** mode, open **Pad setup** below the playback controls. Leave **Input** on **Keyboard or keyboard pad** for pads that send keystrokes. For a gamepad, press a panel to wake it up, then select the device from the list. If this browser cannot read gamepads, you can still use keyboard input.
2. Step on the four panels one at a time. Each matching tile should light up. If it does not, select the tile you want to map, then press the matching panel. Gamepads can report buttons or positive and negative axis directions. Assigning an input already in use swaps the two bindings. **Reset mapping** restores arrow keys or standard gamepad directions for the selected input.
3. Test left and right together, then up and down together. Check that both tiles stay lit until you release them. If the device reports opposite directions on one axis, it cannot send both at once. Try a mode that reports individual buttons if the pad has one.
4. Close **Pad setup** and focus the playback button. Text fields, sliders and selectors keep their normal keyboard controls. If the page loses focus or the selected pad disconnects, practice pauses. Reconnect the pad, release the panels, check the selected input and press ▶ to resume.

### Calibrate input

In **Pad setup**, choose **Calibrate input**. Listen to two clicks, then tap one mapped panel on each of the next eight clicks. With **Mute audio** on, follow the flashes instead. The test pauses the song. StepCoda suggests the median timing difference if at least five taps are within 60 ms of it and the suggestion fits the ±200 ms range. Choose **Apply offset** to use it. A test that gives inconsistent results leaves your settings alone.

You can also enter **Input offset (ms)** yourself. For consistently late hits of 70 ms, try `70`. Use a negative value for early hits and `0` to remove compensation. The estimate includes your response to the cue. Repeat the test if the result seems unexpected. StepCoda keeps mappings and offsets in the browser when storage is available, separately for the keyboard and each gamepad identifier. Matching devices with the same identifier share settings. Practice calibration leaves song timing, Create, projects and ZIP exports unchanged.

### Read practice results

Press both panels for jumps. Hold a long arrow until its tail reaches the target. The closest eligible head within 135 ms is judged on each lane. Within 45 ms counts as **On time**. The four indicators show each lane’s latest result, with negative times for early steps and positive times for late steps. **Miss** means a head passed without a hit. **Dropped** means a hold was released more than 90 ms early. An unrelated press shows **Off beat**. These windows use real milliseconds even at a different song speed.

Seek to a practice start and choose **Retry** to return there. **↶ 10 s** moves back ten seconds. For a difficult passage, [set a loop](#loop-compare-and-bookmark-a-passage). Each complete pass shows hits out of eligible heads, early and late landings, dropped holds and your best hit count. The lead-in is unscored. A hold carried through the end of the loop counts as held. **Retry** starts again from the lead-in and keeps the best complete pass. Changing the meter or marks starts a fresh comparison.

## Loop, compare and bookmark a passage

1. In the player, move the playhead to the beginning of a phrase and choose **Loop Start**. Move to the first beat after the phrase and choose **Loop End**. The marks snap to the beat or song edge. **IN** and **OUT** appear on the scrolling grid.
2. Choose **Play loop**. Each pass includes up to one second of lead-in. Keyboard practice resets each pass and scores only heads inside the marks. **Retry** restarts from the lead-in. **End repeat** lets playback continue. Seeking outside the loop also ends repetition. **Loop Clear** removes the marks.
3. Choose **Reroll loop** beside the meter’s **Reroll** button. This also works after **Song sections → Loop section**. The player jumps to the first marked beat and shows **Previous** on the left and **New** on the right. Rings on the left show steps that went away. Rings on the right show their replacements. A hold with a different release time can have a ring on both sides.
4. Look for three buttons above the arrows. A red glow pulses around the choices. The glow stays steady with reduced motion. **Reroll loop** (amber) tries another version on the right. Each retry returns to the start. **Use previous** (blue) keeps the left version. **Use new** (green) keeps the right version.
5. Either choice hides **Compare** for this meter until the next successful reroll. Earlier **Undo** entries remain available. On a generated chart you can save the new steps immediately until you start editing a comparison grid. Escape works like **Use new**, and one **Undo** for the meter reverses the entire series of retries. Clearing or changing the marks closes the side-by-side view.

**Edited and imported charts.** Look for **Review loop changes** directly below **Single view** in the player. Choose either version to keep its steps, including edits you made on that side. Before editing the comparison grids, **Single view** or Escape moves the choices to the top of the editor. You can switch between **A · Current** and **B · New**, or choose **Alternate each pass** while looping. Choose **Compare side by side** to see both again.

A section includes the start beat and excludes the end beat. Only that meter can change. Holds that reach across either mark stay intact. Check manual edits inside the section before accepting. If no valid alternative fits, try a longer passage or move a mark away from a hold. Loop marks stay available when you switch modes or meters.

**Press B** outside text fields or choose **+ Bookmark** while watching or practicing. Pick a tag and add an optional note. Open **Bookmarks** and select its timestamp to return to the meter, moment and loop. If the steps or timing changed, the app warns you before you rely on the old passage. A bookmark references a variation and does not store a separate copy of its steps.

**Save project** keeps bookmarks with the editable song. In a pack, update the song and save the pack project. The playable ZIP and exported styles omit all annotations. On the demo and ZIP previews, bookmarks last only for the session and section generation is unavailable.

## Inspect a chart

Pick a meter and open **Chart inspector** in the list below **Preview meter**. In the editor, finish any comparison and use **Edit** or **Play**. The inspector also works in the demo and ZIP previews. It refreshes when you switch meters, edit or undo. Inspection leaves the notes, assigned feet and exported chart alone.

**Review a passage.** Choose a **Loop** timestamp to replace your loop marks and play the passage with up to one second of lead-in. Choose **End repeat** to keep listening or **Loop Clear** to remove the marks. These are prompts to try on the pad. A repeated step, a free-foot tap during a hold or a three-panel accent may be just what you intended.

- **Same foot** groups consecutive single steps on one foot up to 350 ms apart.
- **Hold exit** shows how soon the released foot lands again when the gap is under 130 ms.
- **Long run** and **Short recovery** use your meter’s stamina settings. With automatic settings, look for runs over four seconds or half a second or less free after at least eight fast landings. Time spent holding a panel cuts into that break.
- **Hand step** marks three or more simultaneous panels, including holds still pressed at the landing.

**Show footwork** adds L for left foot, R for right foot and H for a hand beside the arrows. The editor uses the chart’s assigned contacts. Imported charts, demo and ZIP previews only know the panels, so the inspector estimates the contacts and adds a question mark. It favors the matching foot on an outside panel, alternates on the middle panels and keeps a foot busy through a hold’s release. Other choices can work.

**Read the timeline.** The green area shows the number of rows in the preceding two seconds of song time. A jump counts once. **Peak** is the busiest two-second count for this meter. Orange marks runs of at least eight rows with no more than 350 ms between landings. Blue marks recovery after such a run, starting half a second after all panels are free and ending at the next landing. Click or drag on the graph to seek, or focus it and use the arrow keys. The white line follows playback.

## Patterns and variations

Leave **Follow Recommendations** on for automatic generation. To customize a song, choose **Chart settings** → **Customize**. Click **Customize** again to hide the controls. **Custom settings active** means your choices still apply. Reopening the controls keeps the meter and tab you selected. For pack defaults, expand **New recordings** and use the same toggle. Each queued song keeps the settings it had when added.

1. Start with **Shared settings** or select a meter. **Shared** follows future changes to the shared value. **Auto** lets the generator choose for that meter even when the shared slider has a number. **Reset meter** removes all its overrides.
2. Under **Patterns**, set any of the [nine frequencies](patterns.md) from **0** (exclude) through **5** (moderate) to **10** (try often). Set **Holds** for freeze starts and **Steps during freezes** for what the free foot does. The sliders leave your chosen meter intact.
3. Under **Stamina**, try **3.5 s** for the maximum fast run and **1 s** for minimum recovery on a tiring 9. Preview the charts and open **Pattern counts & stamina**. Click the longest run or shortest recovery to watch that passage.

**Vocal focus** is under **Patterns**. Auto (8/10) favors the accents you might sing or rap along with. The beat still anchors the steps and takes over when the vocal cues are weak. Try 0 for the original beat-led rhythm or 10 for the strongest vocal preference. The app estimates syllable timing locally from the mix. A lead instrument can sound like a voice to the detector, and quiet words can be missed. No lyrics or separate vocal track are needed.

**Keep new set** accepts the preview. **Discard changes** returns to the earlier charts, settings and timing. **Undo set change** restores the previous set after accepting. If a meter fails, retry it or download the meters listed on the ZIP button. Save a project to keep settings and accepted variations across sessions.

## Reroll and compare

1. Choose **Reroll 7** to replace the unlocked steps on meter 7, even if a loop is marked. **Previous** and **New** open at the current song position. To change only the marked passage, choose [Reroll loop](#loop-compare-and-bookmark-a-passage) instead.
2. Press **Play** to watch both charts together. In the center gap or either outer margin, drag up to go later in the song or down to go back. Grabbing a moving chart pauses playback. You can also use the position slider or scroll over a paused chart. Rings mark changed arrows and holds. Orange bands mark locked beats.
3. **Reroll 7** above the arrows replaces only the right side. **Use previous** keeps the left version. **Use new** keeps the right version. Both choices return to Edit and hide Compare. On a generated chart, Escape also keeps the new version. Saving and exporting remain available until you edit a comparison grid.
4. **Undo 7** reverses a whole comparison, including all its retries. The separate **Undo** beside the arrow palette reverses individual edits. A lock that would be violated prevents restoring an older chart. Undo history lasts for the current session.

**Edit either side.** Pause and click an empty cell in either grid to add an arrow. The light green line under the heading shows which side the palette and note Undo and Redo control. Drag a note to move it or use the handle for a hold. A ring marks a difference. Place a matching arrow on the other side and the ring disappears. Locked beats stay protected.

Choose **Use previous** or **Use new** to keep that side’s edits and resume saving. A successful retry clears temporary edits from both sides without asking. The next attempt uses the chart you started with. During a protected review, choose a side or undo your comparison edits before switching to single view.

**Edited and imported charts.** The meter review appears directly below **Single view**, in the same place as the loop review. StepCoda waits for you to choose a version before replacing your work. **Single view** or Escape keeps the choice open. Use **View current** and **View new** to check one version at a time, then **Compare side by side** to see both. A and B identify versions during review, independent of the letters in **Song sections**.

The difficulty guides compare active length, speed and recovery in [meter 7](meters/7.md), [meter 8](meters/8.md), [meter 9](meters/9.md) and [meter 10](meters/10.md).

## Check the difficulty

Choose **Show estimates** in the chart studio or preview to skip rating this chart. Expand the result for details. The decimal uses the current steps and tempo map. On harder charts the app also checks the busiest 16 seconds and the variety of rhythms. If that changes the decimal, the first timestamp takes you to that passage. When comparing a replacement, **Current → New** shows how the estimate changed. The exported integer meter and game slot stay the same.

The estimate is provisional, particularly on long songs, short clips and meter 10. See the [reference results and paired pad test](difficulty.md) for the method and its limits.

## Rate a chart on a pad

1. Play a familiar chart at **100%** speed, including the last sustained passage. The selected meter stays visible. StepCoda hides both reference estimates, comparisons and the speed estimate until you choose to see them.
2. Choose **Rate on pad** near the meter selector. Enter the difficulty you felt using the selected scale, Classic 1–10 or Modern 1–19. You can use tenths. Optionally mark **Stamina**, **Speed** or **Technique** if they made the chart demanding. Choose **Save & show estimates**. Cancel leaves the estimates hidden.
3. Compare **Reference** and **Personal** once you have rated three *other* recordings on that scale. Until then, the reference appears with a progress count. Rating several meters from one recording counts as one recording. The smaller estimate for the alternate scale always uses the reference. The game still gets the selected integer meter.
4. After four recordings on one scale, open **Pad profile → Compare prediction errors**. The numbers are average gaps in levels from your ratings. Smaller is closer. StepCoda holds out all the steps from each recording while checking it. If the personal error is higher, use the reference as your guide. A handful of similar songs provides little evidence about different styles or longer sets.

For editing sessions, **Pad profile → Show estimates automatically and skip rating** keeps estimates visible across charts. Turn it off to return to rating first. To repeat a rating, switch away from the chart and back. The same steps and timing on the same recording and scale replace the previous vote. Edits with different steps count as a separate chart.

**Export ratings** saves a private JSON file with ratings, feedback, measured demands, reference values and recording and chart fingerprints. It omits filenames, song titles, steps and media. Keep the export private because someone with a copy of a song could match its fingerprint. To check the export locally, run `node scripts/rate.mjs --profile StepCoda-pad-ratings.json`. See [Personal estimates](difficulty.md#personal-estimates) for the calculation.

**Reset ratings** asks before deleting both scales. This leaves song files and pad input settings alone. Ratings stay in this browser, separate from project, pack and sharing files. With storage blocked, export before closing the tab. The standalone file and website can have separate profiles.

## Save and reuse a style

Open **Styles** on a song or in the pack defaults. Try **Stamina** for longer runs, **Jump Around** for two-panel accents, **Crossover Practice** at meter 7 or higher, or **Workout** for streams, jacks, jumps and drills. Duplicate a built-in to make an editable personal copy. Check **Pattern counts & stamina** to see what fit.

After your first generation, **Preview changes** lists the meters affected by the new settings. **Apply settings** saves a preference change that leaves existing steps unchanged. Collapse **Chart settings** to resume when nothing changed. If you have a draft, choose **Cancel changes** to discard it, or dismiss the confirmation to keep working.

Open **Styles** beside **Patterns & stamina** in a song or under **New recordings** in a pack. Both screens share the same library in this browser.

1. Set the sliders, choose **Save current settings** and name the style. Leave **Include meter overrides** checked to keep your custom 9, for example. Clear it to save only the shared settings.
2. On another song, select a saved style to preview changes and affected meters. **Apply style** replaces the generation settings, including overrides. **Undo style** restores the previous settings until you make another adjustment. Generate and review separately when you want new steps. In a pack, only future additions use the new defaults.
3. **Update** replaces a saved style with the current controls. **Duplicate** makes a separate copy to experiment with. Rename or delete styles without changing existing projects or queued songs.

**Export JSON** downloads one `.ddrstyle.json` file. Use **Import JSON** in another browser or on a different site address, review the values and choose **Import style**. Change the name if it is already taken. Applying the imported style is a separate step.

The file includes its name, recommendation mode, vocal focus, pattern sliders, freeze activity, stamina limits and any included overrides. With **Follow Recommendations** on, saved custom values stay inactive until you turn it off. Audio, song details, selected meters, timing, steps and random seeds stay out of the file. If browser storage is unavailable, export before reloading or closing the tab.

See the [glossary](../GLOSSARY.md) for chart terminology and [move reference](../ddr-stepmania-patterns.md) for dance techniques beyond the nine generated patterns.

## Optional reference checks

The app runs with the aggregate medians in `app/src/profiles.json`. To reproduce them from a local folder of SM files, run the first command below. The second command requires FFmpeg on your path or the `FFMPEG` environment variable pointing to its executable.

```sh
node scripts/profile.mjs "Song References" > profiles.local.json
node scripts/compare.mjs "Song References/BUMBLE BEE/BUMBLE BEE.mp3" "Song References/BUMBLE BEE/BUMBLE BEE.sm" 7
```

The profiler groups charts by normalized music filename and reserves roughly a fifth of the songs, including BUMBLE BEE, for evaluation. It prints calibration medians as JSON and sends the evaluation report to standard error. Only copy aggregate profiles into the app after verifying all ten meters are present. The comparison generates from audio before loading the authored chart and reports differences in timing and effort. It checks one repeated rhythm when available. The reference library stays outside the site.

For an independent pack of SM files, run `node scripts/rate.mjs --pack "/path/to/pack"` to compare every classic singles estimate with the authored rating. See the [Dance Pack 3 comparison](difficulty.md#dance-pack-3).

To compare **generated steps** with existing 8s, 9s and 10s, run `node scripts/playtest.mjs --pack "/path/to/pack" 0`. This local analysis tool uses FFmpeg and accepts a matching MP3 or OGG beside each SM file. The last number selects the variation seed. See the [Dance Pack 3 generation results](playtesting.md#generator-45-on-dance-pack-3) for the 4.4 and 4.5 comparison. Keep reports with song names and media outside Git.

For a short pad test and a feedback template, see [First pad session](playtesting.md#first-pad-session). For a comparison across the held-out library, see the [Phase 7 baseline and playtest passages](playtesting.md). The report separates automatic timing from a second run using the original tempo maps.

## Verify the build

Run `npm run verify` for the complete automated check with desktop Google Chrome installed. To run individual stages, use the commands below in order.

```sh
npm test
npm run build
npm run test:browser
```

Run `npm run preview` after building to try the production site on localhost. Use `npm run release` to run verification and write the portable HTML, a source ZIP, a static site ZIP and SHA-256 checksums to `release/`. The [release and playtest guide](release.md) covers offline use, expected outputs, package contents and pad testing.

The browser check uses installed Google Chrome, exercises the production build on a temporary loopback server and separately tests the portable HTML with networking disabled. It checks project saving, relinking, keyboard navigation and exact SSC event and timing recovery. It saves the actual browser download to `test-results/Signal Relay.zip`. The deployable site is in `dist/`. Only the app's own assets are bundled. To exercise the full-length upload, cancellation and generated ZIP checks, run `DDR_TEST_TRACK="Title - Artist.mp3" npm run test:browser` with your local path. This saves a second ZIP under `test-results/`. Add `DDR_TEST_ZIP` with the path to a full-length Alive test ZIP to exercise muted playback of its meter 9.

The pack test also checks cancelled jobs, corrupt MP3s, isolated edits, renamed recordings and the contents of the downloaded ZIP. By default it uses two versions of the bundled demo. With `DDR_TEST_TRACK="Songs/Phase 7/Editable/Alive (Nightmare) - Kid Cudi.mp3"` or another path to the same filename, it saves `Friday Night.ddrpack.json` and `Friday Night.zip` under `test-results/`. Reopen that example with the original Alive MP3 and `app/public/audio/signal-relay.mp3`. Keep personal packs outside the test output folder because the test overwrites its examples.

### Listening and lane checks

Use these landmarks for all four fixture charts. The MP3 has a pickup at 0.25 seconds. Expected times refer to the decoded recording.

| Time in song | Beat | Expected event |
| --- | ---: | --- |
| 0.50, 1.00, 1.50, 2.00 s | 0–3 | Left, down, up, right on consecutive pulses |
| 2.50 s | 4 | Down + up jump |
| 4.00–5.00 s | 7–9 | Hold left across the measure boundary. Tap up on beat 8. |
| 8.50 s | 16 | Left + right jump as tempo changes from 120 to 150 BPM |
| 11.70 s | 24 | Hook returns on the up panel |
| 14.90 s | 32 | Final left + right accent |

The fixture audio is included in a fresh checkout. To recreate it, run `python3 scripts/make_fixture.py --ffmpeg /path/to/ffmpeg` using an encoder with libmp3lame.

## Working on the app

Start with [CLAUDE.md](../CLAUDE.md) for the project design, source map and phased development workflow. Use the [playtesting guide](playtesting.md) to compare chart revisions on a pad.

## License

The [MIT license](../LICENSE) covers the project's original code, documentation, Signal Relay recording and hand-authored demo charts. Speed-adjusted MP3 export uses LAME under the GNU LGPL v3. See [encoder source and replacement instructions](encoder.md) and [third-party notices](../THIRD-PARTY-NOTICES.txt) for bundled components. The project license does not cover music or other material you import. Playable ZIPs include the recording, so check the contents before sharing them.
