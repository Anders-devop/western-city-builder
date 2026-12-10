/**
 * Resident wants as data (D10).
 *
 * A want = who asks, what layout condition must hold, what they give back.
 * Add a row here and it shows up in that resident's talk menu, the Build
 * menu glow and prosperity. No code change needed unless you add a new
 * condition `type` (see systems/residentWants.ts `evaluateWant`).
 *
 * The first three rows are the original hardcoded wants. Their `saveKey`
 * keeps old saves working (they live in dedicated save slots). Every other
 * row is stored under `residentWants.extra[id]`.
 */

import type { BuildingId, SceneryId } from "./buildings";
import type { Inventory } from "./materials";
import type { BlueprintScrapId } from "./blueprintScraps";

export type WantResident = "barkeeper" | "rust" | "cal" | "june" | "teacher";

export type WantCondition =
  /** Finished `anchor` has a finished one of `targets` within `radius` tiles. */
  | {
      type: "civic_near";
      anchor: BuildingId;
      targets: readonly BuildingId[];
      radius: number;
    }
  /** Finished `anchor` has been upgraded to at least `tier`. */
  | { type: "building_tier"; anchor: BuildingId; tier: 2 }
  /** Finished `anchor` has a road tile touching it (incl. diagonals). */
  | { type: "road_adjacent"; anchor: BuildingId }
  /** Finished `target` stands within `radius` tiles of the Cave gate. */
  | { type: "near_cave_gate"; target: BuildingId; radius: number }
  /** Finished `anchor` has a placed `scenery` piece within `radius` tiles. */
  | {
      type: "scenery_near";
      anchor: BuildingId;
      scenery: SceneryId;
      radius: number;
    }
  /** The dead rider's map has been picked up in Forage (story beat 3). */
  | { type: "rider_map" }
  /** A finished `building` stands anywhere in town. */
  | { type: "building_built"; building: BuildingId }
  /** At least one `scenery` piece stands anywhere in town. */
  | { type: "scenery_placed"; scenery: SceneryId };

export type WantReward =
  /** Flavor only (the original porch lantern / stool). */
  | { type: "cosmetic"; toast: string }
  /** Unlocks a blueprint scrap (and what it teaches). */
  | { type: "blueprint"; scrap: BlueprintScrapId; toast: string }
  /** A small gift of materials (limited by pack space). */
  | { type: "materials"; loot: Partial<Inventory>; toast: string }
  /** Small permanent resident perk, read via GameState.hasWantPerk. */
  | { type: "perk"; perk: WantPerkId; toast: string }
  /** A free building, placed next to the resident's home (no materials). */
  | {
      type: "building";
      building: "water_tower";
      near: "rusts_cabin";
      toast: string;
    };

export type WantPerkId = "cal_bonus_swap";

export interface WantDef {
  id: string;
  resident: WantResident;
  /** Legacy dedicated save slot; absent for table-only wants. */
  saveKey?: "barkeeper" | "rust" | "cal";
  /** Tint of the Build-menu zone glow. */
  zoneColor: number;
  condition: WantCondition;
  reward: WantReward;
  /** Talk menu copy. Keep short; shown on the Board body. */
  ask: string;
  accepted: string;
  /** Said when the condition holds and the player confirms. */
  ready: string;
  /** Said while the condition does not hold yet. */
  waiting: string;
  /** Said after the reward was given. */
  done: string;
  /** Menu label for the ask (table-only wants). */
  menuLabel?: string;
  /** Player's answer on the accept tile (camp residents). Default "Sure". */
  reply?: string;
  /** Only askable once this want has been rewarded (wish chains). */
  after?: string;
}

