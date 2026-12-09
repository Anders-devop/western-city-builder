# D8b — Weapon growth + revolver

**Status:** In PR (#136)
**Pillar:** Cave must matter / Materials are the currency of hope

## Fantasy

Your gear grows with every canyon dive, and the revolver makes a Cave fight feel Western.

## Design

- **Melee stays primary.** Today's Workshop damage buff stays as the base.
- **Revolver (secondary):** the player **starts with it** (Anders, 2026-12-09). Six-shot cylinder, 1.1s reload when empty, auto-aims at the nearest enemy (favoring the facing side) within about 210px. Ammo is free; no shot is spent when nothing is in range. Fire button sits left of A; keyboard F.
- **Phone input:** A stays melee/interact. A small second button fires and shows shots left.
- **Weapon tiers:** the Smith tunes the revolver on the Craft Board "Other" page: Rifled barrel (damage 6 to 8, ore 4 scrap 3 relic 1), then Long cylinder (damage 10, 8 shots, ore 6 scrap 4 relics 2). No durability, no thirst.
- **Known gap:** shots ignore Cave walls (hitscan). Add a line-of-sight check if it feels cheesy.
- **Balance rule:** ranged damage is lower than melee, so the gun opens options (kiting, bosses) without replacing melee.

## Acceptance (390x780)

1. Melee plays as before.
2. The fire button shows 6/6 in the Cave and shots hit the nearest enemy in range.
3. Empty cylinder shows a clear reload beat.
4. Weapon tier survives reload (save field).
5. Boss floors 3/5/7 are beatable with or without the gun.

## Out of scope

Aim sticks, multiple gun types, durability, enemy ranged redesign.

## Touch

`DungeonScene`, `TouchControls`, `craftBench.ts`, `upgradeRecipes.ts`, `GameState` save.
