import type { HistoryState, SceneSnapshot } from '../types/studio';
import { cloneAnimationData } from './AnimationSystem';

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
      modifiers: obj.modifiers
        ? obj.modifiers.map((m) => ({ ...m, params: { ...m.params } }) as typeof m)
        : undefined,
      meshData: obj.meshData
        ? {
            vertices: obj.meshData.vertices.map((v) => ({ ...v })),
            faces: obj.meshData.faces.map((f) => f.slice()),
          }
        : undefined,
    })),
    materials: snapshot.materials
      ? snapshot.materials.map((m) => ({ ...m }))
      : undefined,
    lights: snapshot.lights
      ? snapshot.lights.map((l) => ({
          ...l,
          position: { ...l.position },
          rotation: { ...l.rotation },
        }))
      : undefined,
    environment: snapshot.environment ? { ...snapshot.environment } : undefined,
    animation: snapshot.animation ? cloneAnimationData(snapshot.animation) : undefined,
  };
}

function snapshotsEqual(a: SceneSnapshot, b: SceneSnapshot): boolean {
  if (a.objects.length !== b.objects.length) return false;
  return (
    JSON.stringify(a.objects) === JSON.stringify(b.objects) &&
    JSON.stringify(a.materials) === JSON.stringify(b.materials) &&
    JSON.stringify(a.lights) === JSON.stringify(b.lights) &&
    JSON.stringify(a.environment) === JSON.stringify(b.environment) &&
    JSON.stringify(a.animation?.tracks) === JSON.stringify(b.animation?.tracks) &&
    a.animation?.fps === b.animation?.fps &&
    a.animation?.startFrame === b.animation?.startFrame &&
    a.animation?.endFrame === b.animation?.endFrame &&
    a.animation?.loop === b.animation?.loop
  );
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
