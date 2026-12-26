import * as THREE from 'three';
import {
  PRIMITIVE_CATALOG,
  type EditableMeshData,
  type ModifierConfig,
  type ModifierType,
  type PrimitiveType,
  type SceneObjectData,
  type SerializedObject,
  type Vec3,
} from '../types/studio';
import { EditableMesh } from './EditableMesh';
import { DEFAULT_MATERIAL_ID, MaterialManager } from './MaterialManager';
import { createDefaultModifier, evaluateModifierStack, evaluateSingleModifier } from './ModifierStack';

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function createGeometryForPrimitive(type: PrimitiveType): THREE.BufferGeometry {
  switch (type) {
    case 'cube':
      return new THREE.BoxGeometry(1.4, 1.4, 1.4);
    case 'uv_sphere':
      return new THREE.SphereGeometry(0.8, 24, 16);
    case 'icosphere':
      return new THREE.IcosahedronGeometry(0.85, 1);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.65, 0.65, 1.5, 24);
    case 'cone':
      return new THREE.ConeGeometry(0.75, 1.6, 24);
    case 'plane': {
      const geo = new THREE.PlaneGeometry(2.2, 2.2, 1, 1);
      geo.rotateX(-Math.PI / 2);
      return geo;
    }
    case 'torus':
      return new THREE.TorusGeometry(0.75, 0.28, 16, 28);
    case 'circle': {
      const geo = new THREE.CircleGeometry(1.0, 24);
      geo.rotateX(-Math.PI / 2);
      return geo;
    }
  }
}

function getGroundOffsetY(type: PrimitiveType): number {
  switch (type) {
    case 'cube':
      return 0.7;
    case 'uv_sphere':
      return 0.8;
    case 'icosphere':
      return 0.85;
    case 'cylinder':
      return 0.75;
    case 'cone':
      return 0.8;
    case 'plane':
      return 0.01;
    case 'torus':
      return 0.28;
    case 'circle':
      return 0.01;
  }
}

function countGeometryStats(
  geometry: THREE.BufferGeometry,
  editableMesh?: EditableMesh
): {
  vertices: number;
  edges: number;
  faces: number;
  triangles: number;
} {
  const posAttr = geometry.getAttribute('position');
  const rawVerts = posAttr ? posAttr.count : 0;
  const triangles = Math.round(geometry.index ? geometry.index.count / 3 : rawVerts / 3);

  if (editableMesh) {
    return {
      vertices: editableMesh.vertices.length,
      edges: editableMesh.getEdgeCount(),
      faces: editableMesh.faces.length,
      triangles,
    };
  }

  return {
    vertices: rawVerts,
    edges: Math.round(triangles * 1.5),
    faces: triangles,
    triangles,
  };
}

export class ObjectManager {
  private container: THREE.Group;
  private materialManager: MaterialManager;
  private objects: Map<string, THREE.Mesh> = new Map();
  private idCounter = 1;
  private nameCounters: Map<PrimitiveType, number> = new Map();

  constructor(container: THREE.Group, materialManager?: MaterialManager) {
    this.container = container;
    this.materialManager = materialManager ?? new MaterialManager();
  }

  public get materials(): MaterialManager {
    return this.materialManager;
  }

  private generateId(): string {
    let candidate = `obj_${this.idCounter}`;
    while (this.objects.has(candidate)) {
      this.idCounter += 1;
      candidate = `obj_${this.idCounter}`;
    }
    this.idCounter += 1;
    return candidate;
  }

  private generateName(type: PrimitiveType): string {
    const meta = PRIMITIVE_CATALOG.find((item) => item.type === type);
    const base = meta ? meta.label : 'Object';
    const current = this.nameCounters.get(type) ?? 0;
    this.nameCounters.set(type, current + 1);
    if (current === 0) return base;
    return `${base}.${String(current).padStart(3, '0')}`;
  }

