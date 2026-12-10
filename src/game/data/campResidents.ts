/**
 * Camp residents: townsfolk with no house of their own. They camp by the
 * town campfire, walk a small routine and ask wishes from data/wants.ts.
 *
 * Add a row here (plus its wants rows and a character texture) to add one.
 * No TownScene code per resident: see systems/campResidents.ts for the talk
 * logic and TownScene.spawnCampResidents for the wiring.
 */

import type { WantResident } from "./wants";

/** What a camp resident's arrival can wait on. Read from GameState. */
export interface CampArrivalFacts {
  riderMapFound: boolean;
  /** Story beat 2 (first fire) has played. */
  firstFireSeen?: boolean;
}

export interface CampResidentDef {
  /** Also the `resident` of their rows in WANTS. */
  id: WantResident;
  name: string;
  textureKey: string;
  /** True once they have come to town (and from then on). */
  arrives: (f: CampArrivalFacts) => boolean;
  /** First talk, one line per panel. */
  intro: readonly string[];
  /** Small talk once every wish is done. One is picked at random. */
  idle: readonly string[];
  /**
   * Daytime: wander by this scenery piece when one stands in town
   * (else by the fire). Evening and night: always by the fire.
   */
  dayHaunt?: string;
}

export const CAMP_RESIDENTS: readonly CampResidentDef[] = [
  {
    id: "teacher",
    name: "Miss Hale",
    textureKey: "npc-teacher",
    // Story beat 2: the saloon is lit, so someone comes to teach the children
    arrives: (f) => f.firstFireSeen === true,
    intro: [
      "The saloon's lit again. I heard it from my porch, so I came to see who's keeping the place.",
      "I teach the children of this town. There are more of them than I expected.",
      "They need a schoolhouse. Four walls, a roof, somewhere out of the sun.",
    ],
    idle: [
      "The children have learned to read the sign outside the saloon. Mostly.",
      "Mae can't spell Dustwell. Neither could half the territory, so don't feel bad.",
      "Some days I think the desert is the best schoolroom there is.",
    ],
    dayHaunt: "scenery_bell",
  },
  {
    id: "june",
    name: "June",
    textureKey: "npc-june",
    // Story beat 3: she comes looking for her brother once his map is found
    arrives: (f) => f.riderMapFound,
    intro: [
      "Are you the one who found the rider out past the flats?",
      "His name was Wes. He was my brother. I've been riding after him for a month.",
      "I'll stay by the fire a while, if nobody minds. I'm not ready to go home yet.",
    ],
    idle: [
      "Wes used to say this valley had the best sunsets in the territory. He wasn't wrong.",
      "If you meet Lars Larsen down there, you look him in the eye for me.",
      "Mae makes terrible coffee. Don't tell her I said so.",
      "Some mornings I still listen for his horse on the road.",
    ],
    dayHaunt: "scenery_grave",
  },
];

export function campResidentById(id: string): CampResidentDef | undefined {
  return CAMP_RESIDENTS.find((r) => r.id === id);
}

/** storyBeatsSeen key for a resident's first talk (no new save field). */
export function campIntroKey(id: string): string {
  return `camp_intro_${id}`;
}
