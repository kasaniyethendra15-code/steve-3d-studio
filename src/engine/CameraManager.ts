import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CameraMode, CameraSnapshot, CameraViewPreset } from '../types/studio';

export interface CameraManagerCallbacks {
  onViewChange: (label: string) => void;
  onCameraSwapped: (camera: THREE.Camera) => void;
}

const DEFAULT_PERSP_POS = new THREE.Vector3(6.2, 4.6, 6.8);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.7, 0);

export class CameraManager {
  public readonly perspectiveCamera: THREE.PerspectiveCamera;
  public readonly orthographicCamera: THREE.OrthographicCamera;
  public readonly controls: OrbitControls;

  private activeMode: CameraMode = 'perspective';
  private aspect = 1;
  private orthoHalfHeight = 5;
  private callbacks: CameraManagerCallbacks;
  private domElement: HTMLCanvasElement;

  private handleControlStart: () => void;

  constructor(
    domElement: HTMLCanvasElement,
    width: number,
    height: number,
    callbacks: CameraManagerCallbacks
  ) {
    this.domElement = domElement;
    this.callbacks = callbacks;
    this.aspect = Math.max(width, 1) / Math.max(height, 1);

    this.perspectiveCamera = new THREE.PerspectiveCamera(45, this.aspect, 0.05, 500);
    this.perspectiveCamera.position.copy(DEFAULT_PERSP_POS);

    this.orthographicCamera = new THREE.OrthographicCamera(
      -this.orthoHalfHeight * this.aspect,
      this.orthoHalfHeight * this.aspect,
      this.orthoHalfHeight,
      -this.orthoHalfHeight,
      0.05,
      500
    );
    this.orthographicCamera.position.copy(DEFAULT_PERSP_POS);

    this.controls = new OrbitControls(this.perspectiveCamera, this.domElement);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.4;
    this.controls.maxDistance = 120;
    this.controls.maxPolarAngle = Math.PI - 0.02;

    // Android touchscreen ergonomics:
    // - One-finger drag orbits (short tap selects via Engine pointer tracker).
    // - Two-finger pinch zooms and drags to pan.
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // Desktop ergonomics:
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };

    this.handleControlStart = () => {
      // When user manually orbits away from a named orthographic preset, label it "User"
      if (this.activeMode === 'perspective') {
        this.callbacks.onViewChange('Perspective');
      } else {
        this.callbacks.onViewChange('Ortho');
      }
    };
    this.controls.addEventListener('start', this.handleControlStart);

