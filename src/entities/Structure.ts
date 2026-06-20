import * as THREE from "three";
import type {
  ActionId,
  StructureConfig,
  StructurePartDef,
} from "../core/types";
import { SpriteAnimator } from "../sprites/SpriteAnimator";
import { Entity } from "./Entity";
import type { WorldContext } from "./WorldContext";

/** A single animated, triggerable sub-part of a structure (door, window...). */
class StructurePart {
  readonly mesh: THREE.Mesh;
  readonly animator: SpriteAnimator;

  constructor(
    def: StructurePartDef,
    sheet: import("../sprites/SpriteSheet").SpriteSheet,
    quad: THREE.PlaneGeometry,
    width: number,
    height: number,
  ) {
    this.animator = new SpriteAnimator(sheet);
    const material = new THREE.MeshBasicMaterial({
      map: this.animator.texture,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    // The part sprite overlays the whole structure quad (the door pixels live
    // inside the frame, transparent elsewhere), so it must match the building's
    // world-unit size exactly. It is parented to the entity group — NOT to the
    // already-scaled main mesh — to avoid compounding the scale.
    this.mesh = new THREE.Mesh(quad, material);
    this.mesh.scale.set(width, height, 1);
    // Hold the first frame until triggered.
    this.animator.play(def.animation);
  }

  trigger(animation: string): void {
    this.animator.play(animation, true);
  }

  update(dt: number): void {
    this.animator.update(dt);
  }

  dispose(): void {
    this.animator.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/**
 * A static feature of the environment — a building, café table, phone booth —
 * with optional animated parts that figures can trigger by interacting.
 */
export class Structure extends Entity {
  readonly kind = "structure" as const;
  readonly config: StructureConfig;
  readonly enterable: boolean;
  /** Resolved landable surfaces in world space (side-on worlds). */
  readonly surfaces: { centerX: number; halfWidth: number; height: number }[];
  private readonly parts = new Map<string, StructurePart>();

  constructor(config: StructureConfig, ctx: WorldContext) {
    super(config, "structure", ctx);
    this.config = config;
    this.enterable = config.enterable ?? false;

    const halfWidth = this.size.x / 2;
    this.surfaces = (config.surfaces ?? []).map((s) => ({
      centerX: this.position.x + (s.offsetX ?? 0),
      halfWidth: s.halfWidth ?? halfWidth,
      height: s.height,
    }));

    const sheet = this.animator.sheet;
    const size = this.size;
    for (const [name, def] of Object.entries(config.parts ?? {})) {
      const part = new StructurePart(def, sheet, ctx.quad, size.x, size.y);
      // Align the part to the building's anchored quad, plus any author offset.
      part.mesh.position.set(
        this.mesh.position.x + (def.offset?.x ?? 0),
        this.mesh.position.y + (def.offset?.y ?? 0),
        0.01,
      );
      this.group.add(part.mesh);
      this.parts.set(name, part);
    }
  }

  /** Trigger a named part's animation (e.g. open a door). */
  triggerPart(name: string, animation?: string): void {
    const part = this.parts.get(name);
    if (!part) return;
    const def = this.config.parts?.[name];
    part.trigger(animation ?? def?.animation ?? name);
  }

  /** Respond to an incoming interaction action by animating a matching part. */
  reactTo(action: ActionId): void {
    if (this.parts.has(action)) this.triggerPart(action);
  }

  override update(dt: number): void {
    for (const part of this.parts.values()) part.update(dt);
    super.update(dt);
    // Keep parts layered just in front of the building (renderOrder is set on
    // the main mesh in Entity.syncTransform during super.update).
    for (const part of this.parts.values()) {
      part.mesh.renderOrder = this.mesh.renderOrder + 1;
    }
  }

  override dispose(): void {
    for (const part of this.parts.values()) part.dispose();
    this.parts.clear();
    super.dispose();
  }
}
