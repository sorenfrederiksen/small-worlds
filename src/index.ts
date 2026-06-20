/**
 * Small Worlds — a tiny framework for building looping, sprite-based three.js
 * "small worlds": cityscapes where little people walk around and interact.
 *
 * Core (framework-agnostic) entry point. For React, import from
 * `small-worlds/react`.
 */

// Runtime
export { World } from "./core/World";
export type { WorldRunnerOptions } from "./core/World";
export { Simulation } from "./core/Simulation";

// Math / utilities
export { Rng, lerp, clamp, smoothstep } from "./core/math";

// Entities
export { Entity } from "./entities/Entity";
export { Figure } from "./entities/Figure";
export type { ActionRequest } from "./entities/Figure";
export { Structure } from "./entities/Structure";
export { Decoration } from "./entities/Decoration";
export type { WorldContext } from "./entities/WorldContext";

// Systems
export { BehaviorDirector } from "./behavior/BehaviorDirector";
export { PointerControls } from "./interaction/PointerControls";

// Sprites
export { SpriteSheet } from "./sprites/SpriteSheet";
export { SpriteAnimator } from "./sprites/SpriteAnimator";
export type { AnimationEndHandler } from "./sprites/SpriteAnimator";
export { TextureCache } from "./sprites/TextureCache";
// Audio
export { SoundPlayer } from "./audio/SoundPlayer";
export type { SoundPlayerOptions, PlayOptions } from "./audio/SoundPlayer";
export { bindMuteToggle } from "./audio/muteToggle";
export type { MuteToggleOptions } from "./audio/muteToggle";
// Public configuration types
export type {
  Vec2,
  EntityKind,
  ActionId,
  BuiltinAction,
  FigureState,
  Projection,
  SpriteAnimationDef,
  SpriteSheetDef,
  SpriteVisual,
  AnimationSound,
  InteractionRule,
  BehaviorConfig,
  FigureRoutine,
  FigureGesture,
  DropOutcome,
  EntityConfigBase,
  EntityConfig,
  FigureConfig,
  StructureConfig,
  StructurePartDef,
  StructureSurface,
  DecorationConfig,
  CameraConfig,
  WorldConfig,
} from "./core/types";
