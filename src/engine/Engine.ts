import * as THREE from 'three';
import { StudioRenderer } from './Renderer';
import { SceneManager } from './SceneManager';
import { CameraManager } from './CameraManager';
import { ObjectManager } from './ObjectManager';
import { SelectionManager } from './SelectionManager';
import { TransformGizmo } from './TransformGizmo';
import { HistoryManager } from './HistoryManager';
import { EditModeManager } from './EditModeManager';
import { DEFAULT_MATERIAL_ID, MaterialManager } from './MaterialManager';
import { AnimationSystem } from './AnimationSystem';
import { exportSceneAsGLTF, importModelFile } from './IOManager';
import type { EditableMesh } from './EditableMesh';
import type {
  AnimationData,
  CameraMode,
  CameraSnapshot,
  CameraViewPreset,
  EditSelectionMode,
  EditSelectionState,
  EngineStats,
  GraphicsQuality,
  HistoryState,
  InteractionMode,
  InterpolationMode,
  LightingPresetId,
  LightType,
  MaterialData,
  ModifierType,
  PrimitiveType,
  RenderResult,
  RenderSettings,
  SceneEnvironmentData,
  SceneLightData,
  SceneObjectData,
  SceneSnapshot,
  SerializedObject,
  SnapSettings,
  TransformMode,
  TransformSpace,
  Vec3,
} from '../types/studio';

export interface EngineCallbacks {
  onObjectsChange: (objects: SceneObjectData[]) => void;
  onSelectionChange: (id: string | null) => void;
  onTransformChange: (id: string, position: Vec3, rotation: Vec3, scale: Vec3) => void;
  onMaterialsChange: (materials: MaterialData[]) => void;
  onLightsChange: (lights: SceneLightData[]) => void;
  onEnvironmentChange: (env: SceneEnvironmentData) => void;
  onAnimationChange: (animation: AnimationData) => void;
  onFrameChange: (frame: number) => void;
  onPlaybackChange: (playing: boolean) => void;
  onCameraStateChange: (camera: CameraSnapshot) => void;
  onViewChange: (label: string) => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onStatsUpdate: (stats: EngineStats) => void;
  onWebglLostChange: (lost: boolean) => void;
  onTransformingChange: (active: boolean) => void;
  onHistoryChange: (history: HistoryState) => void;
  onInteractionModeChange: (mode: InteractionMode) => void;
  onEditSelectionChange: (state: EditSelectionState) => void;
  onSceneMutated: () => void;
  onNotify: (message: string) => void;
}

interface TapCandidate {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  canceled: boolean;
  shiftKey: boolean;
}

export class StudioEngine {
  private container: HTMLElement;
  private renderer: StudioRenderer;
  private sceneManager: SceneManager;
  private cameraManager: CameraManager;
  private objectManager: ObjectManager;
  private materialManager: MaterialManager;
  private animationSystem: AnimationSystem;
  private selectionManager: SelectionManager;
  private editMode: EditModeManager;
  private gizmo: TransformGizmo;
  private history: HistoryManager;
  private callbacks: EngineCallbacks;

  private interactionMode: InteractionMode = 'object';
  private resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private disposed = false;

  // Frame timing for animation delta & throttled stats/camera readouts
  private frameCount = 0;
  private lastStatsTime = performance.now();
  private lastTickTime = performance.now();
  private lastTransformEmit = 0;
  private lastCameraEmitKey = '';

  // Snapshot captured before a gizmo drag or numeric scrub
  private pendingBeforeSnapshot: SceneSnapshot | null = null;
  private pendingActionLabel = 'Transform';

