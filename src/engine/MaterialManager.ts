import * as THREE from 'three';
import type { MaterialData } from '../types/studio';

export const DEFAULT_MATERIAL_ID = 'mat_default';

export function createDefaultMaterialData(): MaterialData {
  return {
    id: DEFAULT_MATERIAL_ID,
    name: 'Studio Clay',
    baseColor: '#b8bcc4',
    metallic: 0.12,
    roughness: 0.56,
    opacity: 1,
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    textureDataUrl: null,
  };
}

/**
 * Downscales user-selected texture images on Android phones (max 1024px)
 * so IndexedDB storage and WebGL2 VRAM remain responsive and crash-free.
 */
export async function readAndResizeImageFile(
  file: File,
  maxDimension = 1024
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const largest = Math.max(img.width, img.height);
        if (largest <= maxDimension) {
          resolve(dataUrl);
          return;
        }
        const scale = maxDimension / largest;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.86));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export class MaterialManager {
  private definitions = new Map<string, MaterialData>();
  private instances = new Map<string, THREE.MeshStandardMaterial>();
  private textures = new Map<string, THREE.Texture>();
  private wireframe = false;
  private counter = 1;

  constructor() {
    const base = createDefaultMaterialData();
    this.registerInternal(base);
  }

  private registerInternal(data: MaterialData): THREE.MeshStandardMaterial {
    const copy: MaterialData = { ...data };
    this.definitions.set(copy.id, copy);

    let mat = this.instances.get(copy.id);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
      });
      this.instances.set(copy.id, mat);
    }

    this.applyDataToMaterial(copy, mat);
    return mat;
  }

  private applyDataToMaterial(
    data: MaterialData,
    mat: THREE.MeshStandardMaterial
  ): void {
    mat.name = data.name;
    mat.color.set(data.baseColor || '#b8bcc4');
    mat.metalness = THREE.MathUtils.clamp(data.metallic, 0, 1);
    mat.roughness = THREE.MathUtils.clamp(data.roughness, 0, 1);

    const opacity = THREE.MathUtils.clamp(data.opacity, 0, 1);
    const wasTransparent = mat.transparent;
    mat.opacity = opacity;
    mat.transparent = opacity < 0.999;
    mat.depthWrite = opacity >= 0.999;
    if (wasTransparent !== mat.transparent) {
      mat.needsUpdate = true;
    }

    mat.emissive.set(data.emissiveColor || '#000000');
    mat.emissiveIntensity = Math.max(0, data.emissiveIntensity);
    mat.wireframe = this.wireframe;

    // Handle texture assignment & disposal
    const prevTex = this.textures.get(data.id);
    if (!data.textureDataUrl) {
      if (prevTex) {
        mat.map = null;
        prevTex.dispose();
        this.textures.delete(data.id);
        mat.needsUpdate = true;
      }
      return;
    }

    if (prevTex && prevTex.userData.sourceUrl === data.textureDataUrl) {
      mat.map = prevTex;
      return;
    }

    // Load texture in browser environments; skip gracefully in Node unit tests.
    if (typeof Image === 'undefined') return;

    if (prevTex) {
      prevTex.dispose();
      this.textures.delete(data.id);
    }

    const loader = new THREE.TextureLoader();
    const matId = data.id;
    const tex = loader.load(
      data.textureDataUrl,
      () => {
        if (this.instances.get(matId) === mat && this.textures.get(matId) === tex) {
          mat.needsUpdate = true;
        }
      },
      undefined,
      () => {
        if (this.textures.get(matId) === tex) {
          tex.dispose();
          this.textures.delete(matId);
          if (this.instances.get(matId) === mat && mat.map === tex) {
            mat.map = null;
            mat.needsUpdate = true;
          }
        }
      }
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.userData.sourceUrl = data.textureDataUrl;
    this.textures.set(matId, tex);
    mat.map = tex;
    mat.needsUpdate = true;
  }

  public getMaterial(id: string | undefined): THREE.MeshStandardMaterial {
    if (id && this.instances.has(id)) {
      return this.instances.get(id)!;
    }
    return this.instances.get(DEFAULT_MATERIAL_ID)!;
  }

  public getData(id: string): MaterialData | null {
    const d = this.definitions.get(id);
    return d ? { ...d } : null;
  }

  public listAll(): MaterialData[] {
    return Array.from(this.definitions.values()).map((d) => ({ ...d }));
  }

  public createMaterial(partial?: Partial<Omit<MaterialData, 'id'>>): MaterialData {
    let id = `mat_${this.counter}`;
    while (this.definitions.has(id)) {
      this.counter += 1;
      id = `mat_${this.counter}`;
    }
    this.counter += 1;

    const data: MaterialData = {
      id,
      name: partial?.name ?? `Material.${String(this.counter - 1).padStart(3, '0')}`,
      baseColor: partial?.baseColor ?? '#c28b5e',
      metallic: partial?.metallic ?? 0.2,
      roughness: partial?.roughness ?? 0.45,
      opacity: partial?.opacity ?? 1,
      emissiveColor: partial?.emissiveColor ?? '#000000',
      emissiveIntensity: partial?.emissiveIntensity ?? 0,
      textureDataUrl: partial?.textureDataUrl ?? null,
    };

    this.registerInternal(data);
    return { ...data };
  }

  public duplicateMaterial(id: string): MaterialData | null {
    const src = this.definitions.get(id);
    if (!src) return null;
    return this.createMaterial({
      name: `${src.name} Copy`,
      baseColor: src.baseColor,
      metallic: src.metallic,
      roughness: src.roughness,
      opacity: src.opacity,
      emissiveColor: src.emissiveColor,
      emissiveIntensity: src.emissiveIntensity,
      textureDataUrl: src.textureDataUrl,
    });
  }

  public updateMaterial(
    id: string,
    partial: Partial<Omit<MaterialData, 'id'>>
  ): MaterialData | null {
    const current = this.definitions.get(id);
    if (!current) return null;
    const next: MaterialData = {
      ...current,
      ...partial,
      id,
    };
    this.definitions.set(id, next);
    const mat = this.instances.get(id);
    if (mat) {
      this.applyDataToMaterial(next, mat);
    }
    return { ...next };
  }

  public deleteMaterial(id: string): boolean {
    if (id === DEFAULT_MATERIAL_ID) return false;
    if (!this.definitions.has(id)) return false;

    const tex = this.textures.get(id);
    if (tex) {
      tex.dispose();
      this.textures.delete(id);
    }
    const mat = this.instances.get(id);
    if (mat) {
      mat.dispose();
      this.instances.delete(id);
    }
    this.definitions.delete(id);
    return true;
  }

  public setWireframe(enabled: boolean): void {
    this.wireframe = enabled;
    for (const mat of this.instances.values()) {
      mat.wireframe = enabled;
    }
  }

  public loadAll(items: MaterialData[]): void {
    this.disposeAllNonDefault();

    let maxNum = 0;
    let hasDefault = false;
    for (const item of items) {
      const m = /^mat_(\d+)$/.exec(item.id);
      if (m) maxNum = Math.max(maxNum, Number.parseInt(m[1], 10));
      if (item.id === DEFAULT_MATERIAL_ID) hasDefault = true;
      this.registerInternal(item);
    }
    if (!hasDefault) {
      this.registerInternal(createDefaultMaterialData());
    }
    this.counter = Math.max(this.counter, maxNum + 1);
  }

  public resetToDefault(): void {
    this.disposeAllNonDefault();
    this.registerInternal(createDefaultMaterialData());
    this.counter = 1;
  }

  private disposeAllNonDefault(): void {
    for (const id of Array.from(this.definitions.keys())) {
      if (id === DEFAULT_MATERIAL_ID) continue;
      this.deleteMaterial(id);
    }
  }

  public dispose(): void {
    for (const tex of this.textures.values()) tex.dispose();
    this.textures.clear();
    for (const mat of this.instances.values()) mat.dispose();
    this.instances.clear();
    this.definitions.clear();
  }
}
