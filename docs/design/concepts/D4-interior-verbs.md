# D4 — Interior verbs

**Status:** Building (soft ship)  
**Pillar:** One town fantasy / interiors pay rent  
**UI spec:** Project `docs/design/D4-interior-verbs-ui.md`

## Fantasy

Stepping inside a building does something useful once — not just flavor props.

## Sketch

| Building | Verb | Effect |
|----------|------|--------|
| Stash Shed | Browse shelves | Opens backpack + `Pack used/cap` toast |
| Frontier Saloon | Sip | **+10 HP** once per town period (Regular home or passers); full HP → `Already steady` |
| Mae's Hut | Read blueprints | Toast tip from `buildAdvice` (works Day; never opens Build) |

## Notes

- One sip per period to avoid heal cheese; campfire stays full rest.
- Floating **A** only — no prop labels. Rust/Mae talk beats Bar A.
- Keep A-button consistent with town interact language.
