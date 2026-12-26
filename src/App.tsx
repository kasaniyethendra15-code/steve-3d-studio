import { useCallback, useEffect, useRef } from 'react';
import { StudioEngine } from './engine';
import { useStudioStore } from './store/useStudioStore';
import {
  PROJECT_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type CameraViewPreset,
  type DisplaySettings,
  type EditSelectionMode,
  type GraphicsQuality,
  type InteractionMode,
  type InterpolationMode,
  type LightingPresetId,
  type LightType,
  type MaterialData,
  type ModifierType,
  type PrimitiveType,
  type ProjectDocument,
  type RenderResult,
  type RenderSettings,
  type SceneEnvironmentData,
  type SceneLightData,
  type SnapSettings,
  type TransformMode,
  type Vec3,
} from './types/studio';
import {
  createProjectId,
  deleteProject,
  getActiveProjectId,
  loadProject,
  saveProject,
  setActiveProjectId,
} from './storage/projectDb';
import { TopToolbar } from './components/TopToolbar';
import { ToolRail } from './components/ToolRail';
import { ViewportOverlay } from './components/ViewportOverlay';
import { AddPrimitiveMenu } from './components/AddPrimitiveMenu';
import { SettingsPopover } from './components/SettingsPopover';
import { InspectorPanel } from './components/InspectorPanel';
import { ProjectModal } from './components/ProjectModal';
import { TimelineBar } from './components/TimelineBar';
import { RenderModal } from './components/RenderModal';
import './styles/studio.css';

