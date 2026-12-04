# WES-100 — Second dwelling / Regular (kickoff)

**Status:** **Ready to build** (2026-12-04)  
**Fantasy:** Dark Cloud 2 — another immigrant only **belongs** after a **roof**; Saloon strangers stay passers until then  
**Already on main:** D3 Rust cabin + passers-by ([D3-builder-handoff.md](./D3-builder-handoff.md) · `rusts_cabin` / `lure_rust`) · craft tip **#100** (`0289872`)  
**This slice:** A **second** dwelling + **second** named Regular — not a redo of Rust  
**Branch:** off latest `main` after craft **#100** · one agent · **one PR** (e.g. `cursor/wes-100-second-dwelling-regular-…`)  
**Prefs lock:** Named Regular **only after** own home via Lure C; **Saloon alone → passers-by only** (never named) · caravan WES-108 reuse · floating A · no freaking labels · Unity hold · **no** `dustwell-*` Publish  
**Gates:** sticky Art / CR / GT **after** builder ships PR (not blocking kickoff)

---

## One sentence

Dustwell gets a **second cabin** (Lure C) and a **second named Regular** who only appears after that home finishes — until then the Saloon still only shows **passers-by** for anyone without a roof.

---

## Why (system justification)

| Keep | Why |
|------|-----|
| Second dwelling | Proves dwellings aren’t a one-off Rust hack; Georama roofs scale |
| Second Regular | Town voice beyond Mae / ops staff / Rust |
| Passers until home | Director lock — Saloon alone never spawns named Regulars |
| Reuse Rust cabin pipeline | Same `DWELLING_BUILDINGS` + lure + caravan + routines |

| Cut / defer | Why |
|-------------|-----|
| Third+ dwellings | After this Pass |
| Full Wanted board (D6) | Separate |
| Ops specialists living in cabins | Barkeeper/Smith/Trader stay workplace-tied |
| Unity | Hold |

---

## Character v1 (ship this)

| | |
|--|--|
| **Nameplate** | `CAL` (short western — Display on Board) |
| **Role** | Second Regular — canyon gossip alternate + soft trade/tease; **never Build** |
| **Home** | `cals_cabin` (or `second_cabin`) — 1×1 dwelling, Lure C site → gather → Cal finishes |
| **Hangout** | Day: outdoors near **own cabin**. Eve+Night: **Saloon** interior (can share bar area with Rust; distinct silhouette). Not in cabin at Night. |
| **Until home** | No Cal sprite; Saloon passers-by unchanged |

Silhouette: distinct from Mae / Rust / ops (e.g. shorter brim + scarf tint). Temp name float OK per prefs.

---

## Scope v1 (must ship)

1. **Building** `cals_cabin` in `buildings.ts` + `DWELLING_BUILDINGS` + site recipe + enterable sparse interior.  
2. **Lure** `lure_cal` in `lureRecipes.ts` → `ACTIVE_LURES`; Mae checklist when Saloon exists (and ideally Rust settled so order teaches “another roof”). Require civic gates similar to Rust (Campfire/Stash; Saloon complete).  
3. **Caravan** arrival uses existing WES-108 path (site park → behind) — **don’t rewrite pathing**.  
4. **Routines** via existing resident/schedule helpers (home day / Saloon eve-night).  
5. **Talk Board** D1 — short tree (who / canyon tip / goodbye); never Build; optional Wanted tease.  
6. **Seed:** `?cal=1` — Saloon + Rust cabin done + Cal site ready or settled + Eve pin.  
7. Floating **A** only; DEBUG force settle OK.

### Soft same PR

- Passers-by still appear if Cal unsettle (and Rust already home).  
- Mae line: “Another roof means another neighbor.”

### Out of scope

WES-99 craft/torch · trader stock · prosperity · third Regular · Wanted scrap board · Unity

---

## Collision map (parallel)

| Own | Avoid |
|-----|--------|
| `cals_cabin` / `lure_cal` / Cal spawn + Board | `craftRecipes` / Cave light / watch HUD (WES-99) |
| Dwelling list extend | Caravan path core rewrite |
| Saloon interior seat for Cal | Trader/Smith shop Boards |

Rebase often; keep Cal talk in thin `CalDialogue` / shared Board helper.

---

## Acceptance (390×780)

1. No Cal cabin → no CAL Board / no Cal sprite.  
2. Finish Cal cabin (Lure C + caravan) → Cal Day at cabin; Eve/Night in Saloon.  
3. Rust + Cal can both exist without stacking sprites on one tile.  
4. Passers still OK when appropriate; Mae never loses Build monopoly.  
5. No permanent labels; D1 chrome.  
6. Try Live + UI PASS.

---

## Producer note

Staff **one PR** from craft-#100 `main`. Detail UI can lean on [D3-saloon-regular-ui.md](./D3-saloon-regular-ui.md) patterns with **Cal** substituted — do not reopen Rust cabin code paths except shared dwelling helpers. Unity hold. Tip-publish stays **`western-city-builder`** only (coordinator) — builders do **not** create `dustwell-*` apps.
