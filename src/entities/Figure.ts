import type {
  ActionId,
  DropOutcome,
  FigureConfig,
  FigureRoutine,
  FigureState,
  Vec2,
} from "../core/types";
import { clamp, smoothstep } from "../core/math";
import { Entity } from "./Entity";
import type { WorldContext } from "./WorldContext";

/** Downward acceleration (world units / s²) applied to dropped figures in side-on mode. */
const GRAVITY = 24;

/** Options passed when requesting an action. */
export interface ActionRequest {
  /** Walk/enter target on the plane. */
  target?: Vec2;
  /** How long timed actions (idle, dance, custom) last, in seconds. */
  duration?: number;
  /** Animation to play; defaults to the action id if the sheet has it. */
  animation?: string;
  /** Fired when a walk/enter reaches its target (e.g. to open a door on arrival). */
  onArrive?: () => boolean | void;
  /** Fired once when the action finishes naturally (not when interrupted). */
  onComplete?: () => void;
}

/**
 * A little person. Figures execute one action at a time via a tiny state
 * machine; *deciding* what to do next is the job of the behaviour/interaction
 * systems, keeping policy (config-driven) separate from mechanics (here).
 */
export class Figure extends Entity {
  readonly kind = "figure" as const;
  readonly config: FigureConfig;

  /** Currently executing action id. */
  action: ActionId = "idle";
  private request: ActionRequest = {};
  private timer = 0;
  private phase: "active" | "inside" | "down" = "active";
  /** True while held by the viewer; the scheduler must not override this. */
  held = false;
  /** Downward velocity while falling in side-on (platformer) mode. */
  private fallVel = 0;

  /** Monotonic seconds since creation, used to time multi-click gestures. */
  private clock = 0;
  /** Timestamps (in `clock` seconds) of recent viewer clicks. */
  private clickTimes: number[] = [];
  /** The routine currently being performed, if any. */
  private routine: FigureRoutine | null = null;
  private routinePhase: "play" | "offscreen" | "gone" = "play";
  /** A routine to perform on landing after a drop (chosen by release height). */
  private pendingDrop: FigureRoutine | null = null;

  readonly speed: number;

  constructor(config: FigureConfig, ctx: WorldContext) {
    super(config, "figure", ctx);
    this.config = config;
    this.speed = config.behavior?.speed ?? 1.2;
  }

  /** Whether the figure is free to be assigned a new autonomous action. */
  get isBusy(): boolean {
    return (
      this.held ||
      this.action === "enter" ||
      this.action === "fall" ||
      this.action === "routine" ||
      this.phase !== "active"
    );
  }

  /**
   * Whether the viewer may currently grab or click this figure. False while a
   * routine is playing (e.g. exploding / lingering as debris) so a "dead" body
   * can't be dragged around.
   */
  get canInteract(): boolean {
    return this.action !== "routine";
  }

  /**
   * Whether a timed action (greet, dance, scream, custom…) is still running.
   * Such actions shouldn't be cut short by ambient re-decisions, but may still
   * be interrupted by a higher-priority reaction.
   */
  get isActing(): boolean {
    return this.timer > 0 && this.state === "acting";
  }

  /** The figure's observable high-level state, used to filter interaction rules. */
  get state(): FigureState {
    if (this.held) return "held";
    switch (this.action) {
      case "routine":
        return "routine";
      case "fall":
        // Airborne vs. landed: descending is "falling", lying is "fallen".
        return this.phase === "down" ? "fallen" : "falling";
      case "enter":
        return "entering";
      case "walk":
        return "walking";
      case "pickedUp":
        return "held";
      case "idle":
        return "idle";
      default:
        return "acting";
    }
  }

  /** Name of the routine currently being performed, if any (see FigureRoutine.name). */
  get routineName(): string | undefined {
    return this.action === "routine" ? this.routine?.name : undefined;
  }

  /** Request a new action, interrupting whatever is running. */
  setAction(action: ActionId, req: ActionRequest = {}): void {
    if (this.held && action !== "pickedUp" && action !== "idle") return;
    this.action = action;
    this.request = req;
    this.timer = req.duration ?? 0;
    this.phase = "active";
    this.group.visible = true;

    if (action === "fall") {
      // Start airborne with a dramatic flail; the landed pose takes over later.
      this.playFirstAnimation(["falling", "fall"]);
    } else {
      const anim = req.animation ?? action;
      const hasAnim = anim in this.animator.sheet.def.animations;
      this.playAnimation(hasAnim ? anim : "idle", true);
    }

    if (req.target) this.faceTowards(req.target.x);
  }

