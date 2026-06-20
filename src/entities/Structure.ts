import * as THREE from "three";
import type {
  ActionId,
  StructureConfig,
  StructurePartDef,
} from "../core/types";
import { SpriteAnimator } from "../sprites/SpriteAnimator";
import { Entity } from "./Entity";
import type { Figure } from "./Figure";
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
    sound: import("../audio/SoundPlayer").SoundPlayer | null,
  ) {
    this.animator = new SpriteAnimator(sheet, sound);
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

  /** Hold a state animation without restarting it if already playing. */
  setState(animation: string): void {
    this.animator.play(animation);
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
  /** Maximum number of figures that may be inside at once (Infinity = unlimited). */
  readonly capacity: number;
  /** Resolved landable surfaces in world space (side-on worlds). */
  readonly surfaces: { centerX: number; halfWidth: number; height: number }[];
  private readonly parts = new Map<string, StructurePart>();
  private readonly occupantList: Figure[] = [];

  constructor(config: StructureConfig, ctx: WorldContext) {
    super(config, "structure", ctx);
    this.config = config;
    this.enterable = config.enterable ?? false;
    this.capacity = config.capacity ?? Infinity;

    const halfWidth = this.size.x / 2;
    this.surfaces = (config.surfaces ?? []).map((s) => ({
      centerX: this.position.x + (s.offsetX ?? 0),
      halfWidth: s.halfWidth ?? halfWidth,
      height: s.height,
    }));

    const sheet = this.animator.sheet;
    const size = this.size;
    for (const [name, def] of Object.entries(config.parts ?? {})) {
      const part = new StructurePart(
        def,
        sheet,
        ctx.quad,
        size.x,
        size.y,
        ctx.sound,
      );
      // Align the part to the building's anchored quad, plus any author offset.
      part.mesh.position.set(
        this.mesh.position.x + (def.offset?.x ?? 0),
        this.mesh.position.y + (def.offset?.y ?? 0),
        0.01,
      );
      this.group.add(part.mesh);
      this.parts.set(name, part);
    }

    // Apply the initial (vacant) occupancy state to any responsive parts.
    this.refreshOccupancyParts();
  }

  /** The figures currently inside this structure. */
  get occupants(): readonly Figure[] {
    return this.occupantList;
  }

  /** Whether another figure may currently enter. */
  get hasRoom(): boolean {
    return this.enterable && this.occupantList.length < this.capacity;
  }

  /**
   * Try to admit a figure. Returns `true` if there was room (and the figure was
   * added), driving any occupancy-responsive parts.
   */
  enter(figure: Figure): boolean {
    if (this.occupantList.length >= this.capacity) return false;
    this.occupantList.push(figure);
    this.refreshOccupancyParts();
    return true;
  }

  /** Release a figure that has left. */
  leave(figure: Figure): void {
    const i = this.occupantList.indexOf(figure);
    if (i >= 0) this.occupantList.splice(i, 1);
    this.refreshOccupancyParts();
  }

  /** Drive each part toward its state animation, based on the current occupants. */
  private refreshOccupancyParts(): void {
    const count = this.occupantList.length;
    const full = count >= this.capacity;
    const occupied = count > 0;
    for (const [name, part] of this.parts) {
      const def = this.config.parts?.[name];
      if (!def) continue;
      const anim = def.state
        ? def.state(this.occupantList)
        : (full && def.whenFull) ||
          (occupied && def.whenOccupied) ||
          def.whenVacant;
      if (anim) part.setState(anim);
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
