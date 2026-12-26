import { RotateCcw, Box, PenTool, CheckSquare, PlusSquare } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type {
  CameraViewPreset,
  EditSelectionMode,
  InteractionMode,
} from '../types/studio';

interface ViewportOverlayProps {
  onCameraPreset: (preset: CameraViewPreset) => void;
  onInteractionModeChange: (mode: InteractionMode) => void;
  onEditSelectionModeChange: (mode: EditSelectionMode) => void;
  onToggleMultiSelect: () => void;
  onSelectAllEdit: () => void;
}

export function ViewportOverlay({
  onCameraPreset,
  onInteractionModeChange,
  onEditSelectionModeChange,
  onToggleMultiSelect,
  onSelectAllEdit,
}: ViewportOverlayProps) {
  const showStats = useStudioStore((s) => s.display.showStats);
  const stats = useStudioStore((s) => s.stats);
  const activeViewLabel = useStudioStore((s) => s.activeViewLabel);
  const objects = useStudioStore((s) => s.objects);
  const selectedId = useStudioStore((s) => s.selectedId);
  const toastMessage = useStudioStore((s) => s.toastMessage);
  const webglLost = useStudioStore((s) => s.webglLost);
  const interactionMode = useStudioStore((s) => s.interactionMode);
  const editSelection = useStudioStore((s) => s.editSelection);

  const selectedObj = selectedId
    ? objects.find((item) => item.id === selectedId) ?? null
    : null;

  const activeEditCount =
    editSelection.mode === 'vertex'
      ? editSelection.vertices.length
      : editSelection.mode === 'edge'
        ? editSelection.edges.length
        : editSelection.faces.length;

  const editUnitLabel =
    editSelection.mode === 'vertex'
      ? activeEditCount === 1
        ? 'vert'
        : 'verts'
      : editSelection.mode === 'edge'
        ? activeEditCount === 1
          ? 'edge'
          : 'edges'
        : activeEditCount === 1
          ? 'face'
          : 'faces';

  return (
    <>
      <div className="vp-overlay-tl">
        <div className="vp-mode-row">
          <div className="vp-mode-switch" role="group" aria-label="Interaction mode">
            <button
              type="button"
              id="btn-mode-object"
              className={`vp-mode-btn ${interactionMode === 'object' ? 'active' : ''}`}
              title="Object Mode (Tab)"
              aria-pressed={interactionMode === 'object'}
              onClick={() => onInteractionModeChange('object')}
            >
              <Box size={12} />
              <span>Object</span>
            </button>
            <button
              type="button"
              id="btn-mode-edit"
              className={`vp-mode-btn ${interactionMode === 'edit' ? 'active edit' : ''}`}
              title="Edit Mode (Tab)"
              aria-pressed={interactionMode === 'edit'}
              disabled={!selectedObj && interactionMode === 'object'}
              onClick={() => onInteractionModeChange('edit')}
            >
              <PenTool size={12} />
              <span>Edit</span>
            </button>
          </div>

          {interactionMode === 'edit' && (
            <div className="vp-edit-subbar" role="group" aria-label="Mesh element selection mode">
              {(['vertex', 'edge', 'face'] as EditSelectionMode[]).map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  id={`btn-edit-mode-${m}`}
                  className={`vp-submode-btn ${editSelection.mode === m ? 'active' : ''}`}
                  title={`${m[0].toUpperCase() + m.slice(1)} select (${idx + 1})`}
                  aria-pressed={editSelection.mode === m}
                  onClick={() => onEditSelectionModeChange(m)}
                >
                  {m === 'vertex' ? 'Vert' : m === 'edge' ? 'Edge' : 'Face'}
                </button>
              ))}
              <button
                type="button"
                id="btn-edit-multiselect"
                className={`vp-submode-btn icon ${editSelection.multiSelect ? 'active' : ''}`}
                title="Multi-select toggle (tap to add/remove elements)"
                aria-pressed={editSelection.multiSelect}
                aria-label="Toggle multi-select"
                onClick={onToggleMultiSelect}
              >
                <PlusSquare size={12} />
                <span>Multi</span>
              </button>
              <button
                type="button"
                id="btn-edit-select-all"
                className="vp-submode-btn icon"
                title="Select all elements (A)"
                aria-label="Select all elements"
                onClick={onSelectAllEdit}
              >
                <CheckSquare size={12} />
                <span>All</span>
              </button>
            </div>
          )}
        </div>

        {showStats && (
          <div className="vp-stat-pill" aria-live="off">
            <span className="vp-stat-item">
              <span className="vp-stat-val">{activeViewLabel}</span>
            </span>
            <span className="vp-stat-item">
              FPS <span className="vp-stat-val">{stats.fps}</span>
            </span>
            <span className="vp-stat-item">
              Obj <span className="vp-stat-val">{stats.objectCount}</span>
            </span>
            <span className="vp-stat-item">
              Tris <span className="vp-stat-val">{stats.triangles.toLocaleString()}</span>
            </span>
            <span className="vp-stat-item">
              Calls <span className="vp-stat-val">{stats.drawCalls}</span>
            </span>
            <span className="vp-stat-item">
              Geo <span className="vp-stat-val">{stats.geometries}</span>
            </span>
            {stats.heapMb !== null && (
              <span className="vp-stat-item">
                RAM <span className="vp-stat-val">{stats.heapMb}MB</span>
              </span>
            )}
          </div>
        )}

        {selectedObj && (
          <div className={`vp-selection-tag ${interactionMode === 'edit' ? 'edit' : ''}`}>
            <span className="vp-selection-dot" aria-hidden="true" />
            <span>{selectedObj.name}</span>
            <span className="vp-selection-topo">
              {interactionMode === 'edit'
                ? `${activeEditCount} ${editUnitLabel} • ${selectedObj.vertexCount}v/${selectedObj.edgeCount}e/${selectedObj.faceCount}f`
                : `${selectedObj.vertexCount}v / ${selectedObj.triangleCount}t`}
            </span>
          </div>
        )}
      </div>

      <div className="vp-overlay-tr">
        <div className="vp-view-cluster" role="group" aria-label="Quick camera views">
          <button
            type="button"
            className="vp-view-btn axis-x"
            title="Right view (3)"
            onClick={() => onCameraPreset('right')}
          >
            X
          </button>
          <button
            type="button"
            className="vp-view-btn axis-y"
            title="Top view (7)"
            onClick={() => onCameraPreset('top')}
          >
            Y
          </button>
          <button
            type="button"
            className="vp-view-btn axis-z"
            title="Front view (1)"
            onClick={() => onCameraPreset('front')}
          >
            Z
          </button>
          <button
            type="button"
            className="vp-view-btn"
            title="Reset camera view"
            aria-label="Reset camera view"
            onClick={() => onCameraPreset('perspective')}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {toastMessage && (
        <div className="vp-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {webglLost && (
        <div className="vp-webgl-lost" role="alert">
          <h2>WebGL Context Lost</h2>
          <p>
            The graphics driver paused the 3D viewport. Waiting for automatic recovery, or reload to continue.
          </p>
          <button
            type="button"
            className="tb-btn primary"
            onClick={() => window.location.reload()}
          >
            Reload Viewport
          </button>
        </div>
      )}
    </>
  );
}
