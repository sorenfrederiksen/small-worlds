import * as THREE from "three";
import { Simulation } from "./Simulation";
import type { WorldConfig } from "./types";
import { PointerControls } from "../interaction/PointerControls";
import { bindMuteToggle } from "../audio/muteToggle";

export interface WorldRunnerOptions {
  /** Existing canvas to render into. One is created if omitted. */
  canvas?: HTMLCanvasElement;
  /** Container to append a generated canvas to (defaults to document.body). */
  container?: HTMLElement;
  /** Enable viewer drag/pick-up interaction (default true). */
  interactive?: boolean;
}

/**
 * The batteries-included way to drop a small world onto a page.
 *
 * Creates a WebGL renderer, an orthographic camera framing the 2D plane, runs
 * the animation loop, handles resize, pauses when scrolled off-screen, and
 * wires up pointer pick-up. For React, use the adapter in `small-worlds/react`.
 *
 * @example
 * const world = new World(config, { container: el });
 * world.start();
 * // later: world.dispose();
 */
export class World {
  readonly simulation: Simulation;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  readonly renderer: THREE.WebGLRenderer;

  private readonly canvas: HTMLCanvasElement;
  private readonly controls?: PointerControls;
  private readonly config: WorldConfig;
  private readonly maxPixelRatio: number;

  private rafId = 0;
  private lastTime = 0;
  private running = false;
  private visible = true;
  private resizeObserver?: ResizeObserver;
  private intersectionObserver?: IntersectionObserver;
  private unbindMuteToggle?: () => void;

  constructor(config: WorldConfig, options: WorldRunnerOptions = {}) {
    this.config = config;
    this.maxPixelRatio =
      config.maxPixelRatio ?? Math.min(window.devicePixelRatio || 1, 2);

    this.canvas = options.canvas ?? document.createElement("canvas");
    if (!options.canvas) {
      this.canvas.style.display = "block";
      this.canvas.style.width = "100%";
      this.canvas.style.height = "100%";
      (options.container ?? document.body).appendChild(this.canvas);
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: !config.background,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(this.maxPixelRatio);
    if (config.background)
      this.scene.background = new THREE.Color(config.background);

    const viewHeight = config.camera?.viewHeight ?? 12;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.camera.position.set(
      config.camera?.center?.x ?? 0,
      config.camera?.center?.y ?? 0,
      10,
    );
    this.camera.lookAt(this.camera.position.x, this.camera.position.y, 0);
    this.camera.userData.viewHeight = viewHeight;

    this.simulation = new Simulation(config);
    this.scene.add(this.simulation.root);

    if (options.interactive ?? true) {
      this.controls = new PointerControls(
        this.canvas,
        this.camera,
        () => this.simulation.entities,
      );
    }

    // Wire an optional mute/unmute toggle element from the config.
    const toggleId = config.sound?.muteToggle;
    if (toggleId) {
      this.unbindMuteToggle = bindMuteToggle(this.simulation.sound, toggleId);
    }

    this.resize();
    this.observe();
  }

  /** Start the animation loop. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.loop();
  }

  /** Stop the animation loop without disposing resources. */
  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  private loop = (): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    const pauseOffscreen = this.config.pauseOffscreen ?? true;
    if (pauseOffscreen && !this.visible) return;

    this.simulation.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /** Recompute camera frustum and renderer size from the canvas dimensions. */
  resize(): void {
    const width = this.canvas.clientWidth || this.canvas.width || 1;
    const height = this.canvas.clientHeight || this.canvas.height || 1;
    const aspect = width / height;
    const viewHeight = this.camera.userData.viewHeight as number;
    const halfH = viewHeight / 2;
    const halfW = halfH * aspect;

    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private observe(): void {
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener("resize", this.resize);
    }

    if (typeof IntersectionObserver !== "undefined") {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          this.visible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0 },
      );
      this.intersectionObserver.observe(this.canvas);
    }
  }

  /** Tear down the loop, observers, controls, and GPU resources. */
  dispose(): void {
    this.stop();
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    window.removeEventListener("resize", this.resize);
    this.unbindMuteToggle?.();
    this.controls?.dispose();
    this.simulation.dispose();
    this.renderer.dispose();
  }
}
