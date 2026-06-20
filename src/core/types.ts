/**
 * Public configuration types for Small Worlds.
 *
 * A "small world" is described declaratively as plain data (JSON-serialisable
 * wherever possible) so that a consumer can hand the framework a single config
 * object — or an array of entity descriptors — and get a living scene back.
 */

import type { Figure } from "../entities/Figure";

/** A point on the 2D ground plane. `x` runs right, `y` runs "up" the plane (also used for depth sorting). */
export interface Vec2 {
  x: number;
  y: number;
}

/** Names of the built-in figure actions. Consumers may also register custom action ids. */
export type BuiltinAction =
  | "idle"
  | "walk"
  | "greet"
  | "dance"
  | "enter"
  | "fall"
  | "pickedUp";

export type ActionId = BuiltinAction | (string & {});

/**
 * A figure's observable high-level state, used to filter interaction rules
 * (e.g. greet a citizen who is up and about, but scream at one who has just
 * exploded). A figure is in exactly one state at a time.
 */
export type FigureState =
  | "idle" // standing / ambient, free to be assigned a new action
  | "walking" // moving toward a target
  | "acting" // performing a timed action (greet, dance, custom…)
  | "entering" // walking into or waiting inside a structure
  | "falling" // airborne after a drop / walking off a ledge
  | "fallen" // landed and knocked over
  | "held" // picked up by the viewer
  | "routine"; // performing a one-shot routine (e.g. exploded / lingering body)

/** The three kinds of things that can live in a world. */
export type EntityKind = "figure" | "structure" | "decoration";

/**
 * Describes a single named animation within a spritesheet: an ordered list of
 * frame indices to cycle through, the playback rate, and whether it loops.
 */
export interface SpriteAnimationDef {
  /** Frame indices into the sheet grid, row-major. */
  frames: number[];
  /** Frames per second. Defaults to the sheet's `fps`. */
  fps?: number;
  /** Loop forever (default) or play once and hold the last frame. */
  loop?: boolean;
  /**
   * Optional sound to play with this animation. A bare string is shorthand for
   * `{ url }` played when the animation starts (and on each loop). Requires the
   * world's sound system, which is created lazily on first use.
   */
  sound?: string | AnimationSound;
}

/** A sound attached to a sprite animation. */
export interface AnimationSound {
  /** URL or data URI of the audio file. */
  url: string;
  /** Volume for this sound, 0..1. Default 1. */
  volume?: number;
  /**
   * Which positions within the animation's `frames` list trigger the sound.
   * Default `[0]` (on start, and on each loop). Use e.g. `[0, 2]` for footsteps.
   */
  on?: number[];
  /** Random pitch variation, e.g. `0.1` = ±10%, for variety. Default 0. */
  detune?: number;
}

/**
 * Describes a spritesheet texture laid out as a uniform grid of frames.
 */
export interface SpriteSheetDef {
  /** URL or data URI of the texture image. */
  url: string;
  /** Number of frame columns in the grid. */
  columns: number;
  /** Number of frame rows in the grid. */
  rows: number;
  /** Default playback rate for animations that don't specify one. */
  fps?: number;
  /** Named animations keyed by action/state id. */
  animations: Record<string, SpriteAnimationDef>;
  /** Optional default animation to play. Defaults to `'idle'` if present. */
  defaultAnimation?: string;
}

/** How an entity should be drawn and sized in world units. */
export interface SpriteVisual {
  sheet: SpriteSheetDef;
  /** World-unit width of the sprite quad. Height is derived from frame aspect unless `height` is given. */
  width: number;
  height?: number;
  /** Pixel-art friendly: disable texture filtering. Defaults to true. */
  pixelated?: boolean;
  /** Anchor point of the sprite (0,0 = bottom-left, 0.5,0 = bottom-centre). Defaults to bottom-centre. */
  anchor?: Vec2;
}

/**
 * Rules describing how an entity reacts to *other* entities nearby.
 * Reactions are evaluated semi-randomly by the interaction system.
 */
export interface InteractionRule {
  /** Restrict this rule to entities whose `type` matches one of these. Empty/omitted = any. */
  withType?: string[];
  /** Restrict this rule to a kind of entity. */
  withKind?: EntityKind;
  /** Maximum world-unit distance for this rule to fire. */
  radius: number;
  /** Action to perform on this entity when the rule fires. */
  action: ActionId;
  /** Relative likelihood of this rule being chosen versus others (default 1). */
  weight?: number;
  /** Minimum seconds between firings of this rule for a given entity (default from behaviour). */
  cooldown?: number;
  /**
   * Only fire when the target is a figure currently in one of these states.
   * Non-figure targets never match a rule that sets this.
   */
  whenTargetState?: FigureState[];
  /**
   * Never fire when the target is a figure currently in one of these states
   * (e.g. don't greet a figure that has exploded).
   */
  unlessTargetState?: FigureState[];
  /**
   * Only fire when the target figure is performing a routine with one of these
   * names (see {@link FigureRoutine.name}). Implies the `routine` state.
   */
  whenTargetRoutine?: string[];
  /** Never fire when the target figure is performing a routine with one of these names. */
  unlessTargetRoutine?: string[];
  /**
   * Optional id of an action the *other* entity should perform in response,
   * e.g. a figure greeting a structure's door so the door opens.
   */
  reciprocate?: ActionId;
}

