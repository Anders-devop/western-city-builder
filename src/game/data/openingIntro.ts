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
  { speaker: "Narrator", text: "Nobody comes out to meet you. Then a woman in a red scarf walks over." },
  { speaker: "Mae", text: "Name's Mae. I run the place, when there's a place to run." },
  { speaker: "Mae", text: "The well went dry this summer. Folks left, and the ones who stayed are tired." },
  { speaker: "Mae", text: "Park your wagon anywhere on a road. Let's see what we can build." },
];
