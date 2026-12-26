import { X } from 'lucide-react';
import { PRIMITIVE_CATALOG, type PrimitiveType } from '../types/studio';
import { useStudioStore } from '../store/useStudioStore';
import { PrimitiveIcon } from './PrimitiveIcon';

interface AddPrimitiveMenuProps {
  onAdd: (type: PrimitiveType) => void;
}

export function AddPrimitiveMenu({ onAdd }: AddPrimitiveMenuProps) {
  const open = useStudioStore((s) => s.addMenuOpen);
  const setOpen = useStudioStore((s) => s.setAddMenuOpen);

  if (!open) return null;

  return (
    <>
      <div
        className="popover-backdrop"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <div
        className="floating-sheet add-sheet"
        role="dialog"
        aria-label="Add mesh primitive"
      >
        <div className="sheet-header">
          <h2 className="sheet-title">Add Mesh Primitive</h2>
          <button
            type="button"
            className="sheet-close"
            aria-label="Close add menu"
            onClick={() => setOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="primitive-grid">
          {PRIMITIVE_CATALOG.map((item) => (
            <button
              key={item.type}
              type="button"
              id={`add-primitive-${item.type}`}
              className="primitive-card"
              onClick={() => {
                onAdd(item.type);
                setOpen(false);
              }}
            >
              <span className="primitive-card-icon">
                <PrimitiveIcon type={item.type} size={24} />
              </span>
              <span>{item.shortLabel}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
