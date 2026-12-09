/**
 * Phone fullscreen helper — small maps (town 572×572) on tall phones leave
 * empty camera background under A / drag chrome ("brown control dock").
 *
 * World camera: cover-zoom (fill the screen) + Phaser startFollow so the view
 * tracks the player. Zoom is at least cover-min, and bumped when needed so
 * both axes keep scroll room (cover must not pin the camera on map mid).
 * UI camera ("ui"): zoom 1 so HUD / A / drag arrow stay screen-fixed and sharp.
 *
 * Mark chrome with asUi(); world sprites with asWorld() (or classifyUiLayer).
 * Town uses coverWorldCamera. Interiors use followPlayerCentered (zoom 1, no
 * bounds — letterbox OK, no cover side-crop). Forest / Cave: startFollow at
 * zoom 1 with map bounds.
 */

import Phaser from "phaser";

export interface CoverCameraResult {
  zoom: number;
  follow: boolean;
  uiCam: Phaser.Cameras.Scene2D.Camera;
}

const RESIZE_KEY = "_dustwellCoverResize";
const TICK_KEY = "_dustwellCoverTick";

/**
 * Max fraction of the world visible on either axis after cover zoom.
 * Below 1 so tall phones keep vertical scroll room (cover-min alone pins Y
 * on a square map — Anders: screen must move with the player).
 */
const MAX_VIEW_FRAC = 0.78;

/** Smooth but snappy enough that walking on phone reads as “camera follows”. */
const FOLLOW_LERP = 0.18;

/**
 * Snap cover zoom to a pixel-clean step. Non-integer zoom + pixelArt
 * roundPixels floors scroll and leaves the sprite a hair off true center
 * (Anders: “pivoted just a bit to the left”). Prefer integers; else halves.
 */
function pixelCleanZoom(need: number): number {
  const n = Math.max(1, need);
  const asInt = Math.ceil(n);
  if (asInt - n <= 0.35) return asInt;
  return Math.ceil(n * 2) / 2;
}

function uiCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  let ui = scene.cameras.getCamera("ui") as Phaser.Cameras.Scene2D.Camera | null;
  if (!ui) {
    ui = scene.cameras.add(
      0,
      0,
      scene.scale.width,
      scene.scale.height,
      false,
      "ui",
    );
  }
  ui.setSize(scene.scale.width, scene.scale.height);
  ui.setZoom(1);
  ui.setScroll(0, 0);
  ui.transparent = true;
  return ui;
}

/** Create (or reuse) the zoom-1, scroll-0 "ui" camera for screen-fixed UI. */
export function ensureUiCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  return uiCamera(scene);
}

/** Render on the UI camera only (exclude world / main cam). */
export function asUi(
  scene: Phaser.Scene,
  obj: Phaser.GameObjects.GameObject,
): void {
  const ui = scene.cameras.getCamera("ui");
  if (!ui) return;
  obj.cameraFilter |= scene.cameras.main.id;
}

/** Render on the world camera only (exclude UI cam). */
export function asWorld(
  scene: Phaser.Scene,
  obj: Phaser.GameObjects.GameObject,
): void {
  const ui = scene.cameras.getCamera("ui");
  if (!ui) return;
  obj.cameraFilter |= ui.id;
}

/**
 * After Hud + TouchControls exist: scrollFactor 0 chrome → UI cam;
 * everything else → world cam. Safe to call once at end of create().
 */
export function classifyUiLayer(scene: Phaser.Scene): void {
  if (!scene.cameras.getCamera("ui")) return;
  for (const obj of scene.children.list) {
    const any = obj as Phaser.GameObjects.GameObject & {
      scrollFactorX?: number;
      cameraFilter: number;
    };
    // Reset then classify (idempotent re-runs after resize/reload)
    any.cameraFilter = 0;
    if ((any.scrollFactorX ?? 1) === 0) {
      asUi(scene, obj);
    } else {
      asWorld(scene, obj);
    }
  }
}

/**
 * Soft pan toward a world point (e.g. off-screen caravan enter), then return
 * follow to the player. Safe no-op if the target is missing. Does not change
 * cover zoom / UI cam.
 */
export function softNudgeThenFollow(
  scene: Phaser.Scene,
  lookAt: { x: number; y: number },
  player: Phaser.GameObjects.GameObject | null | undefined,
  durationMs = 900,
): void {
  if (!player || !Number.isFinite(lookAt.x) || !Number.isFinite(lookAt.y)) {
    return;
  }
  const cam = scene.cameras.main;
  cam.stopFollow();
  cam.pan(lookAt.x, lookAt.y, durationMs, "Sine.easeInOut", true, (
    _c,
    progress,
  ) => {
    if (progress < 1) return;
    cam.startFollow(player, true, FOLLOW_LERP, FOLLOW_LERP);
  });
}

