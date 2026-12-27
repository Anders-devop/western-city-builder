# Dustwell art style: Western JRPG

Original top-down pixel look in the spirit of 16-bit JRPGs, themed for a dusty frontier town. Not modelled on any specific game's art.

## Rules
- **Art pixel grid:** 1 art pixel = 2 screen pixels (`U` in `src/game/art/jrpgArt.ts`). A town tile (52 px) is 26 art pixels. Never scale baked art by a non-integer factor in the Town.
- **Perspective:** top-down 3/4. Buildings show a shingled roof on top and the front wall below; the base sits on the footprint's lower edge. Characters are seen from slightly above.
- **Light:** from the top-left. Highlights on top/left edges, darker on bottom/right.
- **Outline:** one art pixel of dark brown (`PAL.outline`) around every object. No pure black except soft ground shadows.
- **Palette:** warm sand ground, wood browns, grey stone, a few saturated accents (brick red, gold window light, water blue). Building wall/roof colours come from the paint palette and are shaded automatically (`shade()`).
- **No image files:** art is baked with Phaser graphics at boot, so it ships with the code and works in Vercel previews.
- **One building, one look:** the Build-menu icon, the building site ghost and the walking Town view should read as the same building (silhouette + signature detail).

## Signature details
Saloon: hanging sign + barrel. Workshop: chimney + anvil. Trading Post: striped awning + crates. Homestead: porch rail + flower box. Watchtower: lattice walls + lantern. Well: stone ring + little roof. Stash: iron-strapped chest.

## Rollout
1. Town ground, roads, fence, buildings, doors, scenery (this PR).
2. Player and residents sprites.
3. Cave tiles and enemies.
4. Build-menu icons aligned to the Town look.

## Characters
Chibi front-facing sprites (big head, hat, scarf, coat, boots), 1px outline, drawn by `makeCharacterTexture`. Player 32×52, townsfolk 40×52. Each resident has a distinct hat/coat colour and one prop (smith apron, trader tall hat, player gun belt). Player hitbox stays 20×20 at the sprite centre.

## Cave
Rock-block walls and speckled canyon floor (36 px tiles), iron-strapped chest, ladder exit, coyote and masked bandit sprites. Cave keys: `jrpg-cave-floor`, `jrpg-cave-wall`, `jrpg-exit`. Boss is a red-coated bandit king (`enemy-boss`). Forest ground uses `jrpg-forest-a/b`. Caravan pad and creek are baked per footprint. Build-menu pictures for buildings are composited from the Town building layers so they match exactly. Torch lighting is unchanged.

## Walk animation
Characters are baked as separate textures per direction (down, up, left; right = mirrored left) and frame (stand + two steps): `<key>`, `<key>~up0..2`, `<key>~left0..2`, `<key>~down1..2`. `attachWalkAnim` picks direction and a 4-beat step cycle from how the sprite actually moves, so it works for the player, townsfolk and anything else that moves with no per-scene code. Creatures use `attachStepAnim` (two frames + mirroring).

## Forest gate and gun
The Forest exit is the same path-arch gate art as the Town (`jrpg-gate-forest`), placed at tile (1.5, 3.5) so it and its prompt stay clear of the HUD. The revolver works in the Forest as in the Cave: fire button, ammo, range and target ring (coyotes only; there are no walls to block shots). The fire button shows the cylinder: one brass round per loaded chamber, a dark hole per spent one, a notch at the loading gate. Each shot spins it one step; reloads slide the rounds back in (`src/game/ui/RevolverCylinder.ts`).

## Interiors
Rooms use `src/game/art/interiorArt.ts`: plank floors per room colour, plank wall blocks, a wooden door tile (south door out, north door to the bedroom) and one 20×20 art-pixel sprite per prop label (bed, bar, anvil, forge, shelves, ...). Beds carry pillow and blanket; the owner's sleeper silhouette lies on top at night. Add a new prop by adding its label to `PROPS`.

## Roads
Roads are autotiled from their neighbours (`makeRoadAutotiles`, `jrpg-roadm-<mask>`, N=1 E=2 S=4 W=8): rounded junction, arms with wobbly sides that meet exactly at tile edges, dotted wheel ruts, a soft sand fringe. Rotation and the straight/corner distinction no longer drive the look; a lone road end reaches into an adjacent building so paths lead to doors.

## Axe, pickaxe and gathering
Axe and pickaxe are permanent tools, known from the start and crafted from the pack (axe: 2 wood + 2 scrap; pickaxe: 2 wood + 2 scrap + 1 ore). Forest trees (`FORAGE_TREE_SPOTS`) take 3 axe hits for 3 wood and leave a stump that regrows like other forage. Without an axe a tap on a tree hints at crafting one. The wood pickup icon is a stack of chopped logs. Cave ore deposits (`placeOreDeposits`, 1-3 per floor) take 3 pickaxe hits for 2-3 ore; without one a tap hints at the pickaxe.
