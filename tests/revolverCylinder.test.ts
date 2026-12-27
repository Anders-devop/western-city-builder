import { describe, it, expect } from "vitest";
import {
  createCylinder,
  fireChamber,
  gateChamber,
  loadedCount,
  syncCylinder,
} from "../src/game/ui/revolverCylinderModel";

describe("revolver cylinder model", () => {
  it("starts with one loaded chamber per bullet", () => {
    const m = createCylinder(6, 6);
    expect(loadedCount(m)).toBe(6);
    expect(m.loaded.every(Boolean)).toBe(true);
  });

  it("each shot removes exactly one visible bullet and spins one step", () => {
    const m = createCylinder(6, 6);
    const gate0 = gateChamber(m);
    expect(fireChamber(m)).toBe(true);
    expect(loadedCount(m)).toBe(5);
    expect(m.rotTarget).toBe(1);
    expect(gateChamber(m)).not.toBe(gate0);
  });

  it("does not fire an empty cylinder", () => {
    const m = createCylinder(6, 0);
    expect(fireChamber(m)).toBe(false);
    expect(loadedCount(m)).toBe(0);
  });

  it("sync follows the ammo count after shots", () => {
    const m = createCylinder(8, 8);
    syncCylinder(m, 5, 8, -1, 0);
    expect(loadedCount(m)).toBe(5);
    syncCylinder(m, 5, 8, -1, 10);
    expect(loadedCount(m)).toBe(5);
  });

  it("reload fills bullets back in as progress runs", () => {
    const m = createCylinder(6, 0);
    syncCylinder(m, 0, 6, 0, 0);
    expect(loadedCount(m)).toBe(0);
    syncCylinder(m, 0, 6, 0.5, 100);
    expect(loadedCount(m)).toBe(3);
    syncCylinder(m, 0, 6, 0.99, 200);
    expect(loadedCount(m)).toBe(5);
    syncCylinder(m, 6, 6, -1, 300);
    expect(loadedCount(m)).toBe(6);
  });

  it("rebuilds when the cylinder size changes (upgrade)", () => {
    const m = createCylinder(6, 6);
    const r = syncCylinder(m, 8, 8, -1, 0);
    expect(r.n).toBe(8);
    expect(loadedCount(r)).toBe(8);
  });
});
