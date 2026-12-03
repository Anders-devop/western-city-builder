# D1 — Shared visual language (*Saloon Board*)

**Status:** In PR [#16](https://github.com/Anders-devop/western-city-builder/pull/16) — Anders phone playtest, then merge  
**Pillar:** Placeholder art OK; unclear chrome is not  
**Direction:** Warm wood panels, cream ledger ink, brass scrap accents — one dusty frontier comic on every screen.

Builds on what’s already shipping (`#1a1410`, cream text, wood browns) so the implementer can retokenize without a full rewrite.

## Fantasy

Dustwell should feel like one dusty frontier comic — warm wood panels, cream ink, brass-scrap accents — on every screen (title, town HUD, Mae talk, Build, dungeon).

## Why now

UI is readable but generic Phaser rectangles. A single skin lets every later feature inherit one look instead of re-skinning screen-by-screen.

## 1. Palette tokens

| Token | Hex | Phaser `0x` | Intended use |
|--------|------|-------------|--------------|
| **bg** | `#1A1410` | `0x1a1410` | Scene / camera clear; dimmers behind modals |
| **panel** | `#2E2118` | `0x2e2118` | Mae box, backpack sheet, Build chrome fill (~0.92–0.96 alpha OK) |
| **panelRaised** | `#3D2A1A` | `0x3d2a1a` | Title strips, buttons, HP track / chip fills |
| **ink** | `#F3E6D0` | — (text `#f3e6d0`) | Primary labels, dialogue body, HUD numbers |
| **inkMuted** | `#C4A574` | `0xc4a574` | Hints, secondary labels, unselected strokes |
| **accent** | `#D4A05A` | `0xd4a05a` | Focus ring, selected tile, A-button rim, “important” CTA |
| **accentHot** | `#E8B86D` | `0xe8b86d` | Pressed / hover / toast flash (keep rare) |
| **danger** | `#A63D2E` | `0xa63d2e` | Low HP, wipe/destructive, hit flash base |
| **success** | `#5F7A45` | `0x5f7a45` | Affordable build, heal, “can place / pack OK” |

**Rules:** No purple/indigo. Accent is brass scrap, not gold glow. Danger is dried blood, not neon. Keep fills matte (no bloom).

## 2. Typography pairing

| Role | Face | Stack / load | Size band (390-wide) | Why |
|------|------|--------------|----------------------|-----|
| **Display** | **Alfa Slab One** | Google Font → Phaser `fontFamily` | Titles 22–28 · nameplates 16–18 | Thick western slab poster energy; reads as “wanted board / saloon sign” at phone sizes |
| **Body** | **Karla** | Google Font → Phaser | Body 14–16 · HUD 12–14 · captions 11–12 | Warm humanist sans (not Inter/Roboto); clear on wood fills at thumb distance |

**Fallbacks while fonts load:** `"Alfa Slab One", Georgia, serif` · `"Karla", "Trebuchet MS", sans-serif`  
**Usage:** Display = screen titles, Mae nameplate, Build header. Body = everything else. Avoid ALL CAPS display except short 1–2 word titles.

## 3. Panel chrome — Mae + backpack

Shared **Board** recipe (rects only):

1. **Outer plate** — `panel` fill, stroke **2px `accent`**, corner radius **6** (phone-friendly; not pills).
2. **Inner inset** — second rect inset **3px**, stroke **1px `inkMuted`** @ ~0.45 alpha (fake “routed wood”).
3. **Header strip** — top band height **28–32**, fill `panelRaised`, Display ink.
4. **Corner nails** — four **4×4** `accent` squares inset **6px** from corners.
5. **Safe margins** — ≥12px from screen edge; bottom chrome clears virtual stick / A (≈96px).

**Mae dialogue**

- Bottom-anchored Board, width ≈ screen − 24.
- Header = nameplate only (“MAE”), left-aligned.
- Body = Karla `ink`, max ~3 lines before scroll/page.
- Choices = full-width `panelRaised` rows, 44px tall, 8px gap; selected = `accent` stroke 2px; idle = `inkMuted` 1px.
- No floating badges over world; panel owns the talk.

**Backpack HUD**

- Top or mid Board (not full-bleed); denser grid inside same chrome.
- Slots: `panelRaised` cells, 1px `inkMuted` grid; selected cell 2px `accent`.
- Empty slot = darker inset (`bg` @ 0.5) so “empty” reads without icons.
- Material chips later use existing mat colors *inside* this frame — don’t invent a second border language.

## 4. Silhouette / icon rules

**Global:** One fill (`ink` or `accent`), no multi-tone, no outline required. Target **28–36px** hit art inside a **44px** touch target. Readable as pure black shape on white.

| Icon | Silhouette recipe |
|------|-------------------|
| **Forest** | Ground bar + **3 triangles** (center tallest) = pines. Optional tiny stump under center. |
| **Cave** | Soft mountain mound + **dark arch** cut (`bg` ellipse) = mouth. No stalactite detail. |
| **Backpack** | Rounded rect body + **top flap** + **two vertical strap** lines. Buckle = 1 small accent square optional. |
| **A-button** | Circle fill `panelRaised`, stroke 3px `accent`, letter **A** in Display or bold Karla `ink`. Pressed = fill `accent`, letter `bg`. |

**Don’t:** emoji, gradients, drop shadows, thin hairlines &lt;2px on icons.

## Acceptance (phone 390×780)

1. Single token map used by HUD + Mae dialogue + Build header.
2. Alfa Slab One + Karla loaded; Trebuchet only as fallback.
3. Mae + backpack use Board recipe (outer + inset + header + nails).
4. Forest / Cave / Backpack / A drawn as Phaser Graphics silhouettes at ~32px.
5. Contrast OK; 44px taps; no chrome collision with stick/A.

## Out of scope

Full sprite art pass, audio, new gameplay systems.

## Agent

**Phaser / UI implementer** — apply tokens + Board chrome; art pass later can replace silhouettes without changing tokens.

## Ready-for-implementer checklist

- [ ] Token map TS const: `bg`, `panel`, `panelRaised`, `ink`, `inkMuted`, `accent`, `accentHot`, `danger`, `success`
- [ ] Load Alfa Slab One + Karla; wire `fontFamily` on Boot / HUD / Mae / Build
- [ ] Refactor Mae panel + backpack (+ Build header) to Board recipe
- [ ] Choice / slot states: idle `inkMuted` · selected `accent` 2px · destructive `danger`
- [ ] Graphics silhouettes for Forest / Cave / Backpack / A
- [ ] Smoke on 390×780
- [ ] No new gameplay