  // Touch/pointer tap-vs-drag tracking
  private activePointers = new Set<number>();
  private tapCandidate: TapCandidate | null = null;
  private gizmoDragging = false;
  private gizmoWasDraggingOnDown = false;

  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handlePointerCancelBound: (e: PointerEvent) => void;
  private handleContextMenuBound: (e: MouseEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.history = new HistoryManager((state) => this.callbacks.onHistoryChange(state), 60);

    this.renderer = new StudioRenderer(container, {
      onContextLost: () => this.callbacks.onWebglLostChange(true),
      onContextRestored: () => {
        this.callbacks.onWebglLostChange(false);
        this.renderer.render(this.sceneManager.scene, this.cameraManager.activeCamera);
      },
    });

    this.sceneManager = new SceneManager();

    this.cameraManager = new CameraManager(
      this.renderer.domElement,
      width,
      height,
      {
        onViewChange: (label) => this.callbacks.onViewChange(label),
        onCameraSwapped: (camera) => {
          this.gizmo.setCamera(camera);
        },
      }
    );

    this.materialManager = new MaterialManager();
    this.animationSystem = new AnimationSystem();
    this.objectManager = new ObjectManager(this.sceneManager.userObjectsGroup, this.materialManager);
    this.selectionManager = new SelectionManager(this.sceneManager.scene);
    this.editMode = new EditModeManager(this.sceneManager.scene);

    this.gizmo = new TransformGizmo(
      this.sceneManager.scene,
      this.cameraManager.activeCamera,
      this.renderer.domElement,
      {
        onDraggingChange: (dragging) => {
          this.gizmoDragging = dragging;
          this.cameraManager.controls.enabled = !dragging;
          this.callbacks.onTransformingChange(dragging);
        },
        onDragStart: (obj) => {
          this.pendingBeforeSnapshot = this.captureSnapshot();
          const modeLabel =
            this.gizmo.controls.mode === 'rotate'
              ? 'Rotate'
              : this.gizmo.controls.mode === 'scale'
                ? 'Scale'
                : 'Move';

          if (this.interactionMode === 'edit' && this.editMode.isActive) {
            this.editMode.beginGizmoTransform();
            this.pendingActionLabel = `${modeLabel} geometry`;
          } else {
            this.pendingActionLabel = `${modeLabel} ${obj.name}`;
          }
        },
        onObjectChange: (obj) => {
          if (this.interactionMode === 'edit' && this.editMode.isActive) {
            if (this.editMode.applyGizmoTransform()) {
              const mesh = this.editMode.mesh;
              const editable = this.editMode.editableMesh;
              if (mesh && editable) {
                this.objectManager.applyEditableMeshGeometry(mesh, editable);
              }
            }
            return;
          }

          this.selectionManager.updateHelper();
          const now = performance.now();
          if (now - this.lastTransformEmit > 32 && obj instanceof THREE.Mesh) {
            this.lastTransformEmit = now;
            this.emitTransform(obj);
          }
        },
        onDragEnd: (obj) => {
          if (this.interactionMode === 'edit' && this.editMode.isActive) {
            this.editMode.endGizmoTransform();
            const mesh = this.editMode.mesh;
            const editable = this.editMode.editableMesh;
            if (mesh && editable) {
              this.objectManager.applyEditableMeshGeometry(mesh, editable);
            }
            this.callbacks.onObjectsChange(this.objectManager.serializeAll());
            if (this.pendingBeforeSnapshot) {
              const after = this.captureSnapshot();
              if (this.history.record(this.pendingActionLabel, this.pendingBeforeSnapshot, after)) {
                this.callbacks.onSceneMutated();
              }
              this.pendingBeforeSnapshot = null;
            }
            return;
          }

          this.selectionManager.updateHelper();
          if (obj instanceof THREE.Mesh) {
            this.emitTransform(obj);
          }
          if (this.pendingBeforeSnapshot) {
            const after = this.captureSnapshot();
            if (this.history.record(this.pendingActionLabel, this.pendingBeforeSnapshot, after)) {
              this.callbacks.onSceneMutated();
            }
            this.pendingBeforeSnapshot = null;
          }
        },
      }
    );

    this.seedStarterCube();

    const canvas = this.renderer.domElement;
    this.handlePointerDownBound = this.handlePointerDown.bind(this);
    this.handlePointerMoveBound = this.handlePointerMove.bind(this);
    this.handlePointerUpBound = this.handlePointerUp.bind(this);
    this.handlePointerCancelBound = this.handlePointerCancel.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => e.preventDefault();

    canvas.addEventListener('pointerdown', this.handlePointerDownBound, { passive: true });
    canvas.addEventListener('pointermove', this.handlePointerMoveBound, { passive: true });
    canvas.addEventListener('pointerup', this.handlePointerUpBound, { passive: true });
    canvas.addEventListener('pointercancel', this.handlePointerCancelBound, { passive: true });
    canvas.addEventListener('contextmenu', this.handleContextMenuBound);

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          this.renderer.resize(w, h);
          this.cameraManager.resize(w, h);
          this.gizmo.updateHandleSize(w);
        }
      }
    });
    this.resizeObserver.observe(this.container);

    this.callbacks.onHistoryChange(this.history.getState());
    this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
    this.emitSceneConfig();
    this.emitCameraState();
    this.startLoop();
  }

  private emitSceneConfig(): void {
    this.callbacks.onMaterialsChange(this.materialManager.listAll());
    this.callbacks.onLightsChange(this.sceneManager.lightManager.listLights());
    this.callbacks.onEnvironmentChange(this.sceneManager.lightManager.getEnvironment());
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.callbacks.onPlaybackChange(this.animationSystem.isPlaying);
  }

  private emitCameraState(): void {
    const snap = this.cameraManager.getSnapshot();
    const key = `${snap.mode}|${snap.position.x},${snap.position.y},${snap.position.z}|${snap.rotation.x},${snap.rotation.y},${snap.rotation.z}|${snap.fov}`;
    if (key !== this.lastCameraEmitKey) {
      this.lastCameraEmitKey = key;
      this.callbacks.onCameraStateChange(snap);
    }
  }

  private seedStarterCube(): void {
    this.objectManager.clearAll();
    const starterCube = this.objectManager.addPrimitive('cube', {
      position: { x: 0, y: 0.7, z: 0 },
    });
    this.selectObjectByMesh(starterCube);
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
  }

  private captureSnapshot(): SceneSnapshot {
    return {
      objects: this.objectManager.serializeAllForStorage(),
      materials: this.materialManager.listAll(),
      lights: this.sceneManager.lightManager.listLights(),
      environment: this.sceneManager.lightManager.getEnvironment(),
      animation: this.animationSystem.getData(),
      selectedId: this.selectionManager.selectedId,
    };
  }

  private applySnapshot(snapshot: SceneSnapshot): void {
    const wasEditingId =
      this.interactionMode === 'edit' && this.editMode.mesh
        ? (this.editMode.mesh.userData.studioId as string)
        : null;

    if (snapshot.materials) {
      this.materialManager.loadAll(snapshot.materials);
    }
    if (snapshot.lights) {
      this.sceneManager.lightManager.loadLights(snapshot.lights);
    }
    if (snapshot.environment) {
      this.sceneManager.lightManager.setEnvironment(snapshot.environment);
    }
    if (snapshot.animation) {
      this.animationSystem.load(snapshot.animation);
    }
    this.emitSceneConfig();

    this.gizmo.attach(null);
    this.selectionManager.select(null);
    this.objectManager.loadSnapshot(snapshot.objects);

    const nextSelected = snapshot.selectedId
      ? this.objectManager.getById(snapshot.selectedId)
      : null;

    if (wasEditingId && snapshot.selectedId === wasEditingId && nextSelected) {
      const editable = this.objectManager.ensureEditableMesh(wasEditingId);
      if (editable) {
        this.selectionManager.select(nextSelected);
        this.editMode.refreshMesh(nextSelected, editable);
        this.gizmo.attach(
          this.editMode.getActiveSelectionCount() > 0 ? this.editMode.pivotProxy : null
        );
        this.callbacks.onSelectionChange(wasEditingId);
        this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
        this.callbacks.onObjectsChange(this.objectManager.serializeAll());
        return;
      }
    }

    if (this.interactionMode === 'edit') {
      this.exitEditModeInternal();
    }

    this.selectObjectByMesh(nextSelected && nextSelected.visible ? nextSelected : null);
    if (nextSelected && !nextSelected.visible) {
      this.callbacks.onSelectionChange(snapshot.selectedId);
    }
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
  }

  private recordMutation(label: string, before: SceneSnapshot): void {
    const after = this.captureSnapshot();
    if (this.history.record(label, before, after)) {
      this.callbacks.onSceneMutated();
    }
  }

  private emitTransform(mesh: THREE.Mesh): void {
    const data = this.objectManager.serialize(mesh);
    this.callbacks.onTransformChange(data.id, data.position, data.rotation, data.scale);
  }

  private handlePointerDown(event: PointerEvent): void {
    this.activePointers.add(event.pointerId);
    this.gizmoWasDraggingOnDown = this.gizmoDragging || this.gizmo.isHovered;

    if (this.activePointers.size > 1) {
      if (this.tapCandidate) {
        this.tapCandidate.canceled = true;
      }
      return;
    }

    if (event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }

    if (this.gizmoWasDraggingOnDown) {
      this.tapCandidate = null;
      return;
    }

    this.tapCandidate = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      canceled: false,
      shiftKey: event.shiftKey,
    };
  }

  private handlePointerMove(event: PointerEvent): void {
    if (!this.tapCandidate || this.tapCandidate.pointerId !== event.pointerId) return;
    if (this.gizmoDragging) {
      this.tapCandidate.canceled = true;
      return;
    }
    const dx = event.clientX - this.tapCandidate.startX;
    const dy = event.clientY - this.tapCandidate.startY;
    if (dx * dx + dy * dy > 64) {
      this.tapCandidate.canceled = true;
    }
  }

  private handlePointerUp(event: PointerEvent): void {
    this.activePointers.delete(event.pointerId);
    const candidate = this.tapCandidate;
    if (!candidate || candidate.pointerId !== event.pointerId) return;
    this.tapCandidate = null;

    if (candidate.canceled || this.gizmoDragging || this.gizmoWasDraggingOnDown) {
      return;
    }

    const elapsed = performance.now() - candidate.startTime;
    if (elapsed > 340) return;

    if (this.interactionMode === 'edit' && this.editMode.isActive) {
      this.editMode.pick(
        event.clientX,
        event.clientY,
        this.renderer.domElement,
        this.cameraManager.activeCamera,
        candidate.shiftKey
      );
      this.syncEditGizmo();
      this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
      return;
    }

    const hit = this.selectionManager.pick(
      event.clientX,
      event.clientY,
      this.renderer.domElement,
      this.cameraManager.activeCamera,
      this.objectManager.getSelectableMeshes()
    );

    this.selectObjectByMesh(hit);
  }

  private handlePointerCancel(event: PointerEvent): void {
    this.activePointers.delete(event.pointerId);
    if (this.tapCandidate && this.tapCandidate.pointerId === event.pointerId) {
      this.tapCandidate = null;
    }
    if (this.gizmoDragging && this.activePointers.size === 0) {
      this.gizmo.controls.pointerUp(null);
    }
  }

  private selectObjectByMesh(mesh: THREE.Mesh | null): void {
    this.selectionManager.select(mesh);
    if (this.interactionMode === 'object') {
      this.gizmo.attach(mesh);
    }
    this.callbacks.onSelectionChange(this.selectionManager.selectedId);
  }

  private syncEditGizmo(): void {
    if (this.editMode.getActiveSelectionCount() > 0 && this.editMode.updatePivotProxy()) {
      this.gizmo.attach(this.editMode.pivotProxy);
    } else {
      this.gizmo.attach(null);
    }
  }

  private exitEditModeInternal(): void {
    this.editMode.exit();
    this.interactionMode = 'object';
    this.callbacks.onInteractionModeChange('object');
    this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
  }

  // ---- Interaction Mode & Edit Mode Operations ----

  public setInteractionMode(mode: InteractionMode): void {
    if (this.interactionMode === mode) return;

    if (mode === 'edit') {
      const selectedId = this.selectionManager.selectedId;
      const mesh = this.objectManager.getById(selectedId);
      if (!selectedId || !mesh || !mesh.visible) {
        this.callbacks.onNotify('Select a visible object to enter Edit Mode');
        return;
      }

      const editable = this.objectManager.ensureEditableMesh(selectedId);
      if (!editable) return;

      this.interactionMode = 'edit';
      this.gizmo.attach(null);
      this.selectionManager.select(null);
      // Keep selection id synced in store while hiding object BoxHelper
      this.callbacks.onSelectionChange(selectedId);
      this.editMode.enter(mesh, editable);
      this.callbacks.onInteractionModeChange('edit');
      this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.callbacks.onNotify(`Edit Mode: ${mesh.name}`);
      return;
    }

    // Return to Object Mode
    const mesh = this.editMode.mesh;
    this.exitEditModeInternal();
    this.selectObjectByMesh(mesh);
    this.callbacks.onNotify('Object Mode');
  }

  public setEditSelectionMode(mode: EditSelectionMode): void {
    this.editMode.setSelectionMode(mode);
    this.syncEditGizmo();
    this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
  }

  public setEditMultiSelect(enabled: boolean): void {
    this.editMode.setMultiSelect(enabled);
    this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
  }

  public selectAllEditElements(): void {
    if (this.interactionMode !== 'edit' || !this.editMode.isActive) return;
    this.editMode.selectAll();
    this.syncEditGizmo();
    this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
  }

  private commitEditableMeshMutation(
    label: string,
    before: SceneSnapshot,
    mesh: THREE.Mesh,
    editable: EditableMesh
  ): void {
    this.objectManager.applyEditableMeshGeometry(mesh, editable);
    this.editMode.refreshMesh(mesh, editable);
    this.syncEditGizmo();
    this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    this.recordMutation(label, before);
  }

  public extrudeSelected(distance = 0.45): void {
    if (this.interactionMode !== 'edit' || !this.editMode.isActive) return;
    const mesh = this.editMode.mesh!;
    const editable = this.editMode.editableMesh!;
    const state = this.editMode.getSelectionState();

    let targetFaces = state.faces;
    if (state.mode !== 'face' || targetFaces.length === 0) {
      this.callbacks.onNotify('Select one or more faces to extrude');
      return;
    }

    const before = this.captureSnapshot();
    const extruded = editable.extrudeFaces(targetFaces, distance);
    if (extruded.length === 0) return;

    this.editMode.setFaceSelection(extruded);
    this.commitEditableMeshMutation(`Extrude ${mesh.name}`, before, mesh, editable);
    this.callbacks.onNotify(`Extruded ${extruded.length} face${extruded.length === 1 ? '' : 's'}`);
  }

  public insetSelected(amount = 0.28): void {
    if (this.interactionMode !== 'edit' || !this.editMode.isActive) return;
    const mesh = this.editMode.mesh!;
    const editable = this.editMode.editableMesh!;
    const state = this.editMode.getSelectionState();

    if (state.mode !== 'face' || state.faces.length === 0) {
      this.callbacks.onNotify('Select one or more faces to inset');
      return;
    }

    const before = this.captureSnapshot();
    const inner = editable.insetFaces(state.faces, amount);
    if (inner.length === 0) return;

    this.editMode.setFaceSelection(inner);
    this.commitEditableMeshMutation(`Inset ${mesh.name}`, before, mesh, editable);
    this.callbacks.onNotify(`Inset ${inner.length} face${inner.length === 1 ? '' : 's'}`);
  }

  public bevelSelected(amount = 0.22): void {
    if (this.interactionMode !== 'edit' || !this.editMode.isActive) return;
    const mesh = this.editMode.mesh!;
    const editable = this.editMode.editableMesh!;
    const state = this.editMode.getSelectionState();

    if (this.editMode.getActiveSelectionCount() === 0) {
      this.callbacks.onNotify(`Select ${state.mode}s to bevel`);
      return;
    }

    const before = this.captureSnapshot();
    const result = editable.bevel(state.mode, state, amount);
    if (state.mode === 'face' && result.faces.length > 0) {
      this.editMode.setFaceSelection(result.faces);
    } else {
      this.editMode.clearSelection();
    }

    this.commitEditableMeshMutation(`Bevel ${mesh.name}`, before, mesh, editable);
    this.callbacks.onNotify(`Beveled ${state.mode} selection`);
  }

  public mergeSelectedVertices(): void {
    if (this.interactionMode !== 'edit' || !this.editMode.isActive) return;
    const mesh = this.editMode.mesh!;
    const editable = this.editMode.editableMesh!;
    const verts = this.editMode.getSelectedVertexIndices();

    if (verts.length < 2) {
      this.callbacks.onNotify('Select 2+ vertices (or an edge/face) to merge');
      return;
    }

    const before = this.captureSnapshot();
    const mergedIdx = editable.mergeVertices(verts);
    if (mergedIdx === null) return;

    if (this.editMode.getSelectionMode() === 'vertex') {
      this.editMode.setVertexSelection([mergedIdx]);
    } else {
      this.editMode.clearSelection();
    }

    this.commitEditableMeshMutation(`Merge ${verts.length} vertices`, before, mesh, editable);
    this.callbacks.onNotify(`Merged ${verts.length} vertices`);
  }

  public deleteSelectedGeometry(): void {
    if (this.interactionMode !== 'edit' || !this.editMode.isActive) return;
    const mesh = this.editMode.mesh!;
    const editable = this.editMode.editableMesh!;
    const state = this.editMode.getSelectionState();

    if (this.editMode.getActiveSelectionCount() === 0) {
      this.callbacks.onNotify(`Select ${state.mode}s to delete`);
      return;
    }

    const before = this.captureSnapshot();
    const changed = editable.deleteElements(state.mode, state);
    if (!changed) return;

    this.editMode.clearSelection();
    this.commitEditableMeshMutation(`Delete ${state.mode}s`, before, mesh, editable);
    this.callbacks.onNotify(`Deleted selected ${state.mode}s`);
  }

  // ---- History (Undo / Redo) ----

  public undo(): void {
    const result = this.history.undo();
    if (!result) return;
    this.applySnapshot(result.snapshot);
    this.callbacks.onSceneMutated();
    this.callbacks.onNotify(`Undo: ${result.label}`);
  }

  public redo(): void {
    const result = this.history.redo();
    if (!result) return;
    this.applySnapshot(result.snapshot);
    this.callbacks.onSceneMutated();
    this.callbacks.onNotify(`Redo: ${result.label}`);
  }

  public beginTransformBatch(label = 'Transform'): void {
    if (!this.pendingBeforeSnapshot) {
      this.pendingBeforeSnapshot = this.captureSnapshot();
      this.pendingActionLabel = label;
    }
  }

  public endTransformBatch(): void {
    if (!this.pendingBeforeSnapshot) return;
    this.recordMutation(this.pendingActionLabel, this.pendingBeforeSnapshot);
    this.pendingBeforeSnapshot = null;
  }

  // ---- Project Persistence API ----

  public getProjectObjects(): SerializedObject[] {
    return this.objectManager.serializeAllForStorage();
  }

  public getMaterials(): MaterialData[] {
    return this.materialManager.listAll();
  }

  public getLights(): SceneLightData[] {
    return this.sceneManager.lightManager.listLights();
  }

  public getEnvironment(): SceneEnvironmentData {
    return this.sceneManager.lightManager.getEnvironment();
  }

  public getAnimation(): AnimationData {
    return this.animationSystem.getData();
  }

  public getCameraSnapshot(): CameraSnapshot {
    return this.cameraManager.getSnapshot();
  }

  public loadProjectData(
    objects: SerializedObject[],
    camera?: CameraSnapshot,
    materials?: MaterialData[],
    lights?: SceneLightData[],
    environment?: SceneEnvironmentData,
    animation?: AnimationData
  ): void {
    if (this.interactionMode === 'edit') {
      this.exitEditModeInternal();
    }
    this.animationSystem.setPlaying(false);
    this.history.clear();
    this.gizmo.attach(null);
    this.selectionManager.select(null);

    if (materials && materials.length > 0) {
      this.materialManager.loadAll(materials);
    } else {
      this.materialManager.resetToDefault();
    }

    if (environment) {
      this.sceneManager.lightManager.setEnvironment(environment);
    } else {
      this.sceneManager.lightManager.applyPreset('studio');
    }

    if (lights && lights.length > 0) {
      this.sceneManager.lightManager.loadLights(lights);
    }

    if (animation) {
      this.animationSystem.load(animation);
    } else {
      this.animationSystem.reset();
    }

    this.objectManager.loadSnapshot(objects);
    const first = objects.length > 0 ? this.objectManager.getById(objects[0].id) : null;
    this.selectObjectByMesh(first);
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    this.emitSceneConfig();

    if (camera) {
      this.cameraManager.applySnapshot(camera);
      this.callbacks.onCameraModeChange(camera.mode);
    } else {
      this.cameraManager.setPreset('perspective');
    }
    this.emitCameraState();
  }

  public resetScene(withStarterCube = true): void {
    if (this.interactionMode === 'edit') {
      this.exitEditModeInternal();
    }
    this.animationSystem.reset();
    this.history.clear();
    this.gizmo.attach(null);
    this.selectionManager.select(null);
    this.materialManager.resetToDefault();
    this.sceneManager.lightManager.applyPreset('studio');
    if (withStarterCube) {
      this.seedStarterCube();
    } else {
      this.objectManager.clearAll();
      this.callbacks.onSelectionChange(null);
      this.callbacks.onObjectsChange([]);
    }
    this.cameraManager.setPreset('perspective');
    this.callbacks.onCameraModeChange(this.cameraManager.mode);
    this.emitSceneConfig();
    this.emitCameraState();
  }

  // ---- Animation Timeline API (Milestone 6) ----

  private applyEvaluatedAnimationFrame(useFractional: boolean): void {
    const poses = this.animationSystem.evaluateAll(useFractional);
    for (const pose of poses) {
      const mesh = this.objectManager.setTransform(pose.objectId, {
        position: pose.position,
        rotation: pose.rotation,
        scale: pose.scale,
      });
      if (!mesh) continue;
      if (this.selectionManager.selectedId === pose.objectId) {
        this.selectionManager.updateHelper();
        this.emitTransform(mesh);
      }
      if (this.interactionMode === 'edit' && this.editMode.mesh === mesh) {
        this.editMode.syncTransform();
      }
    }
  }

  public togglePlayback(): void {
    const playing = this.animationSystem.togglePlay();
    this.lastTickTime = performance.now();
    this.callbacks.onPlaybackChange(playing);
  }

  public setPlaying(playing: boolean): void {
    this.animationSystem.setPlaying(playing);
    this.lastTickTime = performance.now();
    this.callbacks.onPlaybackChange(playing);
  }

  public setFrame(frame: number): void {
    const clamped = this.animationSystem.setFrame(frame);
    this.applyEvaluatedAnimationFrame(false);
    this.callbacks.onFrameChange(clamped);
  }

  public stepFrame(delta: number): void {
    this.setPlaying(false);
    const next = this.animationSystem.stepFrame(delta);
    this.applyEvaluatedAnimationFrame(false);
    this.callbacks.onFrameChange(next);
  }

  public setAnimationFps(fps: number): void {
    this.animationSystem.setFps(fps);
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.callbacks.onSceneMutated();
  }

  public setAnimationRange(startFrame: number, endFrame: number): void {
    this.animationSystem.setRange(startFrame, endFrame);
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.callbacks.onSceneMutated();
  }

  public setAnimationLoop(loop: boolean): void {
    this.animationSystem.setLoop(loop);
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.callbacks.onSceneMutated();
  }

  public insertKeyframe(interpolation: InterpolationMode): void {
    const id = this.selectionManager.selectedId;
    const mesh = this.objectManager.getById(id);
    if (!id || !mesh) {
      this.callbacks.onNotify('Select an object to insert a keyframe');
      return;
    }

    const before = this.captureSnapshot();
    const data = this.objectManager.serialize(mesh);
    const frame = this.animationSystem.currentFrame;
    this.animationSystem.insertKeyframe(
      id,
      frame,
      {
        position: data.position,
        rotation: data.rotation,
        scale: data.scale,
      },
      interpolation
    );
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.recordMutation(`Keyframe ${mesh.name} @ F${frame}`, before);
    this.callbacks.onNotify(`Keyframe set on ${mesh.name} @ F${frame}`);
  }

  public deleteKeyframe(): void {
    const id = this.selectionManager.selectedId;
    if (!id) return;
    const frame = this.animationSystem.currentFrame;
    const before = this.captureSnapshot();
    if (!this.animationSystem.deleteKeyframe(id, frame)) {
      this.callbacks.onNotify('No keyframe at current frame');
      return;
    }
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.recordMutation(`Delete keyframe @ F${frame}`, before);
    this.callbacks.onNotify(`Deleted keyframe @ F${frame}`);
  }

  public setKeyframeInterpolation(interpolation: InterpolationMode): void {
    const id = this.selectionManager.selectedId;
    if (!id) return;
    const frame = this.animationSystem.currentFrame;
    if (this.animationSystem.setKeyframeInterpolationAtFrame(id, frame, interpolation)) {
      this.callbacks.onAnimationChange(this.animationSystem.getData());
      this.callbacks.onSceneMutated();
      this.callbacks.onNotify(`Interpolation: ${interpolation.replace(/_/g, ' ')}`);
    }
  }

  // ---- Materials API ----

  public createMaterialAndAssign(objectId: string | null): MaterialData {
    const before = this.captureSnapshot();
    const mat = this.materialManager.createMaterial();
    if (objectId) {
      this.objectManager.assignMaterial(objectId, mat.id);
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    }
    this.callbacks.onMaterialsChange(this.materialManager.listAll());
    this.recordMutation(`New material ${mat.name}`, before);
    this.callbacks.onNotify(`Created ${mat.name}`);
    return mat;
  }

  public duplicateMaterialAndAssign(materialId: string, objectId: string | null): void {
    const before = this.captureSnapshot();
    const mat = this.materialManager.duplicateMaterial(materialId);
    if (!mat) return;
    if (objectId) {
      this.objectManager.assignMaterial(objectId, mat.id);
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    }
    this.callbacks.onMaterialsChange(this.materialManager.listAll());
    this.recordMutation(`Clone ${mat.name}`, before);
    this.callbacks.onNotify(`Duplicated ${mat.name}`);
  }

  public assignMaterial(objectId: string, materialId: string): void {
    const before = this.captureSnapshot();
    if (this.objectManager.assignMaterial(objectId, materialId)) {
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation('Assign material', before);
    }
  }

  public updateMaterial(
    materialId: string,
    partial: Partial<Omit<MaterialData, 'id'>>,
    recordUndo = false
  ): void {
    const before = recordUndo ? this.captureSnapshot() : null;
    if (this.materialManager.updateMaterial(materialId, partial)) {
      this.callbacks.onMaterialsChange(this.materialManager.listAll());
      this.callbacks.onSceneMutated();
      if (before) {
        this.recordMutation('Edit material', before);
      }
    }
  }

  public deleteMaterial(materialId: string): void {
    if (materialId === DEFAULT_MATERIAL_ID) {
      this.callbacks.onNotify('Default material cannot be deleted');
      return;
    }
    const before = this.captureSnapshot();
    this.objectManager.reassignMaterial(materialId, DEFAULT_MATERIAL_ID);
    if (this.materialManager.deleteMaterial(materialId)) {
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.callbacks.onMaterialsChange(this.materialManager.listAll());
      this.recordMutation('Delete material', before);
      this.callbacks.onNotify('Material deleted (assigned to Studio Clay)');
    }
  }

  // ---- Lighting & Environment API ----

  public applyLightingPreset(presetId: LightingPresetId): void {
    const before = this.captureSnapshot();
    this.sceneManager.lightManager.applyPreset(presetId);
    this.callbacks.onLightsChange(this.sceneManager.lightManager.listLights());
    this.callbacks.onEnvironmentChange(this.sceneManager.lightManager.getEnvironment());
    this.recordMutation(`Preset: ${presetId}`, before);
    this.callbacks.onNotify(`Lighting preset applied`);
  }

  public updateEnvironment(partial: Partial<SceneEnvironmentData>): void {
    const env = this.sceneManager.lightManager.setEnvironment(partial);
    this.callbacks.onEnvironmentChange(env);
    this.callbacks.onSceneMutated();
  }

  public addLight(type: LightType): SceneLightData {
    const before = this.captureSnapshot();
    const light = this.sceneManager.lightManager.addLight(type);
    this.callbacks.onLightsChange(this.sceneManager.lightManager.listLights());
    this.recordMutation(`Add ${light.name}`, before);
    this.callbacks.onNotify(`Added ${light.name}`);
    return light;
  }

  public updateLight(
    id: string,
    partial: Partial<Omit<SceneLightData, 'id' | 'type'>>
  ): void {
    if (this.sceneManager.lightManager.updateLight(id, partial)) {
      this.callbacks.onLightsChange(this.sceneManager.lightManager.listLights());
      this.callbacks.onSceneMutated();
    }
  }

  public deleteLight(id: string): void {
    const before = this.captureSnapshot();
    if (this.sceneManager.lightManager.deleteLight(id)) {
      this.callbacks.onLightsChange(this.sceneManager.lightManager.listLights());
      this.recordMutation('Delete light', before);
      this.callbacks.onNotify('Light deleted');
    }
  }

  public setLightHelpersVisible(visible: boolean): void {
    this.sceneManager.lightManager.setHelpersVisible(visible);
  }

  // ---- Active Camera Explicit Controls ----

  public setCameraPosition(pos: Partial<Vec3>): void {
    this.cameraManager.setPosition(pos);
    this.emitCameraState();
    this.callbacks.onSceneMutated();
  }

  public setCameraRotation(rot: Partial<Vec3>): void {
    this.cameraManager.setRotation(rot);
    this.emitCameraState();
    this.callbacks.onSceneMutated();
  }

  public setCameraFov(fov: number): void {
    this.cameraManager.setFov(fov);
    this.emitCameraState();
    this.callbacks.onSceneMutated();
  }

  // ---- Import / Export & Final Rendering API (Milestone 7) ----

  public async importModel(file: File): Promise<number> {
    const entries = await importModelFile(file);
    if (entries.length === 0) {
      throw new Error('No valid mesh geometry found in file.');
    }

    if (this.interactionMode === 'edit') {
      this.exitEditModeInternal();
    }

    const before = this.captureSnapshot();
    let lastMesh: THREE.Mesh | null = null;

    for (const entry of entries) {
      let matId = DEFAULT_MATERIAL_ID;
      if (entry.material) {
        const createdMat = this.materialManager.createMaterial(entry.material);
        matId = createdMat.id;
      }

      const mesh = this.objectManager.addPrimitive('cube', {
        name: entry.name,
        position: entry.position,
        rotationDeg: entry.rotationDeg,
        scale: entry.scale,
        materialId: matId,
        meshData: entry.meshData,
      });
      lastMesh = mesh;
    }

    if (lastMesh) {
      this.selectObjectByMesh(lastMesh);
      this.cameraManager.focusOn(lastMesh);
    }

    this.callbacks.onMaterialsChange(this.materialManager.listAll());
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    this.recordMutation(`Import ${file.name}`, before);
    this.callbacks.onNotify(`Imported ${entries.length} mesh${entries.length === 1 ? '' : 'es'}`);
    return entries.length;
  }

  public async exportModel(binary: boolean, filename: string): Promise<void> {
    if (this.objectManager.getCount() === 0) {
      this.callbacks.onNotify('Scene is empty — add an object first');
      return;
    }
    const { byteSize, filename: outName } = await exportSceneAsGLTF(
      this.sceneManager.userObjectsGroup,
      { binary, filename }
    );
    const kb = Math.max(1, Math.round(byteSize / 1024));
    this.callbacks.onNotify(`Exported ${outName} (${kb} KB)`);
  }

  /**
   * Renders a clean offline final image using the existing WebGL2 context (Android-safe:
   * never spawns an extra WebGL context), hides all editor helpers/gizmos/grid,
   * optionally adds soft AO hemisphere fill & transparent alpha background, and restores
   * viewport state immediately afterward.
   */
  public renderFinalImage(settings: RenderSettings): RenderResult {
    const startTime = performance.now();
    const gl = this.renderer.webgl;
    const prevWidth = this.container.clientWidth || 1;
    const prevHeight = this.container.clientHeight || 1;
    const prevPixelRatio = gl.getPixelRatio();
    const prevShadowEnabled = gl.shadowMap.enabled;
    const prevBg = this.sceneManager.scene.background;
    const prevFog = this.sceneManager.scene.fog;
    const prevHelpersVis = this.sceneManager.helpersGroup.visible;
    const prevLightHelpersVis = this.sceneManager.lightManager.areHelpersVisible();
    const prevGizmoVis = this.gizmo.controls.getHelper().visible;
    const prevClearAlpha = gl.getClearAlpha();
    const prevQuality = this.renderer.getQuality();

    // Hide selection box, light helpers, grid, axes, and transform gizmo during final render
    const selBox = this.sceneManager.scene.getObjectByName('__selection_box__');
    const prevSelVis = selBox ? selBox.visible : false;
    const editOverlay = this.sceneManager.scene.getObjectByName('__edit_mode_overlay__');
    const prevEditVis = editOverlay ? editOverlay.visible : false;

    this.sceneManager.helpersGroup.visible = false;
    this.sceneManager.lightManager.setHelpersVisible(false);
    this.gizmo.controls.getHelper().visible = false;
    if (selBox) selBox.visible = false;
    if (editOverlay) editOverlay.visible = false;

    // Optional soft ambient occlusion approximation (hemisphere bounce fill)
    let aoLight: THREE.HemisphereLight | null = null;
    if (settings.aoApproximation) {
      aoLight = new THREE.HemisphereLight(0xf4f7fc, 0x262930, 0.55);
      this.sceneManager.scene.add(aoLight);
    }

    // Shadows override for final render quality
    gl.shadowMap.enabled = settings.shadows;
    gl.shadowMap.needsUpdate = true;
    this.sceneManager.lightManager.setQuality(settings.shadows ? 'high' : 'low');

    // Transparent background (PNG cutouts)
    if (settings.transparentBg && settings.format === 'png') {
      this.sceneManager.scene.background = null;
      this.sceneManager.scene.fog = null;
      gl.setClearAlpha(0);
    }

    // Temporarily match camera aspect ratio to exact requested output resolution
    const renderW = Math.max(256, Math.min(3840, Math.round(settings.width)));
    const renderH = Math.max(256, Math.min(3840, Math.round(settings.height)));
    gl.setPixelRatio(1);
    gl.setSize(renderW, renderH, false);
    this.cameraManager.resize(renderW, renderH);

    // Final render pass
    gl.render(this.sceneManager.scene, this.cameraManager.activeCamera);
    const mime = settings.format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = gl.domElement.toDataURL(mime, settings.format === 'jpeg' ? 0.92 : undefined);

    // Restore interactive real-time viewport immediately
    if (aoLight) {
      this.sceneManager.scene.remove(aoLight);
      aoLight.dispose();
    }
    this.sceneManager.scene.background = prevBg;
    this.sceneManager.scene.fog = prevFog;
    gl.setClearAlpha(prevClearAlpha);
    gl.shadowMap.enabled = prevShadowEnabled;
    this.sceneManager.lightManager.setQuality(prevQuality);
    this.sceneManager.helpersGroup.visible = prevHelpersVis;
    this.sceneManager.lightManager.setHelpersVisible(prevLightHelpersVis);
    this.gizmo.controls.getHelper().visible = prevGizmoVis;
    if (selBox) selBox.visible = prevSelVis;
    if (editOverlay) editOverlay.visible = prevEditVis;

    gl.setPixelRatio(prevPixelRatio);
    gl.setSize(prevWidth, prevHeight, false);
    this.cameraManager.resize(prevWidth, prevHeight);
    gl.render(this.sceneManager.scene, this.cameraManager.activeCamera);

    const elapsedMs = Math.max(1, Math.round(performance.now() - startTime));
    const commaIdx = dataUrl.indexOf(',');
    const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
    const byteSizeEstimate = Math.round((base64Len * 3) / 4);

    return {
      dataUrl,
      width: renderW,
      height: renderH,
      format: settings.format,
      elapsedMs,
      byteSizeEstimate,
    };
  }

  // ---- Non-Destructive Modifier Stack API (Milestone 5) ----

  public addModifier(objectId: string, type: ModifierType): void {
    const before = this.captureSnapshot();
    const added = this.objectManager.addModifier(objectId, type);
    if (!added) return;
    if (this.selectionManager.selectedId === objectId) {
      this.selectionManager.updateHelper();
    }
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    this.recordMutation(`Add ${type} modifier`, before);
    this.callbacks.onNotify(`Added ${type} modifier`);
  }

  public updateModifier(
    objectId: string,
    modId: string,
    patch: Partial<{ enabled: boolean; params: Record<string, unknown> }>,
    recordUndo = false
  ): void {
    const before = recordUndo ? this.captureSnapshot() : null;
    if (this.objectManager.updateModifier(objectId, modId, patch)) {
      if (this.selectionManager.selectedId === objectId) {
        this.selectionManager.updateHelper();
      }
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.callbacks.onSceneMutated();
      if (before) {
        this.recordMutation('Edit modifier', before);
      }
    }
  }

  public moveModifier(objectId: string, modId: string, direction: 'up' | 'down'): void {
    const before = this.captureSnapshot();
    if (this.objectManager.moveModifier(objectId, modId, direction)) {
      if (this.selectionManager.selectedId === objectId) {
        this.selectionManager.updateHelper();
      }
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation('Reorder modifier', before);
    }
  }

  public deleteModifier(objectId: string, modId: string): void {
    const before = this.captureSnapshot();
    if (this.objectManager.deleteModifier(objectId, modId)) {
      if (this.selectionManager.selectedId === objectId) {
        this.selectionManager.updateHelper();
      }
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation('Remove modifier', before);
      this.callbacks.onNotify('Modifier removed');
    }
  }

  public applyModifier(objectId: string, modId: string): void {
    const before = this.captureSnapshot();
    if (this.objectManager.applyModifier(objectId, modId)) {
      if (this.selectionManager.selectedId === objectId) {
        this.selectionManager.updateHelper();
      }
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation('Apply modifier', before);
      this.callbacks.onNotify('Modifier applied to base mesh');
    }
  }

  // ---- Object & Hierarchy API ----

  public addPrimitive(type: PrimitiveType): SceneObjectData {
    if (this.interactionMode === 'edit') {
      this.exitEditModeInternal();
    }
    const before = this.captureSnapshot();
    const mesh = this.objectManager.addPrimitive(type);
    this.selectObjectByMesh(mesh);
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    this.recordMutation(`Add ${mesh.name}`, before);
    this.callbacks.onNotify(`Added ${mesh.name}`);
    return this.objectManager.serialize(mesh);
  }

  public selectObject(id: string | null): void {
    if (this.interactionMode === 'edit') {
      const targetMesh = this.objectManager.getById(id);
      if (targetMesh && targetMesh.visible && id) {
        const editable = this.objectManager.ensureEditableMesh(id);
        if (editable) {
          this.editMode.enter(targetMesh, editable);
          this.gizmo.attach(null);
          this.callbacks.onSelectionChange(id);
          this.callbacks.onEditSelectionChange(this.editMode.getSelectionState());
          return;
        }
      }
      this.exitEditModeInternal();
    }

    const mesh = this.objectManager.getById(id);
    if (mesh && !mesh.visible) {
      this.callbacks.onNotify('Unhide object to transform it');
    }
    this.selectObjectByMesh(mesh);
  }

  public duplicateSelected(): void {
    if (this.interactionMode === 'edit') return;
    const id = this.selectionManager.selectedId;
    if (!id) return;
    const before = this.captureSnapshot();
    const clone = this.objectManager.duplicateObject(id);
    if (!clone) return;
    const cloneId = clone.userData.studioId as string;
    this.animationSystem.duplicateTrack(id, cloneId);
    this.selectObjectByMesh(clone);
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    this.callbacks.onAnimationChange(this.animationSystem.getData());
    this.recordMutation(`Clone ${clone.name}`, before);
    this.callbacks.onNotify(`Duplicated ${clone.name}`);
  }

  public deleteObject(id: string): void {
    const mesh = this.objectManager.getById(id);
    if (!mesh) return;
    if (this.interactionMode === 'edit' && this.editMode.mesh === mesh) {
      this.exitEditModeInternal();
    }
    const before = this.captureSnapshot();
    const label = mesh.name;
    if (this.selectionManager.selectedId === id) {
      this.selectObjectByMesh(null);
    }
    if (this.objectManager.deleteObject(id)) {
      this.animationSystem.removeObjectTrack(id);
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.callbacks.onAnimationChange(this.animationSystem.getData());
      this.recordMutation(`Delete ${label}`, before);
      this.callbacks.onNotify(`Deleted ${label}`);
    }
  }

  public deleteSelected(): void {
    if (this.interactionMode === 'edit') {
      this.deleteSelectedGeometry();
      return;
    }
    const id = this.selectionManager.selectedId;
    if (!id) return;
    this.deleteObject(id);
  }

  public renameObject(id: string, name: string): void {
    const mesh = this.objectManager.getById(id);
    if (!mesh || mesh.name === name.trim()) return;
    const before = this.captureSnapshot();
    if (this.objectManager.renameObject(id, name)) {
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation(`Rename ${name.trim()}`, before);
    }
  }

  public setParent(childId: string, parentId: string | null): void {
    const child = this.objectManager.getById(childId);
    if (!child) return;
    const prevParent = this.objectManager.getParentId(childId);
    if (prevParent === parentId) return;

    const before = this.captureSnapshot();
    const result = this.objectManager.setParent(childId, parentId, false);
    if (!result.ok) {
      this.callbacks.onNotify(result.reason ?? 'Could not update parent');
      return;
    }

    if (this.interactionMode === 'edit' && this.editMode.mesh === child) {
      this.editMode.syncTransform();
      this.syncEditGizmo();
    } else if (this.selectionManager.selectedId === childId) {
      this.selectionManager.updateHelper();
    }
    this.callbacks.onObjectsChange(this.objectManager.serializeAll());
    const parentName = parentId ? this.objectManager.getById(parentId)?.name ?? 'parent' : 'Scene Root';
    this.recordMutation(`Parent ${child.name}`, before);
    this.callbacks.onNotify(`${child.name} → ${parentName}`);
  }

  public setObjectVisibility(id: string, visible: boolean): void {
    const mesh = this.objectManager.getById(id);
    if (!mesh || mesh.visible === visible) return;
    if (!visible && this.interactionMode === 'edit' && this.editMode.mesh === mesh) {
      this.exitEditModeInternal();
    }
    const before = this.captureSnapshot();
    if (this.objectManager.setVisibility(id, visible)) {
      if (this.selectionManager.selectedId === id) {
        this.selectionManager.updateHelper();
        if (!visible) {
          this.gizmo.attach(null);
        } else if (!mesh.userData.locked) {
          this.gizmo.attach(mesh);
        }
      }
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation(visible ? `Show ${mesh.name}` : `Hide ${mesh.name}`, before);
    }
  }

  public setObjectLocked(id: string, locked: boolean): void {
    const mesh = this.objectManager.getById(id);
    if (!mesh || Boolean(mesh.userData.locked) === locked) return;
    if (locked && this.interactionMode === 'edit' && this.editMode.mesh === mesh) {
      this.exitEditModeInternal();
    }
    const before = this.captureSnapshot();
    if (this.objectManager.setLocked(id, locked)) {
      if (locked && this.selectionManager.selectedId === id) {
        this.selectObjectByMesh(null);
      }
      this.callbacks.onObjectsChange(this.objectManager.serializeAll());
      this.recordMutation(locked ? `Lock ${mesh.name}` : `Unlock ${mesh.name}`, before);
    }
  }

  public updateObjectTransform(
    id: string,
    partial: {
      position?: Partial<Vec3>;
      rotation?: Partial<Vec3>;
      scale?: Partial<Vec3>;
    },
    recordUndo = false
  ): void {
    const before = recordUndo ? this.captureSnapshot() : null;
    const mesh = this.objectManager.setTransform(id, partial);
    if (!mesh) return;
    if (this.interactionMode === 'edit' && this.editMode.mesh === mesh) {
      this.editMode.syncTransform();
      this.syncEditGizmo();
    } else if (this.selectionManager.selectedId === id) {
      this.selectionManager.updateHelper();
    }
    this.emitTransform(mesh);
    if (before) {
      this.recordMutation(`Transform ${mesh.name}`, before);
    }
  }

  public resetObjectTransform(id: string): void {
    const before = this.captureSnapshot();
    const mesh = this.objectManager.setTransform(id, {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    });
    if (!mesh) return;
    if (this.interactionMode === 'edit' && this.editMode.mesh === mesh) {
      this.editMode.syncTransform();
      this.syncEditGizmo();
    } else if (this.selectionManager.selectedId === id) {
      this.selectionManager.updateHelper();
    }
    this.emitTransform(mesh);
    this.recordMutation(`Reset ${mesh.name}`, before);
    this.callbacks.onNotify('Transform reset');
  }

  public setTransformMode(mode: TransformMode): void {
    this.gizmo.setMode(mode);
    if (this.interactionMode === 'edit') {
      this.syncEditGizmo();
    }
  }

  public setTransformSpace(space: TransformSpace): void {
    this.gizmo.setSpace(space);
  }

  public setSnap(snap: SnapSettings): void {
    this.gizmo.setSnap(snap);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraManager.setMode(mode);
    this.callbacks.onCameraModeChange(mode);
  }

  public toggleCameraMode(): void {
    const next = this.cameraManager.toggleMode();
    this.callbacks.onCameraModeChange(next);
    this.callbacks.onNotify(next === 'perspective' ? 'Perspective view' : 'Orthographic view');
  }

  public setCameraPreset(preset: CameraViewPreset): void {
    this.cameraManager.setPreset(preset);
  }

  public focusSelected(): void {
    if (this.interactionMode === 'edit' && this.editMode.mesh) {
      this.cameraManager.focusOn(this.editMode.mesh);
      return;
    }
    this.cameraManager.focusOn(this.selectionManager.selected);
  }

  public setGridVisible(visible: boolean): void {
    this.sceneManager.setGridVisible(visible);
  }

  public setAxesVisible(visible: boolean): void {
    this.sceneManager.setAxesVisible(visible);
  }

  public setWireframe(enabled: boolean): void {
    this.objectManager.setWireframe(enabled);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.renderer.setQuality(quality);
    this.sceneManager.setQuality(quality);
    this.callbacks.onNotify(
      quality === 'high' ? 'High quality enabled' : 'Low performance mode enabled'
    );
  }

  private startLoop(): void {
    this.lastTickTime = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      const dtSeconds = (now - this.lastTickTime) / 1000;
      this.lastTickTime = now;

      if (this.animationSystem.isPlaying) {
        const { frameChanged, stoppedAtEnd } = this.animationSystem.advance(dtSeconds);
        if (frameChanged) {
          this.applyEvaluatedAnimationFrame(true);
          this.callbacks.onFrameChange(this.animationSystem.currentFrame);
        }
        if (stoppedAtEnd) {
          this.callbacks.onPlaybackChange(false);
        }
      }

      if (this.interactionMode === 'edit' && this.editMode.isActive) {
        this.editMode.syncTransform();
      }

      this.cameraManager.update();
      this.renderer.render(this.sceneManager.scene, this.cameraManager.activeCamera);

      this.frameCount += 1;
      const elapsed = now - this.lastStatsTime;
      if (elapsed >= 500) {
        const fps = Math.round((this.frameCount * 1000) / elapsed);
        this.frameCount = 0;
        this.lastStatsTime = now;
        this.callbacks.onStatsUpdate(
          this.renderer.readStats(fps, this.objectManager.getCount())
        );
        this.emitCameraState();
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    canvas.removeEventListener('pointermove', this.handlePointerMoveBound);
    canvas.removeEventListener('pointerup', this.handlePointerUpBound);
    canvas.removeEventListener('pointercancel', this.handlePointerCancelBound);
    canvas.removeEventListener('contextmenu', this.handleContextMenuBound);

    this.editMode.dispose();
    this.gizmo.dispose();
    this.selectionManager.dispose();
    this.objectManager.dispose();
    this.materialManager.dispose();
    this.sceneManager.dispose();
    this.cameraManager.dispose();
    this.renderer.dispose();
  }
}
