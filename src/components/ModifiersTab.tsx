import {
  Eye,
  EyeOff,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  Plus,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { MODIFIER_CATALOG } from '../engine/ModifierStack';
import type { ModifierConfig, ModifierType } from '../types/studio';

interface ModifiersTabProps {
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
}

function getLabel(type: ModifierType): string {
  return MODIFIER_CATALOG.find((m) => m.type === type)?.label ?? type;
}

export function ModifiersTab({
  onAddModifier,
  onUpdateModifier,
  onMoveModifier,
  onDeleteModifier,
  onApplyModifier,
}: ModifiersTabProps) {
  const objects = useStudioStore((s) => s.objects);
  const selectedId = useStudioStore((s) => s.selectedId);

  const selectedObj = selectedId
    ? objects.find((item) => item.id === selectedId) ?? null
    : null;

  if (!selectedObj) {
    return (
      <div className="prop-empty">
        <p>Select an object to add non-destructive modifiers.</p>
      </div>
    );
  }

  const renderParams = (mod: ModifierConfig) => {
    switch (mod.type) {
      case 'mirror':
        return (
          <div className="mod-params">
            <div className="segmented three-col">
              {(['x', 'y', 'z'] as const).map((axis) => (
                <button
                  key={axis}
                  type="button"
                  className={`segmented-btn ${mod.params.axis === axis ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateModifier(selectedObj.id, mod.id, { params: { axis } }, true)
                  }
                >
                  {axis.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="slider-field">
              <div className="slider-header">
                <label>Plane Offset</label>
                <span>{mod.params.offset.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="-3"
                max="3"
                step="0.05"
                value={mod.params.offset}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { offset: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        );

      case 'subdivision':
        return (
          <div className="mod-params">
            <div className="slider-header">
              <label>Levels (Catmull-Clark)</label>
              <span>{mod.params.levels}</span>
            </div>
            <div className="segmented">
              {([1, 2] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`segmented-btn ${mod.params.levels === lvl ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateModifier(
                      selectedObj.id,
                      mod.id,
                      { params: { levels: lvl } },
                      true
                    )
                  }
                >
                  Level {lvl}
                </button>
              ))}
            </div>
          </div>
        );

      case 'bevel':
        return (
          <div className="mod-params">
            <div className="slider-field">
              <div className="slider-header">
                <label>Chamfer Width</label>
                <span>{Math.round(mod.params.width * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.03"
                max="0.4"
                step="0.01"
                value={mod.params.width}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { width: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        );

      case 'solidify':
        return (
          <div className="mod-params">
            <div className="slider-field">
              <div className="slider-header">
                <label>Thickness</label>
                <span>{mod.params.thickness.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="0.02"
                max="0.8"
                step="0.02"
                value={mod.params.thickness}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { thickness: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
            <div className="slider-field">
              <div className="slider-header">
                <label>Offset</label>
                <span>{mod.params.offset.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.1"
                value={mod.params.offset}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { offset: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        );

      case 'array':
        return (
          <div className="mod-params">
            <div className="slider-field">
              <div className="slider-header">
                <label>Count</label>
                <span>{mod.params.count}×</span>
              </div>
              <input
                type="range"
                min="2"
                max="8"
                step="1"
                value={mod.params.count}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { count: Number.parseInt(e.target.value, 10) },
                  })
                }
              />
            </div>
            <div className="slider-field">
              <div className="slider-header">
                <label>Offset X</label>
                <span>{mod.params.offsetX.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="-4"
                max="4"
                step="0.1"
                value={mod.params.offsetX}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { offsetX: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
            <div className="slider-field">
              <div className="slider-header">
                <label>Offset Y</label>
                <span>{mod.params.offsetY.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="-4"
                max="4"
                step="0.1"
                value={mod.params.offsetY}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { offsetY: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
            <div className="slider-field">
              <div className="slider-header">
                <label>Offset Z</label>
                <span>{mod.params.offsetZ.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="-4"
                max="4"
                step="0.1"
                value={mod.params.offsetZ}
                onChange={(e) =>
                  onUpdateModifier(selectedObj.id, mod.id, {
                    params: { offsetZ: Number.parseFloat(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        );
    }
  };

  return (
    <div className="tab-stack">
      <div className="prop-block">
        <span className="section-label">Add Modifier ({selectedObj.name})</span>
        <div className="mod-add-grid">
          {MODIFIER_CATALOG.map((item) => (
            <button
              key={item.type}
              type="button"
              id={`btn-add-mod-${item.type}`}
              className="mini-add-btn mod-pill"
              title={item.description}
              onClick={() => onAddModifier(selectedObj.id, item.type)}
            >
              <Plus size={11} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="prop-block">
        <span className="section-label">
          Modifier Stack ({selectedObj.modifiers.length})
        </span>

        {selectedObj.modifiers.length === 0 ? (
          <div className="project-empty">
            No modifiers active. Add <strong>Mirror</strong>, <strong>Subdivision</strong>,{' '}
            <strong>Bevel</strong>, <strong>Solidify</strong>, or <strong>Array</strong> above.
          </div>
        ) : (
          <div className="mod-stack-list">
            {selectedObj.modifiers.map((mod, idx) => (
              <div
                key={mod.id}
                className={`mod-card ${mod.enabled ? '' : 'disabled'}`}
              >
                <div className="mod-card-header">
                  <span className="mod-card-title">{getLabel(mod.type)}</span>
                  <div className="mod-card-actions">
                    <button
                      type="button"
                      className="icon-action-btn"
                      title={mod.enabled ? 'Disable modifier' : 'Enable modifier'}
                      aria-label={mod.enabled ? `Disable ${mod.type}` : `Enable ${mod.type}`}
                      onClick={() =>
                        onUpdateModifier(selectedObj.id, mod.id, { enabled: !mod.enabled }, true)
                      }
                    >
                      {mod.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>
                    <button
                      type="button"
                      className="icon-action-btn"
                      title="Move up"
                      disabled={idx === 0}
                      onClick={() => onMoveModifier(selectedObj.id, mod.id, 'up')}
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      className="icon-action-btn"
                      title="Move down"
                      disabled={idx === selectedObj.modifiers.length - 1}
                      onClick={() => onMoveModifier(selectedObj.id, mod.id, 'down')}
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      className="icon-action-btn"
                      title="Apply modifier to base mesh"
                      aria-label={`Apply ${mod.type} modifier`}
                      onClick={() => onApplyModifier(selectedObj.id, mod.id)}
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-action-btn danger"
                      title="Remove modifier"
                      aria-label={`Remove ${mod.type} modifier`}
                      onClick={() => onDeleteModifier(selectedObj.id, mod.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {renderParams(mod)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
