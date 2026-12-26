import * as THREE from 'three';
import { EditableMesh, parseEdgeKey } from './EditableMesh';
import type { EditSelectionMode, EditSelectionState, Vec3 } from '../types/studio';

function createDotTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function distToSegment2D(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.hypot(px - x1, py - y1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export class EditModeManager {
  private scene: THREE.Scene;
  private overlayGroup: THREE.Group;
  public readonly pivotProxy: THREE.Object3D;

  private activeMesh: THREE.Mesh | null = null;
  private editable: EditableMesh | null = null;
  private mode: EditSelectionMode = 'face';
  private multiSelect = false;

  private selectedVertices = new Set<number>();
  private selectedEdges = new Set<string>();
  private selectedFaces = new Set<number>();

  // Overlay primitives
  private edgeLines: THREE.LineSegments;
  private selectedEdgeLines: THREE.LineSegments;
  private vertexPoints: THREE.Points;
  private selectedVertexPoints: THREE.Points;
  private selectedFaceMesh: THREE.Mesh;
  private dotTexture: THREE.CanvasTexture | null;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  // Cached transform drag state for zero-drift multi-vertex Move/Rotate/Scale
  private dragStartProxyMatrix = new THREE.Matrix4();
  private dragStartMeshInverse = new THREE.Matrix4();
  private dragStartMeshWorld = new THREE.Matrix4();
  private dragAffectedVerts: number[] = [];
  private dragInitialPositions: Map<number, Vec3> = new Map();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.overlayGroup = new THREE.Group();
    this.overlayGroup.name = '__edit_mode_overlay__';
    this.overlayGroup.matrixAutoUpdate = false;
    this.overlayGroup.visible = false;
    this.scene.add(this.overlayGroup);

    this.pivotProxy = new THREE.Object3D();
    this.pivotProxy.name = '__edit_mode_pivot__';
    this.scene.add(this.pivotProxy);

    this.dotTexture = createDotTexture();

    // All polygon edges (crisp dark wireframe cage)
    this.edgeLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: 0x111216,
        transparent: true,
        opacity: 0.72,
        depthTest: true,
      })
    );
    this.edgeLines.renderOrder = 1;
    this.overlayGroup.add(this.edgeLines);

    // Selected edges highlight
    this.selectedEdgeLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: 0xff9338,
        depthTest: false,
        transparent: true,
        opacity: 0.96,
      })
    );
    this.selectedEdgeLines.renderOrder = 3;
    this.overlayGroup.add(this.selectedEdgeLines);

    // Selected faces highlight (translucent Blender orange)
    this.selectedFaceMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: 0xe87d2e,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.selectedFaceMesh.renderOrder = 2;
    this.overlayGroup.add(this.selectedFaceMesh);

    // Unselected vertices
    this.vertexPoints = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({
        color: 0x1d1f24,
        size: 8,
        sizeAttenuation: false,
        map: this.dotTexture,
        alphaTest: 0.25,
        depthTest: false,
      })
    );
    this.vertexPoints.renderOrder = 4;
    this.overlayGroup.add(this.vertexPoints);

    // Selected vertices
    this.selectedVertexPoints = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({
        color: 0xff9a45,
        size: 12,
        sizeAttenuation: false,
        map: this.dotTexture,
        alphaTest: 0.25,
        depthTest: false,
      })
    );
    this.selectedVertexPoints.renderOrder = 5;
    this.overlayGroup.add(this.selectedVertexPoints);
  }

  public get isActive(): boolean {
    return this.activeMesh !== null && this.editable !== null;
  }

  public get mesh(): THREE.Mesh | null {
    return this.activeMesh;
  }

  public get editableMesh(): EditableMesh | null {
    return this.editable;
  }

  public getSelectionMode(): EditSelectionMode {
    return this.mode;
  }

  public getSelectionState(): EditSelectionState {
    return {
      mode: this.mode,
      vertices: Array.from(this.selectedVertices),
      edges: Array.from(this.selectedEdges),
      faces: Array.from(this.selectedFaces),
      multiSelect: this.multiSelect,
    };
  }

  public getActiveSelectionCount(): number {
    if (this.mode === 'vertex') return this.selectedVertices.size;
    if (this.mode === 'edge') return this.selectedEdges.size;
    return this.selectedFaces.size;
  }

  public enter(mesh: THREE.Mesh, editable: EditableMesh): void {
    this.activeMesh = mesh;
    this.editable = editable;
    this.clearSelection();
    this.overlayGroup.visible = true;
    this.syncTransform();
    this.rebuildOverlays();
    this.updatePivotProxy();
  }

  public refreshMesh(mesh: THREE.Mesh, editable: EditableMesh): void {
    this.activeMesh = mesh;
    this.editable = editable;
    // Prune out-of-range indices after undo/redo or delete.
    const validVerts = new Set<number>();
    for (const vi of this.selectedVertices) {
      if (vi >= 0 && vi < editable.vertices.length) validVerts.add(vi);
    }
    this.selectedVertices = validVerts;

    const validFaces = new Set<number>();
    for (const fi of this.selectedFaces) {
      if (fi >= 0 && fi < editable.faces.length) validFaces.add(fi);
    }
    this.selectedFaces = validFaces;

    const allEdgeKeys = new Set(editable.getEdges().map((e) => e.key));
    const validEdges = new Set<string>();
    for (const k of this.selectedEdges) {
      if (allEdgeKeys.has(k)) validEdges.add(k);
    }
    this.selectedEdges = validEdges;

    this.syncTransform();
    this.rebuildOverlays();
    this.updatePivotProxy();
  }

  public exit(): void {
    this.activeMesh = null;
    this.editable = null;
    this.clearSelection();
    this.overlayGroup.visible = false;
  }

  public setSelectionMode(mode: EditSelectionMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.clearSelection();
    this.rebuildOverlays();
    this.updatePivotProxy();
  }

  public setMultiSelect(enabled: boolean): void {
    this.multiSelect = enabled;
  }

  public clearSelection(): void {
    this.selectedVertices.clear();
    this.selectedEdges.clear();
    this.selectedFaces.clear();
  }

  public selectAll(): void {
    if (!this.editable) return;
    this.clearSelection();
    if (this.mode === 'vertex') {
      for (let i = 0; i < this.editable.vertices.length; i++) this.selectedVertices.add(i);
    } else if (this.mode === 'edge') {
      for (const e of this.editable.getEdges()) this.selectedEdges.add(e.key);
    } else {
      for (let i = 0; i < this.editable.faces.length; i++) this.selectedFaces.add(i);
    }
    this.rebuildOverlays();
    this.updatePivotProxy();
  }

  public setFaceSelection(faces: number[]): void {
    this.selectedFaces = new Set(faces);
    this.rebuildOverlays();
    this.updatePivotProxy();
  }

  public setVertexSelection(verts: number[]): void {
    this.selectedVertices = new Set(verts);
    this.rebuildOverlays();
    this.updatePivotProxy();
  }

  public syncTransform(): void {
    if (!this.activeMesh) return;
    this.activeMesh.updateMatrixWorld(true);
    this.overlayGroup.matrix.copy(this.activeMesh.matrixWorld);
  }

  /**
   * Touch-friendly picking for vertices, edges, and logical polygon faces.
   */
  public pick(
    clientX: number,
    clientY: number,
    domElement: HTMLCanvasElement,
    camera: THREE.Camera,
    additive: boolean
  ): boolean {
    if (!this.activeMesh || !this.editable) return false;

    const rect = domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;

    const useAdditive = additive || this.multiSelect;
    this.activeMesh.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    const project = (v: Vec3): { x: number; y: number; z: number } => {
      const p = new THREE.Vector3(v.x, v.y, v.z)
        .applyMatrix4(this.activeMesh!.matrixWorld)
        .project(camera);
      return {
        x: (p.x * 0.5 + 0.5) * rect.width,
        y: (-p.y * 0.5 + 0.5) * rect.height,
        z: p.z,
      };
    };

    if (this.mode === 'face') {
      this.pointerNdc.x = (localX / rect.width) * 2 - 1;
      this.pointerNdc.y = -(localY / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, camera);

      const modifiers = this.activeMesh.userData.modifiers as Array<{ enabled: boolean }> | undefined;
      const hasActiveMods = Boolean(modifiers && modifiers.some((m) => m.enabled));
      let hits: THREE.Intersection[];

      if (hasActiveMods) {
        const baseGeo = this.editable.toBufferGeometry();
        const pickMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
        const pickMesh = new THREE.Mesh(baseGeo, pickMat);
        pickMesh.matrixAutoUpdate = false;
        pickMesh.matrixWorld.copy(this.activeMesh.matrixWorld);
        hits = this.raycaster.intersectObject(pickMesh, false);
        baseGeo.dispose();
        pickMat.dispose();
      } else {
        hits = this.raycaster.intersectObject(this.activeMesh, false);
      }

      if (hits.length > 0 && typeof hits[0].faceIndex === 'number') {
        const logicalFace = this.editable.triToFace[hits[0].faceIndex];
        if (logicalFace !== undefined) {
          if (!useAdditive) {
            this.selectedFaces.clear();
            this.selectedFaces.add(logicalFace);
          } else if (this.selectedFaces.has(logicalFace)) {
            this.selectedFaces.delete(logicalFace);
          } else {
            this.selectedFaces.add(logicalFace);
          }
          this.rebuildOverlays();
          this.updatePivotProxy();
          return true;
        }
      }
      if (!useAdditive) {
        this.selectedFaces.clear();
        this.rebuildOverlays();
        this.updatePivotProxy();
      }
      return false;
    }

    if (this.mode === 'vertex') {
      const maxDist = 28; // Generous thumb target for Android phones
      let bestIdx = -1;
      let bestScore = Infinity;

      for (let i = 0; i < this.editable.vertices.length; i++) {
        const pt = project(this.editable.vertices[i]);
        if (pt.z < -1 || pt.z > 1) continue;
        const d = Math.hypot(localX - pt.x, localY - pt.y);
        if (d <= maxDist) {
          // Slight preference for closer depth when two vertices align closely on screen.
          const score = d + (pt.z + 1) * 3;
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }

      if (bestIdx !== -1) {
        if (!useAdditive) {
          this.selectedVertices.clear();
          this.selectedVertices.add(bestIdx);
        } else if (this.selectedVertices.has(bestIdx)) {
          this.selectedVertices.delete(bestIdx);
        } else {
          this.selectedVertices.add(bestIdx);
        }
        this.rebuildOverlays();
        this.updatePivotProxy();
        return true;
      }

      if (!useAdditive) {
        this.selectedVertices.clear();
        this.rebuildOverlays();
        this.updatePivotProxy();
      }
      return false;
    }

    // Edge picking (screen-space closest segment)
    const edges = this.editable.getEdges();
    const maxDist = 20;
    let bestKey: string | null = null;
    let bestScore = Infinity;

    for (const edge of edges) {
      const p1 = project(this.editable.vertices[edge.a]);
      const p2 = project(this.editable.vertices[edge.b]);
      if ((p1.z < -1 && p2.z < -1) || (p1.z > 1 && p2.z > 1)) continue;
      const d = distToSegment2D(localX, localY, p1.x, p1.y, p2.x, p2.y);
      if (d <= maxDist) {
        const midZ = (p1.z + p2.z) * 0.5;
        const score = d + (midZ + 1) * 3;
        if (score < bestScore) {
          bestScore = score;
          bestKey = edge.key;
        }
      }
    }

    if (bestKey !== null) {
      if (!useAdditive) {
        this.selectedEdges.clear();
        this.selectedEdges.add(bestKey);
      } else if (this.selectedEdges.has(bestKey)) {
        this.selectedEdges.delete(bestKey);
      } else {
        this.selectedEdges.add(bestKey);
      }
      this.rebuildOverlays();
      this.updatePivotProxy();
      return true;
    }

    if (!useAdditive) {
      this.selectedEdges.clear();
      this.rebuildOverlays();
      this.updatePivotProxy();
    }
    return false;
  }

  public getSelectedVertexIndices(): number[] {
    if (!this.editable) return [];
    return this.editable.getVertexIndicesForSelection(this.mode, {
      vertices: this.selectedVertices,
      edges: this.selectedEdges,
      faces: this.selectedFaces,
    });
  }

  public updatePivotProxy(): boolean {
    if (!this.activeMesh || !this.editable) return false;
    const verts = this.getSelectedVertexIndices();
    if (verts.length === 0) return false;

    this.activeMesh.updateMatrixWorld(true);
    const centroid = new THREE.Vector3();
    for (const vi of verts) {
      const v = this.editable.vertices[vi];
      centroid.x += v.x;
      centroid.y += v.y;
      centroid.z += v.z;
    }
    centroid.divideScalar(verts.length);
    centroid.applyMatrix4(this.activeMesh.matrixWorld);

    this.pivotProxy.position.copy(centroid);
    this.pivotProxy.quaternion.identity();
    this.pivotProxy.scale.set(1, 1, 1);
    this.pivotProxy.updateMatrixWorld(true);
    return true;
  }

  public beginGizmoTransform(): void {
    if (!this.activeMesh || !this.editable) return;
    this.activeMesh.updateMatrixWorld(true);
    this.pivotProxy.updateMatrixWorld(true);

    this.dragStartProxyMatrix.copy(this.pivotProxy.matrixWorld).invert();
    this.dragStartMeshWorld.copy(this.activeMesh.matrixWorld);
    this.dragStartMeshInverse.copy(this.activeMesh.matrixWorld).invert();

    this.dragAffectedVerts = this.getSelectedVertexIndices();
    this.dragInitialPositions.clear();
    for (const vi of this.dragAffectedVerts) {
      const v = this.editable.vertices[vi];
      this.dragInitialPositions.set(vi, { x: v.x, y: v.y, z: v.z });
    }
  }

  public applyGizmoTransform(): boolean {
    if (!this.activeMesh || !this.editable || this.dragAffectedVerts.length === 0) {
      return false;
    }

    this.pivotProxy.updateMatrixWorld(true);
    // Compute world delta from drag start, then conjugate into object local space.
    const deltaWorld = new THREE.Matrix4().multiplyMatrices(
      this.pivotProxy.matrixWorld,
      this.dragStartProxyMatrix
    );
    const deltaLocal = new THREE.Matrix4()
      .multiplyMatrices(this.dragStartMeshInverse, deltaWorld)
      .multiply(this.dragStartMeshWorld);

    const temp = new THREE.Vector3();
    for (const vi of this.dragAffectedVerts) {
      const init = this.dragInitialPositions.get(vi);
      if (!init) continue;
      temp.set(init.x, init.y, init.z).applyMatrix4(deltaLocal);
      this.editable.vertices[vi] = { x: temp.x, y: temp.y, z: temp.z };
    }

    this.rebuildOverlays();
    return true;
  }

  public endGizmoTransform(): void {
    this.dragAffectedVerts = [];
    this.dragInitialPositions.clear();
    this.updatePivotProxy();
  }

  public rebuildOverlays(): void {
    if (!this.editable) return;
    const mesh = this.editable;

    // 1. All logical edges
    const edges = mesh.getEdges();
    const allEdgePos: number[] = [];
    const selEdgePos: number[] = [];
    for (const e of edges) {
      const a = mesh.vertices[e.a];
      const b = mesh.vertices[e.b];
      if (!a || !b) continue;
      allEdgePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      if (this.mode === 'edge' && this.selectedEdges.has(e.key)) {
        selEdgePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    this.edgeLines.geometry.dispose();
    this.edgeLines.geometry = new THREE.BufferGeometry();
    this.edgeLines.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(allEdgePos, 3)
    );

    this.selectedEdgeLines.visible = this.mode === 'edge' && selEdgePos.length > 0;
    this.selectedEdgeLines.geometry.dispose();
    this.selectedEdgeLines.geometry = new THREE.BufferGeometry();
    this.selectedEdgeLines.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(selEdgePos, 3)
    );

    // 2. Vertices (visible in vertex mode, plus subtle endpoints for selected edges)
    const showAllVerts = this.mode === 'vertex';
    const vertPos: number[] = [];
    const selVertPos: number[] = [];

    if (showAllVerts) {
      for (let i = 0; i < mesh.vertices.length; i++) {
        const v = mesh.vertices[i];
        if (this.selectedVertices.has(i)) {
          selVertPos.push(v.x, v.y, v.z);
        } else {
          vertPos.push(v.x, v.y, v.z);
        }
      }
    } else if (this.mode === 'edge') {
      const edgeVerts = new Set<number>();
      for (const k of this.selectedEdges) {
        const [a, b] = parseEdgeKey(k);
        edgeVerts.add(a);
        edgeVerts.add(b);
      }
      for (const vi of edgeVerts) {
        const v = mesh.vertices[vi];
        if (v) selVertPos.push(v.x, v.y, v.z);
      }
    }

    this.vertexPoints.visible = showAllVerts && vertPos.length > 0;
    this.vertexPoints.geometry.dispose();
    this.vertexPoints.geometry = new THREE.BufferGeometry();
    this.vertexPoints.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(vertPos, 3)
    );

    this.selectedVertexPoints.visible = selVertPos.length > 0;
    this.selectedVertexPoints.geometry.dispose();
    this.selectedVertexPoints.geometry = new THREE.BufferGeometry();
    this.selectedVertexPoints.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(selVertPos, 3)
    );

    // 3. Selected faces translucent fill
    const selFacePos: number[] = [];
    if (this.mode === 'face') {
      for (const fi of this.selectedFaces) {
        const f = mesh.faces[fi];
        if (!f || f.length < 3) continue;
        for (let i = 1; i + 1 < f.length; i++) {
          const v0 = mesh.vertices[f[0]];
          const v1 = mesh.vertices[f[i]];
          const v2 = mesh.vertices[f[i + 1]];
          if (!v0 || !v1 || !v2) continue;
          selFacePos.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
        }
      }
    }
    this.selectedFaceMesh.visible = selFacePos.length > 0;
    this.selectedFaceMesh.geometry.dispose();
    this.selectedFaceMesh.geometry = new THREE.BufferGeometry();
    this.selectedFaceMesh.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(selFacePos, 3)
    );
  }

  public dispose(): void {
    this.scene.remove(this.overlayGroup);
    this.scene.remove(this.pivotProxy);

    this.overlayGroup.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments || child instanceof THREE.Points) {
        child.geometry.dispose();
        const mat = child.material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else {
          mat.dispose();
        }
      }
    });

    if (this.dotTexture) {
      this.dotTexture.dispose();
      this.dotTexture = null;
    }
  }
}
