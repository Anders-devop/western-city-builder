/**
 * Phase 0 save safety: a portable text form of the save, so a player can copy
 * their town to another browser or keep a backup on paper.
 *
 * Format: "DUSTWELL1:" + base64(UTF-8 JSON of the save object).
 * Import accepts any v1 or v2 save JSON wrapped this way and rejects anything
 * that does not look like a save before the caller overwrites local data.
 */

export const SAVE_TRANSFER_PREFIX = "DUSTWELL1:";

export function encodeSaveString(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return SAVE_TRANSFER_PREFIX + btoa(bin);
}

/** Returns the save JSON text, or throws a readable Error. */
export function decodeSaveString(text: string): string {
  const cleaned = text.replace(/\s+/g, "");
  if (!cleaned.startsWith(SAVE_TRANSFER_PREFIX)) {
    throw new Error("That text is not a Dustwell save.");
  }
  let bin: string;
  try {
    bin = atob(cleaned.slice(SAVE_TRANSFER_PREFIX.length));
  } catch {
    throw new Error("The save text is cut off or damaged.");
  }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Minimal shape check so a random JSON paste cannot wipe a town. */
export function assertSaveShape(value: unknown): void {
  if (!value || typeof value !== "object") {
    throw new Error("The save data is empty.");
  }
  const v = value as { version?: unknown; placements?: unknown; inventory?: unknown };
  if (v.version !== 1 && v.version !== 2) {
    throw new Error("This save is from a version Dustwell cannot read.");
  }
  if (typeof v.inventory !== "object" || v.inventory === null) {
    throw new Error("The save has no inventory.");
  }
  if (v.version === 2 && !Array.isArray(v.placements)) {
    throw new Error("The save has no town layout.");
  }
}
