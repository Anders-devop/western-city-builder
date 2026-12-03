# Western City Builder

A phone-browser western town builder with a **Dark Cloud 2–style loop**:

**forage / dungeon → materials → rebuild one town**.

Built with **Phaser 3 + TypeScript + Vite**. Placeholder art on purpose — the goal of v1 is a playable loop you can open on your phone.

## How to play

1. Open the game (dev server or published app).
2. Tap **Tap to ride out** on the title screen.
3. In **Dustwell** (town hub):
   - Walk with the **left virtual stick** (or WASD / arrows on desktop).
   - Tap the **backpack** icon (top-left) to check inventory and pack capacity.
   - Press **A** (or Space) near an icon gate:
     - **Forest** (tree) — peaceful Sagebrush Flats; pick up glowing resource nodes.
     - **Cave** (cave mouth) — generative canyon floors; fight coyotes/bandits, open chests, reach EXIT.
     - **Build yard** (hammer) — Georama-lite catalog; spend materials on vacant plots.
4. Buildings grant benefits (bigger pack, heal on return, more HP, more damage, exit hint, cheaper recipes).
5. Progress **autosaves** to `localStorage` (inventory, town plots, dungeon floor/seed).

### Success path (v1 checklist)

Forage a little → clear a dungeon floor → return home → place at least one building → reload the page → your town and pack are still there.

## Why these folders?

| Path | What / why |
|------|------------|
| `src/main.ts` | Starts Phaser with a phone-tall canvas |
| `src/game/GameState.ts` | Shared save data + localStorage |
| `src/game/data/` | Materials & building recipes (easy to tweak balance) |
| `src/game/scenes/` | Boot → Town ↔ Forage ↔ Dungeon ↔ Build |
| `src/game/systems/` | Touch stick + seedable dungeon generator |
| `src/game/entities/` | Player sprite helper |
| `src/game/ui/` | HP bar + backpack inventory panel |

## Run locally

```bash
cd western-city-builder
npm install
npm run dev
```

Then open the printed URL (often `http://localhost:5173`) on your computer or phone on the same network.

Production build:

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
|-------|--------|
| Left stick / WASD / arrows | Move |
| A button / Space | Interact, attack, open chests, use gates |
| FLEE (dungeon) | Bail back to town without clearing the floor |

## Buildings (v1)

| Building | Recipe idea | Benefit |
|----------|-------------|---------|
| Stash Shed | wood + scrap | +20 pack capacity |
| Town Well | wood + ore + herbs | +15 heal when returning to town |
| Frontier Saloon | wood + hide + herbs | +20 max HP |
| Tinker Workshop | wood + ore + scrap | +4 melee damage |
| Watchtower | wood + ore + hide | Exit direction arrow in dungeon |
| Trading Post | wood + hide + relics | Slightly cheaper recipes |

Exact numbers live in `src/game/data/buildings.ts` — edit there to rebalance.

## Save data

Key: `western-city-builder-v1` in the browser's localStorage.

To wipe progress, open DevTools → Application → Local Storage → delete that key (or call `localStorage.removeItem('western-city-builder-v1')`).

## Learning notes (for Anders)

- **Scenes** are like levels/screens. Phaser only runs the active ones.
- **GameState** is a singleton so Town / Forage / Dungeon / Build all share one backpack.
- **Seedable dungeon**: same seed + floor number always rebuilds the same map — handy when hunting bugs.
- **Placeholder textures** are colored squares drawn in `BootScene` so we can ship gameplay before art.

## Scripts

- `npm run dev` — hot-reload development server
- `npm run build` — typecheck + production bundle into `dist/`
- `npm run preview` — serve the production bundle
