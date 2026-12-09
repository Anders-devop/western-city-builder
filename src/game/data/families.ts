/**
 * Resident families — a settled Regular's spouse and kids.
 * They live in the Regular's cabin: outdoors by day, indoors (hidden) otherwise.
 * During the cabin's construction the spouse helps on site and the kids play
 * nearby. While the caravan is moving they sit inside the wagon (hidden).
 * Placement logic: systems/families.ts. Sprites: art/jrpgArt.ts.
 */
import type { BuildingId } from "./buildings";

export interface FamilyMemberDef {
  name: string;
  /** Phaser texture key (baked in makeCharacterTextures). */
  textureKey: string;
  /** Tint over the base sprite, to tell family apart from the Regular. */
  tint?: number;
  lines: string[];
}

export interface FamilyDef {
  /** Regular this family belongs to (lure recipe id). */
  residentRecipeId: string;
  /** The Regular's cabin building. */
  homeBuildingId: BuildingId;
  spouse: FamilyMemberDef;
  kids: FamilyMemberDef[];
}

export const FAMILIES: FamilyDef[] = [
  {
    residentRecipeId: "lure_rust",
    homeBuildingId: "rusts_cabin",
    spouse: {
      name: "Lena",
      textureKey: "npc-spouse-a",
      lines: [
        "Rust sleeps better with a solid porch. So do I.",
        "Mind the kids. They think every board is a fort.",
        "Water's in the bucket if you're dusty.",
      ],
    },
    kids: [
      {
        name: "Tom",
        textureKey: "npc-kid-a",
        lines: [
          "Wanna see my marble? It's a good one.",
          "Ada says she's the sheriff. I'm the sheriff's dog.",
        ],
      },
      {
        name: "Ada",
        textureKey: "npc-kid-b",
        tint: 0xf0d0c0,
        lines: [
          "The window's mine when the cabin's done!",
          "Pa lets me hold the hammer. Only the small one.",
        ],
      },
    ],
  },
  {
    residentRecipeId: "lure_cal",
    homeBuildingId: "cals_cabin",
    spouse: {
      name: "Josie",
      textureKey: "npc-spouse-b",
      lines: [
        "This looks like a nice place. Can't wait to settle in.",
        "Cal would rather dig a well than talk. Good man.",
        "If the wind turns, shut the shutters. Dust gets in everything.",
      ],
    },
    kids: [
      {
        name: "Wren",
        textureKey: "npc-kid-b",
        tint: 0xd8e8c0,
        lines: [
          "Pa says the well will be the best in town. I counted the stones.",
        ],
      },
    ],
  },
];

export function familyForResident(recipeId: string): FamilyDef | null {
  return FAMILIES.find((f) => f.residentRecipeId === recipeId) ?? null;
}