/** Controls how a figure autonomously chooses what to do over time. */
export interface BehaviorConfig {
  /** Weighted set of idle/ambient actions to cycle through when nothing else is happening. */
  ambient?: {
    action: ActionId;
    weight?: number;
    minSeconds?: number;
    maxSeconds?: number;
  }[];
  /** Proximity-driven reactions to other entities. */
  reactions?: InteractionRule[];
  /** Default cooldown (seconds) applied to reactions that don't specify one. */
  reactionCooldown?: number;
  /** Movement speed in world units per second when walking. */
  speed?: number;
  /** Roaming bounds; defaults to the world bounds. */
  roam?: { min: Vec2; max: Vec2 };
}

/** Base fields shared by every entity descriptor. */
export interface EntityConfigBase {
  /** Stable id. Auto-generated when omitted. */
  id?: string;
  /** Free-form type tag used by interaction rules (e.g. "citizen", "cafe", "cloud"). */
  type?: string;
  /** Starting position on the ground plane. */
  position: Vec2;
  /** Visual representation. */
  visual: SpriteVisual;
  /** Uniform scale multiplier (default 1). */
  scale?: number;
  /** Whether the entity can be dragged/picked up by the viewer. */
  interactive?: boolean;
}

/**
 * A scripted one-shot performance a figure can play: show an animation, linger
 * for a moment (the "body" remaining on screen), optionally vanish, then
 * optionally respawn by walking back in from a side of the screen.
 *
 * Used both for viewer gestures (e.g. a multi-click easter egg) and for
 * height-based drop outcomes.
 */
export interface FigureRoutine {
  /**
   * Optional identifier so other figures can react to *this* routine
   * specifically (via `whenTargetRoutine` / `unlessTargetRoutine`), rather than
   * to the generic `routine` state. E.g. name an "explode" routine so only
   * exploded figures are screamed at.
   */
  name?: string;
  /** Animation to play (must exist on the figure's sheet). */
  animation: string;
  /**
   * Seconds the figure stays visible after the animation starts (how long the
   * "body" lingers). If omitted, it stays until a non-looping animation ends.
   */
  hold?: number;
  /** Whether the figure vanishes after `hold`. Defaults to `true` when `respawn` is set, else `false`. */
  vanish?: boolean;
  /** If present, the figure walks back in after vanishing. */
  respawn?: {
    /** Seconds spent off-screen before walking back in. Default 0. */
    delay?: number;
    /** Which edge to enter from. Default `'random'`. */
    from?: "left" | "right" | "random";
  };
}

/** A viewer gesture (e.g. clicking a figure N times) that triggers a routine. */
export interface FigureGesture {
  /** Number of clicks needed to trigger. Default 1. */
  clicks?: number;
  /** Maximum seconds between consecutive clicks for them to count together. Default 1.5. */
  within?: number;
  /** The routine performed when the gesture is recognised. */
  routine: FigureRoutine;
}

/** A distance-dependent outcome when a held figure is dropped (side-on worlds only). */
export interface DropOutcome {
  /** Minimum distance fallen (world units) for this outcome to apply. */
  minDistance: number;
  /** The routine to perform on landing. */
  routine: FigureRoutine;
}

/** A little person who walks around and interacts. */
export interface FigureConfig extends EntityConfigBase {
  kind: "figure";
  behavior?: BehaviorConfig;
  /** Viewer gestures (e.g. click N times) that trigger one-shot routines. */
  gestures?: FigureGesture[];
  /**
   * Distance-dependent landing outcomes when the viewer drops the figure in a
   * side-on world. The outcome with the greatest `minDistance` not exceeding
   * the distance the figure actually falls (release height minus the surface it
   * lands on) wins; if none match, the figure simply falls over.
   */
  dropOutcomes?: DropOutcome[];
}

