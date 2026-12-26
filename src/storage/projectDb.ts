import {
  PROJECT_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type ProjectDocument,
  type ProjectSummary,
  type SerializedObject,
} from '../types/studio';

const DB_NAME = 'steve_3d_studio_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const ACTIVE_PROJECT_KEY = 'steve_3d_studio_active_project_id';
const AUTOSAVE_KEY = 'steve_3d_studio_autosave_enabled';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function validateAndMigrate(raw: unknown): ProjectDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as Partial<ProjectDocument>;

  if (doc.format !== PROJECT_FORMAT || typeof doc.id !== 'string' || typeof doc.name !== 'string') {
    return null;
  }

  // Forward-compatible migration hook for future schema versions
  const objects: SerializedObject[] = Array.isArray(doc.objects)
    ? doc.objects.map((obj) => ({
        ...obj,
        parentId: typeof obj.parentId === 'string' ? obj.parentId : null,
        materialId: typeof obj.materialId === 'string' ? obj.materialId : 'mat_default',
        modifiers: Array.isArray(obj.modifiers) ? obj.modifiers : [],
        visible: typeof obj.visible === 'boolean' ? obj.visible : true,
        locked: typeof obj.locked === 'boolean' ? obj.locked : false,
      }))
    : [];

  const cam = doc.camera;

  return {
    format: PROJECT_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: doc.id,
    name: doc.name,
    createdAt: typeof doc.createdAt === 'number' ? doc.createdAt : Date.now(),
    updatedAt: typeof doc.updatedAt === 'number' ? doc.updatedAt : Date.now(),
    objects,
    materials: Array.isArray(doc.materials) ? doc.materials : [],
    lights: Array.isArray(doc.lights) ? doc.lights : [],
    environment: doc.environment ?? {
      preset: 'studio',
      ambientColor: '#dce2ec',
      ambientIntensity: 0.65,
      backgroundColor: '#202124',
    },
    animation: doc.animation ?? {
      fps: 24,
      startFrame: 0,
      endFrame: 120,
      currentFrame: 0,
      loop: true,
      tracks: [],
    },
    camera: {
      mode: cam?.mode === 'orthographic' ? 'orthographic' : 'perspective',
      position: cam?.position ?? { x: 6.2, y: 4.6, z: 6.8 },
      rotation: cam?.rotation ?? { x: -29, y: 40, z: 0 },
      target: cam?.target ?? { x: 0, y: 0.7, z: 0 },
      fov: typeof cam?.fov === 'number' ? cam.fov : 45,
      orthoHalfHeight: typeof cam?.orthoHalfHeight === 'number' ? cam.orthoHalfHeight : 5,
      zoom: typeof cam?.zoom === 'number' ? cam.zoom : 1,
    },
  };
}

export function createProjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `proj_${crypto.randomUUID()}`;
  }
  return `proj_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function saveProject(doc: ProjectDocument): Promise<ProjectDocument> {
  const db = await openDatabase();
  const payload: ProjectDocument = {
    ...doc,
    format: PROJECT_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.put(payload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save project.'));
  });

  setActiveProjectId(payload.id);
  return payload;
}

export async function loadProject(id: string): Promise<ProjectDocument | null> {
  const db = await openDatabase();
  return new Promise<ProjectDocument | null>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(id);
    req.onsuccess = () => resolve(validateAndMigrate(req.result));
    req.onerror = () => reject(req.error ?? new Error('Failed to load project.'));
  });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await openDatabase();
  return new Promise<ProjectSummary[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const results: ProjectSummary[] = [];
      const rows = Array.isArray(req.result) ? req.result : [];
      for (const row of rows) {
        const doc = validateAndMigrate(row);
        if (doc) {
          results.push({
            id: doc.id,
            name: doc.name,
            objectCount: doc.objects.length,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            schemaVersion: doc.schemaVersion,
          });
        }
      }
      results.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(results);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list projects.'));
  });
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete project.'));
  });

  if (getActiveProjectId() === id) {
    setActiveProjectId(null);
  }
}

export function getActiveProjectId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectId(id: string | null): void {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
    }
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

export function getAutosaveEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setAutosaveEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTOSAVE_KEY, String(enabled));
  } catch {
    // Ignore storage errors.
  }
}
