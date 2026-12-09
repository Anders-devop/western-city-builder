# Audio

All sound is generated at runtime with the Web Audio API. There are no audio
files, so there is nothing to license or download and the bundle grows by a few KB.

- `src/game/audio/sfx.ts`: one recipe per effect (revolver shot / reload / dry click,
  swing, hit, chop, pickup, build, fishing cast / bite / catch / fail, chest, torch,
  UI tap). Call `GameAudio.play("name")`. Each cue is throttled so spam stays calm.
- `src/game/audio/music.ts`: a small lookahead sequencer with two original loops
  written as data: a town theme (A minor, plucked guitar + harmonica) and a Cave
  theme (D phrygian drone, sparse bells, echo). `GameAudio.playMusic("town" | "cave")`
  is safe to call on every scene start; it only switches when the track changes.
- `src/game/audio/GameAudio.ts`: context, buses (music / effects / ambience), the
  first-tap unlock (Boot scene), and the sound mode.
- Sound mode (HUD button, top right): music + effects, effects only, off. Stored in
  localStorage (`western-city-builder-audio`) and survives save wipes.
- The audio context is suspended while the tab is hidden.
