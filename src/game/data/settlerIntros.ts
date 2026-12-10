/**
 * Short self-introductions when a new settler's caravan reaches the lot and
 * construction starts. They are first-time settlers: none has lived in
 * Dustwell or anywhere else before. Shown once per arrival (TownScene).
 */

/** Set when a caravan starts construction; TownScene shows it when the Town is idle. */
let pendingRecipeId: string | null = null;

export function queueSettlerIntro(recipeId: string): void {
  pendingRecipeId = recipeId;
}

/** Returns the lines to show once, then clears the queue. */
export function takeSettlerIntro(name: string): string[] | null {
  if (!pendingRecipeId) return null;
  const id = pendingRecipeId;
  pendingRecipeId = null;
  return settlerIntroLines(id, name);
}

export function settlerIntroLines(recipeId: string, name: string): string[] {
  switch (recipeId) {
    case "lure_rust":
      return [
        "Name's Rust. I've never had a place of my own.",
        "Weeks on the trail. Hope this ground takes a cabin.",
      ];
    case "lure_cal":
      return [
        "Cal, cattle hand. First time I've put down roots anywhere.",
        "I've got a rope, a horse and plenty of stubbornness. Hides pay here, so I'll deal.",
      ];
    case "lure_smith":
      return [
        "Smith. I've never set up a forge in a town this new.",
        "Dust, wind, and no neighbours yet. Could be a fine start.",
      ];
    case "lure_trader":
      return [
        "Trader. This is my first post. I've never stayed anywhere long.",
        "Let's see what folks here need.",
      ];
    case "lure_scout":
      return [
        "Scout. I've spent my life on the trail, never settled.",
        "Maybe this is where I stop walking for a while.",
      ];
    case "lure_barkeeper":
      return [
        "Name's barkeeper. I've never run a bar before.",
        "Figured a new town needs somewhere to gather.",
      ];
    default:
      return [
        `I'm ${name}. I've never settled anywhere before.`,
        "Everything here is new to me. I'm looking forward to it.",
      ];
  }
}
