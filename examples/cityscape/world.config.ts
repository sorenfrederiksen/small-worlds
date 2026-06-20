import type {
  DecorationConfig,
  FigureConfig,
  FigureRoutine,
  WorldConfig,
} from "../../src/core/types";
import {
  buildBuildingSheet,
  buildCloudSheet,
  buildFigureSheet,
} from "./sprites";
import { boom, chirp, screamTone } from "./sounds";

/**
 * A small cityscape: a handful of citizens roaming a 2D plane, a couple of
 * enterable buildings with doors that react, and clouds drifting overhead.
 *
 * Everything here is plain data — exactly what a consumer would author (as JSON
 * or an object) and hand to the framework.
 */
export function createCityscape(): WorldConfig {
  const citizenSheet = buildFigureSheet("#c64b4b");
  const dancerSheet = buildFigureSheet("#4b6fc6");
  const cafeSheet = buildBuildingSheet("#d8a657");
  const towerSheet = buildBuildingSheet("#7daea3");
  const cloudSheet = buildCloudSheet();

  // Attach sounds to a few figure animations (occasional, event-driven ones so
  // the looping scene doesn't get noisy).
  for (const sheet of [citizenSheet, dancerSheet]) {
    sheet.animations.greet.sound = { url: chirp, volume: 0.4, detune: 0.1 };
    sheet.animations.scream.sound = { url: screamTone, volume: 0.35 };
    sheet.animations.explode.sound = { url: boom, volume: 0.6 };
  }

  // Side-on (Mario-style) plane: x is horizontal, y is height above the ground
  // line at y = 0. Switch `projection` to 'topDown' for the overhead look.
  const bounds = { min: { x: -9, y: 0 }, max: { x: 9, y: 8 } };

  // Explode, leave debris for 3s, then walk back in from a random edge.
  const explode: FigureRoutine = {
    name: "explode",
    animation: "explode",
    hold: 3,
    respawn: { delay: 0.6, from: "random" },
  };

  return {
    seed: "city-1",
    projection: "sideOn",
    background: "#afd4e8",
    bounds,
    // Wire the #mute button in index.html to toggle sound.
    sound: { muteToggle: "mute" },
    camera: { viewHeight: 10, center: { x: 0, y: 3.5 } },
    entities: [
      // --- Structures -----------------------------------------------------
      {
        kind: "structure",
        id: "cafe",
        type: "cafe",
        position: { x: -4, y: 0 },
        visual: { sheet: cafeSheet, width: 4 },
        enterable: true,
        // Up to two patrons at once.
        capacity: 2,
        // Visitors linger in the café for a good while.
        dwell: { min: 5, max: 10 },
        // A rooftop you can drop figures onto.
        surfaces: [{ height: 3.4, halfWidth: 1.5 }],
        parts: {
          enter: { animation: "enter" },
          // Windows lit whenever anyone is inside — chosen by a function of the
          // current occupants (here just their count, but it could inspect
          // their types or states).
          windows: {
            animation: "windowsDark",
            state: (occupants) =>
              occupants.length > 0 ? "windowsLit" : "windowsDark",
          },
        },
      },
      {
        kind: "structure",
        id: "tower",
        type: "tower",
        position: { x: 4.5, y: 0 },
        visual: { sheet: towerSheet, width: 4.2 },
        enterable: true,
        // Only one visitor fits in the tower.
        capacity: 1,
        // Quick in-and-out at the tower.
        dwell: { min: 2, max: 4 },
        // Tower rooftop.
        surfaces: [{ height: 3.6, halfWidth: 1.6 }],
        parts: {
          enter: { animation: "enter" },
          windows: {
            animation: "windowsDark",
            whenVacant: "windowsDark",
            whenOccupied: "windowsLit",
          },
        },
      },

      // --- Figures --------------------------------------------------------
      ...Array.from(
        { length: 6 },
        (_, i): FigureConfig => ({
          kind: "figure",
          id: `citizen-${i}`,
          type: "citizen",
          position: { x: -6 + i * 2.2, y: 0 },
          visual: { sheet: i % 2 ? dancerSheet : citizenSheet, width: 1.4 },
          // Easter egg: click a citizen 5 times within 2s and they explode.
          gestures: [{ clicks: 5, within: 2, routine: explode }],
          // Drop from low height -> fall over; from high (>= 3 units) -> explode.
          dropOutcomes: [{ minDistance: 3, routine: explode }],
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
              // Greet a nearby citizen who is up and about, who waves back.
              {
                withType: ["citizen"],
                withKind: "figure",
                radius: 1.6,
                action: "greet",
                reciprocate: "greet",
                weight: 3,
                unlessTargetState: ["routine"],
              },
              // Recoil in horror at a nearby citizen who has just exploded.
              {
                withType: ["citizen"],
                withKind: "figure",
                radius: 3,
                action: "scream",
                whenTargetRoutine: ["explode"],
                weight: 6,
                cooldown: 2,
              },
              // Occasionally wander into a building.
              {
                withKind: "structure",
                radius: 2,
                action: "enter",
                weight: 0.1,
                cooldown: 4,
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
          position: { x: -8 + i * 5, y: 6 + (i % 2) },
          visual: { sheet: cloudSheet, width: 3.5 },
          drift: { velocity: { x: 0.4 + i * 0.1, y: 0 }, wrap: true },
        }),
      ),
    ],
  };
}
