import type { Rng } from "../core/math";
import type { InteractionRule, Vec2 } from "../core/types";
import { Figure } from "../entities/Figure";
import { Structure } from "../entities/Structure";
import type { Entity } from "../entities/Entity";
import type { WorldContext } from "../entities/WorldContext";

interface FigureMemory {
  /** Seconds until this figure re-evaluates ambient behaviour. */
  nextDecision: number;
  /** Per-rule cooldown timers, keyed by a stable rule signature. */
  cooldowns: Map<string, number>;
}

/**
 * Drives the autonomous life of the world. Every frame it:
 *  1. lets idle figures pick a weighted-random ambient action (idle/walk/dance…),
 *  2. and lets proximity reactions fire when configured rules match nearby
 *     entities — so a crowd of figures interacts spontaneously.
 *
 * All randomness flows through the world's seeded {@link Rng}, so a scene looks
 * spontaneous yet can be made fully reproducible.
 */
export class BehaviorDirector {
  private readonly memory = new WeakMap<Figure, FigureMemory>();

  constructor(
    private readonly ctx: WorldContext,
    private readonly rng: Rng,
  ) {}

  update(dt: number): void {
    for (const entity of this.ctx.entities) {
      if (entity instanceof Figure) this.updateFigure(entity, dt);
    }
  }

  private memoryFor(figure: Figure): FigureMemory {
    let mem = this.memory.get(figure);
    if (!mem) {
      mem = { nextDecision: this.rng.range(0.2, 2), cooldowns: new Map() };
      this.memory.set(figure, mem);
    }
    return mem;
  }

  private updateFigure(figure: Figure, dt: number): void {
    const mem = this.memoryFor(figure);
    for (const [key, value] of mem.cooldowns) {
      const next = value - dt;
      if (next <= 0) mem.cooldowns.delete(key);
      else mem.cooldowns.set(key, next);
    }

    if (figure.isBusy) return;

    // Reactions take priority, and may interrupt an in-progress timed action.
    if (this.tryReactions(figure, mem)) return;

    // Don't let ambient re-decisions cut a running timed action (dance, etc.) short.
    if (figure.isActing) return;

    mem.nextDecision -= dt;
    if (mem.nextDecision <= 0) this.chooseAmbient(figure, mem);
  }

  // --- Ambient behaviour -------------------------------------------------

  private chooseAmbient(figure: Figure, mem: FigureMemory): void {
    const ambient = figure.config.behavior?.ambient;
    if (!ambient || ambient.length === 0) {
      this.roam(figure, mem);
      return;
    }

    const choice = this.rng.weighted(
      ambient,
      ambient.map((a) => a.weight ?? 1),
    );
    const duration = this.rng.range(
      choice.minSeconds ?? 1.5,
      choice.maxSeconds ?? 4,
    );

    if (choice.action === "walk") {
      this.roam(figure, mem, duration);
      return;
    }

    figure.setAction(choice.action, {
      duration,
      onComplete: () => {
        mem.nextDecision = this.rng.range(0.1, 0.6);
      },
    });
    mem.nextDecision = duration + this.rng.range(0.1, 0.5);
  }

  private roam(figure: Figure, mem: FigureMemory, _duration?: number): void {
    const roam = figure.config.behavior?.roam ?? this.ctx.bounds;
    const target: Vec2 = {
      x: this.rng.range(roam.min.x, roam.max.x),
      // In side-on mode there is no depth, so figures stay on the ground line.
      y:
        this.ctx.projection === "sideOn"
          ? figure.position.y
          : this.rng.range(roam.min.y, roam.max.y),
    };
    figure.setAction("walk", {
      target,
      onComplete: () => {
        mem.nextDecision = this.rng.range(0.4, 2.5);
      },
    });
    mem.nextDecision = this.rng.range(2, 6);
  }

  // --- Proximity reactions ----------------------------------------------

  private tryReactions(figure: Figure, mem: FigureMemory): boolean {
    const rules = figure.config.behavior?.reactions;
    if (!rules || rules.length === 0) return false;

    const defaultCooldown = figure.config.behavior?.reactionCooldown ?? 6;
    const candidates: {
      rule: InteractionRule;
      other: Entity;
      weight: number;
      key: string;
    }[] = [];

    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      const other = this.nearestMatch(figure, rule);
      if (!other) continue;
      const key = `${i}:${rule.action}`;
      if (mem.cooldowns.has(key)) continue;
      candidates.push({ rule, other, weight: rule.weight ?? 1, key });
    }

