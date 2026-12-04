# WES-99 delta — Pocket watch + Cave light + outdoor Night

**Anders additions:** 2026-12-04 (confirmed — fold into design; no new confirm)  
**Wall lanterns add:** 2026-12-04 afternoon — **fold into WES-99**, not a new id  
**Parent kickoff:** [wes-99-workshop-craft-bench-kickoff.md](./wes-99-workshop-craft-bench-kickoff.md)  
**Tracker call:** **Not a new WES** — extend **WES-99** craft bench PR (watch + torch + darkness + wall lanterns)  
**Builder branch:** `cursor/wes-99-workshop-craft-bench-1111`

---

## 1) Craftable western watch

| | |
|--|--|
| **Craft** | Pocket watch — `ore` 2 + `scrap` 3 + `relics` 1 |
| **Where** | Smith Craft Board (Workshop) |
| **After own** | Corner HUD watch face; **persists** in save |
| **Read** | Period via face tint/pose — **not** a text period chip |
| **Darken** | Day bright brass → Evening dusty → Night dark face + faint rim |
| **Moon (Night)** | Optional: face rim / crescent mark tracks **moon phase** so Night isn’t a flat black chip |
| **Scenes** | All play scenes once owned |

Anti-goal: always-on period label for players without the watch.

---

## 2) Cave darkness + carried torch

| | |
|--|--|
| **Default Cave** | **Pitch black** (fog vision ≈ none) without a light source — **no moon help** underground |
| **Craft** | Torch — `wood` 2 + `scrap` 2 + `ore` 1 (Ore required so Cave mats matter) |
| **Optional** | Hand lantern — `ore` 3 + `relics` 1 + `scrap` 1 (bigger *carried* pool; also usable outdoors at Night) |
| **Use** | Carried torch enables a **player-follow** light pool for **one Cave run** (clear on leave) |
| **Teach** | First dark enter toast → craft at Smith |

Ties to existing A3c fog: shrink unlit radius hard; lit = soft circle.

---

## 3) Outdoor Night (Town + Forest) — Anders add

**Fantasy:** Outdoors at Night is **relatively black**, not “dim Day.” Readability comes from **moon fill** + **nearby lights**.

| Layer | Behavior |
|-------|----------|
| **Base Night wash** | Near-black multiply / overlay on Town + Forest (stronger than current soft dusk) |
| **Moon cycle** | Slow multi-day (or multi-`TOWN_DAY_CYCLE`) phase: **new moon** = darkest fill; **full moon** = soft silver fill so silhouettes barely read — still much darker than Evening. Persist phase in save or derive from cycle index. |
| **Local lights** | Soft pools: **campfire**, building **windows**, carried **lantern/torch** if player is outdoors with light equipped/active |
| **Not** | Flat full-screen readability · Cave-style absolute pitch on full moon with no lights · text moon label |

**Watch tie-in:** At Night, watch face stays dark but can show a tiny moon-phase cue (rim brightens toward full).

**Scope for WES-99 PR:** Ship **base black Night + campfire/window pools** (D5 already has some pools — push Night harder). Moon cycle can be **v1 simple** (3–4 discrete phases from `getTownCycleIndex`). Carried outdoor lantern if lantern craft ships; else campfire/windows only outdoors until torch is Cave-only.

**Split rule:** If Night moon + pools blow the PR, keep **Cave pitch + torch + watch** in WES-99 and land **outdoor moon Night** as same-branch follow commit — still not a new WES id.

---

## 4) Installable Cave wall torches / lanterns (Anders add)

**Fantasy:** Light the canyon yourself — mount a bracket on a Cave wall, leave a warm pool for later floors, then top it up with scrap when it burns out. Fun first: **generous burn**, **one-tap refill**, no fiddly fuel UI.

### Install

| Step | Behavior |
|------|----------|
| **Craft kit** | **Wall lantern** on Smith Board — `wood` 1 + `scrap` 2 + `ore` 1 → +1 kit in pack (stackable count on `craft.wallLanternKits` or inventory stub). Ore still required so Forest wood alone can’t light the Cave. |
| **Place** | In Cave: floating **A** on an eligible **wall-adjacent** floor cell (player stands next to a wall tile). No permanent “bracket” world labels. |
| **Spend** | A → consume **1 kit** → mount appears lit on that wall. Soft toast: `Lantern hung`. |
| **Cap** | Soft cap **6** mounts per save (or 2 per floor) so fog math stays cheap — toast `Enough lanterns for now` if over. |
| **Not v1** | Freehand place anywhere · drag-place UI · Town wall mounts · spending the *carried* torch to mount (kits are separate). |

If Board row budget is full (watch + carried torch + nail/whet), wall-lantern craft can live behind **› Other crafts** / second page — same `CraftBoard` pattern already used.

### Burn duration (generous)

Prefer **floor-time**, not a real-time clock (no timer chrome).

