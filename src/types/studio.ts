export type PrimitiveType =
  | 'cube'
  | 'uv_sphere'
  | 'icosphere'
  | 'cylinder'
  | 'cone'
  | 'plane'
  | 'torus'
  | 'circle';

export type TransformMode = 'select' | 'translate' | 'rotate' | 'scale';

export type TransformSpace = 'world' | 'local';

export type CameraMode = 'perspective' | 'orthographic';

export type CameraViewPreset =
  | 'perspective'
  | 'front'
  | 'back'
  | 'right'
  | 'left'
  | 'top'
  | 'bottom';

export type GraphicsQuality = 'high' | 'low';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type InteractionMode = 'object' | 'edit';

export type EditSelectionMode = 'vertex' | 'edge' | 'face';

export interface EditableMeshData {
  vertices: Vec3[];
  faces: number[][];
}

export interface EditSelectionState {
  mode: EditSelectionMode;
  vertices: number[];
  edges: string[];
  faces: number[];
  multiSelect: boolean;
}

export interface MaterialData {
  id: string;
  name: string;
  baseColor: string;
  metallic: number;
  roughness: number;
  opacity: number;
  emissiveColor: string;
  emissiveIntensity: number;
  textureDataUrl: string | null;
}

export type LightType = 'directional' | 'point' | 'spot';

export interface SceneLightData {
  id: string;
  name: string;
  type: LightType;
  color: string;
  intensity: number;
  position: Vec3;
  /** Euler rotation in degrees (used to aim Directional and Spot lights). */
  rotation: Vec3;
  castShadow: boolean;
  distance: number;
  angleDeg: number;
  penumbra: number;
  visible: boolean;
}

export type LightingPresetId = 'studio' | 'dramatic' | 'daylight' | 'neon_night' | 'flat_clay';

export interface SceneEnvironmentData {
  preset: LightingPresetId;
  ambientColor: string;
  ambientIntensity: number;
  backgroundColor: string;
}

export type ModifierType = 'mirror' | 'subdivision' | 'bevel' | 'solidify' | 'array';

export interface MirrorModifierParams {
  axis: 'x' | 'y' | 'z';
  offset: number;
}

export interface SubdivisionModifierParams {
  levels: 1 | 2;
}

export interface BevelModifierParams {
  width: number;
}

export interface SolidifyModifierParams {
  thickness: number;
  offset: number;
}