  private createMeshInstance(
    id: string,
    type: PrimitiveType,
    name: string,
    colorHex: string,
    meshData?: EditableMeshData,
    materialId?: string
  ): THREE.Mesh {
    let geometry: THREE.BufferGeometry;
    let editableMesh: EditableMesh | undefined;

    if (meshData) {
      editableMesh = EditableMesh.fromData(meshData);
      geometry = editableMesh.toBufferGeometry();
    } else {
      geometry = createGeometryForPrimitive(type);
    }

    const isFlat = type === 'plane' || type === 'circle';
    const assignedMatId = materialId ?? DEFAULT_MATERIAL_ID;
    const material = this.materialManager.getMaterial(assignedMatId);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = !isFlat;
    mesh.receiveShadow = true;

    mesh.userData = {
      studioId: id,
      primitiveType: type,
      parentId: null as string | null,
      materialId: assignedMatId,
      modifiers: [] as ModifierConfig[],
      locked: false,
      colorHex,
      editableMesh,
    };

    return mesh;
  }

  private modCounter = 1;

  private cloneModifiers(mods: ModifierConfig[]): ModifierConfig[] {
    return mods.map((m) => ({ ...m, params: { ...m.params } })) as ModifierConfig[];
  }

  /** Recomputes evaluated BufferGeometry from base mesh + non-destructive modifier stack. */
  public rebuildMeshGeometry(id: string): void {
    const mesh = this.objects.get(id);
    if (!mesh) return;
    const modifiers = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const hasActive = modifiers.some((m) => m.enabled);
    const base = mesh.userData.editableMesh as EditableMesh | undefined;

    if (!hasActive) {
      if (base) {
        const nextGeo = base.toBufferGeometry();
        const prev = mesh.geometry;
        mesh.geometry = nextGeo;
        prev.dispose();
      }
      return;
    }

    const baseEditable = base ?? EditableMesh.fromBufferGeometry(mesh.geometry);
    if (!base) {
      mesh.userData.editableMesh = baseEditable;
    }
    const evaluated = evaluateModifierStack(baseEditable, modifiers);
    const nextGeo = evaluated.toBufferGeometry();
    const prev = mesh.geometry;
    mesh.geometry = nextGeo;
    prev.dispose();
  }

  public addModifier(id: string, type: ModifierType): ModifierConfig | null {
    const mesh = this.objects.get(id);
    if (!mesh) return null;
    if (!mesh.userData.editableMesh) {
      mesh.userData.editableMesh = EditableMesh.fromBufferGeometry(mesh.geometry);
    }
    const mods = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const mod = createDefaultModifier(type, `mod_${this.modCounter++}`);
    mesh.userData.modifiers = [...mods, mod];
    this.rebuildMeshGeometry(id);
    return { ...mod, params: { ...mod.params } } as ModifierConfig;
  }

  public updateModifier(
    id: string,
    modId: string,
    patch: Partial<{ enabled: boolean; params: Record<string, unknown> }>
  ): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    const mods = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const idx = mods.findIndex((m) => m.id === modId);
    if (idx === -1) return false;

    const current = mods[idx];
    const updated = {
      ...current,
      enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
      params: patch.params ? { ...current.params, ...patch.params } : { ...current.params },
    } as ModifierConfig;

