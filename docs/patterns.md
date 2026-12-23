# Pattern controls and counts

Open **Chart settings** → **Customize**. If you’re viewing level 9, **Only 9** starts selected. Choose **All selected levels** to change shared values, or pick another level in **Settings for**. Review the affected levels before choosing **Preview changes**. In a pack, choose **Customize** under **New recordings**. Click **Customize** again to collapse the sliders and keep the current settings active. Check **Follow Recommendations** to return to automatic choices for the song and meter.

- **0** excludes a pattern everywhere in a generated chart, including across phrase boundaries.
- **1–10** control how often the generator tries a move where it fits. **5** is moderate. **10** looks for frequent opportunities. The same value can produce different counts on different songs. Meter, tempo, free feet and overlapping patterns all affect placement.
- **Auto** follows the meter and phrase. It can give a different result from 5. Earlier projects that used named frequencies retain their settings and saved steps.
- **Shared** inherits the current shared value. For example, set Jumps to 0 under **Shared settings**, then select meter 9 and choose **Auto** for Jumps. Only the 9 can have jumps. **Reset meter** makes it inherit the shared choices again.

**Jumps** favor strong hits with space to land and step away. A clear accent can move a jump off the usual alternating beats. **Holds** favor notes that ring out, sung accents and gaps before the next step. StepCoda estimates sustain from the sound after each attack. A busy mix can make short notes sound sustained, so listen as you preview changes. The frequency sliders still set how often each move can appear.

**Vocal focus** changes which accents get steps. Auto (8/10) favors likely sung or spoken syllables, including offbeats. At 0 you get the earlier beat-led rhythm. At 10 the generator gives its strongest preference to vocal cues. The slider works with shared settings, meter overrides, pack defaults and saved styles.

The app looks for a pitch and its harmonics rising together in the mix. It uses the beat when an eight-beat phrase has fewer than two clear cues. Otherwise it ranks nearby playable subdivisions on the current tempo map, keeping room for breaks. Instruments can trigger the detector and soft vocals may be missed. Reopening a project keeps the saved steps. For a project made before generator 4.3, reroll a passage or change Vocal focus from Auto to 8 and generate a new set to preview the new phrasing.

Set **Holds** to control freeze starts and **Steps during freezes** to choose how often the other foot moves. Use 0 for resting freezes or 10 to favor activity whenever the music and footwork allow. Activity begins with a single tap at meter 6. From meter 7, the other foot can play several accents or both feet can land together with one or both arrows held. From meter 8, a longer freeze can contain one or two shorter holds. Each short hold releases before the next step and before the long hold ends. Faster passages may only have room for a tap or rest.

A jump with two freezes counts as one jump and two hold starts. **Jumps** at 0 excludes both types of jump hold. **Holds** at 0 excludes every freeze. **Pattern counts & stamina** links to the first example of each variation in the current chart. The example counts can overlap when a long freeze contains several steps and a shorter hold.

In the chart studio, open **Pattern counts & stamina**. Each row shows the requested setting, the number of matches and the rate per minute between the first and last landings. The same passage may count toward more than one pattern. Manual edits update the counts and can exceed generation limits.

## What the app counts

A row is one landing time. A single tap is a row with one ordinary tap. A hold head or jump interrupts a single-tap sequence. Close taps are at most half a beat and 350 ms apart. Alternation requires different feet and different panels. A jump across two panels counts as one jump. The report counts disjoint windows of each type, so a 16-step uninterrupted stream counts as two groups of eight. A single passage can contribute to multiple controls.

| Pattern | Match |
| --- | --- |
| Jumps | Two simultaneous heads. A continuing hold and one free-foot tap use two feet and count as a hold with a tap. |
| Holds | A head with a release on the same panel at a later beat. Its foot and panel stay occupied through the tail. |
| Streams | Eight consecutive close, alternating single taps. |
| Staircases | Four single taps in Left, Down, Up, Right order or the reverse. Each gap is at most one beat and 650 ms. |
| Triples | Three close, alternating single taps. A larger gap or chart boundary must separate the burst at each end. |
| Gallops | Two different panels within a quarter of a beat and 200 ms. Each neighboring gap, where present, must be at least 1.75 times the short gap. |
| Jacks | Two consecutive single taps on the same panel within 350 ms. |
| Drills | Six close, alternating single taps on two panels with equal beat spacing. Eight such taps also form a stream. |
| Crossovers | An intended left foot on Right or right foot on Left. The generator stores the intended foot internally. The player can choose different footing on the pad. |

For example, at 120 BPM, Left–Right repeated four times on consecutive eighths matches both Drills and Streams. With Streams set to 0, any drill that would extend into an eight-step alternating stream is ineligible. The checks run on candidate patterns and on the final combined chart. See [pattern tests](../tests/patterns.test.mjs).

## Reading effort

**Streams** controls the frequency of alternating tap sequences. **Stamina** measures elapsed time between landings across tempo changes. Jumps and freeze starts count as landings. This is why a chart can show zero Streams and still have a sustained fast passage.

| Control | Range | How it works |
| --- | --- | --- |
| Maximum fast run | Auto or 0.5–30 s | Measure from first to last landing while successive gaps stay at or below 350 ms. |
| Minimum recovery | Auto or 0.25–5 s | After at least eight fast landings, allow this much time with both feet free before the next landing. A continuing hold delays the start of recovery. |

Both sliders move in quarter-second steps. Auto leaves that limit unconstrained. Use the arrow keys for small changes and Enter to select the displayed slider position. In **Pattern counts & stamina**, select a run, recovery or flagged violation to jump to the passage with a short lead-in. A chart with no sustained run followed by another landing has no recovery gap to measure.

The current difficulty safeguard is provisional. For a chart with at least 32 rows before thinning and exclusions or cuts for stamina, the generator flags a result that retains less than 85% of the initial rows on meter 10 or 70% on lower meters. Retry changes the seed under the same rules. If a meter keeps failing, try a longer run, shorter recovery or fewer exclusions on that meter. Successful meters remain available.
