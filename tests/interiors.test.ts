import { describe, expect, it } from "vitest";
import {
  bedTile,
  ENTERABLE_BUILDINGS,
  interiorDoorGx,
  interiorRoomSize,
  INTERIORS,
} from "../src/game/data/interiors";
import {
  homeBuildingForRecipe,
  ownerSleepsAtHome,
  presenceForJob,
  recipeOwnerSleepsAtHome,
} from "../src/game/systems/npcRoutines";
import {
  BARKEEPER_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
} from "../src/game/data/lureRecipes";

describe("interiors", () => {
  it("every enterable building except the Stash and Schoolhouse has a bedroom with a bed", () => {
    for (const id of ENTERABLE_BUILDINGS) {
      const def = INTERIORS[id];
      if (id === "stash" || id === "schoolhouse") {
        expect(def.back).toBeUndefined();
        continue;
      }
      expect(def.back, id).toBeDefined();
      const bed = def.back!.props.find((p) => p.label === "Bed");
      expect(bed, id).toMatchObject(bedTile(id));
    }
  });

  it("room size follows the footprint", () => {
    expect(interiorRoomSize("rusts_cabin", "front")).toEqual({ w: 7, h: 6 });
    expect(interiorRoomSize("workshop", "front")).toEqual({ w: 9, h: 6 });
    expect(interiorRoomSize("watchtower", "front")).toEqual({ w: 7, h: 9 });
    expect(interiorRoomSize("saloon", "front")).toEqual({ w: 9, h: 9 });
  });

  it("solid props stay on the floor, off the door lanes, and never share a tile", () => {
    for (const id of ENTERABLE_BUILDINGS) {
      for (const room of ["front", "back"] as const) {
        const props = room === "front" ? INTERIORS[id].props : INTERIORS[id].back?.props ?? [];
        const { w, h } = interiorRoomSize(id, room);
        const door = interiorDoorGx(w);
        const seen = new Set<string>();
        for (const q of props.filter((x) => !x.walk)) {
          const tag = `${id}/${room} ${q.label}`;
          expect(q.gx >= 1 && q.gx <= w - 2 && q.gy >= 1 && q.gy <= h - 2, tag).toBe(true);
          if (q.gx === door) {
            // north door lane (rows 1-2) and the south arrival lane (last 2 floor rows)
            expect(q.gy > 2 && q.gy < h - 3, tag + " blocks a door lane").toBe(true);
          }
          const k = `${q.gx},${q.gy}`;
          expect(seen.has(k), `${tag} overlaps`).toBe(false);
          seen.add(k);
        }
      }
    }
  });

  it("only the Homestead bed is a rest verb", () => {
    for (const id of ENTERABLE_BUILDINGS) {
      const verbs = (INTERIORS[id].back?.props ?? []).map((p) => p.verb);
      expect(verbs.includes("rest"), id).toBe(id === "homestead");
    }
  });
});

describe("owner sleep routine", () => {
  it("shop owners and the scout sleep at Night only", () => {
    for (const job of ["barkeeper", "smith", "trader", "scout"] as const) {
      expect(ownerSleepsAtHome(job, true, "day"), job).toBe(false);
      expect(ownerSleepsAtHome(job, true, "evening"), job).toBe(false);
      expect(ownerSleepsAtHome(job, true, "night"), job).toBe(true);
      expect(presenceForJob(job, "night"), job).toBe("indoors");
    }
  });

  it("housed residents sleep Evening and Night", () => {
    for (const job of ["mae", "rust", "cal"] as const) {
      expect(ownerSleepsAtHome(job, true, "day")).toBe(false);
      expect(ownerSleepsAtHome(job, true, "evening")).toBe(true);
      expect(ownerSleepsAtHome(job, true, "night")).toBe(true);
    }
  });


  it("nobody sleeps without a home", () => {
    expect(ownerSleepsAtHome("smith", false, "night")).toBe(false);
  });

  it("each recipe maps to a building that has a bedroom", () => {
    for (const r of [BARKEEPER_LURE, SMITH_LURE, TRADER_LURE, SCOUT_LURE]) {
      const home = homeBuildingForRecipe(r.id);
      expect(home).toBeTruthy();
      expect(INTERIORS[home as keyof typeof INTERIORS].back).toBeDefined();
      expect(recipeOwnerSleepsAtHome(r.id, true, "night")).toBe(true);
    }
  });
});
