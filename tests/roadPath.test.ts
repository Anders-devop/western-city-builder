import { describe, expect, it } from "vitest";
import {
  extendPath,
  extendPathTo,
  lineCells,
  planRoadPath,
} from "../src/game/systems/roadPath";

const ok = () => true;
const t = (gx: number, gy: number) => ({ gx, gy });

describe("roadPath", () => {
  it("lineCells gives a 4-connected staircase", () => {
    expect(lineCells(t(0, 0), t(2, 1))).toEqual([t(1, 0), t(2, 0), t(2, 1)]);
  });

  it("extends, backtracks, and ignores loops", () => {
    let p = extendPath([], t(1, 1), ok);
    p = extendPath(p, t(2, 1), ok);
    p = extendPath(p, t(3, 1), ok);
    expect(p).toHaveLength(3);
    expect(extendPath(p, t(2, 1), ok)).toHaveLength(2); // step back
    p = extendPath(p, t(3, 2), ok);
    p = extendPath(p, t(2, 2), ok);
    expect(extendPath(p, t(2, 1), ok)).toHaveLength(p.length); // loop ignored
  });

  it("stops at a blocked cell instead of jumping it", () => {
    const blocked = (c: { gx: number; gy: number }) => !(c.gx === 3 && c.gy === 1);
    const p = extendPathTo([t(1, 1)], t(5, 1), blocked);
    expect(p).toEqual([t(1, 1), t(2, 1)]);
  });

  it("picks straights and corners with the right rotation", () => {
    const plan = planRoadPath([t(1, 1), t(2, 1), t(3, 1), t(3, 2), t(3, 3)]);
    expect(plan[0]).toMatchObject({ roadId: "road_straight", rotation: 0 });
    expect(plan[1]).toMatchObject({ roadId: "road_straight", rotation: 0 });
    // east-west run then turns south: W + S => 270
    expect(plan[2]).toMatchObject({ roadId: "road_corner", rotation: 270 });
    expect(plan[3]).toMatchObject({ roadId: "road_straight", rotation: 90 });
    expect(plan[4]).toMatchObject({ roadId: "road_straight", rotation: 90 });
  });

  it("covers all four corner orientations", () => {
    // N+E => 90 (path comes from north going east)
    expect(planRoadPath([t(1, 0), t(1, 1), t(2, 1)])[1]).toMatchObject({ rotation: 90 });
    // E+S => 180
    expect(planRoadPath([t(2, 1), t(1, 1), t(1, 2)])[1]).toMatchObject({ rotation: 180 });
    // W+N => 0
    expect(planRoadPath([t(0, 1), t(1, 1), t(1, 0)])[1]).toMatchObject({ rotation: 0 });
  });

  it("lays roads two tiles wide, skipping blocked companions", () => {
    // East-west run: companions sit on the row below
    const plan = planRoadPath([t(1, 1), t(2, 1)]);
    expect(plan.slice(0, 2).map((p) => [p.gx, p.gy])).toEqual([[1, 1], [2, 1]]);
    expect(plan.slice(2).map((p) => [p.gx, p.gy])).toEqual([[1, 2], [2, 2]]);
    // A blocked companion is dropped; the path stays whole
    const some = planRoadPath([t(1, 1), t(2, 1)], (c) => c.gy !== 2 || c.gx !== 2);
    expect(some.map((p) => [p.gx, p.gy])).toEqual([[1, 1], [2, 1], [1, 2]]);
  });
});
