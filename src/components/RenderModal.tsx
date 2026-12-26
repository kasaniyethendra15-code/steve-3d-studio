import { useState } from 'react';
import { X, Camera, Download, Sparkles } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { downloadDataUrl } from '../engine/IOManager';
import {
  RENDER_RESOLUTIONS,
  type RenderFormat,
  type RenderResult,
  type RenderSettings,
} from '../types/studio';

interface RenderModalProps {
  onRender: (settings: RenderSettings) => RenderResult | null;
}

export function RenderModal({ onRender }: RenderModalProps) {
  const open = useStudioStore((s) => s.renderModalOpen);
  if (!open) return null;
  return <RenderModalContent onRender={onRender} />;
}

function RenderModalContent({ onRender }: RenderModalProps) {
  const setOpen = useStudioStore((s) => s.setRenderModalOpen);
  const projectName = useStudioStore((s) => s.projectName);
  const showToast = useStudioStore((s) => s.showToast);

  const [presetId, setPresetId] = useState('hd');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [format, setFormat] = useState<RenderFormat>('png');
  const [transparentBg, setTransparentBg] = useState(false);
  const [aoApproximation, setAoApproximation] = useState(true);
  const [shadows, setShadows] = useState(true);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [rendering, setRendering] = useState(false);

  const selectPreset = (id: string) => {
    const preset = RENDER_RESOLUTIONS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(id);
    setWidth(preset.width);
    setHeight(preset.height);
  };

  const handleRender = () => {
    setRendering(true);
    // Yield one frame so the button updates cleanly before synchronous WebGL capture.
    window.requestAnimationFrame(() => {
      try {
        const out = onRender({
          width,
          height,
          format,
          transparentBg: format === 'png' && transparentBg,
          aoApproximation,
          shadows,
        });
        if (out) {
          setResult(out);
          showToast(`Rendered ${out.width}×${out.height} in ${out.elapsedMs} ms`);
        }
      } catch {
        showToast('Render failed — try a lower resolution');
      } finally {
        setRendering(false);
      }
    });
  };

  const handleDownload = () => {
    if (!result) return;
    const safeName = projectName.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'steve_3d_render';
    downloadDataUrl(result.dataUrl, `${safeName}_${result.width}x${result.height}.${result.format}`);
    showToast('Render image downloaded');
  };

  return (
    <>
      <div
        className="popover-backdrop"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <div
        className="project-modal render-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Final Image Render"
      >
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">Final Render (Offline Capture)</h2>
            <p className="project-subtitle">
              Excludes grid, axes, gizmos, light helpers &amp; outlines — distinct from live preview
            </p>
          </div>
          <button
            type="button"
            className="sheet-close"
            aria-label="Close render dialog"
            onClick={() => setOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="render-preview-box">
          {result ? (
            <img
              src={result.dataUrl}
              alt="Rendered 3D scene output"
              className="render-preview-img"
            />
          ) : (
            <div className="render-preview-placeholder">
              <Camera size={28} strokeWidth={1.5} />
              <span>Uses your active camera framing. Tap <strong>Render Image</strong> to capture.</span>
            </div>
          )}
        </div>

        {result && (
          <div className="render-meta-bar">
            <span>{result.width} × {result.height}</span>
            <span>•</span>
            <span>{result.format.toUpperCase()}</span>
            <span>•</span>
            <span>{result.elapsedMs} ms</span>
            <span>•</span>
            <span>{Math.max(1, Math.round(result.byteSizeEstimate / 1024))} KB</span>
          </div>
        )}

        <div className="settings-section" style={{ paddingBottom: 10, marginBottom: 0 }}>
          <span className="section-label">Resolution Presets</span>
          <div className="render-preset-grid">
            {RENDER_RESOLUTIONS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`chip-btn ${presetId === preset.id ? 'active' : ''}`}
                onClick={() => selectPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="snap-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <div className="snap-input-box">
              <label htmlFor="render-width">Width (px)</label>
              <input
                id="render-width"
                type="number"
                min="256"
                max="3840"
                value={width}
                onChange={(e) => {
                  setPresetId('custom');
                  const v = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(v)) setWidth(v);
                }}
              />
            </div>
            <div className="snap-input-box">
              <label htmlFor="render-height">Height (px)</label>
              <input
                id="render-height"
                type="number"
                min="256"
                max="3840"
                value={height}
                onChange={(e) => {
                  setPresetId('custom');
                  const v = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(v)) setHeight(v);
                }}
              />
            </div>
            <div className="snap-input-box">
              <label htmlFor="render-format">Format</label>
              <select
                id="render-format"
                className="parent-select"
                style={{ height: 32 }}
                value={format}
                onChange={(e) => setFormat(e.target.value as RenderFormat)}
              >
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
              </select>
            </div>
          </div>

          <div className="render-checks-row">
            <label className="inline-check">
              <input
                type="checkbox"
                checked={shadows}
                onChange={(e) => setShadows(e.target.checked)}
              />
              <span>Shadows</span>
            </label>
            <label className="inline-check">
              <input
                type="checkbox"
                checked={aoApproximation}
                onChange={(e) => setAoApproximation(e.target.checked)}
              />
              <span>AO Approx</span>
            </label>
            <label className="inline-check">
              <input
                type="checkbox"
                disabled={format !== 'png'}
                checked={format === 'png' && transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
              />
              <span>Transparent BG</span>
            </label>
          </div>
        </div>

        <div className="mesh-op-pair">
          <button
            type="button"
            id="btn-execute-render"
            className="tb-btn primary"
            style={{ height: 40 }}
            disabled={rendering}
            onClick={handleRender}
          >
            <Sparkles size={15} />
            <span>{rendering ? 'Rendering…' : result ? 'Re-render' : 'Render Image'}</span>
          </button>
          <button
            type="button"
            id="btn-download-render"
            className="tb-btn"
            style={{ height: 40 }}
            disabled={!result}
            onClick={handleDownload}
          >
            <Download size={15} />
            <span>Download</span>
          </button>
        </div>
      </div>
    </>
  );
}