export const BARKEEPER_WANT_ID = "want_barkeeper_well_nearby" as const;
export const RUST_WANT_ID = "want_rust_fire_nearby" as const;
export const CAL_WANT_ID = "want_cal_well_nearby" as const;
export const CAL_ROAD_WANT_ID = "want_cal_road_to_porch" as const;
export const RUST_GATE_WANT_ID = "want_rust_well_by_gate" as const;
export const RUST_SHADE_WANT_ID = "want_rust_shade_tree" as const;
export const RUST_WELL_WANT_ID = "want_rust_well_by_cabin" as const;
export const RUST_WATER_WANT_ID = "want_rust_water_crew" as const;
export const JUNE_MAP_WANT_ID = "want_june_copy_map" as const;
export const JUNE_GRAVE_WANT_ID = "want_june_grave_marker" as const;
export const TEACHER_SCHOOL_WANT_ID = "want_teacher_schoolhouse" as const;
export const TEACHER_BELL_WANT_ID = "want_teacher_bell" as const;
export const TEACHER_NOOK_WANT_ID = "want_teacher_reading_nook" as const;

export const WANTS: readonly WantDef[] = [
  // ── Miss Hale, the schoolteacher (story beat 2) ──
  {
    id: TEACHER_SCHOOL_WANT_ID,
    resident: "teacher",
    menuLabel: "› A schoolhouse?",
    reply: "I'll build one",
    zoneColor: 0xc8a060,
    condition: { type: "building_built", building: "schoolhouse" },
    reward: {
      type: "materials",
      loot: { wood: 3, herbs: 1 },
      toast: "Miss Hale pressed some spare lumber into your hands.",
    },
    ask: "I've been teaching on the porch. The children need four walls and a roof. Could you build a schoolhouse?",
    accepted: "Anywhere out of the wind. You'll find it under Buildings.",
    ready: "Look at that. A real door, and a real desk for every child.",
    waiting: "There's no schoolhouse yet. You'll find it under Buildings.",
    done: "The children wipe their boots now. That's your doing.",
  },
  {
    id: TEACHER_BELL_WANT_ID,
    resident: "teacher",
    menuLabel: "› A bell for the kids?",
    reply: "I'll hang one",
    zoneColor: 0xc8a060,
    after: TEACHER_SCHOOL_WANT_ID,
    condition: { type: "scenery_placed", scenery: "scenery_bell" },
    reward: {
      type: "materials",
      loot: { wood: 3, ore: 2 },
      toast: "Miss Hale gave you the schoolhouse's spare lumber.",
    },
    ask: "Now the schoolhouse needs a bell, so they know when to come in. Could you hang one on it?",
    accepted: "Right by the door. You can hear it all over town.",
    ready: "There. Listen to it ring over the roofs.",
    waiting: "There's no bell up yet. You'll find it under Scenery, next to the schoolhouse.",
    done: "They come running when it rings. Best sound in town.",
  },
  {
    id: TEACHER_NOOK_WANT_ID,
    resident: "teacher",
    menuLabel: "› Somewhere for the kids to read?",
    reply: "I'll build them a nook",
    zoneColor: 0xc8a060,
    after: TEACHER_BELL_WANT_ID,
    condition: { type: "scenery_placed", scenery: "scenery_reading_nook" },
    reward: {
      type: "materials",
      loot: { wood: 4, herbs: 2 },
      toast: "Miss Hale gave you the primers she kept under the bench.",
    },
    ask: "The bell brings them in. Now they need somewhere to sit and learn. Could you build a reading nook?",
    accepted: "A bench and a slate would do it. Somewhere shady.",
    ready: "Look at them. Six children, one slate, and not one of them is looking at the sky.",
    waiting: "There's no nook yet. You'll find it under Scenery.",
    done: "They fight over the good seat by the shelf. It's a fine problem to have.",
  },
  {
    id: BARKEEPER_WANT_ID,
    resident: "barkeeper",
    saveKey: "barkeeper",
    zoneColor: 0x5ad4a0,
    // Campfire stays the fallback if there is no Well.
    condition: {
      type: "civic_near",
      anchor: "saloon",
      targets: ["well", "campfire"],
      radius: 2,
    },
    reward: { type: "cosmetic", toast: "A porch lantern now glows at the Saloon." },
    ask: "",
    accepted: "",
    ready: "",
    waiting: "",
    done: "",
  },
  {
    id: RUST_WANT_ID,
    resident: "rust",
    saveKey: "rust",
    zoneColor: 0xd4a05a,
    condition: {
      type: "civic_near",
      anchor: "rusts_cabin",
      targets: ["campfire"],
      radius: 2,
    },
    reward: { type: "cosmetic", toast: "Rust set out a porch stool." },
    ask: "Nights get cold out here. Build a campfire near my cabin and I'll set out a porch stool.",
    accepted:
      "Good. Build the campfire near my porch. The area will glow in the Build menu when it's close enough.",
    ready: "The fire's right where I wanted it. I'll set up the porch stool.",
    waiting:
      "I still need a campfire near my cabin. It's too far away to warm the porch.",
    done: "The porch stool is set up. The fire's close enough, and the cabin feels like home.",
  },
  {
    id: CAL_WANT_ID,
    resident: "cal",
    saveKey: "cal",
    zoneColor: 0x7a9ab0,
    condition: {
      type: "civic_near",
      anchor: "cals_cabin",
      targets: ["well"],
      radius: 2,
    },
    reward: {
      type: "cosmetic",
      toast: "Cal is happy: the well is close to his porch.",
    },
    ask: "",
    accepted: "",
    ready: "",
    waiting: "",
    done: "",
  },
  // ── New (D10): road adjacency → resident perk ──
  {
    id: CAL_ROAD_WANT_ID,
    resident: "cal",
    menuLabel: "› Road to your cabin?",
    zoneColor: 0xb08a5a,
    condition: { type: "road_adjacent", anchor: "cals_cabin" },
    reward: {
      type: "perk",
      perk: "cal_bonus_swap",
      toast: "Cal will throw in an extra material on every swap from now on.",
    },
    ask: "Mud up to my ankles every morning. Lay a road right up to my cabin and I'll sweeten my swaps.",
    accepted:
      "Any road piece touching the cabin will do. The Build menu will glow where it counts.",
    ready: "Now that's a proper front step. From now on I'll throw in a little extra on every swap.",
    waiting: "No road touching my cabin yet. Even one piece will do.",
    done: "The road's perfect. Keep trading with me, I'll keep adding a little extra.",
  },
  // ── New (D10): distance from Cave gate → blueprint ──
  {
    id: RUST_GATE_WANT_ID,
    resident: "rust",
    menuLabel: "› A well by the Cave gate?",
    zoneColor: 0x9a7ad4,
    condition: { type: "near_cave_gate", target: "well", radius: 3 },
    reward: {
      type: "blueprint",
      scrap: "stain_ledger",
      toast: "Rust handed you a scrap of old plans. Slate paint and the wall lantern are yours.",
    },
    ask: "Folks come out of the Cave dry as bone. Put a well close to the Cave gate and I'll trade you a scrap I found down there.",
    accepted:
      "A well within 3 tiles of the Cave gate. The spot will glow in the Build menu.",
    ready: "Good spot for a well. Here's that scrap I promised.",
    waiting: "Still no well near the Cave gate. Keep it within 3 tiles.",
    done: "The well by the gate is a good call. Cave runners thank you.",
  },
  // ── Water crew, wish 1: a well by Rust's cabin → ore ──
  {
    id: RUST_WELL_WANT_ID,
    resident: "rust",
    menuLabel: "› Water by your cabin?",
    zoneColor: 0x5aa0c8,
    condition: {
      type: "civic_near",
      anchor: "rusts_cabin",
      targets: ["well"],
      radius: 2,
    },
    reward: {
      type: "materials",
      loot: { ore: 2 },
      toast: "Rust handed you two chunks of ore for the well by his cabin.",
    },
    ask: "My crew hauls water from town every morning. Put a well by my cabin and I'll hand you some ore.",
    accepted:
      "A well within 2 tiles of the cabin. The spot will glow in the Build menu.",
    ready: "A well by the porch. My crew will thank you. Here's the ore.",
    waiting: "No well by my cabin yet. Within 2 tiles of the porch will do.",
    done: "The well by my cabin saves us a long walk every morning.",
  },
  // ── Water crew, wish 2: a well house → free water tower ──
  {
    id: RUST_WATER_WANT_ID,
    resident: "rust",
    menuLabel: "› Water for the nights?",
    zoneColor: 0x5aa0c8,
    after: RUST_WELL_WANT_ID,
    condition: { type: "building_tier", anchor: "well", tier: 2 },
    reward: {
      type: "building",
      building: "water_tower",
      near: "rusts_cabin",
      toast: "Rust's crew raised a water tower by the cabin. Nights have water now.",
    },
    ask: "The well keeps us in water by day, but it runs dry after dark. Cover the well with a roof and my crew will raise a water tower.",
    accepted:
      "Ask Mae to cover the Well. It's an upgrade, and my crew does the work.",
    ready: "That's a proper well house. My crew will get the tower up before dark.",
    waiting: "The well is still open to the sky. Ask Mae about covering it.",
    done: "The tower's up. Nights have water again.",
  },
  // ── New: scenery near a cabin → small material gift ──
  {
    id: RUST_SHADE_WANT_ID,
    resident: "rust",
    menuLabel: "› Shade for your porch?",
    zoneColor: 0x6aa85a,
    condition: {
      type: "scenery_near",
      anchor: "rusts_cabin",
      scenery: "scenery_tree",
      radius: 2,
    },
    reward: {
      type: "materials",
      loot: { wood: 3, herbs: 2 },
      toast: "Rust shared some firewood and herbs from under his new shade tree.",
    },
    ask: "The sun beats down on this porch all afternoon. Plant a tree near my cabin and I'll share what I've got.",
    accepted:
      "A tree within 2 tiles of the cabin. Find it under Scenery in the Build menu. The spot will glow.",
    ready: "Now that's some shade. Here, take these.",
    waiting: "No tree near my cabin yet. Keep it within 2 tiles.",
    done: "Best seat in town, right under that tree.",
  },
  // ── June, the rider's sister (Chapter 1 beat 3) ──
  {
    id: JUNE_MAP_WANT_ID,
    resident: "june",
    menuLabel: "› Show her the map",
    reply: "Here, take it",
    zoneColor: 0xc8a060,
    condition: { type: "rider_map" },
    reward: {
      type: "cosmetic",
      toast: "June copied the map. Grave markers are now under Scenery in the Build menu.",
    },
    ask: "That map in your pack was Wes's. Could I copy it? It's the last thing he drew.",
    accepted: "Thank you. Let me have it by the fire, I'll only be a minute.",
    ready: "There. Every line, just like he drew it. Keep the real one, you'll need it down there.",
    waiting: "I'd know his hand anywhere. Bring the map by when you have it.",
    done: "I keep the copy by my bedroll. Wes always drew the trail a little crooked.",
  },
  {
    id: JUNE_GRAVE_WANT_ID,
    resident: "june",
    menuLabel: "› A marker for Wes?",
    reply: "I'll put one up",
    zoneColor: 0xc8a060,
    after: JUNE_MAP_WANT_ID,
    condition: { type: "scenery_placed", scenery: "scenery_grave" },
    reward: {
      type: "materials",
      loot: { ore: 2, herbs: 2 },
      toast: "June gave you what was left in Wes's saddlebag.",
    },
    ask: "Wes deserves a marker somewhere folks walk by. Would you put one up in town?",
    accepted: "Anywhere in town is fine. Somewhere he can see the road.",
    ready: "That's a good spot. He'd like the view. Here, these were in his saddlebag.",
    waiting: "There's no marker for him yet. Mae can help you put one up.",
    done: "I sit by him in the mornings. It feels less like I lost him out there.",
  },
];

export function wantById(id: string): WantDef | undefined {
  return WANTS.find((w) => w.id === id);
}

/** Wants stored under `residentWants.extra` (no legacy slot). */
export const TABLE_WANTS: readonly WantDef[] = WANTS.filter((w) => !w.saveKey);

export function tableWantsFor(resident: WantResident): WantDef[] {
  return TABLE_WANTS.filter((w) => w.resident === resident);
}
