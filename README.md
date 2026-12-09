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
   - **First run:** tiny Board coach scraps nudge Mae → Forest → plant Campfire (one-time; DEBUG can reset). Tap a scrap to soft-skip.
   - Press **A** (or Space) near:
     - **Foreman Mae** (wanders the town) — RPG talk: empty-town greetings push Forest → Campfire; then you choose what to ask (how to play / what to build / open the **Build yard**). Until the fire is up, other landmarks stay locked.
     - **Campfire** (once built — glowing walkable pad) — full HP heal and clears any status. Press **A** beside it or walk onto it. No free starter fire; no weak +5 heal just for returning to town.
     - **Wanted board** (wooden post with scrap papers, near the Cave gate) — pin a soft canyon job (ore/scrap/relic haul or Dustjaw depth), run the Cave, turn in at the board for a town payout. Gives a clear reason to dive vs only foraging the Forest.
     - **Forest** gate (tree) — peaceful Sagebrush Flats; pick up glowing resource nodes.
     - **Cave** gate (cave mouth) — without a torch, tapping the gate first asks: **Make a torch** (from your pack, 2 wood + 2 scrap + 1 ore), Go in anyway, or Not now. Generative canyon floors; fight coyotes/bandits, open chests, reach EXIT. Floors **3 / 5 / 7 / 9 / 11** are depth milestones with a boss-lite fight, a relic cache, and a **blueprint scrap** (Geostones-lite) you *see* after the boss (Watchtower + Scout, Slate paint accent, tower glass). After a clear: **Leave** (town) or **Continue** (next floor, same HP, stacking loot bonus). Local fog of war + explored minimap; a **floor map** scrap unlocks the full minimap only. Mae and the Wanted board tip the find.
     - **Doors** on enterable buildings (**Mae's Foreman Hut**, **Frontier Saloon**, **Tinker Workshop**, **Trading Post**, **Stash Shed**, **Rust's Cabin**, **Homestead**) — press **A** beside the building (look for the floating **A**) to step into a simple interior; **OUT** / **A** returns you to the same spot in town. Homestead bed uses the same Rest picker as the campfire. Ops workplaces (Saloon / Workshop / Trading Post) plant as **sites** — a named resident finishes them slowly (Lure C). Settled barkeeper (Eve/Night inside the Saloon) opens a Board to **buy food/drinks** for soft mats; free **Sip** at the bar rail stays a separate soft heal. Use food/drink from the backpack. Settled trader at the **Trading Post** opens a **TRADER** Board to buy/sell soft mats (Post `tradeDiscount` cheapens pay).
4. Buildings have footprints (1×1 up to 2×2) and grant benefits. Place **roads** to shape walkable paths (buildings block movement). In the Build yard you can **drag** a ghost with an offset handle (ghost stays above your thumb), **ROTATE** (door/entrance turns with the footprint), **UNDO** last place/move/rotate, toggle soft **SNAP**, **MOVE** placed pieces for free, and **PAINT** finished landmarks with a small Western palette (Georama stain — walls + roof). Outdoors, press **A** near the Well or Watchtower for the same paint tray (doors still enter; campfire still rests).
5. Progress **autosaves** to `localStorage` (inventory, placements + paint, roads, dungeon floor/seed). Old Vacant-plot saves migrate automatically.

**Tap-to-interact (no A button):** tap the bobbing badge or the person/item under it when in reach to act. Tap open ground to walk there; drag still moves directly. Icons on the badge: sword = attack is possible, speech bubble = someone to talk to, open book = read (Wanted board), doorway arrow = go through (houses, Forest, Cave, exits), open hand = interact (chests, campfire, pickups, etc.). Scenes set it through `InteractPrompt.showAt(x, y, offset, kind)`.

