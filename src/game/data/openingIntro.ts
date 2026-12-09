/**
 * Chapter 1 opening (docs/design/story-chapter-1.md, beat 1).
 * The player rolls in on their own caravan; Mae walks up and introduces herself.
 * Short lines, tap to advance, skippable. Shown once per new save.
 */

export interface IntroLine {
  speaker: "Narrator" | "Mae";
  text: string;
}

export const OPENING_INTRO_KEY = "opening-caravan";

export const OPENING_INTRO_LINES: readonly IntroLine[] = [
  { speaker: "Narrator", text: "Dust in the wheels. Your caravan creaks up the last rise into Dustwell." },
  { speaker: "Narrator", text: "The job letter said this town needs settling again. Nobody comes out to greet you. Then a woman in a red scarf walks over." },
  { speaker: "Mae", text: "Mae. The same office hired me, and I got in a day ahead of you. We're colleagues on this job." },
  { speaker: "Mae", text: "The town scattered after the trouble. The folks who stayed in the Cave took lumber and tools from the empty houses to build down there." },
  { speaker: "Mae", text: "We get Dustwell back on its feet. Let's see what we can build." },
];
