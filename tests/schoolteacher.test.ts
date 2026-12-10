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
