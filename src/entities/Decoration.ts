import type { DecorationConfig } from '../core/types';
import { Entity } from './Entity';
import type { WorldContext } from './WorldContext';

/**
 * A non-interactive ambient element: clouds drifting across the sky, a flock of
 * birds, swaying bushes. Decorations never react to or block figures; they just
 * animate and optionally drift, wrapping around the world bounds.
 */
export class Decoration extends Entity {
  readonly kind = 'decoration' as const;
  readonly config: DecorationConfig;

  constructor(config: DecorationConfig, ctx: WorldContext) {
    super(config, 'decoration', ctx);
    this.config = config;
    if (config.animation) this.playAnimation(config.animation, true);
  }

  override update(dt: number): void {
    const drift = this.config.drift;
    if (drift) {
      this.position.x += drift.velocity.x * dt;
      this.position.y += drift.velocity.y * dt;

      if (drift.wrap !== false) {
        const { min, max } = this.ctx.bounds;
        const pad = this.size.x;
        if (this.position.x > max.x + pad) this.position.x = min.x - pad;
        else if (this.position.x < min.x - pad) this.position.x = max.x + pad;
        if (this.position.y > max.y + pad) this.position.y = min.y - pad;
        else if (this.position.y < min.y - pad) this.position.y = max.y + pad;
      }
    }
    super.update(dt);
  }
}