    this.controls.update();
  }

  public get activeCamera(): THREE.Camera {
    return this.activeMode === 'perspective'
      ? this.perspectiveCamera
      : this.orthographicCamera;
  }

  public get mode(): CameraMode {
    return this.activeMode;
  }

  public setMode(mode: CameraMode): void {
    if (this.activeMode === mode) return;

    const prev = this.activeCamera;
    const distance = prev.position.distanceTo(this.controls.target);

    if (mode === 'orthographic') {
      const fovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
      this.orthoHalfHeight = Math.max(0.5, distance * Math.tan(fovRad / 2));
      this.orthographicCamera.position.copy(prev.position);
      this.orthographicCamera.quaternion.copy(prev.quaternion);
      this.orthographicCamera.zoom = 1;
      this.updateOrthoFrustum();
    } else {
      const halfHeight = this.orthoHalfHeight / Math.max(this.orthographicCamera.zoom, 0.05);
      const fovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
      const newDist = Math.max(0.5, halfHeight / Math.tan(fovRad / 2));
      const dir = new THREE.Vector3()
        .subVectors(this.orthographicCamera.position, this.controls.target)
        .normalize();
      if (dir.lengthSq() === 0) dir.set(1, 0.7, 1).normalize();
      this.perspectiveCamera.position
        .copy(this.controls.target)
        .addScaledVector(dir, newDist);
    }

    this.activeMode = mode;
    this.controls.object = this.activeCamera;
    this.controls.update();

    this.callbacks.onCameraSwapped(this.activeCamera);
    this.callbacks.onViewChange(mode === 'perspective' ? 'Perspective' : 'Ortho');
  }

  public toggleMode(): CameraMode {
    const next: CameraMode = this.activeMode === 'perspective' ? 'orthographic' : 'perspective';
    this.setMode(next);
    return next;
  }

  public setPreset(preset: CameraViewPreset): void {
    const target = this.controls.target.clone();
    const distance = Math.max(this.activeCamera.position.distanceTo(target), 6);

    const offsets: Record<CameraViewPreset, THREE.Vector3> = {
      perspective: DEFAULT_PERSP_POS.clone().sub(DEFAULT_TARGET),
      front: new THREE.Vector3(0, 0, distance),
      back: new THREE.Vector3(0, 0, -distance),
      right: new THREE.Vector3(distance, 0, 0),
      left: new THREE.Vector3(-distance, 0, 0),
      top: new THREE.Vector3(0, distance, 0.001),
      bottom: new THREE.Vector3(0, -distance, 0.001),
    };

    const labels: Record<CameraViewPreset, string> = {
      perspective: 'Perspective',
      front: 'Front',
      back: 'Back',
      right: 'Right',
      left: 'Left',
      top: 'Top',
      bottom: 'Bottom',
    };

    if (preset === 'perspective') {
      this.controls.target.copy(DEFAULT_TARGET);
      this.activeCamera.position.copy(DEFAULT_PERSP_POS);
      if (this.activeMode === 'orthographic') {
        this.orthoHalfHeight = 5;
        this.orthographicCamera.zoom = 1;
        this.updateOrthoFrustum();
      }
    } else {
      this.activeCamera.position.copy(target).add(offsets[preset]);
    }

    this.activeCamera.lookAt(this.controls.target);
    this.controls.update();
    this.callbacks.onViewChange(labels[preset]);
  }

  public focusOn(object: THREE.Object3D | null): void {
    if (!object) {
      this.setPreset('perspective');
      return;
    }

    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) {
      this.controls.target.copy(object.position);
      this.controls.update();
      return;
    }

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.8);
    const fovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
    const fitDistance = (maxDim / (2 * Math.tan(fovRad / 2))) * 2.1;

    const dir = new THREE.Vector3()
      .subVectors(this.activeCamera.position, this.controls.target)
      .normalize();
    if (dir.lengthSq() === 0) dir.set(1, 0.7, 1).normalize();

    this.controls.target.copy(center);
    this.activeCamera.position.copy(center).addScaledVector(dir, fitDistance);

    if (this.activeMode === 'orthographic') {
      this.orthoHalfHeight = Math.max(0.8, maxDim * 1.15);
      this.orthographicCamera.zoom = 1;
      this.updateOrthoFrustum();
    }

    this.controls.update();
  }

  public resize(width: number, height: number): void {
    this.aspect = Math.max(width, 1) / Math.max(height, 1);
    this.perspectiveCamera.aspect = this.aspect;
    this.perspectiveCamera.updateProjectionMatrix();
    this.updateOrthoFrustum();
  }

  private updateOrthoFrustum(): void {
    this.orthographicCamera.left = -this.orthoHalfHeight * this.aspect;
    this.orthographicCamera.right = this.orthoHalfHeight * this.aspect;
    this.orthographicCamera.top = this.orthoHalfHeight;
    this.orthographicCamera.bottom = -this.orthoHalfHeight;
    this.orthographicCamera.updateProjectionMatrix();
  }

  public getSnapshot(): CameraSnapshot {
    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const cam = this.activeCamera;
    const euler = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    return {
      mode: this.activeMode,
      position: {
        x: round3(cam.position.x),
        y: round3(cam.position.y),
        z: round3(cam.position.z),
      },
      rotation: {
        x: round3(THREE.MathUtils.radToDeg(euler.x)),
        y: round3(THREE.MathUtils.radToDeg(euler.y)),
        z: round3(THREE.MathUtils.radToDeg(euler.z)),
      },
      target: {
        x: round3(this.controls.target.x),
        y: round3(this.controls.target.y),
        z: round3(this.controls.target.z),
      },
      fov: round3(this.perspectiveCamera.fov),
      orthoHalfHeight: round3(this.orthoHalfHeight),
      zoom: round3(this.orthographicCamera.zoom),
    };
  }

  public setPosition(pos: Partial<{ x: number; y: number; z: number }>): void {
    const cam = this.activeCamera;
    if (typeof pos.x === 'number' && Number.isFinite(pos.x)) cam.position.x = pos.x;
    if (typeof pos.y === 'number' && Number.isFinite(pos.y)) cam.position.y = pos.y;
    if (typeof pos.z === 'number' && Number.isFinite(pos.z)) cam.position.z = pos.z;
    cam.lookAt(this.controls.target);
    this.controls.update();
  }

  public setRotation(rotDeg: Partial<{ x: number; y: number; z: number }>): void {
    const cam = this.activeCamera;
    const dist = Math.max(cam.position.distanceTo(this.controls.target), 0.5);
    const euler = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    if (typeof rotDeg.x === 'number' && Number.isFinite(rotDeg.x)) {
      euler.x = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(rotDeg.x, -89, 89));
    }
    if (typeof rotDeg.y === 'number' && Number.isFinite(rotDeg.y)) {
      euler.y = THREE.MathUtils.degToRad(rotDeg.y);
    }
    if (typeof rotDeg.z === 'number' && Number.isFinite(rotDeg.z)) {
      euler.z = THREE.MathUtils.degToRad(rotDeg.z);
    }
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(euler).normalize();
    this.controls.target.copy(cam.position).addScaledVector(forward, dist);
    cam.quaternion.setFromEuler(euler);
    this.controls.update();
  }

  public setFov(fov: number): void {
    const clamped = THREE.MathUtils.clamp(fov, 15, 110);
    this.perspectiveCamera.fov = clamped;
    this.perspectiveCamera.updateProjectionMatrix();
  }

  public applySnapshot(snapshot: CameraSnapshot): void {
    this.perspectiveCamera.fov = THREE.MathUtils.clamp(snapshot.fov || 45, 15, 110);
    this.perspectiveCamera.updateProjectionMatrix();

    this.orthoHalfHeight = Math.max(0.5, snapshot.orthoHalfHeight || 5);
    this.orthographicCamera.zoom = Math.max(0.05, snapshot.zoom || 1);
    this.updateOrthoFrustum();

    this.activeMode = snapshot.mode;
    this.controls.target.set(snapshot.target.x, snapshot.target.y, snapshot.target.z);

    const cam = this.activeCamera;
    cam.position.set(snapshot.position.x, snapshot.position.y, snapshot.position.z);
    cam.lookAt(this.controls.target);

    this.controls.object = cam;
    this.controls.update();

    this.callbacks.onCameraSwapped(cam);
    this.callbacks.onViewChange(snapshot.mode === 'perspective' ? 'Perspective' : 'Ortho');
  }

  public update(): void {
    this.controls.update();
  }

  public dispose(): void {
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.dispose();
  }
}
