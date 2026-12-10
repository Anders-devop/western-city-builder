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

describe("schoolhouse construction and interior", () => {
  it("is enterable and has a classroom", async () => {
    const { isEnterable, INTERIORS } = await import("../src/game/data/interiors");
    expect(isEnterable("schoolhouse")).toBe(true);
    expect(INTERIORS.schoolhouse.props.filter((p) => p.label === "Desk").length).toBeGreaterThan(3);
  });

  it("every building but the round ones shows a facing arrow", async () => {
    const { hasFacing } = await import("../src/game/data/doorFacing");
    expect(hasFacing("schoolhouse")).toBe(true);
    expect(hasFacing("stash")).toBe(true);
    expect(hasFacing("well")).toBe(false);
    expect(hasFacing("campfire")).toBe(false);
  });
});