    if (candidates.length === 0) return false;

    const chosen = this.rng.weighted(
      candidates,
      candidates.map((c) => c.weight),
    );
    this.fireReaction(
      figure,
      mem,
      chosen.rule,
      chosen.other,
      chosen.key,
      defaultCooldown,
    );
    return true;
  }

  private fireReaction(
    figure: Figure,
    mem: FigureMemory,
    rule: InteractionRule,
    other: Entity,
    key: string,
    defaultCooldown: number,
  ): void {
    mem.cooldowns.set(key, rule.cooldown ?? defaultCooldown);
    figure.faceTowards(other.position.x);

    if (
      rule.action === "enter" &&
      other instanceof Structure &&
      other.enterable
    ) {
      const structure = other;
      // Semi-random dwell time, configurable per structure.
      const dwell = structure.config.dwell ?? { min: 3, max: 7 };
      let admitted = false;
      figure.setAction("enter", {
        target: { x: structure.position.x, y: structure.position.y },
        duration: this.rng.range(dwell.min, dwell.max),
        // On arrival, claim a slot (respecting capacity) and open the door.
        // Returning false (no room) makes the figure turn around.
        onArrive: () => {
          admitted = structure.enter(figure);
          if (admitted) structure.reactTo("enter");
          return admitted;
        },
        onComplete: () => {
          if (admitted) {
            structure.leave(figure);
            // Re-open the door for the exit.
            structure.reactTo("enter");
          }
          mem.cooldowns.set(key, rule.cooldown ?? defaultCooldown);
          mem.nextDecision = this.rng.range(0.2, 1);
        },
      });
      return;
    }

    figure.setAction(rule.action, {
      duration: this.rng.range(1.5, 3.5),
      onComplete: () => {
        mem.nextDecision = this.rng.range(0.2, 1);
      },
    });

    // Let the other party respond (e.g. a door opening, or a mutual greeting).
    if (rule.reciprocate) {
      if (other instanceof Structure) other.reactTo(rule.reciprocate);
      else if (other instanceof Figure && !other.isBusy) {
        other.faceTowards(figure.position.x);
        other.setAction(rule.reciprocate, {
          duration: this.rng.range(1.2, 2.5),
        });
      }
    } else if (other instanceof Structure) {
      other.reactTo(rule.action);
    }
  }

  private nearestMatch(
    figure: Figure,
    rule: InteractionRule,
  ): Entity | undefined {
    let best: Entity | undefined;
    let bestDist = rule.radius * rule.radius;

    for (const other of this.ctx.entities) {
      if (other === figure) continue;
      // Ignore hidden entities (inside a building, off-screen mid-respawn…).
      if (!other.group.visible) continue;
      if (rule.withKind && other.kind !== rule.withKind) continue;
      if (
        rule.withType &&
        rule.withType.length > 0 &&
        !rule.withType.includes(other.type)
      )
        continue;
      if (!this.matchesState(other, rule)) continue;
      // Don't head for a structure that's already at capacity.
      if (
        rule.action === "enter" &&
        other instanceof Structure &&
        !other.hasRoom
      )
        continue;

      const dx = other.position.x - figure.position.x;
      const dy = other.position.y - figure.position.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestDist) {
        bestDist = d2;
        best = other;
      }
    }
    return best;
  }

  /** Apply a rule's target state / routine filters. */
  private matchesState(other: Entity, rule: InteractionRule): boolean {
    const {
      whenTargetState,
      unlessTargetState,
      whenTargetRoutine,
      unlessTargetRoutine,
    } = rule;
    if (
      !whenTargetState?.length &&
      !unlessTargetState?.length &&
      !whenTargetRoutine?.length &&
      !unlessTargetRoutine?.length
    ) {
      return true;
    }
    // States and routines only apply to figures.
    const figure = other instanceof Figure ? other : undefined;
    const state = figure?.state;
    const routine = figure?.routineName;

    if (whenTargetState?.length) {
      if (state === undefined || !whenTargetState.includes(state)) return false;
    }
    if (unlessTargetState?.length) {
      if (state !== undefined && unlessTargetState.includes(state))
        return false;
    }
    if (whenTargetRoutine?.length) {
      if (routine === undefined || !whenTargetRoutine.includes(routine))
        return false;
    }
    if (unlessTargetRoutine?.length) {
      if (routine !== undefined && unlessTargetRoutine.includes(routine))
        return false;
    }
    return true;
  }
}
