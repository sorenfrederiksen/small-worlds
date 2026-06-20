import * as THREE from "three";
import type { Rng } from "../core/math";
import type { Projection, SpriteSheetDef, Vec2 } from "../core/types";
import { SpriteSheet } from "../sprites/SpriteSheet";
import { TextureCache } from "../sprites/TextureCache";
import type { SoundPlayer } from "../audio/SoundPlayer";
import type { Entity } from "./Entity";

/**
 * Shared services handed to every entity. Keeping these on one object avoids
 * threading many constructor arguments through the entity hierarchy.
 */
export interface WorldContext {
  readonly rng: Rng;
  readonly textures: TextureCache;
  /** Shared sound player for animation sounds. */
  readonly sound: SoundPlayer;
  /** How the plane is interpreted (overhead depth vs flat platformer). */
  readonly projection: Projection;
  /** Unit (1x1) quad geometry shared by every sprite mesh for cheap batching. */
  readonly quad: THREE.PlaneGeometry;
  readonly bounds: { min: Vec2; max: Vec2 };
  /** Resolve (or create and cache) a SpriteSheet for a given definition. */
  sheetFor(def: SpriteSheetDef, pixelated: boolean): SpriteSheet;
  /** Look up another entity by id (for reciprocated interactions). */
  getEntity(id: string): Entity | undefined;
  /**
   * Highest landable surface height at world-x `x` that is at or below
   * `ceiling` (0 = the ground). Used for side-on landing and walk-off checks.
   */
  groundLevelAt(x: number, ceiling: number): number;
  /** All entities currently in the world. */
  readonly entities: ReadonlyArray<Entity>;
}
