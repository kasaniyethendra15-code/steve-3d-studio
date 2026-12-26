import type { HistoryState, SceneSnapshot } from '../types/studio';

interface HistoryEntry {
  label: string;
  before: SceneSnapshot;
  after: SceneSnapshot;
}

function cloneSnapshot(snapshot: SceneSnapshot): SceneSnapshot {
  return {
    selectedId: snapshot.selectedId,
    objects: snapshot.objects.map((obj) => ({
      ...obj,
      position: { ...obj.position },
      rotation: { ...obj.rotation },
      scale: { ...obj.scale },
    })),
  };
}

function snapshotsEqual(a: SceneSnapshot, b: SceneSnapshot): boolean {
  if (a.objects.length !== b.objects.length) return false;
  return JSON.stringify(a.objects) === JSON.stringify(b.objects);
}

export class HistoryManager {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private maxEntries: number;
  private onChange: (state: HistoryState) => void;

  constructor(onChange: (state: HistoryState) => void, maxEntries = 60) {
    this.onChange = onChange;
    this.maxEntries = maxEntries;
  }

  public getState(): HistoryState {
    const lastUndo = this.undoStack[this.undoStack.length - 1];
    const lastRedo = this.redoStack[this.redoStack.length - 1];
    return {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoLabel: lastUndo ? lastUndo.label : null,
      redoLabel: lastRedo ? lastRedo.label : null,
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length,
    };
  }

  public record(label: string, before: SceneSnapshot, after: SceneSnapshot): boolean {
    if (snapshotsEqual(before, after)) {
      return false;
    }

    this.undoStack.push({
      label,
      before: cloneSnapshot(before),
      after: cloneSnapshot(after),
    });

    if (this.undoStack.length > this.maxEntries) {
      this.undoStack.shift();
    }

    this.redoStack = [];
    this.emit();
    return true;
  }

  public undo(): { label: string; snapshot: SceneSnapshot } | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push(entry);
    this.emit();
    return {
      label: entry.label,
      snapshot: cloneSnapshot(entry.before),
    };
  }

  public redo(): { label: string; snapshot: SceneSnapshot } | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push(entry);
    this.emit();
    return {
      label: entry.label,
      snapshot: cloneSnapshot(entry.after),
    };
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.emit();
  }

  private emit(): void {
    this.onChange(this.getState());
  }
}
