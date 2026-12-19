// One palette for authored, generated and reopened charts. A quarter note
// spans one beat, so an odd eighth of a beat is a thirty-second note.
export const divisions = [
  { label: "Half", color: "#ff6969" },
  { label: "Quarter", color: "#60acff" },
  { label: "Eighth", color: "#ffdb57" },
  { label: "Sixteenth", color: "#6fea98" },
  { label: "32nd", color: "#c394ff" },
];

export function division(beat: number) {
  if (!Number.isInteger(beat * 8)) return { label: "Fine row", color: "#ffad63" };
  const tick = Math.round(beat * 8);
  return divisions[
    tick % 16 === 0
      ? 0
      : tick % 8 === 0
        ? 1
        : tick % 4 === 0
          ? 2
          : tick % 2 === 0
            ? 3
            : 4
  ];
}