  /** Play the first of `names` that the sheet defines, else fall back to idle. */
  private playFirstAnimation(names: string[]): void {
    const anims = this.animator.sheet.def.animations;
    for (const name of names) {
      if (name in anims) {
        this.playAnimation(name, true);
        return;
      }
    }
    this.playAnimation("idle", true);
  }

  /** Called by the pointer controls when the viewer grabs this figure. */
  pickUp(): void {
    if (this.action === "routine") return; // don't interrupt a performance
    this.held = true;
    this.setAction("pickedUp");
  }

  /** Called when the viewer releases the figure; it falls, then recovers. */
  drop(): void {
    if (!this.held) return;
    this.held = false;
    this.lift = Math.max(this.lift, 0);
    this.fallVel = 0;
    // In side-on worlds the *distance the figure will fall* (release height
    // minus whatever surface it lands on) can select a special outcome — e.g.
    // fall over from a short drop, explode from a high one.
    if (this.ctx.projection === "sideOn") {
      const releaseHeight = this.position.y + this.lift;
      const floor = this.ctx.groundLevelAt(this.position.x, releaseHeight);
      this.pendingDrop = this.pickDropRoutine(releaseHeight - floor);
    } else {
      this.pendingDrop = null;
    }
    this.setAction("fall");
  }

  /**
   * Register a viewer click for gesture detection (e.g. a multi-click easter
   * egg). Triggers the matching routine when enough clicks land in time.
   */
  registerClick(): void {
    if (this.action === "routine") return;
    const gestures = this.config.gestures;
    if (!gestures || gestures.length === 0) return;

    this.clickTimes.push(this.clock);

    for (const gesture of gestures) {
      const need = gesture.clicks ?? 1;
      const within = gesture.within ?? 1.5;
      let count = 0;
      for (let i = this.clickTimes.length - 1; i >= 0; i--) {
        if (this.clock - this.clickTimes[i] <= within) count++;
      }
      if (count >= need) {
        this.clickTimes.length = 0;
        this.perform(gesture.routine);
        return;
      }
    }

    // Forget clicks older than the widest configured window.
    let maxWindow = 1.5;
    for (const g of gestures) maxWindow = Math.max(maxWindow, g.within ?? 1.5);
    this.clickTimes = this.clickTimes.filter(
      (t) => this.clock - t <= maxWindow,
    );
  }

  /** Start a one-shot routine (animation → linger → vanish → respawn). */
  perform(routine: FigureRoutine): void {
    this.held = false;
    this.pendingDrop = null;
    this.action = "routine";
    this.request = {};
    this.routine = routine;
    this.routinePhase = "play";
    this.phase = "active";
    this.lift = 0;
    this.fallVel = 0;
    this.group.visible = true;
    const hasAnim = routine.animation in this.animator.sheet.def.animations;
    this.playAnimation(hasAnim ? routine.animation : "idle", true);
    this.timer = routine.hold ?? 0;
  }

  private pickDropRoutine(distance: number): FigureRoutine | null {
    const outcomes = this.config.dropOutcomes;
    if (!outcomes || outcomes.length === 0) return null;
    let best: DropOutcome | null = null;
    for (const outcome of outcomes) {
      if (
        distance >= outcome.minDistance &&
        (!best || outcome.minDistance > best.minDistance)
      ) {
        best = outcome;
      }
    }
    return best ? best.routine : null;
  }

  /** Move the figure directly (used while being dragged). */
  moveTo(x: number, y: number, lift = this.lift): void {
    // In side-on mode `y` is height above the ground line, so it can't go below 0.
    const minY = this.ctx.projection === "sideOn" ? 0 : this.ctx.bounds.min.y;
    this.position.x = clamp(x, this.ctx.bounds.min.x, this.ctx.bounds.max.x);
    this.position.y = clamp(y, minY, this.ctx.bounds.max.y);
    this.lift = Math.max(0, lift);
  }

  override update(dt: number): void {
    this.clock += dt;
    switch (this.action) {
      case "walk":
        this.updateWalk(dt);
        break;
      case "enter":
        // While walking to the door, move; once inside, count down then leave.
        if (this.phase === "inside") this.updateTimed(dt);
        else this.updateWalk(dt);
        break;
      case "fall":
        this.updateFall(dt);
        break;
      case "routine":
        this.updateRoutine(dt);
        break;
      case "pickedUp":
        // Position is driven externally by the drag controls; just animate.
        break;
      default:
        this.updateTimed(dt);
        break;
    }
    super.update(dt);
  }

  private updateTimed(dt: number): void {
    if (this.timer <= 0) return; // open-ended idle; scheduler decides next.
    this.timer -= dt;
    if (this.timer <= 0) this.complete();
  }

