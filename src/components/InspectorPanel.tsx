import { useMemo, useState } from 'react';
import {
  X,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Copy,
  Focus,
  RotateCcw,
  Layers,
  Sliders,
  Plus,
  ChevronRight,
  ChevronDown,
  GitBranch,
  PenTool,
  ArrowUpFromLine,
  SquareDot,
  Hexagon,
  GitMerge,
  Palette,
  Sun,
  Wrench,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type {
  InteractionMode,
  LightingPresetId,
  LightType,
  MaterialData,
  ModifierType,
  SceneEnvironmentData,
  SceneLightData,
  SceneObjectData,
  Vec3,
} from '../types/studio';
import { PrimitiveIcon } from './PrimitiveIcon';
import { NumberField } from './NumberField';
import { MaterialTab } from './MaterialTab';
import { SceneTab } from './SceneTab';
import { ModifiersTab } from './ModifiersTab';

interface InspectorPanelProps {
  onSelectObject: (id: string) => void;
  onRenameObject: (id: string, name: string) => void;
  onSetParent: (childId: string, parentId: string | null) => void;
  onToggleVisibility: (id: string, visible: boolean) => void;
  onToggleLocked: (id: string, locked: boolean) => void;
  onDeleteObject: (id: string) => void;
  onDuplicateSelected: () => void;
  onFocusSelected: () => void;
  onResetTransform: (id: string) => void;
  onBeginTransformBatch: (label: string) => void;
  onEndTransformBatch: () => void;
  onInteractionModeChange: (mode: InteractionMode) => void;
  onExtrude: (distance: number) => void;
  onInset: (amount: number) => void;
  onBevel: (amount: number) => void;
  onMerge: () => void;
  onDeleteGeometry: () => void;
  onAddModifier: (objectId: string, type: ModifierType) => void;
  onUpdateModifier: (
    objectId: string,
    modId: string,
    patch: Partial<{ enabled: boolean; params: Record<string, unknown> }>,
    recordUndo?: boolean
  ) => void;
  onMoveModifier: (objectId: string, modId: string, direction: 'up' | 'down') => void;
  onDeleteModifier: (objectId: string, modId: string) => void;
  onApplyModifier: (objectId: string, modId: string) => void;
  onCreateMaterial: () => void;
  onDuplicateMaterial: (materialId: string) => void;
  onAssignMaterial: (objectId: string, materialId: string) => void;
  onUpdateMaterial: (
    materialId: string,
    partial: Partial<Omit<MaterialData, 'id'>>,
    recordUndo?: boolean
  ) => void;
  onDeleteMaterial: (materialId: string) => void;
  onApplyLightingPreset: (preset: LightingPresetId) => void;
  onUpdateEnvironment: (partial: Partial<SceneEnvironmentData>) => void;
  onAddLight: (type: LightType) => void;
  onUpdateLight: (id: string, partial: Partial<Omit<SceneLightData, 'id' | 'type'>>) => void;
  onDeleteLight: (id: string) => void;
  onToggleCameraMode: () => void;
  onSetCameraPosition: (pos: Partial<Vec3>) => void;
  onSetCameraRotation: (rot: Partial<Vec3>) => void;
  onSetCameraFov: (fov: number) => void;
  onResetCamera: () => void;
  onUpdateTransform: (
    id: string,
    partial: {
      position?: Partial<Vec3>;
      rotation?: Partial<Vec3>;
      scale?: Partial<Vec3>;
    }
  ) => void;
}

interface TreeRow {
  obj: SceneObjectData;
  depth: number;
  hasChildren: boolean;
  childCount: number;
}

function collectDescendants(objects: SceneObjectData[], rootId: string): Set<string> {
  const result = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const obj of objects) {
      if (obj.parentId === current && !result.has(obj.id)) {
        result.add(obj.id);
        stack.push(obj.id);
      }
    }
  }
  return result;
}

