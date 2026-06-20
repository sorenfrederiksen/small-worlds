import * as THREE from "three";
import { Entity } from "../entities/Entity";
import { Figure } from "../entities/Figure";
import { Structure } from "../entities/Structure";

/** Pixels the pointer must move before a press becomes a drag (vs a click). */
const DRAG_THRESHOLD = 6;

/**
 * Lets the viewer grab interactive figures and drag them "into the air",
 * triggering their picked-up animation, then drop them so they fall and
 * recover. Short presses that don't move are treated as clicks and forwarded
 * to the figure for gesture detection (e.g. multi-click easter eggs). Also
 * forwards clicks on interactive structure parts.
 *
 * Uses a single raycaster against the ground plane for drag positioning and
 * against entity meshes for hit-testing — no per-frame allocations.
 */
export class PointerControls {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly hitPoint = new THREE.Vector3();
  /** World-space offset between the grab point and the figure, kept during a drag. */
  private readonly dragOffset = new THREE.Vector2();

  /** A figure under an active press that hasn't yet been classified click/drag. */
  private pending: {
    figure: Figure;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null = null;
  private held: Figure | null = null;
  private enabled = true;

  constructor(
    private readonly dom: HTMLElement,
    private readonly camera: THREE.Camera,
    private readonly getEntities: () => ReadonlyArray<Entity>,
  ) {
    this.dom.addEventListener("pointerdown", this.onPointerDown);
    this.dom.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    this.dom.style.touchAction = "none";
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) {
      this.pending = null;
      this.releaseHeld();
    }
  }

  private updatePointer(event: PointerEvent): void {
    const rect = this.dom.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private worldUnderPointer(): THREE.Vector3 | null {
    const hit = this.raycaster.ray.intersectPlane(
      this.groundPlane,
      this.hitPoint,
    );
    return hit ?? null;
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled) return;
    this.updatePointer(event);

    const meshes: THREE.Object3D[] = [];
    for (const entity of this.getEntities()) {
      if (!entity.interactive) continue;
      meshes.push(entity.mesh);
    }
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (hits.length === 0) return;

    const entity = this.resolveEntity(hits[0].object);
    if (entity instanceof Figure) {
      // Ignore figures that aren't currently interactable (e.g. mid-routine).
      if (!entity.canInteract) return;
      // Defer the click/drag decision until we see movement (or its absence).
      this.pending = {
        figure: entity,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
      };
      this.dom.setPointerCapture?.(event.pointerId);
    } else if (entity instanceof Structure) {
      // Clicking a structure pings its first part (e.g. a doorbell).
      const firstPart = Object.keys(entity.config.parts ?? {})[0];
      if (firstPart) entity.triggerPart(firstPart);
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.pending) return;
    this.updatePointer(event);

    if (!this.pending.dragging) {
      const dx = event.clientX - this.pending.startX;
      const dy = event.clientY - this.pending.startY;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      // Crossed the threshold: this press is a drag — pick the figure up and
      // remember where on its body we grabbed it so it doesn't jump.
      const figure = this.pending.figure;
      const world = this.worldUnderPointer();
      if (world)
        this.dragOffset.set(
          figure.position.x - world.x,
          figure.position.y - world.y,
        );
      else this.dragOffset.set(0, 0);
      this.pending.dragging = true;
      this.held = figure;
      this.held.pickUp();
    }
    if (this.held) this.dragTo();
  };

  private onPointerUp = (): void => {
    const pending = this.pending;
    this.pending = null;
    if (pending && !pending.dragging) {
      // A press that never moved is a click — forward it for gesture detection.
      pending.figure.registerClick();
      return;
    }
    this.releaseHeld();
  };

  private dragTo(): void {
    const world = this.worldUnderPointer();
    if (world && this.held) {
      // Track the cursor at the original grab point; keep the figure's lift so
      // it follows the pointer instead of snapping above it.
      this.held.moveTo(
        world.x + this.dragOffset.x,
        world.y + this.dragOffset.y,
      );
    }
  }

  private releaseHeld(): void {
    if (!this.held) return;
    this.held.drop();
    this.held = null;
  }

  private resolveEntity(object: THREE.Object3D): Entity | null {
    let current: THREE.Object3D | null = object;
    while (current) {
      const entity = current.userData?.entity as Entity | undefined;
      if (entity) return entity;
      current = current.parent;
    }
    return null;
  }

  dispose(): void {
    this.dom.removeEventListener("pointerdown", this.onPointerDown);
    this.dom.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.pending = null;
    this.held = null;
  }
}
