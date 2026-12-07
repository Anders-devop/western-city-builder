/**
 * D4 soft interior verbs — Stash browse, Mae desk tip, Saloon sip.
 * Spec: docs/design/D4-interior-verbs-ui.md (Project store).
 * Floating A only; short toasts; no prop labels.
 */

import { GameState } from "../GameState";
import { buildAdvice } from "./buildAdvisor";
import {
  getTownCycleIndex,
  getTownPeriod,
  type TownPeriod,
} from "./townTime";

/** Soft heal at the Saloon bar — campfire / Homestead bed remain full Rest. */
export const SALOON_SIP_HEAL = 10;
/** A2 Tier-2 Saloon — stronger sip, still not a full rest. */
export const SALOON_SIP_HEAL_T2 = 15;

export type InteriorVerb = "browse" | "desk" | "sip" | "rest";

/** Stamp so sip resets each Day / Evening / Night beat (incl. sleep / DEBUG). */
export function currentSipStamp(nowMs = Date.now()): string {
  return `${getTownCycleIndex(nowMs)}:${getTownPeriod(nowMs)}`;
}

/**
 * Sip gate (D4 UI): finished Saloon + social context.
 * Regular home (Rust settled) **or** passers-by present in the room.
 */
export function saloonHasSipContext(passersPresent = false): boolean {
  if (!GameState.hasFinishedSaloon()) return false;
  if (GameState.isRustSettled() || GameState.isCalSettled()) return true;
  return passersPresent;
}

export function canSipThisPeriod(): boolean {
  return GameState.data.interiorVerbs.lastSipStamp !== currentSipStamp();
}

export function markSipUsed(): void {
  GameState.data.interiorVerbs.lastSipStamp = currentSipStamp();
  GameState.save();
}

/** Capacity toast after browsing stash shelves (panel is the main beat). */
export function stashBrowseToast(): string {
  const used = GameState.totalItems();
  const cap = GameState.inventoryCap();
  return `Pack ${used}/${cap}`;
}

/**
 * Mae desk tip — next-build advice without outdoor chase.
 * Toast only; never opens Build (Mae talk keeps that).
 * When roads link landmarks, prefer the soft roads-matter rhyme.
 */
export function maeDeskTipToast(): string {
  // Soft roads-matter rhyme when landmarks share a road — never claim it otherwise
  const roadsLine = GameState.maeRoadsLine();
  if (roadsLine) return roadsLine;
  const advice = buildAdvice();
  const tip = advice.suggestText.trim();
  return tip.length > 0
    ? tip
    : "Nothing to do here. Talk to Mae when she's around.";
}

export interface SipResult {
  ok: boolean;
  healed: number;
  hp: number;
  maxHp: number;
  toast: string;
  period: TownPeriod;
}

/**
 * Apply saloon sip heal once per town period when context allows.
 * Does not clear status or sleep — campfire owns full rest.
 */
export function trySaloonSip(passersPresent = false): SipResult {
  const period = getTownPeriod();
  const { hp, maxHp } = GameState.data;

  if (!saloonHasSipContext(passersPresent)) {
    return {
      ok: false,
      healed: 0,
      hp,
      maxHp,
      toast: "The bar is empty. Wait for a customer.",
      period,
    };
  }

  if (!canSipThisPeriod()) {
    return {
      ok: false,
      healed: 0,
      hp,
      maxHp,
      toast: "You've already had a drink",
      period,
    };
  }

  if (hp >= maxHp) {
    markSipUsed();
    return {
      ok: true,
      healed: 0,
      hp,
      maxHp,
      toast: "Already at full health",
      period,
    };
  }

  const sipAmt =
    GameState.buildingTier("saloon") >= 2 ? SALOON_SIP_HEAL_T2 : SALOON_SIP_HEAL;
  const healed = Math.min(sipAmt, maxHp - hp);
  GameState.data.hp = hp + healed;
  markSipUsed();
  GameState.save();

  return {
    ok: true,
    healed,
    hp: GameState.data.hp,
    maxHp,
    toast: `Whiskey · +${healed} HP`,
    period,
  };
}
