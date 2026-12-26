import {
  Box,
  Plus,
  SlidersHorizontal,
  PanelRight,
  Eye,
  Undo2,
  Redo2,
  Folder,
  Camera,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

interface TopToolbarProps {
  onToggleCameraMode: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

export function TopToolbar({
  onToggleCameraMode,
  onUndo,
  onRedo,
}: TopToolbarProps) {
  const objectsCount = useStudioStore((s) => s.objects.length);
  const cameraMode = useStudioStore((s) => s.cameraMode);
  const addMenuOpen = useStudioStore((s) => s.addMenuOpen);
  const settingsMenuOpen = useStudioStore((s) => s.settingsMenuOpen);
  const inspectorOpen = useStudioStore((s) => s.inspectorOpen);
  const projectModalOpen = useStudioStore((s) => s.projectModalOpen);
  const renderModalOpen = useStudioStore((s) => s.renderModalOpen);
  const projectName = useStudioStore((s) => s.projectName);
  const isDirty = useStudioStore((s) => s.isDirty);
  const history = useStudioStore((s) => s.history);

  const setAddMenuOpen = useStudioStore((s) => s.setAddMenuOpen);
  const setSettingsMenuOpen = useStudioStore((s) => s.setSettingsMenuOpen);
  const setInspectorOpen = useStudioStore((s) => s.setInspectorOpen);
  const setProjectModalOpen = useStudioStore((s) => s.setProjectModalOpen);
  const setRenderModalOpen = useStudioStore((s) => s.setRenderModalOpen);

  return (
    <header className="top-toolbar" role="banner">
      <div className="toolbar-brand">
        <div className="brand-mark" aria-hidden="true">
          <Box size={16} strokeWidth={2.4} />
        </div>
        <h1 className="brand-title">STEVE 3D STUDIO</h1>
        <button
          type="button"
          id="btn-project-menu"
          className={`project-pill ${projectModalOpen ? 'active' : ''}`}
          title="Open project manager (New, Open, Save, Import/Export)"
          aria-expanded={projectModalOpen}
          onClick={() => setProjectModalOpen(!projectModalOpen)}
        >
          <Folder size={12} />
          <span className="project-pill-name">{projectName}</span>
          {isDirty && (
            <span className="dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />
          )}
        </button>
      </div>

      <div className="toolbar-actions">
        <button
          type="button"
          id="btn-undo"
          className="tb-btn icon-only"
          disabled={!history.canUndo}
          title={history.undoLabel ? `Undo: ${history.undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
          aria-label="Undo"
          onClick={onUndo}
        >
          <Undo2 size={15} />
        </button>

        <button
          type="button"
          id="btn-redo"
          className="tb-btn icon-only"
          disabled={!history.canRedo}
          title={history.redoLabel ? `Redo: ${history.redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'}
          aria-label="Redo"
          onClick={onRedo}
        >
          <Redo2 size={15} />
        </button>

        <button
          type="button"
          id="btn-add-primitive"
          className={`tb-btn primary ${addMenuOpen ? 'active' : ''}`}
          aria-expanded={addMenuOpen}
          aria-label="Add 3D primitive"
          onClick={() => setAddMenuOpen(!addMenuOpen)}
        >
          <Plus size={16} strokeWidth={2.5} />
          <span className="tb-btn-label">Add</span>
        </button>

        <button
          type="button"
          id="btn-open-render"
          className={`tb-btn ${renderModalOpen ? 'active' : ''}`}
          aria-expanded={renderModalOpen}
          aria-label="Render final image"
          title="Final Render (offline image export)"
          onClick={() => setRenderModalOpen(!renderModalOpen)}
        >
          <Camera size={15} />
          <span className="tb-btn-label">Render</span>
        </button>

        <button
          type="button"
          id="btn-camera-mode"
          className={`tb-btn ${cameraMode === 'orthographic' ? 'active' : ''}`}
          title="Toggle Perspective / Orthographic camera (5)"
          aria-label={`Switch camera mode, currently ${cameraMode}`}
          onClick={onToggleCameraMode}
        >
          <Eye size={15} />
          <span className="tb-btn-label">{cameraMode === 'perspective' ? 'Persp' : 'Ortho'}</span>
        </button>

        <button
          type="button"
          id="btn-viewport-settings"
          className={`tb-btn ${settingsMenuOpen ? 'active' : ''}`}
          aria-expanded={settingsMenuOpen}
          aria-label="Viewport and performance settings"
          title="Viewport settings & graphics quality"
          onClick={() => setSettingsMenuOpen(!settingsMenuOpen)}
        >
          <SlidersHorizontal size={15} />
          <span className="tb-btn-label">View</span>
        </button>

        <button
          type="button"
          id="btn-toggle-inspector"
          className={`tb-btn ${inspectorOpen ? 'active' : ''}`}
          aria-expanded={inspectorOpen}
          aria-label="Toggle scene hierarchy and properties panel"
          title="Hierarchy & Properties"
          onClick={() => setInspectorOpen(!inspectorOpen)}
        >
          <PanelRight size={15} />
          <span className="tb-btn-label">Panel</span>
          <span className="tb-count-badge">{objectsCount}</span>
        </button>
      </div>
    </header>
  );
}