/**
 * Keep the player at screen center (Anders: "main character should be centered").
 *
 * For small interiors the room is often smaller than the phone view. Tight
 * camera bounds then clamp follow to map-mid, so walking leaves "You" stuck
 * left/right of center. Drop bounds and follow at zoom 1 — letterbox / empty
 * margins are OK; do not cover-crop sides (#89).
 */
export function followPlayerCentered(
  scene: Phaser.Scene,
  player: Phaser.GameObjects.GameObject & { x: number; y: number },
  lerp: number = FOLLOW_LERP,
): void {
  const cam = scene.cameras.main;
  cam.setZoom(1);
  cam.removeBounds();
  cam.stopFollow();
  cam.centerOn(player.x, player.y);
  cam.startFollow(player, true, lerp, lerp);
}

/**
 * Forest / Cave: startFollow at zoom 1. If the phone view is taller/wider than
 * the map, drop bounds so the player stays centered (letterbox OK). Otherwise
 * keep world bounds so we don't show void past the map edge.
 */
export function followPlayerInWorld(
  scene: Phaser.Scene,
  player: Phaser.GameObjects.GameObject & { x: number; y: number },
  worldW: number,
  worldH: number,
  lerp: number = FOLLOW_LERP,
): void {
  const cam = scene.cameras.main;
  cam.setZoom(1);
  cam.stopFollow();
  if (cam.width > worldW || cam.height > worldH) {
    followPlayerCentered(scene, player, lerp);
    return;
  }
  cam.setBounds(0, 0, worldW, worldH);
  cam.centerOn(player.x, player.y);
  cam.startFollow(player, true, lerp, lerp);
}

export function coverWorldCamera(
  scene: Phaser.Scene,
  worldW: number,
  worldH: number,
  target?: () => Phaser.GameObjects.GameObject | undefined | null,
): CoverCameraResult {
  const cam = scene.cameras.main;
  const uiCam = uiCamera(scene);

  const applyZoomAndFollow = (): { zoom: number; follow: boolean } => {
    uiCam.setSize(scene.scale.width, scene.scale.height);

    // Cover: no empty dock. Follow floor: crop enough that both axes can pan.
    const cover = Math.max(cam.width / worldW, cam.height / worldH);
    const followFloor = Math.max(
      cam.width / (worldW * MAX_VIEW_FRAC),
      cam.height / (worldH * MAX_VIEW_FRAC),
    );
    const zoom = pixelCleanZoom(Math.max(1, cover, followFloor));
    cam.setZoom(zoom);
    cam.setBounds(0, 0, worldW, worldH);
    // Always off: even integer zoom + roundPixels floors fractional rest mid
    // (playtest #92 FAIL @390). Pixel-clean zoom still keeps cover crisp.
    cam.setRoundPixels(false);

    // Exact lock via postupdate centerOn (not lerped startFollow).
    const t = target?.() ?? undefined;
    cam.stopFollow();
    if (t) {
      const pos = t as Phaser.GameObjects.GameObject & {
        x?: number;
        y?: number;
      };
      if (typeof pos.x === "number" && typeof pos.y === "number") {
        cam.centerOn(pos.x, pos.y);
      }
      return { zoom, follow: true };
    }
    cam.centerOn(worldW / 2, worldH / 2);
    return { zoom, follow: false };
  };

  let { zoom, follow } = applyZoomAndFollow();

  // postupdate = after arcade physics moves the body, before render.
  // update-time centerOn was midErr 0 then physics stepped → ~2.67 world-px
  // lead while walking (~5–7 screen px) — playtest #92 FAIL.
  const tick = (): void => {
    const t = target?.() as
      | (Phaser.GameObjects.GameObject & { x?: number; y?: number })
      | undefined
      | null;
    if (!t || typeof t.x !== "number" || typeof t.y !== "number") return;
    cam.centerOn(t.x, t.y);
  };
  const prevTick = (scene as unknown as Record<string, unknown>)[TICK_KEY] as
    | (() => void)
    | undefined;
  if (prevTick) {
    scene.events.off("update", prevTick);
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, prevTick);
  }
  (scene as unknown as Record<string, unknown>)[TICK_KEY] = tick;
  if (follow) {
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, tick);
    tick();
  }

  const onResize = (): void => {
    ({ zoom, follow } = applyZoomAndFollow());
    classifyUiLayer(scene);
  };
  const prevResize = (scene as unknown as Record<string, unknown>)[
    RESIZE_KEY
  ] as (() => void) | undefined;
  if (prevResize) scene.scale.off("resize", prevResize);
  (scene as unknown as Record<string, unknown>)[RESIZE_KEY] = onResize;
  scene.scale.on("resize", onResize);

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, tick);
    scene.scale.off("resize", onResize);
  });

  return { zoom, follow, uiCam };
}
