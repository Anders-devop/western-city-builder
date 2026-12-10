import { describe, expect, it } from "vitest";
import { BUILDINGS } from "../src/game/data/buildings";
import { BUILD_UNLOCKS } from "../src/game/data/buildUnlocks";
import { WANTS, TEACHER_BELL_WANT_ID, TEACHER_SCHOOL_WANT_ID } from "../src/game/data/wants";
import { buildingSignKey } from "../src/game/art/buildingSigns";

describe("schoolhouse", () => {
  it("exists, waits on the teacher, has no sign", () => {
    expect(BUILDINGS.schoolhouse.unique).toBe(true);
    expect(BUILD_UNLOCKS.schoolhouse?.need).toEqual({ type: "resident", id: "teacher" });
    expect(buildingSignKey({} as never, "schoolhouse")).toBeNull();
  });

  it("school wish comes before the bell wish", () => {
    const bell = WANTS.find((w) => w.id === TEACHER_BELL_WANT_ID)!;
    expect(bell.after).toBe(TEACHER_SCHOOL_WANT_ID);
    const school = WANTS.find((w) => w.id === TEACHER_SCHOOL_WANT_ID)!;
    expect(school.condition).toEqual({ type: "building_built", building: "schoolhouse" });
  });
});