export interface ArrayModifierParams {
  count: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

export type ModifierConfig =
  | { id: string; type: 'mirror'; enabled: boolean; params: MirrorModifierParams }
  | { id: string; type: 'subdivision'; enabled: boolean; params: SubdivisionModifierParams }
  | { id: string; type: 'bevel'; enabled: boolean; params: BevelModifierParams }
  | { id: string; type: 'solidify'; enabled: boolean; params: SolidifyModifierParams }
  | { id: string; type: 'array'; enabled: boolean; params: ArrayModifierParams };

export interface SceneObjectData {
  id: string;
  name: string;
  type: PrimitiveType;
  parentId: string | null;
  materialId: string;
  modifiers: ModifierConfig[];
  visible: boolean;
  locked: boolean;
  position: Vec3;
  /** Euler angles in degrees (XYZ order) for intuitive inspector editing. */
  rotation: Vec3;
  scale: Vec3;
  color: string;
  vertexCount: number;
  edgeCount: number;
  faceCount: number;
  triangleCount: number;
  isEdited: boolean;
}

export interface SerializedObject {
  id: string;
  name: string;
  type: PrimitiveType;
  parentId: string | null;
  materialId?: string;
  modifiers?: ModifierConfig[];
  visible: boolean;
  locked: boolean;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  meshData?: EditableMeshData;
}

export interface CameraSnapshot {
  mode: CameraMode;
  position: Vec3;
  rotation: Vec3;
  target: Vec3;
  fov: number;
  orthoHalfHeight: number;
  zoom: number;
}

export type InterpolationMode = 'linear' | 'ease_in_out' | 'step';

export interface Keyframe {
  frame: number;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  interpolation: InterpolationMode;
}

export interface ObjectAnimationTrack {
  objectId: string;
  keyframes: Keyframe[];
}

export interface AnimationData {
  fps: number;
  startFrame: number;
  endFrame: number;
  currentFrame: number;
  loop: boolean;
  tracks: ObjectAnimationTrack[];
}

export const PROJECT_FORMAT = 'steve-3d-studio' as const;
export const PROJECT_SCHEMA_VERSION = 4 as const;

export interface ProjectDocument {
  format: typeof PROJECT_FORMAT;
  schemaVersion: typeof PROJECT_SCHEMA_VERSION;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  objects: SerializedObject[];
  materials: MaterialData[];
  lights: SceneLightData[];
  environment: SceneEnvironmentData;
  animation: AnimationData;
  camera: CameraSnapshot;
}

export interface ProjectSummary {
  id: string;
  name: string;
  objectCount: number;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  undoCount: number;
  redoCount: number;
}

export interface SceneSnapshot {
  objects: SerializedObject[];
  materials?: MaterialData[];
  lights?: SceneLightData[];
  environment?: SceneEnvironmentData;
  animation?: AnimationData;
  selectedId: string | null;
}

export type RenderFormat = 'png' | 'jpeg';

export interface RenderResolutionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const RENDER_RESOLUTIONS: RenderResolutionPreset[] = [
  { id: 'hd', label: 'HD 720p', width: 1280, height: 720 },
  { id: 'fhd', label: 'Full HD 1080p', width: 1920, height: 1080 },
  { id: 'square', label: 'Square 1080', width: 1080, height: 1080 },
  { id: 'portrait', label: 'Portrait 1080', width: 1080, height: 1920 },
  { id: 'qhd', label: '2K 1440p', width: 2560, height: 1440 },
];

export interface RenderSettings {
  width: number;
  height: number;
  format: RenderFormat;
  transparentBg: boolean;
  aoApproximation: boolean;
  shadows: boolean;
}

export interface RenderResult {
  dataUrl: string;
  width: number;
  height: number;
  format: RenderFormat;
  elapsedMs: number;
  byteSizeEstimate: number;
}

export interface EngineStats {
  fps: number;
  triangles: number;
  drawCalls: number;
  geometries: number;
  textures: number;
  objectCount: number;
  heapMb: number | null;
}

export interface SnapSettings {
  enabled: boolean;
  translateStep: number;
  rotateStepDeg: number;
  scaleStep: number;
}

export interface DisplaySettings {
  showGrid: boolean;
  showAxes: boolean;
  wireframe: boolean;
  showStats: boolean;
}

export interface PrimitiveMeta {
  type: PrimitiveType;
  label: string;
  shortLabel: string;
  defaultColor: string;
}

export const PRIMITIVE_CATALOG: PrimitiveMeta[] = [
  { type: 'cube', label: 'Cube', shortLabel: 'Cube', defaultColor: '#b8bcc4' },
  { type: 'uv_sphere', label: 'UV Sphere', shortLabel: 'Sphere', defaultColor: '#aeb8c6' },
  { type: 'icosphere', label: 'Icosphere', shortLabel: 'Ico', defaultColor: '#b9b4c7' },
  { type: 'cylinder', label: 'Cylinder', shortLabel: 'Cylinder', defaultColor: '#b4c0b8' },
  { type: 'cone', label: 'Cone', shortLabel: 'Cone', defaultColor: '#c9b8a8' },
  { type: 'plane', label: 'Plane', shortLabel: 'Plane', defaultColor: '#a6aab2' },
  { type: 'torus', label: 'Torus', shortLabel: 'Torus', defaultColor: '#c4b2b2' },
  { type: 'circle', label: 'Circle', shortLabel: 'Circle', defaultColor: '#aab6c0' },
];
