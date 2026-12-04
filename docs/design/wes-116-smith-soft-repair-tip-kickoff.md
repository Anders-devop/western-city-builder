# WES-116 — Smith soft repair / tip (kickoff)

**Status:** Ready to staff **in parallel** with WES-87 (Cave-teaches backlog after craft + Cal)  
**Tracker:** WES-116  
**Fantasy:** Dark Cloud 2 — the Workshop smith is more than a craft clerk; a quick **tip** or **edge** keeps the canyon loop sticky  
**Already on main:** WES-99 Craft Board + smith settle · interior verbs · soft mats  
**This slice:** One soft smith verb beyond craft — **tip** (toast advice) and/or **soft repair** (tiny heal / tool edge)  
**Branch:** `cursor/wes-smith-soft-repair-tip-7a00` off latest `main`  
**Prefs:** Floating A · D1 Board · no freaking labels · Unity hold  

---

## One sentence

At the Workshop, talking to the settled smith offers a short **tip** and one soft **repair / edge** beat so Cave runs feel cared for — without a forge minigame.

---

## Why

| Keep | Why |
|------|-----|
| Smith tip | Ops specialist identity beyond Craft Board list |
| Soft repair / edge | Tiny Cave stickiness; mats→care loop |
| Reuse Craft / talk chrome | No new HUD surface |

| Cut / defer | Why |
|-------------|-----|
| Full weapon upgrade tree | Phase C |
| Talk-to-smith torch refill | Already deferred in WES-99 delta |
| Prosperity score edits | WES-87 owns that |
| Unity | Hold |

---

## Scope v1 (must ship)

1. **Gate:** Workshop complete + smith settled + player in Workshop (Eve/Night anvil) **or** Day porch A (same pattern as trader).  
2. **Board:** D1 — nameplate `SMITH`. Choices:  
   - `› Craft` → existing Craft Board (unchanged)  
   - `› Tip` → 1–2 line toast or Board body (Cave mat nudge / whetstone reminder / “watch the dark”) — once per period free  
   - `› Edge` (soft repair) → spend **ore 1** OR **scrap 2** → **+5 HP** once per town period (clamp max). Stamp **only** on successful pay+heal. If HP full: toast `Edge is fine` (no stamp, no mats; heal-only v1)  
3. Prefer **one** Edge effect and ship it — HP heal is simplest.  
4. Seed `?smith=1` — Workshop + smith + Eve pin + mats for Edge.  
5. Never Build; Mae monopoly intact.

### Out of scope

New recipes · Prosperity · Cal/Rust talk · caravan · Wanted board · Unity

---

## Collision map

| Own | Avoid |
|-----|--------|
| Smith talk choices / soft Edge | `prosperity.ts` / Mae town report (WES-87) |
| Thin smith Board wrapper | Rewriting `craftRecipes` / watch / torch |

---

## Acceptance (390×780)

1. No smith / unfinished Workshop → no Edge.  
2. Tip once per period; Edge costs mats; second Edge same period blocked.  
3. Craft path still works unchanged.  
4. No permanent labels; D1 chrome.  
5. Art / CR / GT PASS.
