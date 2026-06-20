import { describe, it, expect } from "vitest";
import { Rng, lerp, clamp, smoothstep } from "./math";

describe("Rng", () => {
  it("is deterministic for a given seed", () => {
    const a = new Rng("seed-1");
    const b = new Rng("seed-1");
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("produces different sequences for different seeds", () => {
    const a = new Rng("seed-1");
    const b = new Rng("seed-2");
    expect(a.next()).not.toEqual(b.next());
  });

  it("range stays within [min, max)", () => {
    const rng = new Rng(42);
    for (let i = 0; i < 1000; i++) {
      const v = rng.range(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThan(5);
    }
  });

  it("int is inclusive on both ends", () => {
    const rng = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = rng.int(1, 3);
      expect(Number.isInteger(v)).toBe(true);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("chance(0) is never true and chance(1) is always true", () => {
    const rng = new Rng(99);
    for (let i = 0; i < 100; i++) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(1)).toBe(true);
    }
  });

  it("weighted respects zero weights", () => {
    const rng = new Rng(1);
    const items = ["a", "b"] as const;
    for (let i = 0; i < 100; i++) {
      expect(rng.weighted(items, [0, 1])).toBe("b");
      expect(rng.weighted(items, [1, 0])).toBe("a");
    }
  });

  it("pick returns an element from the array", () => {
    const rng = new Rng(3);
    const items = [10, 20, 30];
    for (let i = 0; i < 50; i++) {
      expect(items).toContain(rng.pick(items));
    }
  });
});

describe("math helpers", () => {
  it("lerp interpolates linearly", () => {
    expect(lerp(0, 10, 0)).toBe(0);
    expect(lerp(0, 10, 1)).toBe(10);
    expect(lerp(0, 10, 0.5)).toBe(5);
  });

  it("clamp bounds a value", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it("smoothstep is eased and clamped to [0, 1]", () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(0.5)).toBeCloseTo(0.5);
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(2)).toBe(1);
  });
});
