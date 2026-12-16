# StepCoda

The project turns music into playable StepMania songs.

## Language

**Chart**\
A sequence of timed arrows and other playable events for one song, play mode, and difficulty.

**Simfile**\
The text file that links a song's music, timing information, and one or more **charts**.

**Pattern**\
A recognizable arrangement of **chart** events, such as a jump, a gallop, or a staircase.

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
A local record of a song’s **beat grid**, pattern preferences, and accepted **charts** that the player can reopen with the matching MP3.

**Song pack**\
A named collection of songs. Each song has its own music, timing and **charts**. The playable pack ZIP contains one folder per song inside the named pack folder.

**Pack project**\
A local file containing the pack name, song order and editable **project file** data for every entry. The player can reconnect the original MP3s to continue working on the pack.
