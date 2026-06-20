import { describe, it, expect } from "vitest";
import { Vector2 } from "three";
import { SpriteSheet } from "./SpriteSheet";
import { TextureCache } from "./TextureCache";
import type { SpriteSheetDef } from "../core/types";

// 1x1 transparent PNG — enough for the loader; UV math doesn't need pixels.
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC";

function sheet(columns: number, rows: number): SpriteSheet {
  const def: SpriteSheetDef = {
    url: PIXEL,
    columns,
    rows,
    animations: { idle: { frames: [0] } },
  };
  return new SpriteSheet(def, new TextureCache(), true);
}

describe("SpriteSheet.uvOffset", () => {
  it("maps frame indices to bottom-left UV offsets", () => {
    const s = sheet(4, 2);
    const out = new Vector2();

    // frame 0 -> top-left cell; UV origin is bottom-left so y is flipped.
    s.uvOffset(0, out);
    expect(out.x).toBeCloseTo(0);
    expect(out.y).toBeCloseTo(0.5);

    // frame 5 -> col 1, row 1 (bottom row)
    s.uvOffset(5, out);
    expect(out.x).toBeCloseTo(0.25);
    expect(out.y).toBeCloseTo(0);
  });

  it("wraps out-of-range frame indices", () => {
    const s = sheet(2, 1);
    const a = new Vector2();
    const b = new Vector2();
    s.uvOffset(0, a);
    s.uvOffset(2, b); // wraps back to frame 0
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it("exposes the per-frame UV size", () => {
    const s = sheet(4, 2);
    expect(s.frameRepeat.x).toBeCloseTo(0.25);
    expect(s.frameRepeat.y).toBeCloseTo(0.5);
  });
});
