# WES-99 — Workshop craft bench (kickoff)

**Status:** Ready / mid-build — **expanded** with Anders adds (watch + Cave torch + outdoor moon Night + **wall lanterns**) · **fold into this PR, not a new WES id**  
**Fantasy:** Dark Cloud 2 forge — Canyon mats teach **time**, **Cave light**, and **authored wall lanterns**  
**Template:** Barkeeper / Trader **phone Board** ([wes-98-interior-trader-shops-kickoff.md](./wes-98-interior-trader-shops-kickoff.md)) — not a forge minigame  
**Prefs:** Craftable watch · Cave pitch-black without light · soft mats · floating A · no freaking labels · Unity **hold**  
**Branch:** `cursor/wes-99-workshop-craft-bench-1111` (off latest `main`)  
**Delta detail:** [wes-99-watch-and-cave-light.md](./wes-99-watch-and-cave-light.md) — §2 carried torch · §3 outdoor Night · **§4 wall lanterns**

---

## One sentence

Settled **Smith** → **Craft Board** → Canyon mats become a **western pocket watch** (corner period face) and a **torch/lantern** so the **Cave is pitch black** until you bring light — Forest wood alone must not solve the dark.

---

## Fold vs new task (decision)

| Item | Call |
|------|------|
| Pocket watch (craft + HUD) | **Fold into WES-99** — craft output |
| Carried torch / hand lantern | **Fold into WES-99** — craft output |
| Cave pitch-black + light pool | **Fold into WES-99 same PR** — torch is useless without it; one phone fantasy |
| Outdoor moon Night | **Fold into WES-99** — same branch; follow commit OK if choked |
| **Wall lanterns (install + burn + refill)** | **Fold into WES-99** — see delta §4; **same PR if feasible**, else same-branch follow commit (not a new id) |
| New WES-### | **No** — default one fantasy on this branch |

---

## Why now (system justification)

| Keep | Why |
|------|-----|
| Watch HUD after craft | Period without banned coach chips — face *is* the tell; darkens Eve/Night |
| Pitch-black Cave | Cave becomes the engine; torch/lantern spend Ore/Scrap/Relics |
| Soft-mat Craft Board | Same chrome as trader; phone-safe |
| Short buffs (nail / whet / charm) | Still valuable Cave/Georama sinks |

| Cut / defer | Why |
|-------------|-----|
| Real-clock / analog minute hand | Period triad only (Day / Eve / Night) |
| Multiple light inventory slots | One active light flag v1 |
| Permanent weapon tree | Later |
| Unity | Hold |

---

## Scope v1 (must ship)

### A — Craft Board (existing)

