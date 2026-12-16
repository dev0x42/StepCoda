import type { Scale } from "./scale.ts";

export type Lane = 0 | 1 | 2 | 3;
export interface Note {
  beat: number;
  lane: Lane;
  endBeat?: number;
}
export interface Chart {
  scale?: Scale;
  meter: number;
  notes: Note[];
}
export interface Timing {
  beatZero: number;
  tempos: { beat: number; bpm: number }[];
}

export function timeAtBeat(timing: Timing, beat: number): number {
  let seconds = timing.beatZero;
  for (const [index, segment] of timing.tempos.entries()) {
    const nextBeat = timing.tempos[index + 1]?.beat ?? Infinity;
    seconds += ((Math.min(beat, nextBeat) - segment.beat) * 60) / segment.bpm;
    if (beat <= nextBeat) break;
  }
  return seconds;
}

export const demoSha256 =
  "81d623fe1a9303aa7790fb730a44319f42d3695023dca8a1ca4c4a4f8b7b920d";

export const song = {
  title: "Signal Relay",
  artist: "StepCoda",
  audioFile: "signal-relay.mp3",
  timing: {
    beatZero: 0.5,
    tempos: [
      { beat: 0, bpm: 120 },
      { beat: 16, bpm: 150 },
    ],
  },
  duration: 16,
};

const panels = { L: 0, D: 1, U: 2, R: 3 } as const;
type Panel = keyof typeof panels;
type Cue = [beat: number, panels: Panel | "LR" | "DU", endBeat?: number];

// Four hand-authored eight-beat phrases. All charts share an opening lane
// check, the left hold over beat 8, the jump on 16, and the closing accent.
const opening: Cue[] = [
  [0, "L"],
  [1, "D"],
  [2, "U"],
  [3, "R"],
  [4, "DU"],
  [6, "D"],
  [7, "L", 9],
];
const hook: Cue[] = [
  [0, "U"],
  [1.5, "R"],
  [2, "D"],
  [3, "L"],
  [4, "U"],
  [5.5, "R"],
  [6, "D"],
  [7.5, "L"],
];
const variations: Record<number, Cue[]> = {
  4: [],
  5: [
    [3.5, "D"],
    [6.5, "R"],
  ],
  6: [
    [0.5, "D"],
    [2.5, "R"],
    [3.5, "U"],
    [6.5, "R"],
  ],
  7: [
    [0.5, "D"],
    [1, "U"],
    [2.5, "R"],
    [3.5, "U"],
    [4.5, "D"],
    [5, "U"],
    [6.5, "R"],
    [7, "D"],
  ],
};

function fixtureChart(meter: number): Chart {
  const cues: Cue[] = [
    ...opening,
    [8, "U"],
    [9.5, "R"],
    [10, "D"],
    [11, "L"],
    [12, "U"],
    [13.5, "R"],
    [14, "D"],
    [15, "L"],
  ];
  for (const start of [16, 24]) {
    for (const [beat, panel] of [...hook, ...variations[meter]]) {
      cues.push([start + beat, start === 16 && beat === 0 ? "LR" : panel]);
    }
  }
  cues.push([32, "LR"]);
  return {
    meter,
    notes: cues
      .sort((a, b) => a[0] - b[0])
      .flatMap(([beat, panel, endBeat]) =>
        [...panel].map((key) => ({
          beat,
          lane: panels[key as Panel],
          endBeat,
        })),
      ),
  };
}

export const charts = Object.keys(variations).map(Number).map(fixtureChart);
