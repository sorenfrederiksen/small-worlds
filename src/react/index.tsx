import * as React from "react";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Simulation } from "../core/Simulation";
import type { WorldConfig } from "../core/types";
import { PointerControls } from "../interaction/PointerControls";
import { bindMuteToggle } from "../audio/muteToggle";

export interface SmallWorldProps {
  /** The world to render. */
  config: WorldConfig;
  /** Allow the viewer to drag/pick up figures (default true). */
  interactive?: boolean;
  /** Called once the simulation is created — handy for imperative tweaks. */
  onReady?: (simulation: Simulation) => void;
  /** Forwarded to the underlying R3F canvas. */
  style?: React.CSSProperties;
  className?: string;
  /**
   * Pause rendering when the canvas is off-screen for performance. Maps to
   * R3F's `frameloop`; defaults to `'always'`. Set `'demand'` for fully static
   * scenes you advance manually.
   */
  frameloop?: "always" | "demand" | "never";
}

/**
 * Drop a small world into a React tree. This is a thin, performance-minded
 * adapter: it reuses react-three-fiber's renderer, camera, and `useFrame`
 * loop, and runs the same {@link Simulation} used by the vanilla runner.
 *
 * @example
 * <SmallWorld config={cityscape} style={{ width: '100%', height: 320 }} />
 */
export function SmallWorld({
  config,
  interactive = true,
  onReady,
  style,
  className,
  frameloop = "always",
}: SmallWorldProps): React.ReactElement {
  const dpr =
    config.maxPixelRatio ??
    Math.min(typeof window !== "undefined" ? window.devicePixelRatio : 1, 2);

  return (
    <Canvas
      className={className}
      style={{ width: "100%", height: "100%", display: "block", ...style }}
      orthographic
      frameloop={frameloop}
      dpr={dpr}
      gl={{
        antialias: true,
        alpha: !config.background,
        powerPreference: "high-performance",
      }}
      // The scene fills the frustum; we set it manually in WorldScene.
      camera={{
        position: [
          config.camera?.center?.x ?? 0,
          config.camera?.center?.y ?? 0,
          10,
        ],
        near: 0.1,
        far: 100,
      }}
    >
      {config.background ? (
        <color attach="background" args={[config.background]} />
      ) : null}
      <WorldScene config={config} interactive={interactive} onReady={onReady} />
    </Canvas>
  );
}

interface WorldSceneProps {
  config: WorldConfig;
  interactive: boolean;
  onReady?: (simulation: Simulation) => void;
}

/** Internal: lives inside the R3F <Canvas> and drives the simulation. */
function WorldScene({
  config,
  interactive,
  onReady,
}: WorldSceneProps): React.ReactElement {
  const simulation = useMemo(() => new Simulation(config), [config]);
  const { camera, gl, size } = useThree();
  const controlsRef = useRef<PointerControls | null>(null);

  // Keep the orthographic frustum matched to the canvas aspect.
  useEffect(() => {
    const ortho = camera as THREE.OrthographicCamera;
    const viewHeight = config.camera?.viewHeight ?? 12;
    const aspect = size.width / Math.max(1, size.height);
    const halfH = viewHeight / 2;
    const halfW = halfH * aspect;
    ortho.left = -halfW;
    ortho.right = halfW;
    ortho.top = halfH;
    ortho.bottom = -halfH;
    ortho.updateProjectionMatrix();
  }, [camera, size.width, size.height, config.camera?.viewHeight]);

  // Pointer pick-up controls, scoped to the canvas element.
  useEffect(() => {
    if (!interactive) return;
    const controls = new PointerControls(
      gl.domElement,
      camera,
      () => simulation.entities,
    );
    controlsRef.current = controls;
    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
  }, [interactive, gl, camera, simulation]);

  useEffect(() => {
    onReady?.(simulation);
    return () => simulation.dispose();
  }, [simulation, onReady]);

  // Wire an optional mute/unmute toggle element from the config.
  useEffect(() => {
    const toggleId = config.sound?.muteToggle;
    if (!toggleId) return;
    return bindMuteToggle(simulation.sound, toggleId);
  }, [simulation, config.sound?.muteToggle]);

  useFrame((_state, delta) => {
    simulation.update(delta);
  });

  return <primitive object={simulation.root} />;
}

export { Simulation } from "../core/Simulation";
export type { WorldConfig } from "../core/types";
