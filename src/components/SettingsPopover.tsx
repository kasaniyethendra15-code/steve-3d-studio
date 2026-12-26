import { X, Check } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { CameraViewPreset, DisplaySettings, GraphicsQuality, SnapSettings } from '../types/studio';

interface SettingsPopoverProps {
  onDisplayChange: (partial: Partial<DisplaySettings>) => void;
  onQualityChange: (quality: GraphicsQuality) => void;
  onSnapChange: (partial: Partial<SnapSettings>) => void;
  onCameraPreset: (preset: CameraViewPreset) => void;
}

const VIEW_PRESETS: Array<{ id: CameraViewPreset; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'perspective', label: 'Reset' },
];

export function SettingsPopover({
  onDisplayChange,
  onQualityChange,
  onSnapChange,
  onCameraPreset,
}: SettingsPopoverProps) {
  const open = useStudioStore((s) => s.settingsMenuOpen);
  const setOpen = useStudioStore((s) => s.setSettingsMenuOpen);
  const display = useStudioStore((s) => s.display);
  const graphicsQuality = useStudioStore((s) => s.graphicsQuality);
  const snap = useStudioStore((s) => s.snap);

  if (!open) return null;

  const parsePositive = (raw: string, fallback: number) => {
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

  return (
    <>
      <div
        className="popover-backdrop"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <div
        className="floating-sheet"
        role="dialog"
        aria-label="Viewport and graphics settings"
      >
        <div className="sheet-header">
          <h2 className="sheet-title">Viewport Settings</h2>
          <button
            type="button"
            className="sheet-close"
            aria-label="Close settings"
            onClick={() => setOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="settings-section">
          <span className="section-label">Display</span>
          <div className="toggle-grid">
            <button
              type="button"
              id="toggle-grid"
              className={`toggle-pill ${display.showGrid ? 'active' : ''}`}
              onClick={() => onDisplayChange({ showGrid: !display.showGrid })}
            >
              <span>Grid</span>
              {display.showGrid && <Check size={14} />}
            </button>
            <button
              type="button"
              id="toggle-axes"
              className={`toggle-pill ${display.showAxes ? 'active' : ''}`}
              onClick={() => onDisplayChange({ showAxes: !display.showAxes })}
            >
              <span>Axes</span>
              {display.showAxes && <Check size={14} />}
            </button>
            <button
              type="button"
              id="toggle-wireframe"
              className={`toggle-pill ${display.wireframe ? 'active' : ''}`}
              onClick={() => onDisplayChange({ wireframe: !display.wireframe })}
            >
              <span>Wireframe</span>
              {display.wireframe && <Check size={14} />}
            </button>
            <button
              type="button"
              id="toggle-stats"
              className={`toggle-pill ${display.showStats ? 'active' : ''}`}
              onClick={() => onDisplayChange({ showStats: !display.showStats })}
            >
              <span>Stats</span>
              {display.showStats && <Check size={14} />}
            </button>
          </div>
        </div>

        <div className="settings-section">
          <span className="section-label">Graphics Quality (Android)</span>
          <div className="segmented" role="group" aria-label="Graphics quality">
            <button
              type="button"
              id="quality-high"
              className={`segmented-btn ${graphicsQuality === 'high' ? 'active' : ''}`}
              onClick={() => onQualityChange('high')}
            >
              High (Shadows)
            </button>
            <button
              type="button"
              id="quality-low"
              className={`segmented-btn ${graphicsQuality === 'low' ? 'active' : ''}`}
              onClick={() => onQualityChange('low')}
            >
              Low (Saver)
            </button>
          </div>
        </div>

        <div className="settings-section">
          <span className="section-label">Camera Views</span>
          <div className="preset-grid">
            {VIEW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="preset-btn"
                onClick={() => {
                  onCameraPreset(preset.id);
                  setOpen(false);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <span className="section-label">Snap Steps</span>
          <div className="snap-row">
            <div className="snap-input-box">
              <label htmlFor="snap-move">Move (m)</label>
              <input
                id="snap-move"
                type="number"
                step="0.05"
                min="0.01"
                value={snap.translateStep}
                onChange={(e) =>
                  onSnapChange({
                    translateStep: parsePositive(e.target.value, snap.translateStep),
                  })
                }
              />
            </div>
            <div className="snap-input-box">
              <label htmlFor="snap-rotate">Rotate (°)</label>
              <input
                id="snap-rotate"
                type="number"
                step="5"
                min="1"
                value={snap.rotateStepDeg}
                onChange={(e) =>
                  onSnapChange({
                    rotateStepDeg: parsePositive(e.target.value, snap.rotateStepDeg),
                  })
                }
              />
            </div>
            <div className="snap-input-box">
              <label htmlFor="snap-scale">Scale</label>
              <input
                id="snap-scale"
                type="number"
                step="0.05"
                min="0.01"
                value={snap.scaleStep}
                onChange={(e) =>
                  onSnapChange({
                    scaleStep: parsePositive(e.target.value, snap.scaleStep),
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="section-label">Touch &amp; Shortcuts</span>
          <div className="gesture-hints">
            <div className="gesture-hint">
              <strong>1-Tap:</strong> Select object
            </div>
            <div className="gesture-hint">
              <strong>1-Drag:</strong> Orbit view
            </div>
            <div className="gesture-hint">
              <strong>2-Pinch:</strong> Zoom &amp; Pan
            </div>
            <div className="gesture-hint">
              <strong>Gizmo:</strong> Move/Rot/Scale
            </div>
            <div className="gesture-hint">
              <strong>W / E / S:</strong> Transform
            </div>
            <div className="gesture-hint">
              <strong>F / Del:</strong> Focus / Delete
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
