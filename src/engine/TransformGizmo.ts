import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { SnapSettings, TransformMode, TransformSpace } from '../types/studio';

export interface TransformGizmoCallbacks {
  onDraggingChange: (dragging: boolean) => void;
  onDragStart: (object: THREE.Object3D) => void;
  onObjectChange: (object: THREE.Object3D) => void;
  onDragEnd: (object: THREE.Object3D) => void;
}

export class TransformGizmo {
  public readonly controls: TransformControls;
  private scene: THREE.Scene;
  private helper: THREE.Object3D;
  private mode: TransformMode = 'translate';
  private targetObject: THREE.Object3D | null = null;
  private callbacks: TransformGizmoCallbacks;

  private handleDraggingChanged: (event: { value: unknown }) => void;
  private handleMouseDown: () => void;
  private handleObjectChange: () => void;
  private handleMouseUp: () => void;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    domElement: HTMLCanvasElement,
    callbacks: TransformGizmoCallbacks
  ) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.controls = new TransformControls(camera, domElement);
    this.controls.setMode('translate');
    this.controls.setSpace('world');
    this.updateHandleSize(domElement.clientWidth || window.innerWidth);

    this.helper = this.controls.getHelper();
    this.helper.name = '__transform_gizmo__';
    this.scene.add(this.helper);

    this.handleDraggingChanged = (event) => {
      this.callbacks.onDraggingChange(Boolean(event.value));
    };

    this.handleMouseDown = () => {
      if (this.controls.object) {
        this.callbacks.onDragStart(this.controls.object);
      }
    };

    this.handleObjectChange = () => {
      if (this.controls.object) {
        this.callbacks.onObjectChange(this.controls.object);
      }
    };

    this.handleMouseUp = () => {
      if (this.controls.object) {
        this.callbacks.onDragEnd(this.controls.object);
      }
    };

    this.controls.addEventListener('dragging-changed', this.handleDraggingChanged);
    this.controls.addEventListener('mouseDown', this.handleMouseDown);
    this.controls.addEventListener('objectChange', this.handleObjectChange);
    this.controls.addEventListener('mouseUp', this.handleMouseUp);
  }

  public get isDragging(): boolean {
    return this.controls.dragging;
  }

  public get isHovered(): boolean {
    return this.controls.axis !== null;
  }

  public updateHandleSize(viewportWidth: number): void {
    // Slightly larger gizmo handles on touch/narrow Android screens for easy thumb grabbing.
    const isNarrow = viewportWidth < 768;
    const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    this.controls.setSize(isNarrow || isTouch ? 1.15 : 0.88);
  }

  public setCamera(camera: THREE.Camera): void {
    this.controls.camera = camera;
  }

  public setMode(mode: TransformMode): void {
    this.mode = mode;
    if (mode === 'select') {
      this.controls.detach();
      return;
    }
    this.controls.setMode(mode);
    if (this.targetObject) {
      this.controls.attach(this.targetObject);
    }
  }

  public setSpace(space: TransformSpace): void {
    this.controls.setSpace(space);
  }

  public setSnap(snap: SnapSettings): void {
    if (snap.enabled) {
      this.controls.setTranslationSnap(snap.translateStep);
      this.controls.setRotationSnap(THREE.MathUtils.degToRad(snap.rotateStepDeg));
      this.controls.setScaleSnap(snap.scaleStep);
    } else {
      this.controls.setTranslationSnap(null);
      this.controls.setRotationSnap(null);
      this.controls.setScaleSnap(null);
    }
  }

  public attach(object: THREE.Object3D | null): void {
    this.targetObject = object;
    if (!object || this.mode === 'select') {
      this.controls.detach();
      return;
    }
    this.controls.attach(object);
  }

  public dispose(): void {
    this.controls.removeEventListener('dragging-changed', this.handleDraggingChanged);
    this.controls.removeEventListener('mouseDown', this.handleMouseDown);
    this.controls.removeEventListener('objectChange', this.handleObjectChange);
    this.controls.removeEventListener('mouseUp', this.handleMouseUp);
    this.controls.detach();
    this.scene.remove(this.helper);
    this.controls.dispose();
  }
}
