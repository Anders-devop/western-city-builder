import { describe, expect, it } from "vitest";
import {
  assertSaveShape,
  decodeSaveString,
  encodeSaveString,
} from "../src/game/systems/saveTransfer";

describe("save transfer", () => {
  it("round-trips JSON including non-ASCII text", () => {
    const json = JSON.stringify({ version: 2, name: "Dustwell ✶ Mæ", placements: [] });
    const text = encodeSaveString(json);
    expect(text.startsWith("DUSTWELL1:")).toBe(true);
    expect(decodeSaveString(text)).toBe(json);
  });

  it("tolerates whitespace from copy and paste", () => {
    const json = JSON.stringify({ version: 2 });
    const text = encodeSaveString(json);
    const spaced = text.slice(0, 12) + "\n  " + text.slice(12);
    expect(decodeSaveString(spaced)).toBe(json);
  });

  it("rejects text without the prefix", () => {
    expect(() => decodeSaveString("{}")).toThrow(/not a Dustwell save/);
  });

  it("rejects damaged base64", () => {
    expect(() => decodeSaveString("DUSTWELL1:%%%")).toThrow();
  });

  it("checks save shape before import", () => {
    expect(() => assertSaveShape(null)).toThrow();
    expect(() => assertSaveShape({ version: 3 })).toThrow();
    expect(() => assertSaveShape({ version: 2, inventory: {} })).toThrow(/town layout/);
    expect(() =>
      assertSaveShape({ version: 2, inventory: {}, placements: [] }),
    ).not.toThrow();
    expect(() => assertSaveShape({ version: 1, inventory: {} })).not.toThrow();
  });
});
