/**
 * Phone fullscreen helper — small maps (town 572×572) on tall phones leave
 * empty camera background under A / drag chrome ("brown control dock").
 *
 * World camera: cover-zoom + custom follow (exact-fit axes pinned).
 * UI camera ("ui"): zoom 1 so HUD / A / drag arrow stay screen-fixed and sharp.
 *
 * Mark chrome with asUi(); world sprites with asWorld() (or classifyUiLayer).
 * Town only. Interiors / Forest / Cave keep startFollow at zoom 1 — indoor
 * rooms are width-centered (not a square cover-crop world); calling this with
 * screen-as-worldW magnifies/crops sides badly.
 */

import Phaser from "phaser";

export interface CoverCameraResult {
  zoom: number;
  /** Always false — helper owns world-cam follow. */
  follow: boolean;
  uiCam: Phaser.Cameras.Scene2D.Camera;
}

const TICK_KEY = "_dustwellCoverTick";
const RESIZE_KEY = "_dustwellCoverResize";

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

export function coverWorldCamera(
  scene: Phaser.Scene,
  worldW: number,
  worldH: number,
  target?: () => { x: number; y: number } | undefined,
): CoverCameraResult {
  const cam = scene.cameras.main;
  const uiCam = uiCamera(scene);

  const applyZoom = (): number => {
    uiCam.setSize(scene.scale.width, scene.scale.height);
    const zoom = Math.max(1, cam.width / worldW, cam.height / worldH);
    cam.setZoom(zoom);
    cam.setBounds(0, 0, worldW, worldH);
    cam.stopFollow();
    return zoom;
  };

  let zoom = applyZoom();

  const tick = (): void => {
    const z = cam.zoom || 1;
    const viewW = cam.width / z;
    const viewH = cam.height / z;
    const maxX = Math.max(0, worldW - viewW);
    const maxY = Math.max(0, worldH - viewH);
    const t = target?.();
    if (t && (maxX > 0 || maxY > 0)) {
      cam.scrollX =
        maxX > 0 ? Phaser.Math.Clamp(t.x - viewW / 2, 0, maxX) : 0;
      cam.scrollY =
        maxY > 0 ? Phaser.Math.Clamp(t.y - viewH / 2, 0, maxY) : 0;
    } else {
      cam.scrollX = maxX / 2;
      cam.scrollY = maxY / 2;
    }
  };

  // Replace prior listeners if cover is re-applied (resize / scene restart)
  const prevTick = (scene as unknown as Record<string, unknown>)[TICK_KEY] as
    | (() => void)
    | undefined;
  if (prevTick) scene.events.off("update", prevTick);
  (scene as unknown as Record<string, unknown>)[TICK_KEY] = tick;
  scene.events.on("update", tick);
  tick();

  const onResize = (): void => {
    zoom = applyZoom();
    tick();
    classifyUiLayer(scene);
  };
  const prevResize = (scene as unknown as Record<string, unknown>)[
    RESIZE_KEY
  ] as (() => void) | undefined;
  if (prevResize) scene.scale.off("resize", prevResize);
  (scene as unknown as Record<string, unknown>)[RESIZE_KEY] = onResize;
  scene.scale.on("resize", onResize);

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off("update", tick);
    scene.scale.off("resize", onResize);
  });

  return { zoom, follow: false, uiCam };
}
