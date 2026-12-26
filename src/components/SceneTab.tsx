import { Sun, Lightbulb, Flashlight, Trash2, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { LIGHTING_PRESETS } from '../engine/LightManager';
import type {
  LightingPresetId,
  LightType,
  SceneEnvironmentData,
  SceneLightData,
  Vec3,
} from '../types/studio';
import { NumberField } from './NumberField';

interface SceneTabProps {
  onApplyPreset: (preset: LightingPresetId) => void;
  onUpdateEnvironment: (partial: Partial<SceneEnvironmentData>) => void;
  onAddLight: (type: LightType) => void;
  onUpdateLight: (id: string, partial: Partial<Omit<SceneLightData, 'id' | 'type'>>) => void;
  onDeleteLight: (id: string) => void;
  onToggleCameraMode: () => void;
  onSetCameraPosition: (pos: Partial<Vec3>) => void;
  onSetCameraRotation: (rot: Partial<Vec3>) => void;
  onSetCameraFov: (fov: number) => void;
  onResetCamera: () => void;
}

export function SceneTab({
  onApplyPreset,
  onUpdateEnvironment,
  onAddLight,
  onUpdateLight,
  onDeleteLight,
  onToggleCameraMode,
  onSetCameraPosition,
  onSetCameraRotation,
  onSetCameraFov,
  onResetCamera,
}: SceneTabProps) {
  const lights = useStudioStore((s) => s.lights);
  const environment = useStudioStore((s) => s.environment);
  const selectedLightId = useStudioStore((s) => s.selectedLightId);
  const setSelectedLightId = useStudioStore((s) => s.setSelectedLightId);
  const cameraState = useStudioStore((s) => s.cameraState);

  const activeLight = lights.find((l) => l.id === selectedLightId) ?? lights[0] ?? null;

  const getLightIcon = (type: LightType) => {
    if (type === 'point') return <Lightbulb size={13} />;
    if (type === 'spot') return <Flashlight size={13} />;
    return <Sun size={13} />;
  };

  return (
    <div className="tab-stack">
      <div className="prop-block">
        <span className="section-label">Lighting Presets</span>
        <div className="preset-chips-row">
          {LIGHTING_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              id={`preset-light-${preset.id}`}
              className={`chip-btn ${environment.preset === preset.id ? 'active' : ''}`}
              onClick={() => onApplyPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="color-field-row">
          <label htmlFor="env-bg-color">Background</label>
          <div className="color-picker-wrap">
            <input
              id="env-bg-color"
              type="color"
              className="color-swatch-input"
              value={environment.backgroundColor}
              onChange={(e) => onUpdateEnvironment({ backgroundColor: e.target.value })}
            />
            <span className="color-hex-label">{environment.backgroundColor.toUpperCase()}</span>
          </div>
        </div>

        <div className="color-field-row">
          <label htmlFor="env-ambient-color">Ambient Light</label>
          <div className="color-picker-wrap">
            <input
              id="env-ambient-color"
              type="color"
              className="color-swatch-input"
              value={environment.ambientColor}
              onChange={(e) => onUpdateEnvironment({ ambientColor: e.target.value })}
            />
            <span className="color-hex-label">{environment.ambientColor.toUpperCase()}</span>
          </div>
        </div>

        <div className="slider-field">
          <div className="slider-header">
            <label htmlFor="env-ambient-intensity">Ambient Intensity</label>
            <span>{environment.ambientIntensity.toFixed(2)}</span>
          </div>
          <input
            id="env-ambient-intensity"
            type="range"
            min="0"
            max="2.5"
            step="0.05"
            value={environment.ambientIntensity}
            onChange={(e) =>
              onUpdateEnvironment({ ambientIntensity: Number.parseFloat(e.target.value) })
            }
          />
        </div>
      </div>

      <div className="prop-block">
        <div className="hierarchy-toolbar" style={{ marginBottom: 4 }}>
          <span className="section-label">Lights ({lights.length})</span>
          <div className="light-add-row">
            <button
              type="button"
              id="btn-add-point-light"
              className="mini-add-btn"
              onClick={() => onAddLight('point')}
            >
              + Point
            </button>
            <button
              type="button"
              id="btn-add-dir-light"
              className="mini-add-btn"
              onClick={() => onAddLight('directional')}
            >
              + Dir
            </button>
            <button
              type="button"
              id="btn-add-spot-light"
              className="mini-add-btn"
              onClick={() => onAddLight('spot')}
            >
              + Spot
            </button>
          </div>
        </div>

        <div className="light-list">
          {lights.map((l) => (
            <div
              key={l.id}
              className={`hierarchy-item ${activeLight?.id === l.id ? 'selected' : ''} ${
                l.visible ? '' : 'hidden-obj'
              }`}
              style={{ minHeight: 34, padding: '2px 4px 2px 8px' }}
            >
              <button
                type="button"
                className="hierarchy-select-area"
                style={{ height: 28 }}
                onClick={() => setSelectedLightId(l.id)}
              >
                {getLightIcon(l.type)}
                <span className="hierarchy-name">{l.name}</span>
              </button>
              <button
                type="button"
                className="icon-action-btn"
                aria-label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
                onClick={() => onUpdateLight(l.id, { visible: !l.visible })}
              >
                {l.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <button
                type="button"
                className="icon-action-btn danger"
                aria-label={`Delete ${l.name}`}
                onClick={() => onDeleteLight(l.id)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        {activeLight && (
          <div className="mesh-op-card" style={{ marginTop: 6 }}>
            <div className="color-field-row">
              <span style={{ fontSize: 11, fontWeight: 600 }}>{activeLight.name}</span>
              <div className="color-picker-wrap">
                <input
                  type="color"
                  className="color-swatch-input"
                  aria-label="Light color"
                  value={activeLight.color}
                  onChange={(e) => onUpdateLight(activeLight.id, { color: e.target.value })}
                />
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={activeLight.castShadow}
                    onChange={(e) =>
                      onUpdateLight(activeLight.id, { castShadow: e.target.checked })
                    }
                  />
                  <span>Shadow</span>
                </label>
              </div>
            </div>

            <div className="slider-field">
              <div className="slider-header">
                <label>Intensity</label>
                <span>{activeLight.intensity.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="0"
                max={activeLight.type === 'directional' ? 5 : 100}
                step={activeLight.type === 'directional' ? 0.1 : 1}
                value={activeLight.intensity}
                onChange={(e) =>
                  onUpdateLight(activeLight.id, { intensity: Number.parseFloat(e.target.value) })
                }
              />
            </div>

            {activeLight.type === 'spot' && (
              <div className="slider-field">
                <div className="slider-header">
                  <label>Spot Angle</label>
                  <span>{Math.round(activeLight.angleDeg)}°</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="80"
                  step="1"
                  value={activeLight.angleDeg}
                  onChange={(e) =>
                    onUpdateLight(activeLight.id, { angleDeg: Number.parseFloat(e.target.value) })
                  }
                />
              </div>
            )}

            <div className="transform-group">
              <div className="transform-group-header">
                <span>Position</span>
                <span className="transform-unit">m</span>
              </div>
              <div className="vec3-grid">
                <NumberField
                  axis="x"
                  value={activeLight.position.x}
                  step={0.1}
                  ariaLabel="Light Position X"
                  onChange={(v) =>
                    onUpdateLight(activeLight.id, {
                      position: { ...activeLight.position, x: v },
                    })
                  }
                />
                <NumberField
                  axis="y"
                  value={activeLight.position.y}
                  step={0.1}
                  ariaLabel="Light Position Y"
                  onChange={(v) =>
                    onUpdateLight(activeLight.id, {
                      position: { ...activeLight.position, y: v },
                    })
                  }
                />
                <NumberField
                  axis="z"
                  value={activeLight.position.z}
                  step={0.1}
                  ariaLabel="Light Position Z"
                  onChange={(v) =>
                    onUpdateLight(activeLight.id, {
                      position: { ...activeLight.position, z: v },
                    })
                  }
                />
              </div>
            </div>

            {(activeLight.type === 'directional' || activeLight.type === 'spot') && (
              <div className="transform-group">
                <div className="transform-group-header">
                  <span>Aim Rotation</span>
                  <span className="transform-unit">deg</span>
                </div>
                <div className="vec3-grid">
                  <NumberField
                    axis="x"
                    value={activeLight.rotation.x}
                    step={2}
                    precision={0}
                    ariaLabel="Light Rotation X"
                    onChange={(v) =>
                      onUpdateLight(activeLight.id, {
                        rotation: { ...activeLight.rotation, x: v },
                      })
                    }
                  />
                  <NumberField
                    axis="y"
                    value={activeLight.rotation.y}
                    step={2}
                    precision={0}
                    ariaLabel="Light Rotation Y"
                    onChange={(v) =>
                      onUpdateLight(activeLight.id, {
                        rotation: { ...activeLight.rotation, y: v },
                      })
                    }
                  />
                  <NumberField
                    axis="z"
                    value={activeLight.rotation.z}
                    step={2}
                    precision={0}
                    ariaLabel="Light Rotation Z"
                    onChange={(v) =>
                      onUpdateLight(activeLight.id, {
                        rotation: { ...activeLight.rotation, z: v },
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="prop-block">
        <div className="hierarchy-toolbar" style={{ marginBottom: 4 }}>
          <span className="section-label">Active Camera</span>
          <button
            type="button"
            className="mini-add-btn"
            onClick={onResetCamera}
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        </div>

        <div className="segmented" role="group" aria-label="Camera projection">
          <button
            type="button"
            className={`segmented-btn ${cameraState.mode === 'perspective' ? 'active' : ''}`}
            onClick={() => {
              if (cameraState.mode !== 'perspective') onToggleCameraMode();
            }}
          >
            Perspective
          </button>
          <button
            type="button"
            className={`segmented-btn ${cameraState.mode === 'orthographic' ? 'active' : ''}`}
            onClick={() => {
              if (cameraState.mode !== 'orthographic') onToggleCameraMode();
            }}
          >
            Orthographic
          </button>
        </div>

        {cameraState.mode === 'perspective' && (
          <div className="slider-field">
            <div className="slider-header">
              <label htmlFor="cam-fov">Field of View</label>
              <span>{Math.round(cameraState.fov)}°</span>
            </div>
            <input
              id="cam-fov"
              type="range"
              min="20"
              max="100"
              step="1"
              value={cameraState.fov}
              onChange={(e) => onSetCameraFov(Number.parseFloat(e.target.value))}
            />
          </div>
        )}

        <div className="transform-group">
          <div className="transform-group-header">
            <span>Position</span>
            <span className="transform-unit">m</span>
          </div>
          <div className="vec3-grid">
            <NumberField
              axis="x"
              value={cameraState.position.x}
              step={0.1}
              ariaLabel="Camera Position X"
              onChange={(v) => onSetCameraPosition({ x: v })}
            />
            <NumberField
              axis="y"
              value={cameraState.position.y}
              step={0.1}
              ariaLabel="Camera Position Y"
              onChange={(v) => onSetCameraPosition({ y: v })}
            />
            <NumberField
              axis="z"
              value={cameraState.position.z}
              step={0.1}
              ariaLabel="Camera Position Z"
              onChange={(v) => onSetCameraPosition({ z: v })}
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
              value={cameraState.rotation.x}
              step={1}
              precision={1}
              ariaLabel="Camera Rotation X"
              onChange={(v) => onSetCameraRotation({ x: v })}
            />
            <NumberField
              axis="y"
              value={cameraState.rotation.y}
              step={1}
              precision={1}
              ariaLabel="Camera Rotation Y"
              onChange={(v) => onSetCameraRotation({ y: v })}
            />
            <NumberField
              axis="z"
              value={cameraState.rotation.z}
              step={1}
              precision={1}
              ariaLabel="Camera Rotation Z"
              onChange={(v) => onSetCameraRotation({ z: v })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
