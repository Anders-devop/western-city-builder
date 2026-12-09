# D8b — Weapon growth + revolver

**Status:** Briefed
**Pillar:** Cave must matter / Materials are the currency of hope

## Fantasy

Your gear grows with every canyon dive, and the revolver makes a Cave fight feel Western.

## Design

- **Melee stays primary.** Today's Workshop damage buff stays as the base.
- **Revolver (secondary):** crafted at the Workshop Craft Board. Six-shot cylinder, short reload, auto-aims at the nearest enemy in front. Ammo is crafted (scrap + ore) so Cave mats matter.
- **Phone input:** A stays melee/interact. One small second button fires the revolver, hidden until you own it.
- **Weapon tiers:** Workshop tiers add damage and cylinder size, gated by Cave materials and depth scraps. No durability, no thirst.
- **Balance rule:** ranged damage is lower than melee, so the gun opens options (kiting, bosses) without replacing melee.

## Acceptance (390x780)

1. Without the revolver the Cave plays as today.
2. After crafting, the fire button appears and shots hit the nearest enemy in front.
3. Empty cylinder shows a clear reload beat.
4. Weapon tier survives reload (save field).
5. Boss floors 3/5/7 are beatable with or without the gun.

## Out of scope

Aim sticks, multiple gun types, durability, enemy ranged redesign.

## Touch

`DungeonScene`, `TouchControls`, `craftBench.ts`, `upgradeRecipes.ts`, `GameState` save.
