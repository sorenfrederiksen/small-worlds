import * as THREE from "three";
import type { EntityConfigBase, EntityKind, Vec2 } from "../core/types";
import { SpriteAnimator } from "../sprites/SpriteAnimator";
import type { WorldContext } from "./WorldContext";

let autoId = 0;

/**
 * Base class for everything that lives in a world. Owns a three.js `Group`
 * positioned on the ground plane, a sprite mesh, and a per-instance animator.
 *
 * Depth sorting: entities lower on the plane (smaller `y`) are visually in
 * front. We encode that into `renderOrder` and a small z-offset so the
 * transparent sprites layer correctly without needing depth writes.
 */
export abstract class Entity {
  abstract readonly kind: EntityKind;

  readonly id: string;
  readonly type: string;
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  readonly animator: SpriteAnimator;
  readonly interactive: boolean;

  /** Logical position on the 2D plane. */
  readonly position: Vec2;
  /** Facing direction: +1 faces right, -1 faces left (mirrors the sprite). */
  protected facing: 1 | -1 = 1;

  protected readonly ctx: WorldContext;
  private readonly baseWidth: number;
  private readonly baseHeight: number;
  /** Vertical lift above the plane (used when picked up / hopping). */
  protected lift = 0;
  protected disposed = false;

  constructor(config: EntityConfigBase, kind: EntityKind, ctx: WorldContext) {
    this.ctx = ctx;
    this.id = config.id ?? `${kind}-${autoId++}`;
    this.type = config.type ?? kind;
    this.interactive = config.interactive ?? kind === "figure";
    this.position = { x: config.position.x, y: config.position.y };

    const pixelated = config.visual.pixelated ?? true;
    const sheet = ctx.sheetFor(config.visual.sheet, pixelated);
    this.animator = new SpriteAnimator(sheet, ctx.sound);

    const scale = config.scale ?? 1;
    const width = config.visual.width * scale;
    const height =
      (config.visual.height ?? config.visual.width / sheet.frameAspect) * scale;
    this.baseWidth = width;
    this.baseHeight = height;

    const material = new THREE.MeshBasicMaterial({
      map: this.animator.texture,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.mesh = new THREE.Mesh(ctx.quad, material);
    this.mesh.scale.set(width, height, 1);

    // Anchor defaults to bottom-centre so figures "stand" on the plane.
    const anchor = config.visual.anchor ?? { x: 0.5, y: 0 };
    this.mesh.position.set(
      (0.5 - anchor.x) * width,
      (0.5 - anchor.y) * height,
      0,
    );

    this.group = new THREE.Group();
    this.group.name = this.id;
    this.group.add(this.mesh);
    this.group.userData.entity = this;

    const defaultAnim =
      sheet.def.defaultAnimation ??
      (sheet.def.animations.idle
        ? "idle"
        : Object.keys(sheet.def.animations)[0]);
    if (defaultAnim) this.animator.play(defaultAnim);

    this.syncTransform();
  }

  /** Width/height of the sprite in world units. */
  get size(): Vec2 {
    return { x: this.baseWidth, y: this.baseHeight };
  }

  /** Face the sprite toward a target x; mirrors the quad via negative scale. */
  faceTowards(x: number): void {
    const dir = x < this.position.x ? -1 : 1;
    if (dir !== this.facing) {
      this.facing = dir;
      this.mesh.scale.x = this.baseWidth * dir;
    }
  }

  /** Play an animation by name on this entity's spritesheet. */
  playAnimation(name: string, restart = false): void {
    this.animator.play(name, restart);
  }

  /** Push transform/sorting values into the three.js group. */
  protected syncTransform(): void {
    if (this.ctx.projection === "sideOn") {
      // Flat platformer: no depth. `y` is height above the ground line, so the
      // sprite just rises/falls on screen and overlapping sprites are layered
      // by kind (decorations behind, structures, then figures in front).
      this.group.position.set(this.position.x, this.position.y + this.lift, 0);
      this.mesh.renderOrder = this.sideLayer();
      return;
    }
    // Overhead: map plane (x, y) -> screen (x, y); higher y is further "back".
    // Tiny z bias keeps overlapping transparent sprites in a stable order.
    const z = this.lift * 0.001;
    this.group.position.set(this.position.x, this.position.y + this.lift, z);
    // Lower y draws later (in front).
    this.mesh.renderOrder = 10000 - this.position.y * 10 + this.lift;
  }

  /** Fixed draw layer used in side-on mode (no depth sorting). */
  private sideLayer(): number {
    switch (this.kind) {
      case "decoration":
        return 0;
      case "structure":
        return 1000;
      default:
        // Figures (and anything constructed before `kind` is set) go in front.
        return 2000;
    }
  }

  /** Per-frame update. Subclasses extend; always call `super.update`. */
  update(dt: number): void {
    this.animator.update(dt);
    this.syncTransform();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.animator.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
