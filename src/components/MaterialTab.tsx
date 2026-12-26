import { useRef } from 'react';
import { Plus, Copy, Trash2, ImagePlus, X } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { DEFAULT_MATERIAL_ID, readAndResizeImageFile } from '../engine/MaterialManager';
import type { MaterialData } from '../types/studio';

interface MaterialTabProps {
  onCreateMaterial: () => void;
  onDuplicateMaterial: (materialId: string) => void;
  onAssignMaterial: (objectId: string, materialId: string) => void;
  onUpdateMaterial: (
    materialId: string,
    partial: Partial<Omit<MaterialData, 'id'>>,
    recordUndo?: boolean
  ) => void;
  onDeleteMaterial: (materialId: string) => void;
}

const COLOR_SWATCHES = [
  '#b8bcc4',
  '#e05a47',
  '#e88d3a',
  '#d9b64e',
  '#5ca86c',
  '#4f8ed6',
  '#d8dce6',
  '#2f333a',
];

export function MaterialTab({
  onCreateMaterial,
  onDuplicateMaterial,
  onAssignMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
}: MaterialTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objects = useStudioStore((s) => s.objects);
  const selectedId = useStudioStore((s) => s.selectedId);
  const materials = useStudioStore((s) => s.materials);
  const showToast = useStudioStore((s) => s.showToast);

  const selectedObj = selectedId
    ? objects.find((item) => item.id === selectedId) ?? null
    : null;

  if (!selectedObj) {
    return (
      <div className="prop-empty">
        <p>Select an object in the viewport to edit or assign PBR materials.</p>
      </div>
    );
  }

  const activeMaterial =
    materials.find((m) => m.id === selectedObj.materialId) ?? materials[0] ?? null;

  if (!activeMaterial) {
    return (
      <div className="prop-empty">
        <p>No materials loaded.</p>
      </div>
    );
  }

  const handleTextureUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImageFile(file, 1024);
      onUpdateMaterial(activeMaterial.id, { textureDataUrl: dataUrl }, true);
      showToast(`Texture loaded: ${file.name}`);
    } catch {
      showToast('Could not load texture image');
    }
  };

  return (
    <div className="tab-stack">
      <div className="prop-block">
        <span className="section-label">Material Slot ({selectedObj.name})</span>
        <div className="mat-slot-row">
          <select
            id="select-object-material"
            className="parent-select"
            aria-label="Assigned material"
            value={activeMaterial.id}
            onChange={(e) => onAssignMaterial(selectedObj.id, e.target.value)}
          >
            {materials.map((mat) => (
              <option key={mat.id} value={mat.id}>
                {mat.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="icon-action-btn boxed"
            title="Create new material & assign"
            aria-label="New material"
            onClick={onCreateMaterial}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="icon-action-btn boxed"
            title="Duplicate material"
            aria-label="Duplicate material"
            onClick={() => onDuplicateMaterial(activeMaterial.id)}
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            className="icon-action-btn boxed danger"
            title="Delete material"
            aria-label="Delete material"
            disabled={activeMaterial.id === DEFAULT_MATERIAL_ID}
            onClick={() => onDeleteMaterial(activeMaterial.id)}
          >
            <Trash2 size={13} />
          </button>
        </div>

        <input
          type="text"
          className="object-name-input"
          aria-label="Material name"
          value={activeMaterial.name}
          onChange={(e) =>
            onUpdateMaterial(activeMaterial.id, { name: e.target.value }, false)
          }
        />
      </div>

      <div className="prop-block">
        <span className="section-label">Surface (PBR)</span>

        <div className="color-field-row">
          <label htmlFor="mat-base-color">Base Color</label>
          <div className="color-picker-wrap">
            <input
              id="mat-base-color"
              type="color"
              className="color-swatch-input"
              value={activeMaterial.baseColor}
              onChange={(e) =>
                onUpdateMaterial(activeMaterial.id, { baseColor: e.target.value }, false)
              }
            />
            <span className="color-hex-label">{activeMaterial.baseColor.toUpperCase()}</span>
          </div>
        </div>

        <div className="swatch-row" role="group" aria-label="Quick color presets">
          {COLOR_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`quick-swatch ${activeMaterial.baseColor.toLowerCase() === hex ? 'active' : ''}`}
              style={{ backgroundColor: hex }}
              aria-label={`Set color ${hex}`}
              onClick={() => onUpdateMaterial(activeMaterial.id, { baseColor: hex }, true)}
            />
          ))}
        </div>

        <div className="slider-field">
          <div className="slider-header">
            <label htmlFor="mat-metallic">Metallic</label>
            <span>{Math.round(activeMaterial.metallic * 100)}%</span>
          </div>
          <input
            id="mat-metallic"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={activeMaterial.metallic}
            onChange={(e) =>
              onUpdateMaterial(
                activeMaterial.id,
                { metallic: Number.parseFloat(e.target.value) },
                false
              )
            }
          />
        </div>

        <div className="slider-field">
          <div className="slider-header">
            <label htmlFor="mat-roughness">Roughness</label>
            <span>{Math.round(activeMaterial.roughness * 100)}%</span>
          </div>
          <input
            id="mat-roughness"
            type="range"
            min="0.02"
            max="1"
            step="0.01"
            value={activeMaterial.roughness}
            onChange={(e) =>
              onUpdateMaterial(
                activeMaterial.id,
                { roughness: Number.parseFloat(e.target.value) },
                false
              )
            }
          />
        </div>

        <div className="slider-field">
          <div className="slider-header">
            <label htmlFor="mat-opacity">Opacity (Transparency)</label>
            <span>{Math.round(activeMaterial.opacity * 100)}%</span>
          </div>
          <input
            id="mat-opacity"
            type="range"
            min="0.05"
            max="1"
            step="0.01"
            value={activeMaterial.opacity}
            onChange={(e) =>
              onUpdateMaterial(
                activeMaterial.id,
                { opacity: Number.parseFloat(e.target.value) },
                false
              )
            }
          />
        </div>
      </div>

      <div className="prop-block">
        <span className="section-label">Emission</span>

        <div className="color-field-row">
          <label htmlFor="mat-emissive-color">Glow Color</label>
          <div className="color-picker-wrap">
            <input
              id="mat-emissive-color"
              type="color"
              className="color-swatch-input"
              value={activeMaterial.emissiveColor}
              onChange={(e) =>
                onUpdateMaterial(activeMaterial.id, { emissiveColor: e.target.value }, false)
              }
            />
            <span className="color-hex-label">{activeMaterial.emissiveColor.toUpperCase()}</span>
          </div>
        </div>

        <div className="slider-field">
          <div className="slider-header">
            <label htmlFor="mat-emissive-intensity">Intensity</label>
            <span>{activeMaterial.emissiveIntensity.toFixed(2)}</span>
          </div>
          <input
            id="mat-emissive-intensity"
            type="range"
            min="0"
            max="3.5"
            step="0.05"
            value={activeMaterial.emissiveIntensity}
            onChange={(e) =>
              onUpdateMaterial(
                activeMaterial.id,
                { emissiveIntensity: Number.parseFloat(e.target.value) },
                false
              )
            }
          />
        </div>
      </div>

      <div className="prop-block">
        <span className="section-label">Color Texture Map</span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => void handleTextureUpload(e)}
        />

        {activeMaterial.textureDataUrl ? (
          <div className="texture-preview-card">
            <img
              src={activeMaterial.textureDataUrl}
              alt="Loaded material texture preview"
              className="texture-preview-img"
            />
            <div className="texture-preview-actions">
              <button
                type="button"
                className="tb-btn"
                style={{ height: 30, fontSize: 11 }}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={13} />
                <span>Replace</span>
              </button>
              <button
                type="button"
                className="tb-btn"
                style={{ height: 30, fontSize: 11 }}
                onClick={() =>
                  onUpdateMaterial(activeMaterial.id, { textureDataUrl: null }, true)
                }
              >
                <X size={13} />
                <span>Clear</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            id="btn-load-texture"
            className="edit-mode-cta"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={14} />
            <span>Load Image Texture</span>
          </button>
        )}
      </div>
    </div>
  );
}