export function InspectorPanel({
  onSelectObject,
  onRenameObject,
  onSetParent,
  onToggleVisibility,
  onToggleLocked,
  onDeleteObject,
  onDuplicateSelected,
  onFocusSelected,
  onResetTransform,
  onBeginTransformBatch,
  onEndTransformBatch,
  onInteractionModeChange,
  onExtrude,
  onInset,
  onBevel,
  onMerge,
  onDeleteGeometry,
  onAddModifier,
  onUpdateModifier,
  onMoveModifier,
  onDeleteModifier,
  onApplyModifier,
  onCreateMaterial,
  onDuplicateMaterial,
  onAssignMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
  onApplyLightingPreset,
  onUpdateEnvironment,
  onAddLight,
  onUpdateLight,
  onDeleteLight,
  onToggleCameraMode,
  onSetCameraPosition,
  onSetCameraRotation,
  onSetCameraFov,
  onResetCamera,
  onUpdateTransform,
}: InspectorPanelProps) {
  const open = useStudioStore((s) => s.inspectorOpen);
  const tab = useStudioStore((s) => s.inspectorTab);
  const objects = useStudioStore((s) => s.objects);
  const selectedId = useStudioStore((s) => s.selectedId);
  const interactionMode = useStudioStore((s) => s.interactionMode);
  const editSelection = useStudioStore((s) => s.editSelection);
  const setOpen = useStudioStore((s) => s.setInspectorOpen);
  const setTab = useStudioStore((s) => s.setInspectorTab);
  const setAddMenuOpen = useStudioStore((s) => s.setAddMenuOpen);

  const selectedObj = selectedId
    ? objects.find((item) => item.id === selectedId) ?? null
    : null;

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [extrudeDist, setExtrudeDist] = useState(0.45);
  const [insetAmount, setInsetAmount] = useState(0.28);
  const [bevelAmount, setBevelAmount] = useState(0.22);
  const displayedName = nameDraft !== null ? nameDraft : selectedObj?.name ?? '';

  // Build ordered parent-child tree for the Hierarchy tab.
  const treeRows = useMemo<TreeRow[]>(() => {
    const byParent = new Map<string | null, SceneObjectData[]>();
    const validIds = new Set(objects.map((o) => o.id));

    for (const obj of objects) {
      const key = obj.parentId && validIds.has(obj.parentId) ? obj.parentId : null;
      const list = byParent.get(key) ?? [];
      list.push(obj);
      byParent.set(key, list);
    }

    const rows: TreeRow[] = [];
    const visited = new Set<string>();

    const walk = (parentId: string | null, depth: number) => {
      const children = byParent.get(parentId) ?? [];
      for (const child of children) {
        if (visited.has(child.id)) continue;
        visited.add(child.id);
        const subChildren = byParent.get(child.id) ?? [];
        rows.push({
          obj: child,
          depth,
          hasChildren: subChildren.length > 0,
          childCount: subChildren.length,
        });
        if (!collapsedIds.has(child.id)) {
          walk(child.id, depth + 1);
        }
      }
    };

    walk(null, 0);
    return rows;
  }, [objects, collapsedIds]);

  const validParentCandidates = useMemo(() => {
    if (!selectedObj) return [];
    const excluded = collectDescendants(objects, selectedObj.id);
    excluded.add(selectedObj.id);
    return objects.filter((item) => !excluded.has(item.id));
  }, [objects, selectedObj]);

  if (!open) return null;

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const commitName = () => {
    if (!selectedObj || nameDraft === null) return;
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== selectedObj.name) {
      onRenameObject(selectedObj.id, trimmed);
    }
    setNameDraft(null);
  };

  return (
    <aside className="inspector-panel" aria-label="Scene hierarchy and object properties">
      <div className="inspector-header">
        <div className="inspector-tabs five-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            id="tab-properties"
            aria-selected={tab === 'properties'}
            className={`inspector-tab ${tab === 'properties' ? 'active' : ''}`}
            onClick={() => setTab('properties')}
          >
            <Sliders size={11} />
            <span>Props</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-hierarchy"
            aria-selected={tab === 'hierarchy'}
            className={`inspector-tab ${tab === 'hierarchy' ? 'active' : ''}`}
            onClick={() => setTab('hierarchy')}
          >
            <Layers size={11} />
            <span>Objs</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-modifiers"
            aria-selected={tab === 'modifiers'}
            className={`inspector-tab ${tab === 'modifiers' ? 'active' : ''}`}
            onClick={() => setTab('modifiers')}
          >
            <Wrench size={11} />
            <span>Mod</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-material"
            aria-selected={tab === 'material'}
            className={`inspector-tab ${tab === 'material' ? 'active' : ''}`}
            onClick={() => setTab('material')}
          >
            <Palette size={11} />
            <span>Mat</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-scene"
            aria-selected={tab === 'scene'}
            className={`inspector-tab ${tab === 'scene' ? 'active' : ''}`}
            onClick={() => setTab('scene')}
          >
            <Sun size={11} />
            <span>Scene</span>
          </button>
        </div>
        <button
          type="button"
          className="sheet-close"
          aria-label="Close inspector panel"
          onClick={() => setOpen(false)}
        >
          <X size={16} />
        </button>
      </div>

      <div className="inspector-body">
        {tab === 'modifiers' ? (
          <ModifiersTab
            onAddModifier={onAddModifier}
            onUpdateModifier={onUpdateModifier}
            onMoveModifier={onMoveModifier}
            onDeleteModifier={onDeleteModifier}
            onApplyModifier={onApplyModifier}
          />
        ) : tab === 'material' ? (
          <MaterialTab
            onCreateMaterial={onCreateMaterial}
            onDuplicateMaterial={onDuplicateMaterial}
            onAssignMaterial={onAssignMaterial}
            onUpdateMaterial={onUpdateMaterial}
            onDeleteMaterial={onDeleteMaterial}
          />
        ) : tab === 'scene' ? (
          <SceneTab
            onApplyPreset={onApplyLightingPreset}
            onUpdateEnvironment={onUpdateEnvironment}
            onAddLight={onAddLight}
            onUpdateLight={onUpdateLight}
            onDeleteLight={onDeleteLight}
            onToggleCameraMode={onToggleCameraMode}
            onSetCameraPosition={onSetCameraPosition}
            onSetCameraRotation={onSetCameraRotation}
            onSetCameraFov={onSetCameraFov}
            onResetCamera={onResetCamera}
          />
        ) : tab === 'hierarchy' ? (
          <>
            <div className="hierarchy-toolbar">
              <span className="section-label">Scene Collection</span>
              <button
                type="button"
                className="tb-btn"
                style={{ height: 28, padding: '0 8px', fontSize: 11 }}
                onClick={() => setAddMenuOpen(true)}
              >
                <Plus size={13} />
                <span>Add</span>
              </button>
            </div>

            {objects.length === 0 ? (
              <div className="prop-empty">
                <p>No objects in scene.</p>
                <button
                  type="button"
                  className="tb-btn primary"
                  onClick={() => setAddMenuOpen(true)}
                >
                  <Plus size={14} />
                  <span>Add Primitive</span>
                </button>
              </div>
            ) : (
              <div className="hierarchy-list" role="tree" aria-label="Scene object tree">
                {treeRows.map(({ obj, depth, hasChildren, childCount }) => {
                  const isSelected = obj.id === selectedId;
                  const isCollapsed = collapsedIds.has(obj.id);
                  return (
                    <div
                      key={obj.id}
                      role="treeitem"
                      aria-expanded={hasChildren ? !isCollapsed : undefined}
                      aria-selected={isSelected}
                      className={`hierarchy-item ${isSelected ? 'selected' : ''} ${
                        obj.visible ? '' : 'hidden-obj'
                      }`}
                      style={{ paddingLeft: 6 + depth * 16 }}
                    >
                      {hasChildren ? (
                        <button
                          type="button"
                          className="tree-chevron-btn"
                          aria-label={isCollapsed ? `Expand ${obj.name}` : `Collapse ${obj.name}`}
                          onClick={() => toggleCollapse(obj.id)}
                        >
                          {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        </button>
                      ) : (
                        <span className="tree-chevron-spacer" aria-hidden="true" />
                      )}

                      <button
                        type="button"
                        className="hierarchy-select-area"
                        onClick={() => onSelectObject(obj.id)}
                      >
                        <PrimitiveIcon type={obj.type} size={15} />
                        <span className="hierarchy-name">{obj.name}</span>
                        {hasChildren && isCollapsed && (
                          <span className="hierarchy-child-badge">+{childCount}</span>
                        )}
                      </button>

                      <div className="hierarchy-actions">
                        <button
                          type="button"
                          className={`icon-action-btn ${obj.visible ? '' : 'active'}`}
                          title={obj.visible ? 'Hide object' : 'Show object'}
                          aria-label={obj.visible ? `Hide ${obj.name}` : `Show ${obj.name}`}
                          onClick={() => onToggleVisibility(obj.id, !obj.visible)}
                        >
                          {obj.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          type="button"
                          className={`icon-action-btn ${obj.locked ? 'active' : ''}`}
                          title={obj.locked ? 'Unlock selection' : 'Lock selection'}
                          aria-label={obj.locked ? `Unlock ${obj.name}` : `Lock ${obj.name}`}
                          onClick={() => onToggleLocked(obj.id, !obj.locked)}
                        >
                          {obj.locked ? <Lock size={13} /> : <Unlock size={13} />}
                        </button>
                        <button
                          type="button"
                          className="icon-action-btn danger"
                          title={`Delete ${obj.name}`}
                          aria-label={`Delete ${obj.name}`}
                          onClick={() => onDeleteObject(obj.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : !selectedObj ? (
          <div className="prop-empty">
            <p>Tap an object in the 3D viewport or choose one from Objects to edit its transform.</p>
            <button
              type="button"
              className="tb-btn"
              onClick={() => setTab('hierarchy')}
            >
              <Layers size={14} />
              <span>Browse Objects</span>
            </button>
          </div>
        ) : (
          <>
            <div className="prop-block">
              <div className="object-name-row">
                <PrimitiveIcon type={selectedObj.type} size={18} />
                <input
                  type="text"
                  className="object-name-input"
                  aria-label="Object name"
                  value={displayedName}
                  onFocus={() => setNameDraft(selectedObj.name)}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitName();
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      setNameDraft(null);
                      e.currentTarget.blur();
                    }
                  }}
                />
              </div>

              <div className="object-meta-row">
                <span className="object-type-badge">
                  {selectedObj.isEdited ? 'mesh' : selectedObj.type.replace('_', ' ')}
                </span>
                <span>{selectedObj.vertexCount}v</span>
                <span>{selectedObj.edgeCount}e</span>
                <span>{selectedObj.faceCount}f</span>
              </div>

              <button
                type="button"
                id="btn-inspector-edit-toggle"
                className={`edit-mode-cta ${interactionMode === 'edit' ? 'active' : ''}`}
                onClick={() =>
                  onInteractionModeChange(interactionMode === 'edit' ? 'object' : 'edit')
                }
              >
                <PenTool size={14} />
                <span>{interactionMode === 'edit' ? 'Done Editing Mesh' : 'Edit Mesh Geometry'}</span>
              </button>

              {interactionMode === 'object' && (
                <div className="quick-actions-row">
                  <button
                    type="button"
                    className="quick-action-btn"
                    onClick={onDuplicateSelected}
                  >
                    <Copy size={14} />
                    <span>Clone</span>
                  </button>
                  <button
                    type="button"
                    className="quick-action-btn"
                    onClick={onFocusSelected}
                  >
                    <Focus size={14} />
                    <span>Focus</span>
                  </button>
                  <button
                    type="button"
                    className="quick-action-btn"
                    onClick={() => onResetTransform(selectedObj.id)}
                  >
                    <RotateCcw size={14} />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    className="quick-action-btn danger"
                    onClick={() => onDeleteObject(selectedObj.id)}
                  >
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>

            {interactionMode === 'edit' && (
              <div className="prop-block">
                <span className="section-label">Mesh Operations</span>

                <div className="mesh-op-card">
                  <div className="mesh-op-header">
                    <label htmlFor="range-extrude">Extrude Distance</label>
                    <span>{extrudeDist.toFixed(2)} m</span>
                  </div>
                  <div className="mesh-op-controls">
                    <input
                      id="range-extrude"
                      type="range"
                      min="-1.5"
                      max="1.5"
                      step="0.05"
                      value={extrudeDist}
                      onChange={(e) => setExtrudeDist(Number.parseFloat(e.target.value))}
                    />
                    <button
                      type="button"
                      className="mesh-op-apply"
                      disabled={editSelection.mode !== 'face' || editSelection.faces.length === 0}
                      onClick={() => onExtrude(extrudeDist)}
                    >
                      <ArrowUpFromLine size={13} />
                      <span>Extrude</span>
                    </button>
                  </div>
                </div>

                <div className="mesh-op-card">
                  <div className="mesh-op-header">
                    <label htmlFor="range-inset">Inset Amount</label>
                    <span>{Math.round(insetAmount * 100)}%</span>
                  </div>
                  <div className="mesh-op-controls">
                    <input
                      id="range-inset"
                      type="range"
                      min="0.05"
                      max="0.85"
                      step="0.05"
                      value={insetAmount}
                      onChange={(e) => setInsetAmount(Number.parseFloat(e.target.value))}
                    />
                    <button
                      type="button"
                      className="mesh-op-apply"
                      disabled={editSelection.mode !== 'face' || editSelection.faces.length === 0}
                      onClick={() => onInset(insetAmount)}
                    >
                      <SquareDot size={13} />
                      <span>Inset</span>
                    </button>
                  </div>
                </div>

                <div className="mesh-op-card">
                  <div className="mesh-op-header">
                    <label htmlFor="range-bevel">Bevel Width</label>
                    <span>{Math.round(bevelAmount * 100)}%</span>
                  </div>
                  <div className="mesh-op-controls">
                    <input
                      id="range-bevel"
                      type="range"
                      min="0.05"
                      max="0.45"
                      step="0.02"
                      value={bevelAmount}
                      onChange={(e) => setBevelAmount(Number.parseFloat(e.target.value))}
                    />
                    <button
                      type="button"
                      className="mesh-op-apply"
                      disabled={
                        (editSelection.mode === 'vertex' && editSelection.vertices.length === 0) ||
                        (editSelection.mode === 'edge' && editSelection.edges.length === 0) ||
                        (editSelection.mode === 'face' && editSelection.faces.length === 0)
                      }
                      onClick={() => onBevel(bevelAmount)}
                    >
                      <Hexagon size={13} />
                      <span>Bevel</span>
                    </button>
                  </div>
                </div>

                <div className="mesh-op-pair">
                  <button
                    type="button"
                    className="quick-action-btn"
                    disabled={
                      (editSelection.mode === 'vertex' && editSelection.vertices.length < 2) ||
                      (editSelection.mode === 'edge' && editSelection.edges.length === 0) ||
                      (editSelection.mode === 'face' && editSelection.faces.length === 0)
                    }
                    onClick={onMerge}
                  >
                    <GitMerge size={14} />
                    <span>Merge Verts</span>
                  </button>
                  <button
                    type="button"
                    className="quick-action-btn danger"
                    disabled={
                      (editSelection.mode === 'vertex' && editSelection.vertices.length === 0) ||
                      (editSelection.mode === 'edge' && editSelection.edges.length === 0) ||
                      (editSelection.mode === 'face' && editSelection.faces.length === 0)
                    }
                    onClick={onDeleteGeometry}
                  >
                    <Trash2 size={14} />
                    <span>Delete {editSelection.mode}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="prop-block">
              <div className="parent-field">
                <label htmlFor="select-parent-object" className="parent-label">
                  <GitBranch size={12} />
                  <span>Parent Object</span>
                </label>
                <select
                  id="select-parent-object"
                  className="parent-select"
                  value={selectedObj.parentId ?? ''}
                  onChange={(e) => {
                    const nextParent = e.target.value || null;
                    onSetParent(selectedObj.id, nextParent);
                  }}
                >
                  <option value="">None (Scene Root)</option>
                  {validParentCandidates.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {cand.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="prop-block">
              <span className="section-label">Transform {selectedObj.parentId ? '(Local)' : ''}</span>

              <div className="transform-group">
                <div className="transform-group-header">
                  <span>Location</span>
                  <span className="transform-unit">m</span>
                </div>
                <div className="vec3-grid">
                  <NumberField
                    axis="x"
                    value={selectedObj.position.x}
                    step={0.05}
                    ariaLabel="Position X"
                    onBatchStart={() => onBeginTransformBatch(`Move ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { position: { x: v } })
                    }
                  />
                  <NumberField
                    axis="y"
                    value={selectedObj.position.y}
                    step={0.05}
                    ariaLabel="Position Y"
                    onBatchStart={() => onBeginTransformBatch(`Move ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { position: { y: v } })
                    }
                  />
                  <NumberField
                    axis="z"
                    value={selectedObj.position.z}
                    step={0.05}
                    ariaLabel="Position Z"
                    onBatchStart={() => onBeginTransformBatch(`Move ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { position: { z: v } })
                    }
                  />
                </div>
              </div>

              <div className="transform-group">
                <div className="transform-group-header">
                  <span>Rotation</span>
                  <span className="transform-unit">deg</span>
                </div>
                <div className="vec3-grid">
                  <NumberField
                    axis="x"
                    value={selectedObj.rotation.x}
                    step={1}
                    precision={1}
                    ariaLabel="Rotation X"
                    onBatchStart={() => onBeginTransformBatch(`Rotate ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { rotation: { x: v } })
                    }
                  />
                  <NumberField
                    axis="y"
                    value={selectedObj.rotation.y}
                    step={1}
                    precision={1}
                    ariaLabel="Rotation Y"
                    onBatchStart={() => onBeginTransformBatch(`Rotate ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { rotation: { y: v } })
                    }
                  />
                  <NumberField
                    axis="z"
                    value={selectedObj.rotation.z}
                    step={1}
                    precision={1}
                    ariaLabel="Rotation Z"
                    onBatchStart={() => onBeginTransformBatch(`Rotate ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { rotation: { z: v } })
                    }
                  />
                </div>
              </div>

              <div className="transform-group">
                <div className="transform-group-header">
                  <span>Scale</span>
                  <span className="transform-unit">×</span>
                </div>
                <div className="vec3-grid">
                  <NumberField
                    axis="x"
                    value={selectedObj.scale.x}
                    step={0.05}
                    ariaLabel="Scale X"
                    onBatchStart={() => onBeginTransformBatch(`Scale ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { scale: { x: v } })
                    }
                  />
                  <NumberField
                    axis="y"
                    value={selectedObj.scale.y}
                    step={0.05}
                    ariaLabel="Scale Y"
                    onBatchStart={() => onBeginTransformBatch(`Scale ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { scale: { y: v } })
                    }
                  />
                  <NumberField
                    axis="z"
                    value={selectedObj.scale.z}
                    step={0.05}
                    ariaLabel="Scale Z"
                    onBatchStart={() => onBeginTransformBatch(`Scale ${selectedObj.name}`)}
                    onBatchEnd={onEndTransformBatch}
                    onChange={(v) =>
                      onUpdateTransform(selectedObj.id, { scale: { z: v } })
                    }
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