export function App() {
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioEngine | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const restoredRef = useRef(false);

  const persistCurrentProject = useCallback(
    async (options?: { forceNewId?: boolean; overrideName?: string; silent?: boolean }) => {
      const engine = engineRef.current;
      if (!engine) return;
      const store = useStudioStore.getState();

      const id = options?.forceNewId || !store.projectId ? createProjectId() : store.projectId;
      const name = (options?.overrideName ?? store.projectName).trim() || 'Untitled Scene';
      const now = Date.now();
      const doc: ProjectDocument = {
        format: PROJECT_FORMAT,
        schemaVersion: PROJECT_SCHEMA_VERSION,
        id,
        name,
        createdAt: options?.forceNewId ? now : store.projectCreatedAt,
        updatedAt: now,
        objects: engine.getProjectObjects(),
        materials: engine.getMaterials(),
        lights: engine.getLights(),
        environment: engine.getEnvironment(),
        animation: engine.getAnimation(),
        camera: engine.getCameraSnapshot(),
      };

      try {
        const saved = await saveProject(doc);
        useStudioStore.getState().markSaved(saved.id, saved.name, saved.updatedAt);
        if (!options?.silent) {
          useStudioStore.getState().showToast(`Saved "${saved.name}"`);
        }
      } catch {
        if (!options?.silent) {
          useStudioStore.getState().showToast('Save failed (storage unavailable)');
        }
      }
    },
    []
  );

  const scheduleAutosave = useCallback(() => {
    useStudioStore.getState().markDirty();
    if (!useStudioStore.getState().autosaveEnabled) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void persistCurrentProject({ silent: true });
    }, 1800);
  }, [persistCurrentProject]);

  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;

    const store = useStudioStore.getState();

    // Open inspector automatically on desktop/tablet landscape, keep collapsed on phones.
    if (window.innerWidth >= 1024 && !store.inspectorOpen) {
      store.setInspectorOpen(true);
    }

    const engine = new StudioEngine(host, {
      onObjectsChange: (objects) => useStudioStore.getState().setObjects(objects),
      onSelectionChange: (id) => useStudioStore.getState().setSelectedId(id),
      onTransformChange: (id, position, rotation, scale) =>
        useStudioStore.getState().updateObjectTransformState(id, position, rotation, scale),
      onMaterialsChange: (materials) => useStudioStore.getState().setMaterials(materials),
      onLightsChange: (lights) => useStudioStore.getState().setLights(lights),
      onEnvironmentChange: (env) => useStudioStore.getState().setEnvironment(env),
      onAnimationChange: (animation) => useStudioStore.getState().setAnimation(animation),
      onFrameChange: (frame) => useStudioStore.getState().setCurrentFrame(frame),
      onPlaybackChange: (playing) => useStudioStore.getState().setIsPlaying(playing),
      onCameraStateChange: (cam) => useStudioStore.getState().setCameraState(cam),
      onViewChange: (label) => useStudioStore.getState().setActiveViewLabel(label),
      onCameraModeChange: (mode) => useStudioStore.getState().setCameraMode(mode),
      onStatsUpdate: (stats) => useStudioStore.getState().setStats(stats),
      onWebglLostChange: (lost) => useStudioStore.getState().setWebglLost(lost),
      onTransformingChange: (active) => useStudioStore.getState().setIsTransforming(active),
      onHistoryChange: (history) => useStudioStore.getState().setHistory(history),
      onInteractionModeChange: (mode) => useStudioStore.getState().setInteractionMode(mode),
      onEditSelectionChange: (sel) => useStudioStore.getState().setEditSelection(sel),
      onSceneMutated: () => scheduleAutosave(),
      onNotify: (message) => useStudioStore.getState().showToast(message),
    });

    engineRef.current = engine;

    // Automatically restore the last active project from IndexedDB on load/refresh.
    if (!restoredRef.current) {
      restoredRef.current = true;
      const activeId = getActiveProjectId();
      if (activeId) {
        void loadProject(activeId)
          .then((doc) => {
            if (!doc || !engineRef.current) return;
            engineRef.current.loadProjectData(
              doc.objects,
              doc.camera,
              doc.materials,
              doc.lights,
              doc.environment,
              doc.animation
            );
            useStudioStore.getState().setSelectedLightId(null);
            useStudioStore.getState().setProjectMeta({
              id: doc.id,
              name: doc.name,
              createdAt: doc.createdAt,
              lastSavedAt: doc.updatedAt,
              isDirty: false,
            });
            useStudioStore.getState().showToast(`Restored "${doc.name}"`);
          })
          .catch(() => {
            // Fall back cleanly to starter cube if IndexedDB cannot be read.
          });
      }
    }

    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, [scheduleAutosave]);

  // Project actions
  const handleNewProject = useCallback((withStarterCube: boolean) => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    engineRef.current?.resetScene(withStarterCube);
    setActiveProjectId(null);
    useStudioStore.getState().setSelectedLightId(null);
    useStudioStore.getState().setProjectMeta({
      id: null,
      name: 'Untitled Scene',
      createdAt: Date.now(),
      lastSavedAt: null,
      isDirty: false,
    });
    useStudioStore.getState().showToast(withStarterCube ? 'New project created' : 'New empty scene');
  }, []);

  const handleSaveProject = useCallback(async () => {
    await persistCurrentProject({ silent: false });
  }, [persistCurrentProject]);

  const handleSaveAsProject = useCallback(
    async (name: string) => {
      await persistCurrentProject({ forceNewId: true, overrideName: name, silent: false });
    },
    [persistCurrentProject]
  );

  const handleOpenProject = useCallback(async (id: string) => {
    try {
      const doc = await loadProject(id);
      if (!doc || !engineRef.current) {
        useStudioStore.getState().showToast('Project could not be loaded');
        return;
      }
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      engineRef.current.loadProjectData(
        doc.objects,
        doc.camera,
        doc.materials,
        doc.lights,
        doc.environment,
        doc.animation
      );
      setActiveProjectId(doc.id);
      useStudioStore.getState().setSelectedLightId(null);
      useStudioStore.getState().setProjectMeta({
        id: doc.id,
        name: doc.name,
        createdAt: doc.createdAt,
        lastSavedAt: doc.updatedAt,
        isDirty: false,
      });
      useStudioStore.getState().showToast(`Opened "${doc.name}"`);
    } catch {
      useStudioStore.getState().showToast('Failed to open project');
    }
  }, []);

  const handleDeleteProject = useCallback(async (id: string) => {
    await deleteProject(id);
    const store = useStudioStore.getState();
    if (store.projectId === id) {
      store.setProjectMeta({
        id: null,
        name: store.projectName,
        createdAt: Date.now(),
        lastSavedAt: null,
        isDirty: true,
      });
    }
    store.showToast('Project deleted');
  }, []);

  const handleImportModel = useCallback(async (file: File) => {
    try {
      await engineRef.current?.importModel(file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Import failed';
      useStudioStore.getState().showToast(msg);
    }
  }, []);

  const handleExportModel = useCallback(async (binary: boolean) => {
    try {
      const name = useStudioStore.getState().projectName;
      await engineRef.current?.exportModel(binary, name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      useStudioStore.getState().showToast(msg);
    }
  }, []);

  const handleRenderImage = useCallback((settings: RenderSettings): RenderResult | null => {
    if (!engineRef.current) return null;
    return engineRef.current.renderFinalImage(settings);
  }, []);

  // Engine actions
  const handleUndo = useCallback(() => engineRef.current?.undo(), []);
  const handleRedo = useCallback(() => engineRef.current?.redo(), []);

  const handleModeChange = useCallback((mode: TransformMode) => {
    useStudioStore.getState().setTransformMode(mode);
    engineRef.current?.setTransformMode(mode);
  }, []);

  const handleSpaceToggle = useCallback(() => {
    const current = useStudioStore.getState().transformSpace;
    const next = current === 'world' ? 'local' : 'world';
    useStudioStore.getState().setTransformSpace(next);
    engineRef.current?.setTransformSpace(next);
    useStudioStore.getState().showToast(`Space: ${next === 'world' ? 'World' : 'Local'}`);
  }, []);

  const handleSnapToggle = useCallback(() => {
    useStudioStore.getState().toggleSnap();
    const nextSnap = useStudioStore.getState().snap;
    engineRef.current?.setSnap(nextSnap);
    useStudioStore.getState().showToast(nextSnap.enabled ? 'Snap enabled' : 'Snap disabled');
  }, []);

  const handleSnapChange = useCallback((partial: Partial<SnapSettings>) => {
    useStudioStore.getState().setSnapSettings(partial);
    const nextSnap = useStudioStore.getState().snap;
    engineRef.current?.setSnap(nextSnap);
  }, []);

  const handleDisplayChange = useCallback((partial: Partial<DisplaySettings>) => {
    useStudioStore.getState().setDisplay(partial);
    if (typeof partial.showGrid === 'boolean') {
      engineRef.current?.setGridVisible(partial.showGrid);
    }
    if (typeof partial.showAxes === 'boolean') {
      engineRef.current?.setAxesVisible(partial.showAxes);
    }
    if (typeof partial.wireframe === 'boolean') {
      engineRef.current?.setWireframe(partial.wireframe);
    }
  }, []);

  const handleQualityChange = useCallback((quality: GraphicsQuality) => {
    useStudioStore.getState().setGraphicsQuality(quality);
    engineRef.current?.setGraphicsQuality(quality);
  }, []);

  const handleToggleCameraMode = useCallback(() => engineRef.current?.toggleCameraMode(), []);
  const handleCameraPreset = useCallback((preset: CameraViewPreset) => engineRef.current?.setCameraPreset(preset), []);
  const handleAddPrimitive = useCallback((type: PrimitiveType) => engineRef.current?.addPrimitive(type), []);
  const handleFocusSelected = useCallback(() => engineRef.current?.focusSelected(), []);
  const handleDuplicateSelected = useCallback(() => engineRef.current?.duplicateSelected(), []);
  const handleDeleteSelected = useCallback(() => engineRef.current?.deleteSelected(), []);
  const handleSelectObject = useCallback((id: string) => engineRef.current?.selectObject(id), []);
  const handleRenameObject = useCallback((id: string, name: string) => engineRef.current?.renameObject(id, name), []);
  const handleSetParent = useCallback((childId: string, parentId: string | null) => engineRef.current?.setParent(childId, parentId), []);
  const handleToggleVisibility = useCallback((id: string, visible: boolean) => engineRef.current?.setObjectVisibility(id, visible), []);
  const handleToggleLocked = useCallback((id: string, locked: boolean) => engineRef.current?.setObjectLocked(id, locked), []);
  const handleDeleteObject = useCallback((id: string) => engineRef.current?.deleteObject(id), []);
  const handleResetTransform = useCallback((id: string) => engineRef.current?.resetObjectTransform(id), []);
  const handleBeginTransformBatch = useCallback((label: string) => engineRef.current?.beginTransformBatch(label), []);
  const handleEndTransformBatch = useCallback(() => engineRef.current?.endTransformBatch(), []);

  const handleUpdateTransform = useCallback(
    (
      id: string,
      partial: {
        position?: Partial<Vec3>;
        rotation?: Partial<Vec3>;
        scale?: Partial<Vec3>;
      }
    ) => {
      engineRef.current?.updateObjectTransform(id, partial, false);
    },
    []
  );

  // Edit Mode handlers
  const handleInteractionModeChange = useCallback(
    (mode: InteractionMode) => engineRef.current?.setInteractionMode(mode),
    []
  );
  const handleEditSelectionModeChange = useCallback(
    (mode: EditSelectionMode) => engineRef.current?.setEditSelectionMode(mode),
    []
  );
  const handleToggleMultiSelect = useCallback(() => {
    const next = !useStudioStore.getState().editSelection.multiSelect;
    engineRef.current?.setEditMultiSelect(next);
    useStudioStore.getState().showToast(next ? 'Multi-select ON' : 'Multi-select OFF');
  }, []);
  const handleSelectAllEdit = useCallback(
    () => engineRef.current?.selectAllEditElements(),
    []
  );
  const handleExtrude = useCallback(
    (distance = 0.45) => engineRef.current?.extrudeSelected(distance),
    []
  );
  const handleInset = useCallback(
    (amount = 0.28) => engineRef.current?.insetSelected(amount),
    []
  );
  const handleBevel = useCallback(
    (amount = 0.22) => engineRef.current?.bevelSelected(amount),
    []
  );
  const handleMerge = useCallback(
    () => engineRef.current?.mergeSelectedVertices(),
    []
  );
  const handleDeleteGeometry = useCallback(
    () => engineRef.current?.deleteSelectedGeometry(),
    []
  );

  // Material, Lighting & Camera handlers (Milestone 4)
  const handleCreateMaterial = useCallback(() => {
    engineRef.current?.createMaterialAndAssign(useStudioStore.getState().selectedId);
  }, []);
  const handleDuplicateMaterial = useCallback((materialId: string) => {
    engineRef.current?.duplicateMaterialAndAssign(
      materialId,
      useStudioStore.getState().selectedId
    );
  }, []);
  const handleAssignMaterial = useCallback((objectId: string, materialId: string) => {
    engineRef.current?.assignMaterial(objectId, materialId);
  }, []);
  const handleUpdateMaterial = useCallback(
    (
      materialId: string,
      partial: Partial<Omit<MaterialData, 'id'>>,
      recordUndo = false
    ) => {
      engineRef.current?.updateMaterial(materialId, partial, recordUndo);
    },
    []
  );
  const handleDeleteMaterial = useCallback((materialId: string) => {
    engineRef.current?.deleteMaterial(materialId);
  }, []);
  const handleApplyLightingPreset = useCallback((preset: LightingPresetId) => {
    engineRef.current?.applyLightingPreset(preset);
  }, []);
  const handleUpdateEnvironment = useCallback((partial: Partial<SceneEnvironmentData>) => {
    engineRef.current?.updateEnvironment(partial);
  }, []);
  const handleAddLight = useCallback((type: LightType) => {
    const created = engineRef.current?.addLight(type);
    if (created) useStudioStore.getState().setSelectedLightId(created.id);
  }, []);
  const handleUpdateLight = useCallback(
    (id: string, partial: Partial<Omit<SceneLightData, 'id' | 'type'>>) => {
      engineRef.current?.updateLight(id, partial);
    },
    []
  );
  const handleDeleteLight = useCallback((id: string) => {
    engineRef.current?.deleteLight(id);
    if (useStudioStore.getState().selectedLightId === id) {
      useStudioStore.getState().setSelectedLightId(null);
    }
  }, []);
  const handleSetCameraPosition = useCallback((pos: Partial<Vec3>) => {
    engineRef.current?.setCameraPosition(pos);
  }, []);
  const handleSetCameraRotation = useCallback((rot: Partial<Vec3>) => {
    engineRef.current?.setCameraRotation(rot);
  }, []);
  const handleSetCameraFov = useCallback((fov: number) => {
    engineRef.current?.setCameraFov(fov);
  }, []);
  const handleResetCamera = useCallback(() => {
    engineRef.current?.setCameraPreset('perspective');
  }, []);

  // Modifier stack handlers (Milestone 5)
  const handleAddModifier = useCallback((objectId: string, type: ModifierType) => {
    engineRef.current?.addModifier(objectId, type);
  }, []);
  const handleUpdateModifier = useCallback(
    (
      objectId: string,
      modId: string,
      patch: Partial<{ enabled: boolean; params: Record<string, unknown> }>,
      recordUndo = false
    ) => {
      engineRef.current?.updateModifier(objectId, modId, patch, recordUndo);
    },
    []
  );
  const handleMoveModifier = useCallback(
    (objectId: string, modId: string, direction: 'up' | 'down') => {
      engineRef.current?.moveModifier(objectId, modId, direction);
    },
    []
  );
  const handleDeleteModifier = useCallback((objectId: string, modId: string) => {
    engineRef.current?.deleteModifier(objectId, modId);
  }, []);
  const handleApplyModifier = useCallback((objectId: string, modId: string) => {
    engineRef.current?.applyModifier(objectId, modId);
  }, []);

  // Animation timeline handlers (Milestone 6)
  const handleTogglePlay = useCallback(() => engineRef.current?.togglePlayback(), []);
  const handleSetFrame = useCallback((frame: number) => engineRef.current?.setFrame(frame), []);
  const handleStepFrame = useCallback((delta: number) => engineRef.current?.stepFrame(delta), []);
  const handleSetFps = useCallback((fps: number) => engineRef.current?.setAnimationFps(fps), []);
  const handleSetEndFrame = useCallback((endFrame: number) => {
    const start = useStudioStore.getState().animation.startFrame;
    engineRef.current?.setAnimationRange(start, endFrame);
  }, []);
  const handleToggleLoop = useCallback(() => {
    const next = !useStudioStore.getState().animation.loop;
    engineRef.current?.setAnimationLoop(next);
  }, []);
  const handleInsertKeyframe = useCallback(
    (interpolation: InterpolationMode) => engineRef.current?.insertKeyframe(interpolation),
    []
  );
  const handleDeleteKeyframe = useCallback(() => engineRef.current?.deleteKeyframe(), []);
  const handleSetInterpolation = useCallback(
    (mode: InterpolationMode) => engineRef.current?.setKeyframeInterpolation(mode),
    []
  );

  // Keyboard shortcuts (Object Mode + Edit Mode + Animation Timeline)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod && key === 's') {
        event.preventDefault();
        void persistCurrentProject({ silent: false });
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditingText = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (isEditingText) return;

      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePlay();
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handleStepFrame(-1);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleStepFrame(1);
        return;
      }

      if (key === 'k') {
        handleInsertKeyframe(useStudioStore.getState().preferredInterpolation);
        return;
      }

      if (key === 'tab') {
        event.preventDefault();
        const current = useStudioStore.getState().interactionMode;
        handleInteractionModeChange(current === 'object' ? 'edit' : 'object');
        return;
      }

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (mod && key === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      const inEditMode = useStudioStore.getState().interactionMode === 'edit';

      if (inEditMode) {
        switch (key) {
          case '1':
            handleEditSelectionModeChange('vertex');
            return;
          case '2':
            handleEditSelectionModeChange('edge');
            return;
          case '3':
            handleEditSelectionModeChange('face');
            return;
          case 'a':
            event.preventDefault();
            handleSelectAllEdit();
            return;
          case 'e':
            handleExtrude();
            return;
          case 'i':
            handleInset();
            return;
          case 'b':
            handleBevel();
            return;
          case 'm':
            handleMerge();
            return;
        }
      }

      if (event.shiftKey && key === 'd' && !inEditMode) {
        event.preventDefault();
        handleDuplicateSelected();
        return;
      }

      switch (key) {
        case 'q':
          handleModeChange('select');
          break;
        case 'w':
        case 'g':
          handleModeChange('translate');
          break;
        case 'e':
        case 'r':
          handleModeChange('rotate');
          break;
        case 's':
          handleModeChange('scale');
          break;
        case 'f':
          handleFocusSelected();
          break;
        case 'x':
        case 'delete':
        case 'backspace':
          if (useStudioStore.getState().selectedId) {
            event.preventDefault();
            handleDeleteSelected();
          }
          break;
        case '1':
          handleCameraPreset('front');
          break;
        case '3':
          handleCameraPreset('right');
          break;
        case '7':
          handleCameraPreset('top');
          break;
        case '5':
          handleToggleCameraMode();
          break;
        case 'escape':
          useStudioStore.getState().setAddMenuOpen(false);
          useStudioStore.getState().setSettingsMenuOpen(false);
          useStudioStore.getState().setProjectModalOpen(false);
          useStudioStore.getState().setRenderModalOpen(false);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBevel,
    handleCameraPreset,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleEditSelectionModeChange,
    handleExtrude,
    handleFocusSelected,
    handleInsertKeyframe,
    handleInset,
    handleInteractionModeChange,
    handleMerge,
    handleModeChange,
    handleRedo,
    handleSelectAllEdit,
    handleStepFrame,
    handleToggleCameraMode,
    handleTogglePlay,
    handleUndo,
    persistCurrentProject,
  ]);

  return (
    <div className="studio-app">
      <TopToolbar
        onToggleCameraMode={handleToggleCameraMode}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      <div className="studio-workspace">
        <main className="viewport-container">
          <div
            ref={viewportHostRef}
            className="viewport-canvas-host"
            id="studio-viewport"
          />
          <ViewportOverlay
            onCameraPreset={handleCameraPreset}
            onInteractionModeChange={handleInteractionModeChange}
            onEditSelectionModeChange={handleEditSelectionModeChange}
            onToggleMultiSelect={handleToggleMultiSelect}
            onSelectAllEdit={handleSelectAllEdit}
          />
        </main>

        <ToolRail
          onModeChange={handleModeChange}
          onSpaceToggle={handleSpaceToggle}
          onSnapToggle={handleSnapToggle}
          onFocus={handleFocusSelected}
          onDuplicate={handleDuplicateSelected}
          onDelete={handleDeleteSelected}
          onExtrude={() => handleExtrude()}
          onInset={() => handleInset()}
          onBevel={() => handleBevel()}
          onMerge={handleMerge}
        />

        <InspectorPanel
          onSelectObject={handleSelectObject}
          onRenameObject={handleRenameObject}
          onSetParent={handleSetParent}
          onToggleVisibility={handleToggleVisibility}
          onToggleLocked={handleToggleLocked}
          onDeleteObject={handleDeleteObject}
          onDuplicateSelected={handleDuplicateSelected}
          onFocusSelected={handleFocusSelected}
          onResetTransform={handleResetTransform}
          onBeginTransformBatch={handleBeginTransformBatch}
          onEndTransformBatch={handleEndTransformBatch}
          onInteractionModeChange={handleInteractionModeChange}
          onExtrude={handleExtrude}
          onInset={handleInset}
          onBevel={handleBevel}
          onMerge={handleMerge}
          onDeleteGeometry={handleDeleteGeometry}
          onAddModifier={handleAddModifier}
          onUpdateModifier={handleUpdateModifier}
          onMoveModifier={handleMoveModifier}
          onDeleteModifier={handleDeleteModifier}
          onApplyModifier={handleApplyModifier}
          onCreateMaterial={handleCreateMaterial}
          onDuplicateMaterial={handleDuplicateMaterial}
          onAssignMaterial={handleAssignMaterial}
          onUpdateMaterial={handleUpdateMaterial}
          onDeleteMaterial={handleDeleteMaterial}
          onApplyLightingPreset={handleApplyLightingPreset}
          onUpdateEnvironment={handleUpdateEnvironment}
          onAddLight={handleAddLight}
          onUpdateLight={handleUpdateLight}
          onDeleteLight={handleDeleteLight}
          onToggleCameraMode={handleToggleCameraMode}
          onSetCameraPosition={handleSetCameraPosition}
          onSetCameraRotation={handleSetCameraRotation}
          onSetCameraFov={handleSetCameraFov}
          onResetCamera={handleResetCamera}
          onUpdateTransform={handleUpdateTransform}
        />
      </div>

      <TimelineBar
        onTogglePlay={handleTogglePlay}
        onSetFrame={handleSetFrame}
        onStepFrame={handleStepFrame}
        onSetFps={handleSetFps}
        onSetEndFrame={handleSetEndFrame}
        onToggleLoop={handleToggleLoop}
        onInsertKeyframe={handleInsertKeyframe}
        onDeleteKeyframe={handleDeleteKeyframe}
        onSetInterpolation={handleSetInterpolation}
      />

      <AddPrimitiveMenu onAdd={handleAddPrimitive} />
      <SettingsPopover
        onDisplayChange={handleDisplayChange}
        onQualityChange={handleQualityChange}
        onSnapChange={handleSnapChange}
        onCameraPreset={handleCameraPreset}
      />
      <ProjectModal
        onNewProject={handleNewProject}
        onSaveProject={handleSaveProject}
        onSaveAsProject={handleSaveAsProject}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
        onImportModel={handleImportModel}
        onExportModel={handleExportModel}
      />
      <RenderModal onRender={handleRenderImage} />
    </div>
  );
}

export default App;
