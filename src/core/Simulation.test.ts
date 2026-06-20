import { describe, it, expect } from "vitest";
import { Simulation } from "./Simulation";
import { Figure } from "../entities/Figure";
import { Structure } from "../entities/Structure";
import type { SpriteSheetDef, WorldConfig } from "./types";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC";

const figureSheet: SpriteSheetDef = {
  url: PIXEL,
  columns: 1,
  rows: 1,
  animations: { idle: { frames: [0] }, walk: { frames: [0] } },
};

const structureSheet: SpriteSheetDef = {
  url: PIXEL,
  columns: 1,
  rows: 1,
  animations: { idle: { frames: [0] } },
};

function makeConfig(): WorldConfig {
  return {
    seed: "test-seed",
    bounds: { min: { x: -5, y: -5 }, max: { x: 5, y: 5 } },
    entities: [
      {
        kind: "figure",
        id: "fig",
        type: "citizen",
        position: { x: 0, y: 0 },
        visual: { sheet: figureSheet, width: 1 },
        behavior: { ambient: [{ action: "walk", weight: 1 }] },
      },
    ],
  };
}

function run(steps: number): number[] {
  const sim = new Simulation(makeConfig());
  for (let i = 0; i < steps; i++) sim.update(1 / 60);
  const fig = sim.getEntity("fig") as Figure;
  return [fig.position.x, fig.position.y];
}

describe("Simulation", () => {
  it("is deterministic for a fixed seed and dt sequence", () => {
    expect(run(300)).toEqual(run(300));
  });

  it("clamps large dt so the world doesn't jump", () => {
    const sim = new Simulation(makeConfig());
    const fig = sim.getEntity("fig") as Figure;
    sim.update(100); // would teleport without clamping
    expect(Math.abs(fig.position.x)).toBeLessThanOrEqual(5);
    expect(Math.abs(fig.position.y)).toBeLessThanOrEqual(5);
  });
});

describe("Structure occupancy", () => {
  const sim = new Simulation({
    bounds: { min: { x: -5, y: -5 }, max: { x: 5, y: 5 } },
    entities: [
      {
        kind: "structure",
        id: "cafe",
        position: { x: 0, y: 0 },
        visual: { sheet: structureSheet, width: 2 },
        enterable: true,
        capacity: 1,
      },
      {
        kind: "figure",
        id: "a",
        position: { x: 1, y: 0 },
        visual: { sheet: figureSheet, width: 1 },
      },
      {
        kind: "figure",
        id: "b",
        position: { x: 2, y: 0 },
        visual: { sheet: figureSheet, width: 1 },
      },
    ],
  });
  const cafe = sim.getEntity("cafe") as Structure;
  const a = sim.getEntity("a") as Figure;
  const b = sim.getEntity("b") as Figure;

  it("admits up to capacity and refuses beyond it", () => {
    expect(cafe.hasRoom).toBe(true);
    expect(cafe.enter(a)).toBe(true);
    expect(cafe.occupants).toContain(a);
    expect(cafe.hasRoom).toBe(false);
    expect(cafe.enter(b)).toBe(false);
  });

  it("frees a slot when a figure leaves", () => {
    cafe.leave(a);
    expect(cafe.occupants).not.toContain(a);
    expect(cafe.hasRoom).toBe(true);
    expect(cafe.enter(b)).toBe(true);
  });

  it("releases occupants when a figure is removed", () => {
    sim.remove("b");
    expect(cafe.occupants).toHaveLength(0);
    expect(cafe.hasRoom).toBe(true);
  });
});