/** A static feature with optional animated, interactable sub-parts (doors, windows). */
export interface StructureConfig extends EntityConfigBase {
  kind: "structure";
  /** Named interactable parts, e.g. a door that opens when a figure enters. */
  parts?: Record<string, StructurePartDef>;
  /** Reactions this structure exposes to figures (e.g. opening a door). */
  reactions?: InteractionRule[];
  /** Whether figures may path *into* this structure (enter action). */
  enterable?: boolean;
  /**
   * Maximum number of figures that may occupy this structure at once. Figures
   * can't enter while it is full. Defaults to unlimited.
   */
  capacity?: number;
  /**
   * How long (seconds) a figure that enters stays inside before leaving. A
   * value is picked semi-randomly from this range each visit. Defaults to
   * `{ min: 3, max: 7 }`.
   */
  dwell?: { min: number; max: number };
  /**
   * Landable surfaces (ledges, rooftops, table tops) a figure can be dropped
   * onto in a side-on world. A falling figure lands on the highest surface
   * beneath it whose horizontal span covers its position; otherwise it falls to
   * the ground. Ignored in top-down worlds.
   */
  surfaces?: StructureSurface[];
}

/** A horizontal ledge of a structure that a figure can land on (side-on worlds). */
export interface StructureSurface {
  /** Height of the surface above the ground line, in world units. */
  height: number;
  /** Half the surface's horizontal span, in world units. Defaults to half the sprite width. */
  halfWidth?: number;
  /** Horizontal offset of the surface centre from the structure's x. Default 0. */
  offsetX?: number;
}

/** An animated sub-region of a structure that responds to actions. */
export interface StructurePartDef {
  /** Animation name to play when triggered (must exist on the structure's sheet). */
  animation: string;
  /** Offset of the part relative to the structure anchor, in world units. */
  offset?: Vec2;
  /**
   * Animation to hold while the structure has at least one occupant (e.g. a
   * window lighting up when a figure has entered). Re-applied as occupancy
   * changes; only triggered when defined.
   */
  whenOccupied?: string;
  /** Animation to hold while the structure is empty. Used as the part's resting state. */
  whenVacant?: string;
  /** Animation to hold while the structure is at full capacity (e.g. a "full" sign). */
  whenFull?: string;
  /**
   * Dynamically choose the part's state animation from the figures currently
   * inside the structure. When provided, this takes precedence over
   * `whenOccupied` / `whenVacant` / `whenFull`. Return `undefined` (or `null`)
   * to leave the part's current animation unchanged.
   *
   * @example
   * state: (occupants) => (occupants.length > 0 ? "windowsLit" : "windowsDark")
   */
  state?: (occupants: readonly Figure[]) => string | undefined | null;
}

/** A non-interactive ambient element (clouds, bushes, birds). */
export interface DecorationConfig extends EntityConfigBase {
  kind: "decoration";
  /** Optional drift motion across the scene, e.g. clouds moving along +x. */
  drift?: { velocity: Vec2; wrap?: boolean };
  /** Animation to loop (defaults to the sheet default). */
  animation?: string;
}

export type EntityConfig = FigureConfig | StructureConfig | DecorationConfig;

/** Camera framing of the 2D plane. */
export interface CameraConfig {
  /** Vertical size of the orthographic view in world units. */
  viewHeight?: number;
  /** Centre of the view on the ground plane. */
  center?: Vec2;
}

/**
 * How the 2D plane is interpreted.
 *
 * - `'topDown'` (default): an overhead, Zelda-style plane. `y` is **depth** —
 *   entities lower on the screen (smaller `y`) are drawn in front, and figures
 *   roam across both axes.
 * - `'sideOn'`: a flat, Mario-style platform with **no depth**. `y` is **height
 *   above the ground line** (0 = standing on the ground); figures only roam
 *   horizontally, picked-up figures fall back down under gravity, and layering
 *   is fixed (decorations behind, then structures, then figures).
 */
export type Projection = "topDown" | "sideOn";

/** Top-level description of a whole small world. */
export interface WorldConfig {
  /** Seed for deterministic-but-spontaneous behaviour. */
  seed?: number | string;
  /** How the plane is interpreted: overhead depth vs flat platformer. Default `'topDown'`. */
  projection?: Projection;
  /** Inclusive world bounds on the ground plane. */
  bounds?: { min: Vec2; max: Vec2 };
  /** Background colour (CSS hex). Transparent when omitted. */
  background?: string;
  /** Camera framing. */
  camera?: CameraConfig;
  /** Pixel ratio cap for performance (default: min(devicePixelRatio, 2)). */
  maxPixelRatio?: number;
  /** Pause the simulation when the canvas scrolls off-screen (default true). */
  pauseOffscreen?: boolean;
  /** Sound system settings (master volume / mute) for animation sounds. */
  sound?: {
    muted?: boolean;
    volume?: number;
    /**
     * Id of a DOM element (e.g. a button) to wire up as a mute/unmute toggle.
     * The element gets `aria-pressed` and `data-muted` attributes reflecting
     * the current state. Handled by the `World` runner and the React adapter.
     */
    muteToggle?: string;
  };
  /** The entities that populate the world. */
  entities: EntityConfig[];
}
