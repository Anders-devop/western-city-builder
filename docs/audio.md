# Audio

All sound is generated at runtime with the Web Audio API. There are no audio
files, so there is nothing to license or download and the bundle grows by a few KB.

- `src/game/audio/sfx.ts`: one recipe per effect (revolver shot / reload / dry click,
  swing, hit, chop, pickup, build, fishing cast / bite / catch / fail, chest, torch,
  UI tap). Call `GameAudio.play("name")`. Each cue is throttled so spam stays calm.
- `src/game/audio/music.ts`: 
  written as data: town (G major, bouncy guitar + harmonica), forest (D major, picked
  arpeggios + whistle), Cave (D minor adventure march with a light echo) and fight (chiptune western rock: 8-bit gallop, pulse arpeggios, drums
 ). `GameAudio.playMusic("town" | "forest" | "cave")` sets the scene's base
  track; scenes call `GameAudio.noteCombat(true)` while an enemy is close and the
  fight track takes over, then hands back a few seconds after the last threat.
- `src/game/audio/GameAudio.ts`: context, buses (music / effects / ambience), the
  first-tap unlock (Boot scene), and the sound mode.
- Sound mode (HUD button, top right): music + effects, effects only, off. Stored in
  localStorage (`western-city-builder-audio`) and survives save wipes.
- The audio context is suspended while the tab is hidden.

## Shuffle and time of day

Each area has several songs (`POOLS` in `music.ts`): town 3, forest 3, Cave 3, fight 2.
A song plays one 8-bar loop, then the next one is picked at random (never the same
twice in a row; re-entering an area also avoids the last song). Town and forest songs
follow the time of day through `GameAudio.setTownPeriod`: evening is a bit slower and
quieter with a softer lead, night is slower and quieter still with a music-box lead
instead of harmonica and no shaker.

Songs in one area share a tempo, and each song eases down over its last bar and the
next eases up over its first, so the changeover is a fade instead of a cut.

Main themes: the town and the Cave each have a main theme (index 0 of their pool). It
plays first every time you arrive, then the shuffle picks other songs.
