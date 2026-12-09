/**
 * Talk logic for camp residents (data/campResidents.ts). Pure: the caller
 * passes in want state, this decides what they say and what the one action
 * tile does. TownScene only shows the result.
 */

import type { CampResidentDef } from "../data/campResidents";
import type { WantDef } from "../data/wants";

export interface CampWantView {
  def: WantDef;
  status: "idle" | "active" | "building" | "satisfied";
  rewarded: boolean;
  met: boolean;
}

export type CampTalkAction =
  | { kind: "accept"; wantId: string; label: string }
  /** Run as soon as the talk opens; the lines already say thanks. */
  | { kind: "complete"; wantId: string };

export interface CampTalk {
  /** Panels in order; the action tile shows on the last one. */
  lines: string[];
  action: CampTalkAction | null;
  /** Mark the intro seen once the talk closes. */
  marksIntro: boolean;
}

/** The wish they are on: first not rewarded whose `after` is rewarded. */
export function currentCampWant(
  wants: readonly CampWantView[],
): CampWantView | null {
  const done = new Set(wants.filter((w) => w.rewarded).map((w) => w.def.id));
  return (
    wants.find(
      (w) => !w.rewarded && (!w.def.after || done.has(w.def.after)),
    ) ?? null
  );
}

export function campTalk(
  def: CampResidentDef,
  opts: {
    introSeen: boolean;
    wants: readonly CampWantView[];
    /** 0..1, picks the idle line. */
    roll: number;
  },
): CampTalk {
  const lines: string[] = opts.introSeen ? [] : [...def.intro];
  const want = currentCampWant(opts.wants);
  let action: CampTalkAction | null = null;
  if (!want) {
    const i = Math.min(def.idle.length - 1, Math.floor(opts.roll * def.idle.length));
    lines.push(def.idle[i] ?? "");
  } else if (want.status === "idle") {
    lines.push(want.def.ask);
    action = {
      kind: "accept",
      wantId: want.def.id,
      label: want.def.reply ?? "Sure",
    };
  } else if (want.met) {
    // Done already: they notice and thank you right away (caller completes it)
    lines.push(want.def.ready);
    action = { kind: "complete", wantId: want.def.id };
  } else {
    lines.push(want.def.waiting);
  }
  return { lines, action, marksIntro: !opts.introSeen };
}
