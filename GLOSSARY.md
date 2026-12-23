# StepCoda glossary

**Chart**\
A sequence of timed arrows and other playable events for one song, play mode, and difficulty.

**Simfile**\
The text file that links a song's music, timing information, and one or more **charts**.

**Pattern**\
A recognizable arrangement of **chart** events, such as a jump, a gallop, or a staircase. See [how StepCoda counts each pattern](docs/patterns.md#what-the-app-counts).

**Meter**\
The integer difficulty of one **chart** on the selected scale, Classic 1–10 or Modern 1–19. A player can request several meters on one scale for the same song. The decimal estimates describe the steps and leave the exported meter unchanged.

**Difficulty label**\
The named category of a **chart** in StepMania, such as Medium or Hard. Two **charts** with different **meters** can belong to the same category.

**Follow Recommendations**\
The default setting under which the generator chooses **pattern** frequencies for the music and the selected **meter**. A player can override an individual pattern and leave the others on this setting.

**Beat grid**\
The mapping between musical beats and positions in the recording, shared by every **chart** for that song.

**Beat anchor**\
A beat the player identifies at a particular point in the recording to correct the **beat grid**.

**Variation**\
An alternative **chart** for the same song and **meter**, generated with the same pattern preferences.

**Project file**\
A local record of a song’s **beat grid**, pattern preferences, and accepted **charts** that the player can reopen with the matching recording.

**Song pack**\
A named collection of songs. Each song has its own music, timing and **charts**. The playable pack ZIP contains one folder per song inside the named pack folder.

**Pack project**\
A local file containing the pack name, song order and editable **project file** data for every entry. The player can reconnect the original recordings to continue working on the pack.

**Section**\
A named part of the song shared by every meter. A loop marks the passage to practice or reroll. A lock protects a range of beats on one meter.

**Hold or freeze**\
Keep the panel pressed until the tail ends. The other foot can still play steps during the hold.

**Footwork**\
A crossover takes one foot across the body. A double-step uses the same foot twice in a row. A foot switch changes feet on the same panel. StepCoda shows intended or inferred contacts in the [chart inspector](docs/guide.md#inspect-a-chart).

**Hand step**\
A row that needs three or four panels at once, including held panels. A player may use a hand or cover two panels with one foot, called a bracket. The generator plans for two feet. Manual edits can include hand steps.