    const next = mods.slice();
    next[idx] = updated;
    mesh.userData.modifiers = next;
    this.rebuildMeshGeometry(id);
    return true;
  }

  public moveModifier(id: string, modId: string, direction: 'up' | 'down'): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    const mods = ((mesh.userData.modifiers as ModifierConfig[]) ?? []).slice();
    const idx = mods.findIndex((m) => m.id === modId);
    if (idx === -1) return false;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= mods.length) return false;
    const [item] = mods.splice(idx, 1);
    mods.splice(targetIdx, 0, item);
    mesh.userData.modifiers = mods;
    this.rebuildMeshGeometry(id);
    return true;
  }

  public deleteModifier(id: string, modId: string): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    const mods = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const next = mods.filter((m) => m.id !== modId);
    if (next.length === mods.length) return false;
    mesh.userData.modifiers = next;
    this.rebuildMeshGeometry(id);
    return true;
  }

  /** Permanently bakes a modifier into the object's base EditableMesh and removes it from the stack. */
  public applyModifier(id: string, modId: string): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    const mods = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const target = mods.find((m) => m.id === modId);
    if (!target) return false;

    const base =
      (mesh.userData.editableMesh as EditableMesh | undefined) ??
      EditableMesh.fromBufferGeometry(mesh.geometry);
    mesh.userData.editableMesh = evaluateSingleModifier(base, target);
    mesh.userData.modifiers = mods.filter((m) => m.id !== modId);
    this.rebuildMeshGeometry(id);
    return true;
  }

  /** Ensures the mesh has a real welded EditableMesh and updates its BufferGeometry. */
  public ensureEditableMesh(id: string): EditableMesh | null {
    const mesh = this.objects.get(id);
    if (!mesh) return null;

    let editable = mesh.userData.editableMesh as EditableMesh | undefined;
    if (!editable) {
      editable = EditableMesh.fromBufferGeometry(mesh.geometry);
      mesh.userData.editableMesh = editable;
      const mat = mesh.material;
      if (!Array.isArray(mat)) {
        mat.side = THREE.DoubleSide;
      }
      this.applyEditableMeshGeometry(mesh, editable);
    }
    return editable;
  }

  public applyEditableMeshGeometry(mesh: THREE.Mesh, editable: EditableMesh): void {
    mesh.userData.editableMesh = editable;
    const modifiers = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const hasActive = modifiers.some((m) => m.enabled);
    const result = hasActive ? evaluateModifierStack(editable, modifiers) : editable;
    const nextGeometry = result.toBufferGeometry();
    const prevGeometry = mesh.geometry;
    mesh.geometry = nextGeometry;
    prevGeometry.dispose();
  }

  public addPrimitive(
    type: PrimitiveType,
    options?: {
      id?: string;
      position?: Vec3;
      rotationDeg?: Vec3;
      scale?: Vec3;
      name?: string;
      color?: string;
      parentId?: string | null;
      materialId?: string;
      modifiers?: ModifierConfig[];
      visible?: boolean;
      locked?: boolean;
      meshData?: EditableMeshData;
    }
  ): THREE.Mesh {
    const meta = PRIMITIVE_CATALOG.find((item) => item.type === type);
    const id = options?.id ?? this.generateId();
    const name = options?.name ?? this.generateName(type);
    const colorHex = options?.color ?? meta?.defaultColor ?? '#b8bcc4';

    const mesh = this.createMeshInstance(
      id,
      type,
      name,
      colorHex,
      options?.meshData,
      options?.materialId
    );

    const defaultY = getGroundOffsetY(type);
    if (options?.position) {
      mesh.position.set(options.position.x, options.position.y, options.position.z);
    } else {
      const count = this.objects.size;
      const angle = (count * 1.15) % (Math.PI * 2);
      const radius = count === 0 ? 0 : Math.min(1.4 + Math.floor(count / 4) * 0.9, 4.5);
      mesh.position.set(
        round3(Math.cos(angle) * radius),
        defaultY,
        round3(Math.sin(angle) * radius)
      );
      if (type === 'torus') {
        mesh.rotation.x = Math.PI / 2;
      }
    }

    if (options?.rotationDeg) {
      mesh.rotation.set(
        THREE.MathUtils.degToRad(options.rotationDeg.x),
        THREE.MathUtils.degToRad(options.rotationDeg.y),
        THREE.MathUtils.degToRad(options.rotationDeg.z)
      );
    }

    if (options?.scale) {
      mesh.scale.set(options.scale.x, options.scale.y, options.scale.z);
    }

    if (typeof options?.visible === 'boolean') {
      mesh.visible = options.visible;
    }
    if (typeof options?.locked === 'boolean') {
      mesh.userData.locked = options.locked;
    }

    this.container.add(mesh);
    this.objects.set(id, mesh);

    if (options?.modifiers && options.modifiers.length > 0) {
      mesh.userData.modifiers = this.cloneModifiers(options.modifiers);
      this.rebuildMeshGeometry(id);
    }

    if (options?.parentId && this.objects.has(options.parentId)) {
      this.setParent(id, options.parentId, true);
    }

    mesh.updateMatrixWorld(true);
    return mesh;
  }

  public duplicateObject(id: string): THREE.Mesh | null {
    const source = this.objects.get(id);
    if (!source) return null;

    const type = source.userData.primitiveType as PrimitiveType;
    const newId = this.generateId();
    const srcEditable = source.userData.editableMesh as EditableMesh | undefined;
    const clonedEditable = srcEditable ? srcEditable.clone() : undefined;
    const matId = (source.userData.materialId as string) ?? DEFAULT_MATERIAL_ID;
    const clonedMods = this.cloneModifiers((source.userData.modifiers as ModifierConfig[]) ?? []);

    const geometry = clonedEditable ? clonedEditable.toBufferGeometry() : source.geometry.clone();
    const material = this.materialManager.getMaterial(matId);

    const clone = new THREE.Mesh(geometry, material);
    clone.name = this.generateName(type);
    clone.castShadow = source.castShadow;
    clone.receiveShadow = source.receiveShadow;
    clone.position.copy(source.position).add(new THREE.Vector3(0.65, 0, 0.65));
    clone.rotation.copy(source.rotation);
    clone.scale.copy(source.scale);
    clone.visible = source.visible;

    const parentId = (source.userData.parentId as string | null) ?? null;
    clone.userData = {
      studioId: newId,
      primitiveType: type,
      parentId,
      materialId: matId,
      modifiers: clonedMods,
      locked: false,
      colorHex: source.userData.colorHex as string,
      editableMesh: clonedEditable,
    };

    const parentMesh = parentId ? this.objects.get(parentId) : null;
    if (parentMesh) {
      parentMesh.add(clone);
    } else {
      this.container.add(clone);
    }
    clone.updateMatrixWorld(true);

    this.objects.set(newId, clone);
    if (clonedMods.length > 0) {
      this.rebuildMeshGeometry(newId);
    }
    return clone;
  }

  public assignMaterial(objectId: string, materialId: string): boolean {
    const mesh = this.objects.get(objectId);
    if (!mesh) return false;
    mesh.material = this.materialManager.getMaterial(materialId);
    mesh.userData.materialId = materialId;
    return true;
  }

  public reassignMaterial(oldMaterialId: string, nextMaterialId: string): void {
    const nextMat = this.materialManager.getMaterial(nextMaterialId);
    for (const mesh of this.objects.values()) {
      if ((mesh.userData.materialId as string) === oldMaterialId) {
        mesh.material = nextMat;
        mesh.userData.materialId = nextMaterialId;
      }
    }
  }

  /** Returns true if `candidateId` is a descendant of `ancestorId`. */
  public isDescendant(candidateId: string, ancestorId: string): boolean {
    let cursor = this.getParentId(candidateId);
    const guard = new Set<string>();
    while (cursor) {
      if (cursor === ancestorId) return true;
      if (guard.has(cursor)) return false;
      guard.add(cursor);
      cursor = this.getParentId(cursor);
    }
    return false;
  }

  public getParentId(id: string): string | null {
    const mesh = this.objects.get(id);
    if (!mesh) return null;
    return (mesh.userData.parentId as string | null) ?? null;
  }

  public setParent(
    childId: string,
    parentId: string | null,
    keepLocal = false
  ): { ok: boolean; reason?: string } {
    const child = this.objects.get(childId);
    if (!child) return { ok: false, reason: 'Object not found' };

    if (parentId === childId) {
      return { ok: false, reason: 'Cannot parent an object to itself' };
    }

    if (parentId !== null) {
      const parent = this.objects.get(parentId);
      if (!parent) return { ok: false, reason: 'Parent object not found' };
      if (this.isDescendant(parentId, childId)) {
        return { ok: false, reason: 'Cannot create circular parenting' };
      }

      if (keepLocal) {
        parent.add(child);
      } else {
        parent.updateMatrixWorld(true);
        child.updateMatrixWorld(true);
        parent.attach(child);
      }
      child.userData.parentId = parentId;
    } else {
      if (keepLocal) {
        this.container.add(child);
      } else {
        this.container.updateMatrixWorld(true);
        child.updateMatrixWorld(true);
        this.container.attach(child);
      }
      child.userData.parentId = null;
    }

    child.updateMatrixWorld(true);
    return { ok: true };
  }

  public deleteObject(id: string): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;

    const childrenToUnparent: THREE.Mesh[] = [];
    for (const candidate of this.objects.values()) {
      if ((candidate.userData.parentId as string | null) === id) {
        childrenToUnparent.push(candidate);
      }
    }
    for (const child of childrenToUnparent) {
      this.setParent(child.userData.studioId as string, null, false);
    }

    if (mesh.parent) {
      mesh.parent.remove(mesh);
    }
    mesh.geometry.dispose();
    this.objects.delete(id);
    return true;
  }

  public renameObject(id: string, name: string): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    const cleaned = name.trim();
    if (!cleaned) return false;
    mesh.name = cleaned;
    return true;
  }

  public setVisibility(id: string, visible: boolean): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    mesh.visible = visible;
    return true;
  }

  public setLocked(id: string, locked: boolean): boolean {
    const mesh = this.objects.get(id);
    if (!mesh) return false;
    mesh.userData.locked = locked;
    return true;
  }

  public setTransform(
    id: string,
    partial: {
      position?: Partial<Vec3>;
      rotation?: Partial<Vec3>;
      scale?: Partial<Vec3>;
    }
  ): THREE.Mesh | null {
    const mesh = this.objects.get(id);
    if (!mesh) return null;

    if (partial.position) {
      if (typeof partial.position.x === 'number' && Number.isFinite(partial.position.x)) {
        mesh.position.x = partial.position.x;
      }
      if (typeof partial.position.y === 'number' && Number.isFinite(partial.position.y)) {
        mesh.position.y = partial.position.y;
      }
      if (typeof partial.position.z === 'number' && Number.isFinite(partial.position.z)) {
        mesh.position.z = partial.position.z;
      }
    }

    if (partial.rotation) {
      if (typeof partial.rotation.x === 'number' && Number.isFinite(partial.rotation.x)) {
        mesh.rotation.x = THREE.MathUtils.degToRad(partial.rotation.x);
      }
      if (typeof partial.rotation.y === 'number' && Number.isFinite(partial.rotation.y)) {
        mesh.rotation.y = THREE.MathUtils.degToRad(partial.rotation.y);
      }
      if (typeof partial.rotation.z === 'number' && Number.isFinite(partial.rotation.z)) {
        mesh.rotation.z = THREE.MathUtils.degToRad(partial.rotation.z);
      }
    }

    if (partial.scale) {
      const clampScale = (v: number) => (Math.abs(v) < 0.001 ? 0.001 : v);
      if (typeof partial.scale.x === 'number' && Number.isFinite(partial.scale.x)) {
        mesh.scale.x = clampScale(partial.scale.x);
      }
      if (typeof partial.scale.y === 'number' && Number.isFinite(partial.scale.y)) {
        mesh.scale.y = clampScale(partial.scale.y);
      }
      if (typeof partial.scale.z === 'number' && Number.isFinite(partial.scale.z)) {
        mesh.scale.z = clampScale(partial.scale.z);
      }
    }

    mesh.updateMatrixWorld(true);
    return mesh;
  }

  public setWireframe(enabled: boolean): void {
    this.materialManager.setWireframe(enabled);
  }

  public getById(id: string | null): THREE.Mesh | null {
    if (!id) return null;
    return this.objects.get(id) ?? null;
  }

  private isEffectivelyVisible(mesh: THREE.Mesh): boolean {
    let cursor: THREE.Object3D | null = mesh;
    while (cursor && cursor !== this.container) {
      if (!cursor.visible) return false;
      cursor = cursor.parent;
    }
    return true;
  }

  public getSelectableMeshes(): THREE.Mesh[] {
    const result: THREE.Mesh[] = [];
    for (const mesh of this.objects.values()) {
      if (this.isEffectivelyVisible(mesh) && !mesh.userData.locked) {
        result.push(mesh);
      }
    }
    return result;
  }

  public getCount(): number {
    return this.objects.size;
  }

  public serializeForStorage(mesh: THREE.Mesh): SerializedObject {
    const editable = mesh.userData.editableMesh as EditableMesh | undefined;
    const modifiers = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    return {
      id: mesh.userData.studioId as string,
      name: mesh.name,
      type: mesh.userData.primitiveType as PrimitiveType,
      parentId: (mesh.userData.parentId as string | null) ?? null,
      materialId: (mesh.userData.materialId as string) ?? DEFAULT_MATERIAL_ID,
      modifiers: this.cloneModifiers(modifiers),
      visible: mesh.visible,
      locked: Boolean(mesh.userData.locked),
      position: {
        x: round3(mesh.position.x),
        y: round3(mesh.position.y),
        z: round3(mesh.position.z),
      },
      rotation: {
        x: round3(THREE.MathUtils.radToDeg(mesh.rotation.x)),
        y: round3(THREE.MathUtils.radToDeg(mesh.rotation.y)),
        z: round3(THREE.MathUtils.radToDeg(mesh.rotation.z)),
      },
      scale: {
        x: round3(mesh.scale.x),
        y: round3(mesh.scale.y),
        z: round3(mesh.scale.z),
      },
      color: (mesh.userData.colorHex as string) ?? '#b8bcc4',
      meshData: editable ? editable.toData() : undefined,
    };
  }

  public serializeAllForStorage(): SerializedObject[] {
    const list: SerializedObject[] = [];
    for (const mesh of this.objects.values()) {
      list.push(this.serializeForStorage(mesh));
    }
    return list;
  }

  public serialize(mesh: THREE.Mesh): SceneObjectData {
    const editable = mesh.userData.editableMesh as EditableMesh | undefined;
    const modifiers = (mesh.userData.modifiers as ModifierConfig[]) ?? [];
    const { vertices, edges, faces, triangles } = countGeometryStats(mesh.geometry, editable);
    const base = this.serializeForStorage(mesh);
    return {
      ...base,
      materialId: base.materialId ?? DEFAULT_MATERIAL_ID,
      modifiers: this.cloneModifiers(modifiers),
      vertexCount: vertices,
      edgeCount: edges,
      faceCount: faces,
      triangleCount: triangles,
      isEdited: Boolean(editable),
    };
  }

  public serializeAll(): SceneObjectData[] {
    const list: SceneObjectData[] = [];
    for (const mesh of this.objects.values()) {
      list.push(this.serialize(mesh));
    }
    return list;
  }

  public loadSnapshot(items: SerializedObject[]): void {
    this.clearAll();

    let maxIdNum = 0;
    for (const item of items) {
      const idMatch = /^obj_(\d+)$/.exec(item.id);
      if (idMatch) {
        maxIdNum = Math.max(maxIdNum, Number.parseInt(idMatch[1], 10));
      }

      const suffixMatch = /\.(\d+)$/.exec(item.name);
      const nextCount = suffixMatch ? Number.parseInt(suffixMatch[1], 10) + 1 : 1;
      const prevCount = this.nameCounters.get(item.type) ?? 0;
      this.nameCounters.set(item.type, Math.max(prevCount, nextCount));

      this.addPrimitive(item.type, {
        id: item.id,
        name: item.name,
        color: item.color,
        position: item.position,
        rotationDeg: item.rotation,
        scale: item.scale,
        visible: item.visible,
        locked: item.locked,
        parentId: null,
        materialId: item.materialId ?? DEFAULT_MATERIAL_ID,
        modifiers: item.modifiers ?? [],
        meshData: item.meshData,
      });
    }

    for (const item of items) {
      if (item.parentId && this.objects.has(item.parentId)) {
        this.setParent(item.id, item.parentId, true);
      }
    }

    this.idCounter = Math.max(this.idCounter, maxIdNum + 1);
    this.container.updateMatrixWorld(true);
  }

  public clearAll(): void {
    const ids = Array.from(this.objects.keys());
    for (const id of ids) {
      const mesh = this.objects.get(id);
      if (!mesh) continue;
      if (mesh.parent) {
        mesh.parent.remove(mesh);
      }
      mesh.geometry.dispose();
    }
    this.objects.clear();
    this.nameCounters.clear();
    this.idCounter = 1;
  }

  public dispose(): void {
    this.clearAll();
  }
}
