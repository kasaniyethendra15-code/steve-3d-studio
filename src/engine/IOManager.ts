import * as THREE from 'three';
import { EditableMesh } from './EditableMesh';
import type { EditableMeshData, MaterialData } from '../types/studio';

export interface ImportedMeshEntry {
  name: string;
  meshData: EditableMeshData;
  position: { x: number; y: number; z: number };
  rotationDeg: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  material?: Partial<Omit<MaterialData, 'id'>>;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function extractMaterialProps(
  material: THREE.Material | THREE.Material[]
): Partial<Omit<MaterialData, 'id'>> | undefined {
  const mat = Array.isArray(material) ? material[0] : material;
  if (!(mat instanceof THREE.MeshStandardMaterial)) return undefined;

  return {
    name: mat.name || 'Imported Material',
    baseColor: `#${mat.color.getHexString()}`,
    metallic: THREE.MathUtils.clamp(mat.metalness ?? 0.1, 0, 1),
    roughness: THREE.MathUtils.clamp(mat.roughness ?? 0.55, 0.02, 1),
    opacity: THREE.MathUtils.clamp(mat.opacity ?? 1, 0.05, 1),
    emissiveColor: `#${mat.emissive.getHexString()}`,
    emissiveIntensity: Math.max(0, mat.emissiveIntensity ?? 0),
    textureDataUrl: null,
  };
}

function normalizeImportedScene(root: THREE.Object3D, fallbackBaseName: string): ImportedMeshEntry[] {
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);

  // Auto-scale oversized or microscopic imports to a friendly studio footprint (max ~6m)
  const scaleFactor = maxDim > 10 || maxDim < 0.25 ? 4.0 / maxDim : 1;
  const center = box.getCenter(new THREE.Vector3());

  const entries: ImportedMeshEntry[] = [];
  let meshIndex = 0;

  try {
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (!node.geometry) return;

      meshIndex += 1;
      // Bake world transform (with normalization) directly into geometry vertices so
      // imported hierarchies sit cleanly on the studio grid with zero drift.
      const bakedGeo = node.geometry.clone();
      bakedGeo.applyMatrix4(node.matrixWorld);
      bakedGeo.translate(-center.x, -box.min.y, -center.z);
      if (scaleFactor !== 1) {
        bakedGeo.scale(scaleFactor, scaleFactor, scaleFactor);
      }

      const editable = EditableMesh.fromBufferGeometry(bakedGeo);
      bakedGeo.dispose();

      if (editable.faces.length === 0 || editable.vertices.length === 0) return;

      // Limit extreme meshes on mid-range Android phones to avoid crashing WebGL2.
      const MAX_IMPORT_FACES = 50000;
      if (editable.faces.length > MAX_IMPORT_FACES) {
        throw new Error(
          `Imported mesh has too many faces (${editable.faces.length.toLocaleString()}). Limit is ${MAX_IMPORT_FACES.toLocaleString()}.`
        );
      }

      const safeName =
        node.name && node.name.trim()
          ? node.name.trim()
          : meshIndex === 1
            ? fallbackBaseName
            : `${fallbackBaseName}_${meshIndex}`;

      entries.push({
        name: safeName,
        meshData: editable.toData(),
        position: { x: 0, y: 0, z: 0 },
        rotationDeg: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        material: extractMaterialProps(node.material),
      });
    });
  } finally {
    // Dispose temporary imported geometries/materials
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const mat = node.material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else {
          mat.dispose();
        }
      }
    });
  }

  return entries;
}

/**
 * Lazy-loads GLTFLoader or OBJLoader on demand so initial Android bundle startup stays fast.
 */
export async function importModelFile(file: File): Promise<ImportedMeshEntry[]> {
  const lowerName = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported';

  if (lowerName.endsWith('.glb') || lowerName.endsWith('.gltf')) {
    const [{ GLTFLoader }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
    ]);
    const loader = new GLTFLoader();
    const buffer = await file.arrayBuffer();

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (result) => resolve(result),
        (err) => reject(err instanceof Error ? err : new Error('Failed to parse glTF/GLB file'))
      );
    });

    return normalizeImportedScene(gltf.scene, baseName);
  }

  if (lowerName.endsWith('.obj')) {
    const [{ OBJLoader }] = await Promise.all([
      import('three/examples/jsm/loaders/OBJLoader.js'),
    ]);
    const loader = new OBJLoader();
    const text = await file.text();
    const objRoot = loader.parse(text);
    return normalizeImportedScene(objRoot, baseName);
  }

  throw new Error('Unsupported format. Please select a .glb, .gltf, or .obj file.');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Lazy-loads GLTFExporter and exports user scene meshes as binary .glb or JSON .gltf.
 */
export async function exportSceneAsGLTF(
  root: THREE.Object3D,
  options: { binary: boolean; filename: string }
): Promise<{ byteSize: number; filename: string }> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const exporter = new GLTFExporter();

  const safeBase = options.filename.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'steve_3d_scene';
  const ext = options.binary ? 'glb' : 'gltf';
  const fullName = `${safeBase}.${ext}`;

  const output = await new Promise<ArrayBuffer | Record<string, unknown>>((resolve, reject) => {
    exporter.parse(
      root,
      (result) => resolve(result as ArrayBuffer | Record<string, unknown>),
      (error) => reject(error instanceof Error ? error : new Error('Export failed')),
      { binary: options.binary, onlyVisible: true }
    );
  });

  if (output instanceof ArrayBuffer) {
    const blob = new Blob([output], { type: 'model/gltf-binary' });
    triggerBlobDownload(blob, fullName);
    return { byteSize: output.byteLength, filename: fullName };
  }

  const json = JSON.stringify(output, null, 2);
  const blob = new Blob([json], { type: 'model/gltf+json' });
  triggerBlobDownload(blob, fullName);
  return { byteSize: round3(blob.size), filename: fullName };
}

/** Helper to trigger download of a dataURL rendered image. */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
