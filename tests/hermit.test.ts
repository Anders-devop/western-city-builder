import { describe, expect, it } from "vitest";
import {
  HERMIT_PER_TRIP,
  HERMIT_STOCK_CAP,
  defaultHermit,
  hermitWorks,
  normalizeHermit,
} from "../src/game/data/hermit";

describe("hermit", () => {
  it("does nothing without tools or food", () => {
    expect(hermitWorks(defaultHermit()).worked).toBe(false);
    expect(hermitWorks({ ...defaultHermit(), axe: true }).worked).toBe(false);
    expect(hermitWorks({ ...defaultHermit(), rations: 2 }).worked).toBe(false);
  });

  it("gathers per tool and uses up a ration", () => {
    const t = hermitWorks({ ...defaultHermit(), axe: true, pick: true, rations: 2 });
    expect(t.worked).toBe(true);
    expect(t.state.rations).toBe(1);
    expect(t.state.stock).toEqual({ wood: HERMIT_PER_TRIP.wood, ore: HERMIT_PER_TRIP.ore });
    const axeOnly = hermitWorks({ ...defaultHermit(), axe: true, rations: 1 });
    expect(axeOnly.state.stock.ore).toBe(0);
  });

  it("caps the stock", () => {
    let s = { ...defaultHermit(), axe: true, pick: true, rations: 99 };
    for (let i = 0; i < 20; i++) s = hermitWorks(s).state;
    expect(s.stock.wood).toBe(HERMIT_STOCK_CAP);
    expect(s.stock.ore).toBe(HERMIT_STOCK_CAP);
  });

  it("loads old or bad saves safely", () => {
    expect(normalizeHermit(undefined)).toEqual(defaultHermit());
    expect(normalizeHermit({ axe: true, rations: -3, stock: { wood: "x" } }).rations).toBe(0);
  });
});
