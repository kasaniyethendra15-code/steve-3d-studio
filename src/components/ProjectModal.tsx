import { useEffect, useRef, useState } from 'react';
import {
  X,
  Save,
  CopyPlus,
  FilePlus2,
  FolderOpen,
  Trash2,
  Clock,
  Check,
  Upload,
  Download,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { listProjects } from '../storage/projectDb';
import type { ProjectSummary } from '../types/studio';

interface ProjectModalProps {
  onNewProject: (withStarterCube: boolean) => void;
  onSaveProject: () => Promise<void>;
  onSaveAsProject: (name: string) => Promise<void>;
  onOpenProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onImportModel: (file: File) => Promise<void>;
  onExportModel: (binary: boolean) => Promise<void>;
}

function formatTimestamp(ms: number): string {
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProjectModal(props: ProjectModalProps) {
  const open = useStudioStore((s) => s.projectModalOpen);
  if (!open) return null;
  return <ProjectModalContent {...props} />;
}

function ProjectModalContent({
  onNewProject,
  onSaveProject,
  onSaveAsProject,
  onOpenProject,
  onDeleteProject,
  onImportModel,
  onExportModel,
}: ProjectModalProps) {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const setOpen = useStudioStore((s) => s.setProjectModalOpen);
  const projectId = useStudioStore((s) => s.projectId);
  const projectName = useStudioStore((s) => s.projectName);
  const isDirty = useStudioStore((s) => s.isDirty);
  const lastSavedAt = useStudioStore((s) => s.lastSavedAt);
  const autosaveEnabled = useStudioStore((s) => s.autosaveEnabled);
  const setAutosaveEnabled = useStudioStore((s) => s.setAutosaveEnabled);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveAsName, setSaveAsName] = useState(`${projectName} Copy`);
  const [saveAsMode, setSaveAsMode] = useState(false);
  const [busy, setBusy] = useState(false);

  const refreshList = async () => {
    setLoading(true);
    try {
      const items = await listProjects();
      setProjects(items);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    listProjects()
      .then((items) => {
        if (active) setProjects(items);
      })
      .catch(() => {
        if (active) setProjects([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setBusy(true);
    try {
      await onSaveProject();
      await refreshList();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = saveAsName.trim();
    if (!cleaned) return;
    setBusy(true);
    try {
      await onSaveAsProject(cleaned);
      setSaveAsMode(false);
      await refreshList();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      await onDeleteProject(id);
      await refreshList();
    } finally {
      setBusy(false);
    }
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await onImportModel(file);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (binary: boolean) => {
    setBusy(true);
    try {
      await onExportModel(binary);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        className="popover-backdrop"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <div
        className="project-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Project manager"
      >
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">Projects &amp; 3D Files</h2>
            <p className="project-subtitle">
              {projectName}
              {isDirty ? ' • Unsaved changes' : lastSavedAt ? ` • Saved ${formatTimestamp(lastSavedAt)}` : ''}
            </p>
          </div>
          <button
            type="button"
            className="sheet-close"
            aria-label="Close project manager"
            onClick={() => setOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="project-actions-grid">
          <button
            type="button"
            id="btn-project-save"
            className="proj-action-btn primary"
            disabled={busy}
            onClick={() => void handleSave()}
          >
            <Save size={15} />
            <span>Save</span>
          </button>

          <button
            type="button"
            id="btn-project-save-as"
            className="proj-action-btn"
            disabled={busy}
            onClick={() => {
              setSaveAsName(`${projectName} Copy`);
              setSaveAsMode((prev) => !prev);
            }}
          >
            <CopyPlus size={15} />
            <span>Save As</span>
          </button>

          <button
            type="button"
            id="btn-project-new"
            className="proj-action-btn"
            disabled={busy}
            onClick={() => {
              onNewProject(true);
              setOpen(false);
            }}
          >
            <FilePlus2 size={15} />
            <span>New Cube</span>
          </button>

          <button
            type="button"
            id="btn-project-new-empty"
            className="proj-action-btn"
            disabled={busy}
            onClick={() => {
              onNewProject(false);
              setOpen(false);
            }}
          >
            <FilePlus2 size={15} />
            <span>Empty</span>
          </button>
        </div>

        <div className="io-section">
          <span className="section-label">Import / Export 3D (Lazy-Loaded)</span>
          <input
            ref={importInputRef}
            type="file"
            accept=".glb,.gltf,.obj"
            className="sr-only"
            onChange={(e) => void handleImportChange(e)}
          />
          <div className="io-actions-row">
            <button
              type="button"
              id="btn-import-model"
              className="tb-btn"
              disabled={busy}
              onClick={() => importInputRef.current?.click()}
            >
              <Upload size={13} />
              <span>Import</span>
            </button>
            <button
              type="button"
              id="btn-export-glb"
              className="tb-btn"
              disabled={busy}
              onClick={() => void handleExport(true)}
            >
              <Download size={13} />
              <span>GLB</span>
            </button>
            <button
              type="button"
              id="btn-export-gltf"
              className="tb-btn"
              disabled={busy}
              onClick={() => void handleExport(false)}
            >
              <Download size={13} />
              <span>glTF</span>
            </button>
          </div>
        </div>

        {saveAsMode && (
          <form className="save-as-form" onSubmit={(e) => void handleSaveAsSubmit(e)}>
            <input
              type="text"
              className="object-name-input"
              aria-label="New project name"
              placeholder="Project name..."
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              autoFocus
            />
            <button
              type="submit"
              className="tb-btn primary"
              disabled={busy || !saveAsName.trim()}
            >
              <Check size={14} />
              <span>Save</span>
            </button>
          </form>
        )}

        <div className="autosave-row">
          <div>
            <div className="autosave-title">Autosave to IndexedDB</div>
            <div className="autosave-desc">Saves automatically after edits and restores on reload</div>
          </div>
          <button
            type="button"
            id="toggle-autosave"
            role="switch"
            aria-checked={autosaveEnabled}
            className={`toggle-pill ${autosaveEnabled ? 'active' : ''}`}
            style={{ minWidth: 68, justifyContent: 'center' }}
            onClick={() => setAutosaveEnabled(!autosaveEnabled)}
          >
            {autosaveEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="project-list-section">
          <span className="section-label">Saved Projects ({projects.length})</span>

          {loading ? (
            <div className="project-empty">Loading saved projects…</div>
          ) : projects.length === 0 ? (
            <div className="project-empty">
              No saved projects yet. Tap <strong>Save</strong> to store your scene locally in IndexedDB.
            </div>
          ) : (
            <div className="project-list" role="list">
              {projects.map((proj) => {
                const isActive = proj.id === projectId;
                return (
                  <div
                    key={proj.id}
                    role="listitem"
                    className={`project-row ${isActive ? 'active' : ''}`}
                  >
                    <button
                      type="button"
                      className="project-row-main"
                      disabled={busy}
                      onClick={() => {
                        void onOpenProject(proj.id).then(() => setOpen(false));
                      }}
                    >
                      <FolderOpen size={15} className="project-row-icon" />
                      <div className="project-row-text">
                        <div className="project-row-name">
                          {proj.name}
                          {isActive && <span className="project-active-tag">Open</span>}
                        </div>
                        <div className="project-row-meta">
                          <span>{proj.objectCount} obj</span>
                          <span>•</span>
                          <Clock size={10} />
                          <span>{formatTimestamp(proj.updatedAt)}</span>
                          <span>•</span>
                          <span>v{proj.schemaVersion}</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="icon-action-btn danger"
                      title={`Delete ${proj.name}`}
                      aria-label={`Delete project ${proj.name}`}
                      disabled={busy}
                      onClick={() => void handleDelete(proj.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