Quick playtest seeds (title screen URL query): `?mats=100` fills the pack; `?interiors=1` free-places enterable buildings (incl. Homestead) if missing (`?mats=100&interiors=1` does both); `?homestead=1` plants Campfire + Homestead and spawns at the door for bed Rest; `?wanted=1` seeds a ready Ore haul and spawns beside the Wanted board (D6); `?tradingpost=1` plants a Trading Post **site** + mats; `?tradingpost=done` also force-finishes so the trader routine is ready; `?barkeeper=done&period=evening` settles the Saloon barkeeper (food/drink Board indoors) and jumps to Evening; `?tradershop=1` finishes the Trading Post, settles the trader, seeds soft mats, pins Evening, and spawns at the Post door (WES-98 shop Board); `?craftbench=1` finishes the Workshop, settles the smith, seeds Canyon mats, pins Evening, and spawns at the Workshop door (WES-99 Craft Board — watch / torch / buffs); `?smith=1` same Workshop gate with Tip/Edge mats + nicked HP for the soft SMITH Board (WES-116); `?moon=new|waxing|full|waning` pins outdoor Night moon fill (with `?period=night`); `?want=1` settles the barkeeper with a Well near the Saloon (immigrant wants v1 Ask → porch lantern); `?routines=1` (optional `&period=day|evening|night`) settles Mae hut + workplace specialists so **job × time-of-day** outdoor/indoor presence is visible (WES-89); `?blueprint=1` unlocks Floor 3 tower plans (Watchtower catalog + Scout lure); `?blueprint=all` unlocks every milestone and discovery scrap (needed to see the revolver's Rifled barrel tune-up at the Smith); `?georama=1` unlocks tower plans + seeds civic buildings/mats for Cave→Georama phone checks; `?caveengine=1` pins **Night** with campfire sleep mats, active want-zone glow, settled specialists, and Forest-fat pack for Mae Cave tips (set 1 phone check); `?caravanpath=1` seeds a ready Saloon lure + short roads (**no pad**) so the caravan path→site park beat is checkable (WES-108); `?roads=1` plants Campfire + Saloon + a connecting road run, pins Day, nicks HP, and spawns by Mae so the soft roads-matter tip + once-per-period comfort heal are checkable; `?regtrade=1` settles Rust + Cal, pins Day, seeds thin mats, and spawns by Rust's cabin for Regular soft Trade (Citizen life).

### Success path (v1 checklist)

Forage a little → clear a dungeon floor → return home → place at least one building → reload the page → your town and pack are still there.

## Why these folders?

| Path | What / why |
|------|------------|
| `src/main.ts` | Starts Phaser with a phone-tall canvas |
| `src/game/GameState.ts` | Shared save data + localStorage |
| `src/game/data/` | Materials & building recipes (easy to tweak balance) |
| `src/game/scenes/` | Boot → Town ↔ Forage ↔ Dungeon ↔ Build ↔ Interior |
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
| Tap the highlighted target / Space | Interact, talk to Mae, attack, open chests, use gates |
| OUT gate at dungeon start + A | Confirm “Leave dungeon?” → return to town |

## Buildings & roads

| Piece | Footprint | Recipe idea | Benefit |
|-------|-----------|-------------|---------|
| Campfire | 1×1 | wood + scrap | Full heal at the fire (first build) |
| Stash Shed | 1×1 | wood + scrap | +20 pack capacity |
| Town Well | 1×1 | wood + ore + herbs | Watering-hole landmark |
| Frontier Saloon | 2×2 | wood + hide + herbs | +20 max HP (Tier 2: +35 · stronger sip) |
| Tinker Workshop | 2×1 | wood + ore + scrap | +4 melee damage (Tier 2: +7) |
| Watchtower | 1×2 | wood + ore + hide | Scout EXIT ping (Tier 2: longer ×3 pulses) |
| Trading Post | 2×1 | wood + hide + relics | Cheaper recipes −1 (Tier 2: −2) |
| Mae's Foreman Hut | 2×2 | wood + scrap + hide | +5 pack capacity |
| Straight Road | 1×1 | wood | Walkable dirt track |
| Corner Road | 1×1 | wood + scrap | Walkable corner |

Exact numbers live in `src/game/data/buildings.ts` — edit there to rebalance.

## Save data

Key: `western-city-builder-v1` in the browser's localStorage (schema **version 2** = free placements + roads).

To wipe progress, open DevTools → Application → Local Storage → delete that key (or call `localStorage.removeItem('western-city-builder-v1')`).

## Design pipeline

Living design docs (pillars, backlog, agent routing, concept briefs):

- `docs/design/pillars.md` — what must stay true
- `docs/design/feature-pipeline.md` — in-flight + next wave
- `docs/design/agent-routing.md` — which agent builds what
- `docs/design/concepts/` — one brief per feature (D1, D2, …)

The Game Designer agent owns concepts and priority; implementers own PRs; Anders owns phone playtest merge gates.

## Learning notes (for Anders)

- **Scenes** are like levels/screens. Phaser only runs the active ones.
- **GameState** is a singleton so Town / Forage / Dungeon / Build all share one backpack.
- **Seedable dungeon**: same seed + floor number always rebuilds the same map — handy when hunting bugs.
- **Depth goals (A3)**: milestone tables live in `src/game/data/dungeonDepth.ts` (boss stats + first-clear loot). Claimed milestones are saved on `dungeon.milestonesClaimed`.
- **Continue streak (A3b)**: `CONTINUE_LOOT_BONUS_PER_FLOOR` (default 0.2 additive). Streak on `dungeon.continueStreak`; resets on Leave-to-town / OUT gate / death. Continue reloads the next floor inside the dungeon scene (no Town hop).
- **Fog + minimap (A3c)**: main view uses `DUNGEON_VISION_TILES`; minimap shows explored tiles until you pick up the floor map.
- **Placeholder textures** are colored squares drawn in `BootScene` so we can ship gameplay before art.

## Scripts

- `npm run dev` — hot-reload development server
- `npm run build` — typecheck + production bundle into `dist/`
- `npm run preview` — serve the production bundle

## Phone testing: dev branch and Pages

Work lands in `dev` first. Every merge into `dev` publishes the game to GitHub Pages, so you can test on your phone at one fixed link.

- Feature PRs target `dev`.
- `.github/workflows/pages-dev.yml` runs tests, builds, and deploys `dev` to Pages.
- `vercel.json` tells Vercel to build only `main`, so PRs no longer use Vercel builds.
- When `dev` works, open a PR from `dev` to `main`. That merge is the release and gives one Vercel deploy.

One-time setup in GitHub: Settings → Pages → Source: "Deploy from a branch", branch `gh-pages`, folder `/ (root)`. Pages on a private repo needs a paid plan, so the repo must be public.
