import { describe, expect, it } from "vitest";
import { campResidentById } from "../src/game/data/campResidents";
import { TEACHER_BELL_WANT_ID, wantById } from "../src/game/data/wants";
import { wantShortage } from "../src/game/systems/residentWants";

const teacher = campResidentById("teacher")!;

describe("schoolteacher", () => {
  it("arrives once the first fire has played", () => {
    expect(teacher.arrives({ riderMapFound: false })).toBe(false);
    expect(teacher.arrives({ riderMapFound: false, firstFireSeen: false })).toBe(false);
    expect(teacher.arrives({ riderMapFound: false, firstFireSeen: true })).toBe(true);
  });

  it("the bell wish reads a placed school bell", () => {
    const def = wantById(TEACHER_BELL_WANT_ID)!;
    const world = { placements: [], roads: [], scenery: [] };
    expect(wantShortage(def, { ...world, riderMapFound: false })).not.toBe("");
    expect(
      wantShortage(def, {
        ...world,
        riderMapFound: false,
        scenery: [{ gx: 3, gy: 3, id: "scenery_bell" }],
      }),
    ).toBe("");
  });
});

import { TEACHER_NOOK_WANT_ID } from "../src/game/data/wants";

describe("schoolteacher reading nook", () => {
  it("the nook wish follows the bell and reads a placed nook", () => {
    const def = wantById(TEACHER_NOOK_WANT_ID)!;
    expect(def.after).toBe(TEACHER_BELL_WANT_ID);
    const world = { placements: [], roads: [], scenery: [], riderMapFound: false };
    expect(wantShortage(def, world)).not.toBe("");
    expect(
      wantShortage(def, {
        ...world,
        scenery: [{ gx: 4, gy: 4, id: "scenery_reading_nook" }],
      }),
    ).toBe("");
  });
});