1. **Gate:** Workshop complete + `lure_smith` settled + smith present (#86 busy skip).  
2. **Entry:** Floating **A** on Smith → Board **`SMITH`** / **`CRAFT`**.  
3. **Chrome:** `CraftBoard.ts` + `craftRecipes.ts` (mirror trader). ≤**4** craft lines + Goodbye on 390×780 (was 3 — watch/torch added).  
4. **Seed:** `?craftbench=1` includes Ore/Scrap/Relics + Wood + Hide; Eve near Workshop.

### B — Recipes (Canyon must matter)

| Craft | Cost (soft) | Effect | Clears / persists |
|-------|-------------|--------|-------------------|
| **Pocket watch** | `ore` 2 + `scrap` 3 + `relics` 1 | Unlocks **corner watch HUD** (western face). Face wash **bright Day → warmer Eve → dark Night** | **Persists** in save once crafted |
| **Torch** | `wood` 2 + `scrap` 2 + `ore` 1 | Enables **Cave light pool** (small radius). Without any light item → Cave near pitch black | Consumable **per Cave run** *or* lasts until leave Cave — pick **lasts one Cave run** |
| **Nail kit** | `scrap` 4 + `ore` 2 | Next site plant **−1 wood** | On use / next Day |
| **Whetstone** | `ore` 3 + `scrap` 2 | Cave +damage one run | Leave Cave / next Day |

**Lucky charm** moves to **soft/optional** if Board row budget is tight — watch + torch are **must**. At least watch + torch + one more require Ore/Relics.

**Lantern (optional same PR):** `ore` 3 + `relics` 1 + `scrap` 1 — larger light radius than torch. If cut, torch alone is enough for v1.

### C — Watch HUD

- Only if `hasPocketWatch` (or equivalent) in save.  
- **Corner** (prefer top-opposite DEBUG / clear of HP pack — e.g. top-right under safe HUD).  
- Shows period via **face art / tint**, not a text “Evening” chip (prefs anti-label). Optional tiny hand pose is fine.  
- **Darkens** with period: Day readable brass; Evening dimmer; Night near-silhouette with faint accent rim.  
- Town + Forest + Cave + interiors — same widget.  
- No tap required v1.

### D — Cave darkness

- **Without** carried torch / wall lantern fuel / active light: main view **pitch black** except tiny player-adjacent glint optional (≤½ tile) — current fog vision circle is **too generous**; tighten to ~0–1 tile or full black + player sprite only.  
- **With** carried torch: soft circular **follow** pool (~3–4 tiles). Hand lantern ~5–6 if shipped.  
- **Wall lanterns:** fixed pools — full rules in [delta §4](./wes-99-watch-and-cave-light.md).  
- Minimap rules unchanged (explored / floor-map).  
- Toast once on first dark enter without light: `Too dark · craft a torch at the Smith` (auto-clear).  
- DEBUG: force light / give torch / give wall kit for Try Live.  
- **Moon does not light the Cave.**

### E — Outdoor Night (Town + Forest)

- Night outdoors is **relatively black**, modulated by **moon cycle** (new → full) + **nearby lights** (campfire, windows, carried lantern if any).  
- Full detail: [wes-99-watch-and-cave-light.md](./wes-99-watch-and-cave-light.md) §3.  
- Push existing D5 Night wash harder; add simple moon phase from cycle index; keep local light pools as the readable spots.

### F — Wall lanterns (Cave) — Anders add

- Craft **Wall lantern** kit → A on Cave wall → mount lit → burns **4 floors** → A + **1 Scrap** refill.  
- **Supplements** carried torch (does not replace). Persist in save.  
- Detail + must-ship vs defer: [delta §4](./wes-99-watch-and-cave-light.md).

### Out of scope

Trader Board edits · caravan path · Night camp mats art redo · permanent gear · real-time clock · Unity · text moon/period chips · smith-talk refill · Town wall mounts

---

## Collision map

| Own | Avoid |
|-----|--------|
| `craftRecipes` / `CraftBoard` / smith A | `TraderBoard` / caravan path |
| `GameState` watch + light flags + seed | Mae lure rewrite |
| `DungeonScene` fog/vision radius vs light | Town period wash redesign |
| Tiny watch HUD widget in `Hud.ts` | Permanent period text chips |

---

## Acceptance (390×780)

1. Craft watch → corner face appears; DEBUG Day/Eve/Night visibly darkens face (Night may show moon cue).  
2. Enter Cave with no light → unplayable dark (must craft/bring light); moon irrelevant underground.  
3. Craft carried torch → re-enter Cave → follow light pool; leave run → torch spent.  
4. Outdoor Night: away from lights ≈ black; campfire pool readable; full moon slightly less black than new moon.  
5. Forest-only pack cannot craft watch/torch/wall lantern (Ore short).  
6. Nail kit / whetstone still work.  
7. **When wall lanterns ship:** install → 4-floor burn → scrap refill; persists; stacks with carried torch (delta §4 acceptance 5–11).  
8. No permanent world labels; D1 Board chrome.  
9. UI PASS + Try Live on phone.

---

## Producer note

**One builder branch** `cursor/wes-99-workshop-craft-bench-1111`. **Must not slip:** Craft Board + watch HUD + carried torch + Cave pitch. Outdoor moon Night + **wall lanterns** fold into WES-99 — land same PR when feasible; if the branch is drowning, **follow commit on same branch** (still no new WES id). Wall mounts must **not** block watch/torch/pitch. Unity hold.