  private updateWalk(dt: number): void {
    const target = this.request.target;
    if (!target) {
      this.complete();
      return;
    }
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * dt;

    if (dist <= step || dist < 1e-3) {
      this.position.x = target.x;
      this.position.y = target.y;
      if (this.action === "enter") {
        this.beginEnter();
      } else {
        this.complete();
      }
      return;
    }

    this.faceTowards(target.x);
    this.position.x += (dx / dist) * step;
    this.position.y += (dy / dist) * step;

    // Side-on: if we walk off the edge of a surface, drop to the ground.
    if (this.ctx.projection === "sideOn") {
      const support = this.ctx.groundLevelAt(this.position.x, this.position.y);
      if (this.position.y > support + 1e-3) {
        this.pendingDrop = null;
        this.setAction("fall");
      }
    }
  }

  private beginEnter(): void {
    // Reached the doorway: ask to be admitted (this also opens the door). If
    // the structure is full, turn around and resume instead of going inside.
    const admitted = this.request.onArrive?.();
    if (admitted === false) {
      this.complete();
      return;
    }
    this.phase = "inside";
    this.timer = this.request.duration ?? 4;
    this.playAnimation("idle", true);
    this.group.visible = false;
  }

  private updateFall(dt: number): void {
    if (this.ctx.projection === "sideOn") {
      // Platformer gravity: settle any lift, then fall to the supporting
      // surface (a structure ledge under us, or the ground at y = 0).
      if (this.lift > 0) this.lift = Math.max(0, this.lift - dt * 8);
      const floor = this.ctx.groundLevelAt(this.position.x, this.position.y);
      if (this.position.y > floor) {
        this.fallVel += GRAVITY * dt;
        this.position.y = Math.max(floor, this.position.y - this.fallVel * dt);
        if (this.position.y <= floor) this.fallVel = 0;
        return;
      }
    } else if (this.lift > 0) {
      // Overhead: just settle any residual lift.
      this.lift = Math.max(0, this.lift - dt * 6);
      return;
    }

    // Landed. A height-selected drop outcome (e.g. explode) takes over here.
    if (this.pendingDrop) {
      const routine = this.pendingDrop;
      this.pendingDrop = null;
      this.perform(routine);
      return;
    }

    if (this.phase !== "down") {
      // Just landed: switch from the airborne flail to the fallen pose.
      this.phase = "down";
      this.timer = 0.9;
      this.playFirstAnimation(["fallen", "fall"]);
      return;
    }
    this.timer -= dt;
    if (this.timer <= 0) this.complete();
  }

  private updateRoutine(dt: number): void {
    const routine = this.routine;
    if (!routine) return; // 'gone' (vanished with no respawn): stay hidden.

    if (this.routinePhase === "play") {
      // Linger while the body is on screen.
      if (routine.hold && routine.hold > 0) {
        this.timer -= dt;
        if (this.timer > 0) return;
      } else if (!this.animator.isFinished) {
        return; // wait for a non-looping animation to finish
      }

      const willRespawn = !!routine.respawn;
      const vanish = routine.vanish ?? willRespawn;
      if (!vanish) {
        this.routine = null;
        this.complete();
        return;
      }
      this.group.visible = false;
      if (!willRespawn) {
        this.routine = null;
        this.routinePhase = "gone";
        return;
      }
      this.routinePhase = "offscreen";
      this.timer = routine.respawn?.delay ?? 0;
      return;
    }

    if (this.routinePhase === "offscreen") {
      this.timer -= dt;
      if (this.timer <= 0) this.respawnFromEdge(routine);
    }
  }

  private respawnFromEdge(routine: FigureRoutine): void {
    const { min, max } = this.ctx.bounds;
    const margin = this.size.x;
    const from = routine.respawn?.from ?? "random";
    const side =
      from === "random" ? (this.ctx.rng.chance(0.5) ? "left" : "right") : from;

    const spawnY = this.ctx.projection === "sideOn" ? 0 : this.position.y;
    this.position.x = side === "left" ? min.x - margin : max.x + margin;
    this.position.y = spawnY;
    this.lift = 0;
    this.group.visible = true;

    this.routine = null;
    this.routinePhase = "gone";
    // Hand back to normal behaviour by walking in to a random interior spot.
    this.setAction("walk", {
      target: {
        x: this.ctx.rng.range(min.x + margin, max.x - margin),
        y: spawnY,
      },
    });
  }

  private complete(): void {
    const cb = this.request.onComplete;
    this.phase = "active";
    this.group.visible = true;
    this.action = "idle";
    this.playAnimation("idle", true);
    this.request = {};
    cb?.();
  }
}

/** Eased vertical hop height (0..1 in, 1..0 out) for picked-up bobbing. */
export function hop(t: number): number {
  return smoothstep(1 - Math.abs(t * 2 - 1));
}
