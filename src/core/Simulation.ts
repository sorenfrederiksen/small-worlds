import * as THREE from "three";
import { Rng } from "./math";
import type { EntityConfig, SpriteSheetDef, WorldConfig } from "./types";
import { SpriteSheet } from "../sprites/SpriteSheet";
import { TextureCache } from "../sprites/TextureCache";
import { Entity } from "../entities/Entity";
import { Figure } from "../entities/Figure";
import { Structure } from "../entities/Structure";
import { Decoration } from "../entities/Decoration";
import type { WorldContext } from "../entities/WorldContext";
import { BehaviorDirector } from "../behavior/BehaviorDirector";
import { SoundPlayer } from "../audio/SoundPlayer";

const DEFAULT_BOUNDS = { min: { x: -10, y: -6 }, max: { x: 10, y: 6 } };

/**
 * The rendering-agnostic heart of a small world. It builds the entity graph
 * under a single `THREE.Group`, owns the seeded RNG and behaviour director, and
 * advances the simulation one `dt` at a time.
 *
 * It deliberately knows nothing about renderers, cameras, or the DOM so it can
 * be driven equally by the vanilla {@link World} runner or by react-three-fiber
 * (which supplies its own renderer/camera and a `useFrame` loop).
 */
export class Simulation {
  readonly root = new THREE.Group();
  readonly rng: Rng;
  readonly bounds: {
    min: { x: number; y: number };
    max: { x: number; y: number };
  };

  private readonly textures = new TextureCache();
  private readonly quad = new THREE.PlaneGeometry(1, 1);
  private readonly sheetCache = new Map<SpriteSheetDef, SpriteSheet>();
  private readonly entityList: Entity[] = [];
  private readonly byId = new Map<string, Entity>();
  private readonly director: BehaviorDirector;
  private readonly ctx: WorldContext;
  /** Shared sound player for animation sounds (lazily creates an AudioContext). */
  readonly sound: SoundPlayer;

  constructor(config: WorldConfig) {
    this.rng = new Rng(config.seed ?? "small-world");
    this.bounds = config.bounds ?? DEFAULT_BOUNDS;
    this.root.name = "small-world";
    this.sound = new SoundPlayer(config.sound);

    this.ctx = {
      rng: this.rng,
      textures: this.textures,
      sound: this.sound,
      projection: config.projection ?? "topDown",
      quad: this.quad,
      bounds: this.bounds,
      sheetFor: (def, pixelated) => this.sheetFor(def, pixelated),
      getEntity: (id) => this.byId.get(id),
      groundLevelAt: (x, ceiling) => this.groundLevelAt(x, ceiling),
      entities: this.entityList,
    };

    this.director = new BehaviorDirector(this.ctx, this.rng);
    for (const entity of config.entities) this.add(entity);
  }

  /** All live entities (read-only view). */
  get entities(): ReadonlyArray<Entity> {
    return this.entityList;
  }

  /** Add an entity from a config descriptor and return the created instance. */
  add(config: EntityConfig): Entity {
    const entity = this.createEntity(config);
    this.entityList.push(entity);
    this.byId.set(entity.id, entity);
    this.root.add(entity.group);
    return entity;
  }

  /** Remove and dispose an entity by id. */
  remove(id: string): void {
    const entity = this.byId.get(id);
    if (!entity) return;
    this.byId.delete(id);
    const idx = this.entityList.indexOf(entity);
    if (idx >= 0) this.entityList.splice(idx, 1);
    // Release a removed figure from any structure it was occupying.
    if (entity instanceof Figure) {
      for (const other of this.entityList) {
        if (other instanceof Structure) other.leave(entity);
      }
    }
    entity.dispose();
  }

  /** Look up a typed entity. */
  getEntity(id: string): Entity | undefined {
    return this.byId.get(id);
  }

  /**
   * Highest landable surface at world-x `x` that is at or below `ceiling`
   * (0 = the ground line). Side-on worlds use this for landing and walk-off.
   */
  private groundLevelAt(x: number, ceiling: number): number {
    let floor = 0;
    for (const entity of this.entityList) {
      if (!(entity instanceof Structure)) continue;
      for (const s of entity.surfaces) {
        if (
          s.height > floor &&
          s.height <= ceiling + 1e-4 &&
          Math.abs(x - s.centerX) <= s.halfWidth
        ) {
          floor = s.height;
        }
      }
    }
    return floor;
  }

  /** Advance the whole world by `dt` seconds (clamped to avoid huge jumps). */
  update(dt: number): void {
    const step = Math.min(dt, 0.1);
    this.director.update(step);
    for (const entity of this.entityList) entity.update(step);
  }

  private createEntity(config: EntityConfig): Entity {
    switch (config.kind) {
      case "figure":
        return new Figure(config, this.ctx);
      case "structure":
        return new Structure(config, this.ctx);
      case "decoration":
        return new Decoration(config, this.ctx);
      default: {
        const _exhaustive: never = config;
        throw new Error(`Unknown entity kind: ${JSON.stringify(_exhaustive)}`);
      }
    }
  }

  private sheetFor(def: SpriteSheetDef, pixelated: boolean): SpriteSheet {
    let sheet = this.sheetCache.get(def);
    if (!sheet) {
      sheet = new SpriteSheet(def, this.textures, pixelated);
      this.sheetCache.set(def, sheet);
    }
    return sheet;
  }

  dispose(): void {
    for (const entity of this.entityList) entity.dispose();
    this.entityList.length = 0;
    this.byId.clear();
    this.sheetCache.clear();
    this.quad.dispose();
    this.textures.dispose();
    this.sound.dispose();
    this.root.removeFromParent();
  }
}
