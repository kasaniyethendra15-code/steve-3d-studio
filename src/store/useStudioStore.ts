import { create } from 'zustand';
import type {
  AnimationData,
  CameraMode,
  CameraSnapshot,
  DisplaySettings,
  EditSelectionState,
  EngineStats,
  GraphicsQuality,
  HistoryState,
  InteractionMode,
  InterpolationMode,
  MaterialData,
  SceneEnvironmentData,
  SceneLightData,
  SceneObjectData,
  SnapSettings,
  TransformMode,
  TransformSpace,
  Vec3,
} from '../types/studio';
import { getAutosaveEnabled, setAutosaveEnabled as persistAutosave } from '../storage/projectDb';

export type InspectorTab = 'properties' | 'hierarchy' | 'modifiers' | 'material' | 'scene';

interface StudioState {
  // Scene data mirrored from the Three.js engine (serializable, no Three objects).
  objects: SceneObjectData[];
  selectedId: string | null;

  // Materials, Lights, Environment & Camera
  materials: MaterialData[];
  lights: SceneLightData[];
  environment: SceneEnvironmentData;
  selectedLightId: string | null;
  cameraState: CameraSnapshot;

  // Animation timeline state
  animation: AnimationData;
  isPlaying: boolean;
  timelineOpen: boolean;
  preferredInterpolation: InterpolationMode;

  // Project metadata & persistence state
  projectId: string | null;
  projectName: string;
  projectCreatedAt: number;
  lastSavedAt: number | null;
  isDirty: boolean;
  autosaveEnabled: boolean;
  projectModalOpen: boolean;

  // History (Undo / Redo)
  history: HistoryState;

  // Object vs Edit Mode state
  interactionMode: InteractionMode;
  editSelection: EditSelectionState;

  // Tooling & gizmo state
  transformMode: TransformMode;
  transformSpace: TransformSpace;
  snap: SnapSettings;

  // Camera & viewport display state
  cameraMode: CameraMode;
  activeViewLabel: string;
  display: DisplaySettings;
  graphicsQuality: GraphicsQuality;

  // Runtime status
  stats: EngineStats;
  webglLost: boolean;
  isTransforming: boolean;
  toastMessage: string | null;

  // UI panel state (mobile-first drawers)
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  addMenuOpen: boolean;
  settingsMenuOpen: boolean;
  renderModalOpen: boolean;

  // State setters (called by engine callbacks or UI)
  setObjects: (objects: SceneObjectData[]) => void;
  updateObjectTransformState: (
    id: string,
    position: Vec3,
    rotation: Vec3,
    scale: Vec3
  ) => void;
  setSelectedId: (id: string | null) => void;

  setMaterials: (materials: MaterialData[]) => void;
  setLights: (lights: SceneLightData[]) => void;
  setEnvironment: (environment: SceneEnvironmentData) => void;
  setSelectedLightId: (id: string | null) => void;
  setCameraState: (cameraState: CameraSnapshot) => void;

