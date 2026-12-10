/**
 * "Where things stand": the goal and the story so far, for the Town panel.
 * Pure. Goal comes from the Cave milestones; story so far is the titles of
 * played story beats, in beat order.
 */

import { nextMilestoneGoal } from "./dungeonDepth";
import { STORY_BEAT_SCENES } from "./storyBeatScenes";

export interface StoryJournal {
  /** One line: the next Cave goal, or a note that all blueprints are found. */
  goal: string;
  /** Titles of the story beats already played, in story order. */
  soFar: string[];
  /** Changes whenever a beat or milestone is added, so the panel shows once per change. */
  signature: string;
}

export function storyJournal(
  seenBeatIds: readonly string[],
  claimedFloors: readonly number[],
): StoryJournal {
  const next = nextMilestoneGoal([...claimedFloors]);
  const goal = next
    ? `Goal: ${next.title}`
    : "Goal: all blueprints found. Keep exploring the Cave.";
  const soFar = STORY_BEAT_SCENES.filter((b) => seenBeatIds.includes(b.id)).map(
    (b) => b.title,
  );
  const signature = `${seenBeatIds.length}|${[...claimedFloors].sort((a, b) => a - b).join(",")}`;
  return { goal, soFar, signature };
}
