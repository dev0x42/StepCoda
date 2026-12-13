# Pattern controls and counts

Clear **Follow Recommendations** to adjust any of nine patterns for the selected meters. Leave individual controls on Recommended to follow the generator. None forbids a match anywhere in the accepted chart, even at a phrase boundary. Rare, Sometimes and Often steer how frequently eligible passages are used. The song, meter, free feet and other exclusions limit what fits. Requested patterns can overlap.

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

For example, at 120 BPM, Left–Right repeated four times on consecutive eighths matches both Drills and Streams. With Streams set to None, any drill that would extend into an eight-step alternating stream is ineligible. The checks run on candidate patterns and on the final combined chart. See [pattern tests](../tests/patterns.test.mjs).

## Reading effort

The fast-run display measures physical workload across all landings, including jumps and hold heads. It uses the 350 ms threshold regardless of beat division or intended foot. This is why a chart can show zero Streams while still having a sustained fast passage.

The current difficulty safeguard is provisional. For a chart with at least 32 rows before thinning and one or more exclusions, the generator flags a result that retains less than 85% of the initial rows on meter 10 or 70% on lower meters. Retry changes the seed under the same rules. If a meter keeps failing, change the shared preferences or choose a lower meter. Successful meters remain available.
