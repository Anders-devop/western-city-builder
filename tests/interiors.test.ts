import { describe, expect, it } from "vitest";
import {
  BACK_DOOR_GX,
  BED_GX,
  BED_GY,
  ENTERABLE_BUILDINGS,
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
  it("every enterable building except the Stash has a bedroom with a bed", () => {
    for (const id of ENTERABLE_BUILDINGS) {
      const def = INTERIORS[id];
      if (id === "stash") {
        expect(def.back).toBeUndefined();
        continue;
      }
      expect(def.back, id).toBeDefined();
      const bed = def.back!.props.find((p) => p.label === "Bed");
      expect(bed, id).toMatchObject({ gx: BED_GX, gy: BED_GY });
    }
  });

  it("props never block the doors or their lanes", () => {
    for (const id of ENTERABLE_BUILDINGS) {
      const def = INTERIORS[id];
      for (const p of def.props.filter((q) => !q.walk)) {
        // north door lane and spawn tile in the main room
        expect(!(p.gx === BACK_DOOR_GX && p.gy <= 3), `${id} ${p.label}`).toBe(true);
        expect(!(p.gx === BACK_DOOR_GX && p.gy >= 8), `${id} ${p.label}`).toBe(true);
      }
      for (const p of (def.back?.props ?? []).filter((q) => !q.walk)) {
        // south door of the 9x8 bedroom is column 4, row 7; spawn at row 5
        expect(!(p.gx === BACK_DOOR_GX && p.gy >= 4), `${id} ${p.label}`).toBe(true);
      }
    }
  });

  it("solid props sit inside the walls and never share a tile", () => {
    for (const id of ENTERABLE_BUILDINGS) {
      const rooms = [
        { props: INTERIORS[id].props, maxY: 9 },
        { props: INTERIORS[id].back?.props ?? [], maxY: 6 },
      ];
      for (const { props, maxY } of rooms) {
        const seen = new Set<string>();
        for (const q of props.filter((x) => !x.walk)) {
          expect(q.gx >= 1 && q.gx <= 7 && q.gy >= 1 && q.gy <= maxY, `${id} ${q.label}`).toBe(true);
          const k = `${q.gx},${q.gy}`;
          expect(seen.has(k), `${id} ${q.label} overlaps`).toBe(false);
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
    for (const job of ["rust", "cal"] as const) {
      expect(ownerSleepsAtHome(job, true, "day")).toBe(false);
      expect(ownerSleepsAtHome(job, true, "evening")).toBe(true);
      expect(ownerSleepsAtHome(job, true, "night")).toBe(true);
    }
  });

  it("Mae sleeps by the campfire, not in her hut bed, Evening and Night", () => {
    expect(ownerSleepsAtHome("mae", true, "day")).toBe(false);
    expect(ownerSleepsAtHome("mae", true, "evening")).toBe(false);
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
