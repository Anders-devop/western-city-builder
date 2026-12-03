# Agent routing — who builds what

The **Game Designer** agent owns concepts, priority, and briefs.
Implementers own PRs. Anders owns playtest merge gates.

| Role | Use when | Do not use for |
|------|----------|----------------|
| **Game Designer** (this chat) | New concepts, backlog priority, briefs, cut decisions | Coding the feature itself |
| **Gameplay implementer** | Scenes, GameState, recipes, combat, NPC behavior | Pure visual skinning |
| **UI / 2D designer agent** | Palette, typography, panel chrome, icon language | Balance numbers, dungeon gen |
| **Playtest / computer-use** | Phone Try Live checks, repro bugs on UI | Designing new systems |
| **Balance pass agent** | Recipe/loot/HP tuning after play data | New content systems |
| **Producer / publish** | Merge order, republish notes, ship-status canvas | Inventing features |

## Merge gate rule

Open PRs that change the loop must be **Anders playtested** before the next Phase A feature starts implementation.

## Brief format (copy into agent prompts)

```
Goal: <one sentence player fantasy>
Why now: <pillar / playtest pain>
Acceptance: <3–5 phone checks at 390×780>
Out of scope: <explicit cuts>
Touch: <likely files / scenes>
Depends on: <merged PRs / buildings>
```
