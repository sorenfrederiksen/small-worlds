import type { SpriteSheetDef } from "../../src/core/types";

/**
 * Procedurally generated spritesheets so the example runs with zero external
 * image assets. In a real project you'd point `url` at a PNG atlas instead.
 *
 * Each builder draws a uniform grid of frames onto a canvas and returns a
 * `SpriteSheetDef` whose `url` is a data URI.
 */

type DrawFrame = (
  ctx: CanvasRenderingContext2D,
  frame: number,
  size: number,
) => void;

function makeSheet(
  columns: number,
  rows: number,
  frameSize: number,
  draw: DrawFrame,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = columns * frameSize;
  canvas.height = rows * frameSize;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const frame = row * columns + col;
      ctx.save();
      ctx.translate(col * frameSize, row * frameSize);
      ctx.beginPath();
      ctx.rect(0, 0, frameSize, frameSize);
      ctx.clip();
      draw(ctx, frame, frameSize);
      ctx.restore();
    }
  }
  return canvas.toDataURL();
}

/** Draw a tiny person with a per-frame pose offset and a colour. */
function drawPerson(
  ctx: CanvasRenderingContext2D,
  s: number,
  colour: string,
  pose: {
    lean?: number;
    armL?: number;
    armR?: number;
    legSpread?: number;
    bob?: number;
    flop?: boolean;
  },
): void {
  const cx = s / 2;
  const groundY = s - 3;
  const bob = pose.bob ?? 0;

  ctx.save();
  if (pose.flop) {
    // Lying down (fallen over): rotate the whole figure.
    ctx.translate(cx, groundY);
    ctx.rotate(Math.PI / 2);
    ctx.translate(-cx, -groundY);
  }
  ctx.translate(pose.lean ?? 0, bob);

  // Legs
  ctx.strokeStyle = "#3a2b21";
  ctx.lineWidth = Math.max(1, s * 0.06);
  const spread = pose.legSpread ?? 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, groundY - s * 0.32);
  ctx.lineTo(cx - spread, groundY);
  ctx.moveTo(cx, groundY - s * 0.32);
  ctx.lineTo(cx + spread, groundY);
  ctx.stroke();

  // Body
  ctx.fillStyle = colour;
  ctx.fillRect(cx - s * 0.12, groundY - s * 0.55, s * 0.24, s * 0.26);

  // Arms
  ctx.strokeStyle = colour;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.1, groundY - s * 0.5);
  ctx.lineTo(
    cx - s * 0.1 - (pose.armL ?? 2),
    groundY - s * 0.5 - (pose.armL ?? 0),
  );
  ctx.moveTo(cx + s * 0.1, groundY - s * 0.5);
  ctx.lineTo(
    cx + s * 0.1 + (pose.armR ?? 2),
    groundY - s * 0.5 - (pose.armR ?? 0),
  );
  ctx.stroke();

  // Head
  ctx.fillStyle = "#f1c79b";
  ctx.beginPath();
  ctx.arc(cx, groundY - s * 0.62, s * 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function buildFigureSheet(colour: string): SpriteSheetDef {
  const columns = 4;
  const rows = 9;
  const url = makeSheet(columns, rows, 32, (ctx, frame, s) => {
    const t = frame % columns;
    const row = Math.floor(frame / columns);
    switch (row) {
      case 0: // idle (frames 0-1 used)
        drawPerson(ctx, s, colour, { bob: t % 2 === 0 ? 0 : -0.5 });
        break;
      case 1: // walk
        drawPerson(ctx, s, colour, {
          legSpread: 1 + Math.abs(t - 1.5) * 2,
          armL: t - 1.5,
          armR: 1.5 - t,
          bob: t % 2 ? -1 : 0,
        });
        break;
      case 2: // greet (wave)
        drawPerson(ctx, s, colour, { armR: 3 + t, armL: 1 });
        break;
      case 3: // dance
        drawPerson(ctx, s, colour, {
          lean: Math.sin(t) * 2,
          armL: 3,
          armR: 3,
          bob: t % 2 ? -1.5 : 0,
        });
        break;
      case 4: // fallen (lying on the ground, settling)
        drawPerson(ctx, s, colour, { flop: true, lean: t * 0.5 });
        break;
      case 5: // pickedUp (flailing)
        drawPerson(ctx, s, colour, {
          armL: 3 + Math.sin(t * 2) * 2,
          armR: 3 - Math.sin(t * 2) * 2,
          legSpread: 3,
          bob: -1,
        });
        break;
      case 6: {
        // explode -> debris (the last frame lingers as the "body")
        const cx = s / 2;
        const cy = s * 0.6;
        if (t < columns - 1) {
          const prog = t / (columns - 1);
          const r = s * (0.08 + prog * 0.42);
          const n = 8;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2;
            ctx.fillStyle = k % 2 ? "#ffce54" : "#e9573f";
            const sz = Math.max(1, s * (0.13 - prog * 0.07));
            ctx.beginPath();
            ctx.arc(
              cx + Math.cos(a) * r,
              cy + Math.sin(a) * r,
              sz,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
        } else {
          // Scattered debris resting on the ground.
          ctx.fillStyle = "#4a3a30";
          const groundY = s - 5;
          for (let k = 0; k < 5; k++) {
            ctx.fillRect(
              cx + (k - 2) * s * 0.13,
              groundY + (k % 2) * 2,
              s * 0.07,
              s * 0.05,
            );
          }
        }
        break;
      }
      case 7: {
        // scream (arms thrown up, panicking)
        const shake = t % 2 ? 1 : -1;
        drawPerson(ctx, s, colour, {
          armL: 4 + t * 0.4,
          armR: 4 + t * 0.4,
          lean: shake,
          bob: t % 2 ? -1.5 : 0,
        });
        // little motion ticks beside the head
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        const hx = s / 2;
        const hy = s * 0.6 - s * 0.62;
        ctx.beginPath();
        ctx.moveTo(hx - s * 0.22, hy);
        ctx.lineTo(hx - s * 0.28, hy - 2 * shake);
        ctx.moveTo(hx + s * 0.22, hy);
        ctx.lineTo(hx + s * 0.28, hy + 2 * shake);
        ctx.stroke();
        break;
      }
      case 8: {
        // falling (airborne, flailing arms and legs dramatically)
        const w = Math.sin(t * 1.7);
        drawPerson(ctx, s, colour, {
          armL: 3 + w * 3,
          armR: 3 - w * 3,
          legSpread: 3 + Math.abs(w) * 3,
          lean: w * 2.5,
          bob: t % 2 ? -1 : 1,
        });
        break;
      }
    }
  });

  return {
    url,
    columns,
    rows,
    fps: 8,
    defaultAnimation: "idle",
    animations: {
      idle: { frames: [0, 1], fps: 2 },
      walk: { frames: [4, 5, 6, 7], fps: 8 },
      greet: { frames: [8, 9, 10, 9], fps: 6, loop: false },
      dance: { frames: [12, 13, 14, 15], fps: 8 },
      falling: { frames: [32, 33, 34, 35], fps: 12 },
      fallen: { frames: [16, 17, 18, 19], fps: 6, loop: false },
      pickedUp: { frames: [20, 21, 22, 23], fps: 10 },
      explode: { frames: [24, 25, 26, 27], fps: 12, loop: false },
      scream: { frames: [28, 29, 30, 31], fps: 9 },
    },
  };
}

export function buildBuildingSheet(colour: string): SpriteSheetDef {
  const columns = 5;
  const rows = 1;
  // Window grid, shared by the dark/lit overlay frames.
  const windows: [number, number][] = [];
  for (let wy = 0; wy < 2; wy++) {
    for (let wx = 0; wx < 3; wx++) {
      windows.push([0.2 + wx * 0.22, 0.25 + wy * 0.22]);
    }
  }

  const url = makeSheet(columns, rows, 64, (ctx, frame, s) => {
    switch (frame) {
      case 0: {
        // Building wall + roof (windows live on their own overlay frames).
        ctx.fillStyle = colour;
        ctx.fillRect(s * 0.1, s * 0.15, s * 0.8, s * 0.85);
        ctx.fillStyle = "#5b3a2e";
        ctx.fillRect(s * 0.06, s * 0.1, s * 0.88, s * 0.08);
        break;
      }
      case 1:
      case 2: {
        // Door overlay: dark (closed) vs lit (open).
        const open = frame === 2;
        ctx.fillStyle = open ? "#ffd27d" : "#2a1c14";
        ctx.fillRect(s * 0.42, s * 0.66, s * 0.16, s * 0.34);
        ctx.strokeStyle = "#3a2b21";
        ctx.lineWidth = 2;
        ctx.strokeRect(s * 0.42, s * 0.66, s * 0.16, s * 0.34);
        break;
      }
      case 3:
      case 4: {
        // Window overlay: dark (vacant) vs lit (occupied).
        ctx.fillStyle = frame === 4 ? "#fce99b" : "#37485a";
        for (const [wx, wy] of windows) {
          ctx.fillRect(s * wx, s * wy, s * 0.12, s * 0.14);
        }
        break;
      }
    }
  });

  return {
    url,
    columns,
    rows,
    animations: {
      idle: { frames: [0] },
      closed: { frames: [1] },
      // Door "enter" pulse: closed -> open -> closed.
      enter: { frames: [1, 2, 2, 1], fps: 3, loop: false },
      windowsDark: { frames: [3] },
      windowsLit: { frames: [4] },
    },
    defaultAnimation: "idle",
  };
}

export function buildCloudSheet(): SpriteSheetDef {
  const columns = 2;
  const rows = 1;
  const url = makeSheet(columns, rows, 64, (ctx, frame, s) => {
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    const puffs = frame === 0 ? 4 : 5;
    for (let i = 0; i < puffs; i++) {
      const px = s * (0.2 + (i / puffs) * 0.6);
      const py = s * (0.45 + Math.sin(i + frame) * 0.06);
      ctx.beginPath();
      ctx.arc(px, py, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return {
    url,
    columns,
    rows,
    animations: { idle: { frames: [0, 1], fps: 1.5 } },
    defaultAnimation: "idle",
  };
}
