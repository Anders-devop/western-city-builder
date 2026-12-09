import { beforeEach, describe, expect, it } from "vitest";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};

const KEY = "western-city-builder-v1";
const { GameState } = await import("../src/game/GameState");

beforeEach(() => store.clear());

describe("save / load", () => {
  it("creates and persists a default v2 save when none exists", () => {
    GameState.load();
    expect(GameState.data.version).toBe(2);
    expect(JSON.parse(store.get(KEY)!).version).toBe(2);
  });

  it("round-trips through localStorage", () => {
    GameState.load();
    GameState.data.hp = 3;
    GameState.save();
    GameState.data = undefined as never;
    GameState.load();
    expect(GameState.data.hp).toBe(3);
  });

  it("resets to defaults on corrupt JSON", () => {
    store.set(KEY, "{not json");
    GameState.load();
    expect(GameState.data.version).toBe(2);
  });

  it("resets on an unknown version", () => {
    store.set(KEY, JSON.stringify({ version: 99, hp: 1 }));
    GameState.load();
    expect(GameState.data.version).toBe(2);
    expect(GameState.data.hp).not.toBe(1);
  });

  it("migrates a v1 save, dropping unknown buildings", () => {
    store.set(KEY, JSON.stringify({
      version: 1,
      hp: 2,
      plots: [
        { buildingId: "well", gx: 3, gy: 3 },
        { buildingId: "not_a_building", gx: 4, gy: 4 },
        {},
      ],
    }));
    GameState.load();
    expect(GameState.data.version).toBe(2);
    expect(GameState.data.placements).toHaveLength(1);
    expect(GameState.data.placements[0]!.buildingId).toBe("well");
    expect(GameState.data.nextPlacementId).toBe(2);
    expect(JSON.parse(store.get(KEY)!).version).toBe(2);
  });

  it("normalizes a sparse v2 save and filters bad placements", () => {
    store.set(KEY, JSON.stringify({
      version: 2,
      placements: [
        { id: 1, buildingId: "well", gx: 3, gy: 3 },
        { id: 2, buildingId: "bogus", gx: 1, gy: 1 },
      ],
    }));
    GameState.load();
    expect(GameState.data.placements.map((p) => p.buildingId)).toEqual(["well"]);
    expect(GameState.data.placements[0]!.rotation).toBe(0);
    expect(GameState.data.roads).toEqual([]);
    expect(GameState.data.prosperity.toastedTiers).toEqual([]);
  });
});

describe("save export / import", () => {
  it("round-trips a save string and keeps a backup of the old save", () => {
    GameState.load();
    GameState.data.hp = 4;
    const text = GameState.exportSaveString();
    store.clear();
    GameState.load();
    GameState.data.hp = 1;
    GameState.save();
    GameState.importSaveString(text);
    expect(GameState.data.hp).toBe(4);
    expect(store.get("western-city-builder-v1-backup")).toBeTruthy();
  });

  it("rejects bad text without touching the save", () => {
    GameState.load();
    GameState.data.hp = 2;
    GameState.save();
    const before = store.get(KEY);
    expect(() => GameState.importSaveString("hello")).toThrow();
    expect(store.get(KEY)).toBe(before);
  });
});