| Rule | v1 number |
|------|-----------|
| **Full fuel** | **4 Cave floors** of presence (Continue to next floor burns 1; entering a floor with the mount counts 1) |
| **Leave Cave** | Fuel **pauses** (does not drain in Town) |
| **Feel** | One kit should cover a comfortable multi-floor push before refill — never “dies in 30 seconds” |

Alt if floor-hooks are awkward: drain **1 fuel per ~90s Cave scene time**, full = **6 minutes** (~4 ticks). Prefer floors if `continue` already exists.

No fuel bar on HUD. Optional: flame sprite dims on last floor of fuel.

### Burn-out + refill (simple)

| State | Look / A |
|-------|----------|
| **Lit** | Warm pool (~3–4 tiles, same family as carried torch). A does nothing (or muted “Still burning”). |
| **Burned out** | Dark/cold bracket still visible; pool gone. Toast once when it dies: `Lantern burned out`. |
| **Refill** | A on burned-out mount + **1 `scrap`** in pack → full fuel again (back to 4 floors). Toast: `Lantern refilled`. |
| **Can’t afford** | `Need 1 Scrap to refill` — no silent fail. |
| **Not v1** | Talk-to-smith refill · herbs/ore variants · partial fill · demolish/move mount (DEBUG clear OK). |

Scrap-only refill keeps Canyon loop alive without a Board trip every time.

### Vs carried torch (supplement, don’t replace)

| Source | Role |
|--------|------|
| **Carried torch** | Personal follow-light for **one Cave run**; teaches “craft light at Smith”; spent on leave |
| **Wall lantern** | **Fixed** pools that **add** to vision; can light a remembered corridor so later visits need no carried torch *on that floor* while fuel lasts |
| **Together** | Pools **stack** (union of circles) — carried torch is never disabled by wall lights |
| **Neither** | Pitch black (existing teach toast) |

Wall lanterns are the *Georama-in-the-dungeon* beat (you author light). Carried torch stays the *run kit*. Do **not** auto-convert torch → wall mount in v1.

### Persistence

| What | Persist? |
|------|----------|
| Mount positions `{ dungeonSeed, floor, gx, gy, fuelFloors }` | **Yes — save** |
| Lit/burned-out state | Derived from `fuelFloors > 0` |
| Kits in pack | **Yes — save** |
| Across Continue floors | Mounts only appear on **their** floor |
| New Cave seed / wipe dungeon | Mounts for old seed orphan-clear on seed change (or DEBUG wipe) |
| Town / Forest | No wall mounts |

### Scope call (same PR vs defer)

| Bucket | Items |
|--------|-------|
| **Must-ship same PR** *(if time — see defer)* | Craft wall-lantern kit · A-on-wall install · lit pool · 4-floor fuel · burn-out · A+1 scrap refill · save persist · stacks with carried torch |
| **Soft / same PR** | Flame dim on last fuel · soft cap toast · DEBUG give kit / clear mounts · second-page Craft Board row |
| **Follow-on (still WES-99, not new id)** | If craft+watch+carried torch+Cave pitch+outdoor moon already choke GT: **ship those first**; land wall lanterns as **same-branch follow commit**. Hand/lantern bigger radius, move/remove mounts, Town brackets = later. |

**Producer default:** Wall lanterns are **in WES-99 fantasy** and should land on this branch — but **do not block** watch + carried torch + Cave pitch merge on wall mounts. Prefer one PR when feasible; split only the wall-mount *system* out as follow commit if the branch is already drowning.

---

## Light hierarchy (don’t confuse)

| Place | Unlit default | What saves you |
|-------|---------------|----------------|
| **Cave** | Pitch black | **Carried torch** (run) **and/or wall lanterns** (placed, fuel) |
| **Town/Forest Night** | Relatively black | Moon fill (weak↔strong) + campfire/windows/(carried lantern) |
| **Evening** | Dim warm | Existing D5 wash + early lights |
| **Day** | Clear | — |

---

## Recipe priority on Craft Board (≤4 home rows + › Other)

1. Pocket watch (persist)  
2. Torch — carried, Cave run (gate)  
3. Whetstone *or* Nail kit  
4. Goodbye  

**Wall lantern** kit + hand lantern / charm = **› Other crafts** or soft extras if home rows are full. Watch + carried torch stay must on the home Board.

---

## Acceptance extras

### Night outdoors

1. DEBUG Night + new-moon-ish → Town/Forest nearly black away from campfire.  
2. Stand by campfire → local readable pool.  
3. Full-moon Night → slightly more silhouette fill than new moon, still not Day.  
4. Cave still pitch without light regardless of moon.

### Wall lanterns (when shipped)

5. Craft wall lantern → pack gains a kit; Forest-only pack can’t afford (needs `ore`).  
6. Cave A on wall → mount lit + local pool; kit decrements.  
7. After **4** floor visits with that mount → burns out; pool gone; bracket remains.  
8. A + 1 Scrap → lit again at full fuel; short toast; can’t afford → clear fail toast.  
9. Leave Cave / save / re-enter same floor → mount still there with remaining fuel.  
10. Carried torch + wall lantern both on → both pools visible (supplement).  
11. No permanent labels; floating A only.
