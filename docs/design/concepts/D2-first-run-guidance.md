# D2 — First-run guidance

**Status:** **Shipped** in #17 (#12–#14 are merged)  
**Pillar:** Phone thumb loop / discoverability  
**Roadmap:** A4

## Fantasy

A brand-new player opens the phone app and knows: walk → talk to Mae → Forest once → plant Campfire → try Cave — without a wall of tutorial text.

## Why now

Mae helps, but first minutes still hide verbs (backpack, gates, A). Phone playtests keep rediscovering the same “what do I do?” pause.

## Design

1. **One-time coach marks** (max 3): near Mae, near Forest gate, after first forage return (“talk to Mae to rebuild”).
2. **Mae greets differently** when town empty + pack empty vs pack has wood.
3. **No modal slideshow.** Hints dismiss on success action and never return (save flag).

## Acceptance

1. Fresh save: within 60s player can forage without reading README.
2. After first Forest return, Mae/Build path is obvious.
3. Flags persist in save; DEBUG can reset tutorial flags.
4. Does not fight Campfire-first gate from #14.

## Out of scope

Quest system, lengthy lore dump.

## Depends on

#14 Campfire + Mae copy; ideally #13 Forest soft-cap messaging.
