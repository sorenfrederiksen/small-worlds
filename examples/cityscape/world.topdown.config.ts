import type {
  DecorationConfig,
  FigureConfig,
  WorldConfig,
} from "../../src/core/types";
import {
  buildBuildingSheet,
  buildCloudSheet,
  buildFigureSheet,
} from "./sprites";

/**
 * The overhead (Zelda-style) variant of the cityscape. Here `y` is depth:
 * figures roam across the whole plane and entities lower on screen are drawn in
 * front. Compare with the side-on platformer in `world.config.ts`.
 */
export function createOverheadCityscape(): WorldConfig {
  const citizenSheet = buildFigureSheet("#c64b4b");
  const dancerSheet = buildFigureSheet("#4b6fc6");
  const cafeSheet = buildBuildingSheet("#d8a657");
  const towerSheet = buildBuildingSheet("#7daea3");
  const cloudSheet = buildCloudSheet();

  // Overhead plane: x is horizontal, y is depth (smaller y = nearer the camera).
  const bounds = { min: { x: -9, y: -5 }, max: { x: 9, y: 3 } };

  return {
    seed: "city-1",
    projection: "topDown",
    background: "#7fae6a",
    bounds,
    sound: { muteToggle: "mute" },
    camera: { viewHeight: 12, center: { x: 0, y: 0 } },
    entities: [
      // --- Structures -----------------------------------------------------
      {
        kind: "structure",
        id: "cafe",
        type: "cafe",
        position: { x: -4, y: 1.5 },
        visual: { sheet: cafeSheet, width: 4 },
        enterable: true,
        dwell: { min: 5, max: 10 },
        parts: { enter: { animation: "enter" } },
      },
      {
        kind: "structure",
        id: "tower",
        type: "tower",
        position: { x: 4.5, y: 2 },
        visual: { sheet: towerSheet, width: 4.2 },
        enterable: true,
        dwell: { min: 2, max: 4 },
        parts: { enter: { animation: "enter" } },
      },

      // --- Figures --------------------------------------------------------
      ...Array.from(
        { length: 6 },
        (_, i): FigureConfig => ({
          kind: "figure",
          id: `citizen-${i}`,
          type: "citizen",
          position: { x: -6 + i * 2.2, y: -2 - (i % 3) },
          visual: { sheet: i % 2 ? dancerSheet : citizenSheet, width: 1.4 },
          behavior: {
            speed: 1.1 + (i % 3) * 0.3,
            roam: bounds,
            reactionCooldown: 5,
            ambient: [
              { action: "walk", weight: 5 },
              { action: "idle", weight: 3, minSeconds: 1, maxSeconds: 3 },
              { action: "dance", weight: 1, minSeconds: 2, maxSeconds: 4 },
            ],
            reactions: [
              // Greet a nearby citizen, who waves back.
              {
                withType: ["citizen"],
                withKind: "figure",
                radius: 1.6,
                action: "greet",
                reciprocate: "greet",
                weight: 3,
              },
              // Occasionally wander into a building.
              {
                withKind: "structure",
                radius: 6,
                action: "enter",
                weight: 0.2,
                cooldown: 12,
              },
            ],
          },
        }),
      ),

      // --- Decorations ----------------------------------------------------
      ...Array.from(
        { length: 4 },
        (_, i): DecorationConfig => ({
          kind: "decoration",
          id: `cloud-${i}`,
          type: "cloud",
          position: { x: -8 + i * 5, y: 2 + (i % 2) },
          visual: { sheet: cloudSheet, width: 3.5 },
          drift: { velocity: { x: 0.4 + i * 0.1, y: 0 }, wrap: true },
        }),
      ),
    ],
  };
}
