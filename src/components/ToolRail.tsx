import {
  MousePointer2,
  Move,
  RotateCw,
  Maximize2,
  Globe,
  Compass,
  Magnet,
  Focus,
  Copy,
  Trash2,
  ArrowUpFromLine,
  SquareDot,
  Hexagon,
  GitMerge,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { TransformMode } from '../types/studio';

interface ToolRailProps {
  onModeChange: (mode: TransformMode) => void;
  onSpaceToggle: () => void;
  onSnapToggle: () => void;
  onFocus: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onExtrude: () => void;
  onInset: () => void;
  onBevel: () => void;
  onMerge: () => void;
}

export function ToolRail({
  onModeChange,
  onSpaceToggle,
  onSnapToggle,
  onFocus,
  onDuplicate,
  onDelete,
  onExtrude,
  onInset,
  onBevel,
  onMerge,
}: ToolRailProps) {
  const transformMode = useStudioStore((s) => s.transformMode);
  const transformSpace = useStudioStore((s) => s.transformSpace);
  const snapEnabled = useStudioStore((s) => s.snap.enabled);
  const hasSelection = useStudioStore((s) => s.selectedId !== null);
  const interactionMode = useStudioStore((s) => s.interactionMode);
  const editSelection = useStudioStore((s) => s.editSelection);

  const editHasFaces = editSelection.mode === 'face' && editSelection.faces.length > 0;
  const editHasAny =
    (editSelection.mode === 'vertex' && editSelection.vertices.length > 0) ||
    (editSelection.mode === 'edge' && editSelection.edges.length > 0) ||
    editHasFaces;
  const editCanMerge =
    (editSelection.mode === 'vertex' && editSelection.vertices.length >= 2) ||
    (editSelection.mode === 'edge' && editSelection.edges.length >= 1) ||
    editHasFaces;

  return (
    <nav
      className="tool-rail"
      aria-label={interactionMode === 'edit' ? 'Mesh editing tools' : 'Transform and object tools'}
    >
      <div className="tool-group">
        <button
          type="button"
          id="tool-select"
          className={`tool-btn ${transformMode === 'select' ? 'active' : ''}`}
          title="Select (Q)"
          aria-pressed={transformMode === 'select'}
          onClick={() => onModeChange('select')}
        >
          <MousePointer2 size={18} />
          <span className="tool-btn-label">Select</span>
        </button>

        <button
          type="button"
          id="tool-move"
          className={`tool-btn ${transformMode === 'translate' ? 'active' : ''}`}
          title="Move (W / G)"
          aria-pressed={transformMode === 'translate'}
          onClick={() => onModeChange('translate')}
        >
          <Move size={18} />
          <span className="tool-btn-label">Move</span>
        </button>

        <button
          type="button"
          id="tool-rotate"
          className={`tool-btn ${transformMode === 'rotate' ? 'active' : ''}`}
          title="Rotate (R)"
          aria-pressed={transformMode === 'rotate'}
          onClick={() => onModeChange('rotate')}
        >
          <RotateCw size={18} />
          <span className="tool-btn-label">Rotate</span>
        </button>

        <button
          type="button"
          id="tool-scale"
          className={`tool-btn ${transformMode === 'scale' ? 'active' : ''}`}
          title="Scale (S)"
          aria-pressed={transformMode === 'scale'}
          onClick={() => onModeChange('scale')}
        >
          <Maximize2 size={18} />
          <span className="tool-btn-label">Scale</span>
        </button>
      </div>

      <div className="tool-divider" aria-hidden="true" />

      {interactionMode === 'edit' ? (
        <div className="tool-group">
          <button
            type="button"
            id="tool-extrude"
            className="tool-btn edit-action"
            title="Extrude selected faces (E)"
            disabled={!editHasFaces}
            onClick={onExtrude}
          >
            <ArrowUpFromLine size={17} />
            <span className="tool-btn-label">Extrude</span>
          </button>

          <button
            type="button"
            id="tool-inset"
            className="tool-btn edit-action"
            title="Inset selected faces (I)"
            disabled={!editHasFaces}
            onClick={onInset}
          >
            <SquareDot size={17} />
            <span className="tool-btn-label">Inset</span>
          </button>

          <button
            type="button"
            id="tool-bevel"
            className="tool-btn edit-action"
            title="Bevel selected geometry (B)"
            disabled={!editHasAny}
            onClick={onBevel}
          >
            <Hexagon size={17} />
            <span className="tool-btn-label">Bevel</span>
          </button>

          <button
            type="button"
            id="tool-merge"
            className="tool-btn edit-action"
            title="Merge selected vertices at center (M)"
            disabled={!editCanMerge}
            onClick={onMerge}
          >
            <GitMerge size={17} />
            <span className="tool-btn-label">Merge</span>
          </button>

          <button
            type="button"
            id="tool-delete"
            className="tool-btn danger"
            title="Delete selected geometry (Delete / X)"
            disabled={!editHasAny}
            onClick={onDelete}
          >
            <Trash2 size={17} />
            <span className="tool-btn-label">Delete</span>
          </button>
        </div>
      ) : (
        <>
          <div className="tool-group">
            <button
              type="button"
              id="tool-space"
              className={`tool-btn ${transformSpace === 'local' ? 'active' : ''}`}
              title={`Transform space: ${transformSpace === 'world' ? 'World' : 'Local'}`}
              aria-label={`Transform space: ${transformSpace}`}
              onClick={onSpaceToggle}
            >
              {transformSpace === 'world' ? <Globe size={17} /> : <Compass size={17} />}
              <span className="tool-btn-label">
                {transformSpace === 'world' ? 'World' : 'Local'}
              </span>
            </button>

            <button
              type="button"
              id="tool-snap"
              className={`tool-btn ${snapEnabled ? 'active' : ''}`}
              title="Toggle transform snapping"
              aria-pressed={snapEnabled}
              onClick={onSnapToggle}
            >
              <Magnet size={17} />
              <span className="tool-btn-label">Snap</span>
            </button>

            <button
              type="button"
              id="tool-focus"
              className="tool-btn"
              title="Focus selected object (F)"
              aria-label="Focus camera on selected object"
              onClick={onFocus}
            >
              <Focus size={17} />
              <span className="tool-btn-label">Focus</span>
            </button>
          </div>

          <div className="tool-divider" aria-hidden="true" />

          <div className="tool-group">
            <button
              type="button"
              id="tool-duplicate"
              className="tool-btn"
              title="Duplicate selected (Shift+D)"
              disabled={!hasSelection}
              onClick={onDuplicate}
            >
              <Copy size={17} />
              <span className="tool-btn-label">Clone</span>
            </button>

            <button
              type="button"
              id="tool-delete"
              className="tool-btn danger"
              title="Delete selected (Delete / X)"
              disabled={!hasSelection}
              onClick={onDelete}
            >
              <Trash2 size={17} />
              <span className="tool-btn-label">Delete</span>
            </button>
          </div>
        </>
      )}
    </nav>
  );
}
