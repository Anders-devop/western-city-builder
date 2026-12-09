# D11 — Discovery scraps

**Status:** In PR
**Pillar:** Cave must matter / Materials are the currency of hope

## Fantasy

Any dive can turn up a rare find to take home, not only the three boss floors.

## Design

- Opening a Cave chest on Floor 2 or deeper has a small chance (10%, +2% per floor, capped at 30%) to hold a discovery scrap.
- Scraps turn up in a fixed order; once all are found, chests go back to plain loot.
- **Smith's notes** teaches the nail kit (pack craft).
- **Barrel sketch** lets the Smith rifle the revolver's barrel (gates the first tune-up from D8b).
- Saved in `blueprints.found`; old saves default to none found.
- Debug: `?blueprint=all` claims every scrap, milestone and discovery.

## Acceptance

1. Floor 1 chests never hold a scrap.
2. A find shows a toast naming what it does.
3. Rifled barrel stays hidden on the Craft Board until the sketch is found.
4. Reloading keeps found scraps.

## Out of scope

New paint colors and more scraps (add when depth past Floor 7 lands).