  setAnimation: (animation: AnimationData) => void;
  setCurrentFrame: (frame: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setTimelineOpen: (open: boolean) => void;
  setPreferredInterpolation: (mode: InterpolationMode) => void;

  setProjectMeta: (meta: {
    id: string | null;
    name: string;
    createdAt: number;
    lastSavedAt: number | null;
    isDirty: boolean;
  }) => void;
  markDirty: () => void;
  markSaved: (id: string, name: string, timestamp: number) => void;
  setAutosaveEnabled: (enabled: boolean) => void;
  setProjectModalOpen: (open: boolean) => void;

  setHistory: (history: HistoryState) => void;
  setInteractionMode: (mode: InteractionMode) => void;
  setEditSelection: (selection: EditSelectionState) => void;

  setTransformMode: (mode: TransformMode) => void;
  setTransformSpace: (space: TransformSpace) => void;
  toggleSnap: () => void;
  setSnapSettings: (partial: Partial<SnapSettings>) => void;

  setCameraMode: (mode: CameraMode) => void;
  setActiveViewLabel: (label: string) => void;
  setDisplay: (partial: Partial<DisplaySettings>) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;

  setStats: (stats: EngineStats) => void;
  setWebglLost: (lost: boolean) => void;
  setIsTransforming: (active: boolean) => void;
  showToast: (message: string | null) => void;

  setInspectorOpen: (open: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setAddMenuOpen: (open: boolean) => void;
  setSettingsMenuOpen: (open: boolean) => void;
  setRenderModalOpen: (open: boolean) => void;
}

let toastTimer: number | null = null;

export const useStudioStore = create<StudioState>((set) => ({
  objects: [],
  selectedId: null,

  materials: [],
  lights: [],
  environment: {
    preset: 'studio',
    ambientColor: '#dce2ec',
    ambientIntensity: 0.65,
    backgroundColor: '#202124',
  },
  selectedLightId: null,
  cameraState: {
    mode: 'perspective',
    position: { x: 6.2, y: 4.6, z: 6.8 },
    rotation: { x: -29, y: 40, z: 0 },
    target: { x: 0, y: 0.7, z: 0 },
    fov: 45,
    orthoHalfHeight: 5,
    zoom: 1,
  },

  animation: {
    fps: 24,
    startFrame: 0,
    endFrame: 120,
    currentFrame: 0,
    loop: true,
    tracks: [],
  },
  isPlaying: false,
  timelineOpen: false,
  preferredInterpolation: 'ease_in_out',

  projectId: null,
  projectName: 'Untitled Scene',
  projectCreatedAt: Date.now(),
  lastSavedAt: null,
  isDirty: false,
  autosaveEnabled: typeof window !== 'undefined' ? getAutosaveEnabled() : true,
  projectModalOpen: false,

  history: {
    canUndo: false,
    canRedo: false,
    undoLabel: null,
    redoLabel: null,
    undoCount: 0,
    redoCount: 0,
  },

  interactionMode: 'object',
  editSelection: {
    mode: 'face',
    vertices: [],
    edges: [],
    faces: [],
    multiSelect: false,
  },

  transformMode: 'translate',
  transformSpace: 'world',
  snap: {
    enabled: false,
    translateStep: 0.25,
    rotateStepDeg: 15,
    scaleStep: 0.1,
  },

  cameraMode: 'perspective',
  activeViewLabel: 'Perspective',
  display: {
    showGrid: true,
    showAxes: true,
    wireframe: false,
    showStats: true,
  },
  graphicsQuality: 'high',

  stats: {
    fps: 0,
    triangles: 0,
    drawCalls: 0,
    geometries: 0,
    textures: 0,
    objectCount: 0,
    heapMb: null,
  },
  webglLost: false,
  isTransforming: false,
  toastMessage: null,

  inspectorOpen: false,
  inspectorTab: 'properties',
  addMenuOpen: false,
  settingsMenuOpen: false,
  renderModalOpen: false,

  setObjects: (objects) => set({ objects }),

  updateObjectTransformState: (id, position, rotation, scale) =>
    set((state) => {
      const idx = state.objects.findIndex((item) => item.id === id);
      if (idx === -1) return state;
      const next = state.objects.slice();
      next[idx] = {
        ...next[idx],
        position,
        rotation,
        scale,
      };
      return { objects: next };
    }),

  setSelectedId: (selectedId) => set({ selectedId }),

  setMaterials: (materials) => set({ materials }),
  setLights: (lights) => set({ lights }),
  setEnvironment: (environment) => set({ environment }),
  setSelectedLightId: (selectedLightId) => set({ selectedLightId }),
  setCameraState: (cameraState) => set({ cameraState }),

  setAnimation: (animation) => set({ animation }),
  setCurrentFrame: (frame) =>
    set((state) => ({
      animation:
        state.animation.currentFrame === frame
          ? state.animation
          : { ...state.animation, currentFrame: frame },
    })),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setTimelineOpen: (timelineOpen) => set({ timelineOpen }),
  setPreferredInterpolation: (preferredInterpolation) => set({ preferredInterpolation }),

  setProjectMeta: ({ id, name, createdAt, lastSavedAt, isDirty }) =>
    set({
      projectId: id,
      projectName: name,
      projectCreatedAt: createdAt,
      lastSavedAt,
      isDirty,
    }),

  markDirty: () => set({ isDirty: true }),

  markSaved: (id, name, timestamp) =>
    set({
      projectId: id,
      projectName: name,
      lastSavedAt: timestamp,
      isDirty: false,
    }),

  setAutosaveEnabled: (enabled) => {
    persistAutosave(enabled);
    set({ autosaveEnabled: enabled });
  },

  setProjectModalOpen: (projectModalOpen) =>
    set((state) => ({
      projectModalOpen,
      addMenuOpen: projectModalOpen ? false : state.addMenuOpen,
      settingsMenuOpen: projectModalOpen ? false : state.settingsMenuOpen,
    })),

  setHistory: (history) => set({ history }),
  setInteractionMode: (interactionMode) => set({ interactionMode }),
  setEditSelection: (editSelection) => set({ editSelection }),

  setTransformMode: (transformMode) => set({ transformMode }),
  setTransformSpace: (transformSpace) => set({ transformSpace }),
  toggleSnap: () =>
    set((state) => ({
      snap: { ...state.snap, enabled: !state.snap.enabled },
    })),
  setSnapSettings: (partial) =>
    set((state) => ({
      snap: { ...state.snap, ...partial },
    })),

  setCameraMode: (cameraMode) => set({ cameraMode }),
  setActiveViewLabel: (activeViewLabel) => set({ activeViewLabel }),
  setDisplay: (partial) =>
    set((state) => ({
      display: { ...state.display, ...partial },
    })),
  setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),

  setStats: (stats) => set({ stats }),
  setWebglLost: (webglLost) => set({ webglLost }),
  setIsTransforming: (isTransforming) => set({ isTransforming }),

  showToast: (message) => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toastMessage: message });
    if (message) {
      toastTimer = window.setTimeout(() => {
        set({ toastMessage: null });
        toastTimer = null;
      }, 2200);
    }
  },

  setInspectorOpen: (inspectorOpen) =>
    set((state) => ({
      inspectorOpen,
      addMenuOpen: inspectorOpen ? false : state.addMenuOpen,
      settingsMenuOpen: inspectorOpen ? false : state.settingsMenuOpen,
    })),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setAddMenuOpen: (addMenuOpen) =>
    set((state) => ({
      addMenuOpen,
      settingsMenuOpen: addMenuOpen ? false : state.settingsMenuOpen,
      projectModalOpen: addMenuOpen ? false : state.projectModalOpen,
    })),
  setSettingsMenuOpen: (settingsMenuOpen) =>
    set((state) => ({
      settingsMenuOpen,
      addMenuOpen: settingsMenuOpen ? false : state.addMenuOpen,
      projectModalOpen: settingsMenuOpen ? false : state.projectModalOpen,
      renderModalOpen: settingsMenuOpen ? false : state.renderModalOpen,
    })),
  setRenderModalOpen: (renderModalOpen) =>
    set((state) => ({
      renderModalOpen,
      addMenuOpen: renderModalOpen ? false : state.addMenuOpen,
      settingsMenuOpen: renderModalOpen ? false : state.settingsMenuOpen,
      projectModalOpen: renderModalOpen ? false : state.projectModalOpen,
    })),
}));
