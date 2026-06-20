# small-worlds

A tiny framework for building looping, sprite-based [three.js](https://threejs.org) **"small worlds"** — decorative cityscapes where little people walk around, greet each other, dance, duck into buildings, and fall over. Hand it a JSON-ish config and it gives you a living scene you can drop onto a web page.

- **Declarative** — describe a world as plain data (`figures`, `structures`, `decorations`).
- **Sprite-based & 2D** — everything lives on a 2D ground plane, drawn with spritesheets.
- **Autonomous & semi-random** — entities decide what to do via seeded, weighted behaviour, so a scene feels spontaneous but can be made reproducible.
- **Interactive** — viewers can drag figures into the air (triggering a picked-up loop) and drop them.
- **Two front-ends** — a batteries-included vanilla runner, plus a performance-minded `react-three-fiber` adapter that reuses R3F's renderer and loop.

> Status: scaffold. The architecture, public API, and a self-contained example are in place; art assets in the example are generated procedurally.

## Install

```bash
npm install
```

Peer dependencies: `three` (required), plus `react`, `react-dom`, and `@react-three/fiber` (only for the React adapter).

## Run the example

```bash
npm run dev
```

This serves the procedurally-drawn cityscape in [examples/cityscape](examples/cityscape). Drag a little person into the air to pick them up. Use the toggle in the top-left (or `?view=topdown` / `?view=sideon`) to switch between the two projections:

- **Side-on** (default) — a flat, Mario-style platform.
- **Top-down** — an overhead, Zelda-style plane with depth.

## Projection: overhead vs platformer

A world's `projection` controls how the 2D plane is read:

| `projection` | `y` means | Figures roam | Depth sorting |
| --- | --- | --- | --- |
| `'topDown'` (default) | depth | both axes | lower `y` drawn in front |
| `'sideOn'` | height above the ground line (0 = standing) | horizontally only | fixed layers (decorations → structures → figures) |

```ts
const config: WorldConfig = {
  projection: 'sideOn', // flat platformer; omit (or 'topDown') for overhead
  // ...
};
```

In `'sideOn'` mode, picking a figure up and dropping it makes it fall back to the ground line under gravity.

## Quick start (vanilla)

```ts
import { World, type WorldConfig } from 'small-worlds';

const config: WorldConfig = {
  seed: 'city-1',
  background: '#afd4e8',
  bounds: { min: { x: -9, y: -5 }, max: { x: 9, y: 3 } },
  camera: { viewHeight: 12 },
  entities: [
    {
      kind: 'structure',
      type: 'cafe',
      position: { x: -4, y: 1.5 },
      visual: { sheet: cafeSheet, width: 4 },
      enterable: true,
      parts: { enter: { animation: 'enter' } }, // door opens when a figure enters
    },
    {
      kind: 'figure',
      type: 'citizen',
      position: { x: 0, y: -2 },
      visual: { sheet: citizenSheet, width: 1.4 },
      behavior: {
        ambient: [
          { action: 'walk', weight: 5 },
          { action: 'idle', weight: 3 },
          { action: 'dance', weight: 1 },
        ],
        reactions: [
          { withType: ['citizen'], radius: 1.6, action: 'greet', reciprocate: 'greet' },
          { withKind: 'structure', radius: 6, action: 'enter', cooldown: 12 },
        ],
      },
    },
    {
      kind: 'decoration',
      type: 'cloud',
      position: { x: -8, y: 4 },
      visual: { sheet: cloudSheet, width: 3.5 },
      drift: { velocity: { x: 0.4, y: 0 }, wrap: true },
    },
  ],
};

const world = new World(config, { container: document.getElementById('app')! });
world.start();
// world.dispose() when you're done.
```

A `SpriteSheetDef` describes a uniform grid texture plus named animations:

```ts
const citizenSheet = {
  url: '/sprites/citizen.png',
  columns: 4,
  rows: 6,
  fps: 8,
  defaultAnimation: 'idle',
  animations: {
    idle: { frames: [0, 1], fps: 2 },
    walk: { frames: [4, 5, 6, 7] },
    greet: { frames: [8, 9, 10, 9], loop: false },
    dance: { frames: [12, 13, 14, 15] },
    fall: { frames: [16, 17, 18, 19], loop: false },
    pickedUp: { frames: [20, 21, 22, 23], fps: 10 },
  },
};
```

## Quick start (React)

```tsx
import { SmallWorld } from 'small-worlds/react';

export function Banner() {
  return (
    <div style={{ width: '100%', height: 320 }}>
      <SmallWorld config={config} />
    </div>
  );
}
```

The adapter reuses react-three-fiber's renderer, orthographic camera, and `useFrame` loop, so it composes with the rest of your R3F scene. Set `frameloop="demand"` for fully static scenes.

## Concepts

| Kind | What it is | Highlights |
| --- | --- | --- |
| **Figure** | A little person | Executes one action at a time (`idle`, `walk`, `greet`, `dance`, `enter`, `falling`/`fallen`, `pickedUp`, custom); autonomous via `behavior`; draggable; can run one-shot **routines**. |
| **Structure** | A static feature (building, café table, phone booth) | Animated `parts` (doors/windows) that react to interaction and occupancy; `enterable` with optional `capacity`; landable `surfaces`. |
| **Decoration** | Ambient, non-interactive element (clouds, birds, bushes) | Loops an animation and can `drift` across the scene, wrapping at the bounds. |

### Behaviour & interactions

- **Ambient** actions are chosen by *weighted* random selection, so common actions dominate while rare ones still surface.
- **Reactions** fire when another entity matching `withType` / `withKind` comes within `radius`. A reaction can ask the other party to `reciprocate` (a mutual greeting, or a structure opening a door).
- **State filters** — restrict a reaction by the target's state or routine: `whenTargetState` / `unlessTargetState` (e.g. `"routine"`, `"falling"`) and `whenTargetRoutine` / `unlessTargetRoutine` (match a named routine like `"explode"`).
- All randomness flows through a seeded RNG ([`Rng`](src/core/math.ts)) — set `seed` for a repeatable loop, omit it for a fresh one each load. (Selection is deterministic; exact frame timing still depends on `dt`.)
- `cooldown`s keep interactions from re-firing every frame.

### Viewer interaction

Interactive figures can be dragged into the air (playing their `pickedUp` animation), then released to `fall` and recover. Clicking a structure pings its first animated part. See [`PointerControls`](src/interaction/PointerControls.ts).

**Routines, gestures & drop outcomes.** A figure can run a scripted one-shot *routine* — play an animation, linger as a "body", vanish, then respawn by walking back in from a side:

```ts
const explode: FigureRoutine = {
  animation: 'explode',
  hold: 3,                               // body lingers 3s
  respawn: { delay: 0.6, from: 'random' }, // then walks back in
};
```

Hook routines up two ways:

- **Gestures** — viewer clicks (drags are excluded). A short press counts as a click:
  ```ts
  gestures: [{ clicks: 5, within: 2, routine: explode }] // 5-click easter egg
  ```
- **Drop outcomes** (side-on worlds) — the distance a dropped figure *falls* selects the result; the highest matching `minDistance` wins, otherwise the figure just falls over:
  ```ts
  dropOutcomes: [{ minDistance: 3, routine: explode }] // long fall -> explode
  ```

### Structures: surfaces, capacity & occupancy

- **Surfaces** (side-on) — give a structure landable ledges so figures can be dropped onto a rooftop or table; they walk off the edge and fall when they wander past it:
  ```ts
  surfaces: [{ height: 3.4, halfWidth: 1.5 }]
  ```
- **Capacity & occupancy** — cap how many figures may be inside, and drive parts from the current occupants:
  ```ts
  capacity: 2,
  parts: {
    door: { animation: 'open' },
    // static form…
    windows: { animation: 'dark', whenOccupied: 'lit', whenVacant: 'dark' },
    // …or a function of the figures inside:
    sign: { animation: 'off', state: (occupants) => (occupants.length ? 'on' : 'off') },
  }
  ```
  A figure that arrives at a full structure turns around instead of entering.

### Sounds

Attach optional sounds to animations (lazily creates a Web Audio context — no cost if unused):

```ts
animations: {
  greet:   { frames: [...], sound: 'chirp.mp3' },                  // play on start (and each loop)
  walk:    { frames: [...], sound: { url: 'step.ogg', on: [0, 2] } }, // footsteps on given frames
  explode: { frames: [...], sound: { url: 'boom.ogg', volume: 0.6, detune: 0.1 } },
}
```

Master volume/mute live on the config, and a DOM toggle can be wired by id:

```ts
sound: { volume: 0.8, muteToggle: 'mute-button' } // toggles `aria-pressed` / `data-muted`
```

You can also call [`bindMuteToggle`](src/audio/muteToggle.ts)`(world.simulation.sound, el)` or set `world.simulation.sound.muted` directly. (Audio starts after the first user gesture, per browser autoplay rules.)

## Architecture

```
WorldConfig (data)
      │
      ▼
  Simulation ──────────── BehaviorDirector   (ambient + proximity reactions)
   │  builds entity graph        │
   │                             ▼
   ├── Figure / Structure / Decoration  (extend Entity)
   │        │
   │        └── SpriteAnimator → SpriteSheet → TextureCache (shared GPU textures)
   │
   ├── World (vanilla)  → renderer + ortho camera + RAF loop + resize + offscreen pause + PointerControls
   └── SmallWorld (React) → reuses R3F renderer / camera / useFrame + PointerControls
```

- [src/core](src/core) — config types, seeded math, `Simulation`, `World` runner.
- [src/entities](src/entities) — `Entity` base and the three kinds.
- [src/sprites](src/sprites) — spritesheet + animator + texture cache.
- [src/behavior](src/behavior) — the autonomous behaviour director.
- [src/interaction](src/interaction) — pointer pick-up/drag.
- [src/react](src/react) — the react-three-fiber adapter.

### Performance notes

- One shared unit-quad geometry and a URL-keyed texture cache across all sprites.
- Frame stepping mutates UV offsets only — no per-frame allocations in the hot path.
- Capped pixel ratio (`maxPixelRatio`) and off-screen pause (`pauseOffscreen`) by default.
- `MeshBasicMaterial` with `depthWrite: false` and stable `renderOrder` depth sorting (no lighting cost).
- Animation sounds share one lazily-created Web Audio context with cached, reused buffers.
- Planned: `InstancedMesh` batching per spritesheet for very large crowds — the entity/animator split is designed to allow it.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Serve the example cityscape. |
| `npm run build` | Emit types + bundle the library (ESM + CJS). |
| `npm run typecheck` | Type-check without emitting. |
| `npm test` | Run the unit tests (vitest). |
| `npm run lint` | Lint the source. |

## License

MIT
