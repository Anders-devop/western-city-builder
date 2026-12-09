import { describe, expect, it } from "vitest";
import { CAMP_RESIDENTS, campResidentById } from "../src/game/data/campResidents";
import {
  JUNE_GRAVE_WANT_ID,
  JUNE_MAP_WANT_ID,
  tableWantsFor,
  wantById,
} from "../src/game/data/wants";
import { campTalk, currentCampWant, type CampWantView } from "../src/game/systems/campResidents";
import { wantAnchorReady, wantShortage, wantZoneTilesFor } from "../src/game/systems/residentWants";

const june = campResidentById("june")!;
const view = (id: string, over: Partial<CampWantView> = {}): CampWantView => ({
  def: wantById(id)!,
  status: "idle",
  rewarded: false,
  met: false,
  ...over,
});

describe("camp residents data", () => {
  it("every camp resident has wishes and lines", () => {
    for (const r of CAMP_RESIDENTS) {
      expect(tableWantsFor(r.id).length).toBeGreaterThan(0);
      expect(r.intro.length).toBeGreaterThan(0);
      expect(r.idle.length).toBeGreaterThan(0);
    }
  });

  it("June arrives once the rider's map is found", () => {
    expect(june.arrives({ riderMapFound: false })).toBe(false);
    expect(june.arrives({ riderMapFound: true })).toBe(true);
  });
});

describe("June's wish conditions", () => {
  const world = { placements: [], roads: [] };
  it("map copy reads the rider map flag", () => {
    const def = wantById(JUNE_MAP_WANT_ID)!;
    expect(wantShortage(def, { ...world, riderMapFound: false })).not.toBe("");
    expect(wantShortage(def, { ...world, riderMapFound: true })).toBe("");
    expect(wantAnchorReady(def, world)).toBe(true);
    expect(wantZoneTilesFor(def, world)).toEqual([]);
  });

  it("grave marker counts anywhere in town", () => {
    const def = wantById(JUNE_GRAVE_WANT_ID)!;
    expect(wantShortage(def, world)).toContain("grave marker");
    expect(
      wantShortage(def, { ...world, scenery: [{ gx: 20, gy: 3, id: "scenery_grave" }] }),
    ).toBe("");
  });
});

describe("campTalk", () => {
  it("first talk: intro, then the map wish to accept", () => {
    const t = campTalk(june, {
      introSeen: false,
      wants: [view(JUNE_MAP_WANT_ID), view(JUNE_GRAVE_WANT_ID)],
      roll: 0,
    });
    expect(t.lines.slice(0, june.intro.length)).toEqual([...june.intro]);
    expect(t.action).toMatchObject({ kind: "accept", wantId: JUNE_MAP_WANT_ID });
    expect(t.marksIntro).toBe(true);
  });

  it("grave wish waits for the map wish", () => {
    const wants = [view(JUNE_MAP_WANT_ID, { status: "active" }), view(JUNE_GRAVE_WANT_ID)];
    expect(currentCampWant(wants)?.def.id).toBe(JUNE_MAP_WANT_ID);
    const after = [
      view(JUNE_MAP_WANT_ID, { status: "satisfied", rewarded: true }),
      view(JUNE_GRAVE_WANT_ID),
    ];
    expect(currentCampWant(after)?.def.id).toBe(JUNE_GRAVE_WANT_ID);
  });

  it("active and not met: the waiting line, no action", () => {
    const t = campTalk(june, {
      introSeen: true,
      wants: [
        view(JUNE_MAP_WANT_ID, { status: "satisfied", rewarded: true }),
        view(JUNE_GRAVE_WANT_ID, { status: "active" }),
      ],
      roll: 0,
    });
    expect(t.lines).toEqual([wantById(JUNE_GRAVE_WANT_ID)!.waiting]);
    expect(t.action).toBeNull();
  });

  it("active and met: thanks and completes", () => {
    const t = campTalk(june, {
      introSeen: true,
      wants: [
        view(JUNE_MAP_WANT_ID, { status: "satisfied", rewarded: true }),
        view(JUNE_GRAVE_WANT_ID, { status: "active", met: true }),
      ],
      roll: 0,
    });
    expect(t.lines).toEqual([wantById(JUNE_GRAVE_WANT_ID)!.ready]);
    expect(t.action).toEqual({ kind: "complete", wantId: JUNE_GRAVE_WANT_ID });
  });

  it("all done: small talk", () => {
    const t = campTalk(june, {
      introSeen: true,
      wants: [
        view(JUNE_MAP_WANT_ID, { status: "satisfied", rewarded: true }),
        view(JUNE_GRAVE_WANT_ID, { status: "satisfied", rewarded: true }),
      ],
      roll: 0.99,
    });
    expect(june.idle).toContain(t.lines[0]);
    expect(t.action).toBeNull();
  });
});
