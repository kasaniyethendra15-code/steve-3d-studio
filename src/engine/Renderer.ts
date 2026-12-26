import * as THREE from 'three';
import type { EngineStats, GraphicsQuality } from '../types/studio';

export interface RendererCallbacks {
  onContextLost: () => void;
  onContextRestored: () => void;
}

export class StudioRenderer {
  public readonly webgl: THREE.WebGLRenderer;
  private quality: GraphicsQuality = 'high';
  private callbacks: RendererCallbacks;
  private handleContextLost: (event: Event) => void;
  private handleContextRestored: () => void;

  constructor(container: HTMLElement, callbacks: RendererCallbacks) {
    this.callbacks = callbacks;

    this.webgl = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    });

    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.08;
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.setClearColor(0x1f2023, 1);

    const canvas = this.webgl.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.outline = 'none';
    canvas.setAttribute('aria-label', 'STEVE 3D STUDIO Viewport');

    container.appendChild(canvas);

    this.handleContextLost = (event: Event) => {
      event.preventDefault();
      this.callbacks.onContextLost();
    };
    this.handleContextRestored = () => {
      this.callbacks.onContextRestored();
    };

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.setQuality('high');
    this.resize(container.clientWidth || 1, container.clientHeight || 1);
  }

  public get domElement(): HTMLCanvasElement {
    return this.webgl.domElement;
  }

  public getQuality(): GraphicsQuality {
    return this.quality;
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const rawDpr = window.devicePixelRatio || 1;
    // Clamp DPR to keep mid-range Android GPUs smooth and cool.
    const maxDpr = quality === 'high' ? 2 : 1;
    this.webgl.setPixelRatio(Math.min(rawDpr, maxDpr));
    this.webgl.shadowMap.enabled = quality === 'high';
    this.webgl.shadowMap.needsUpdate = true;
  }

  public resize(width: number, height: number): void {
    const safeWidth = Math.max(1, Math.floor(width));
    const safeHeight = Math.max(1, Math.floor(height));
    this.webgl.setSize(safeWidth, safeHeight, false);
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.webgl.render(scene, camera);
  }

  public readStats(fps: number, objectCount: number): EngineStats {
    const info = this.webgl.info;
    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize?: number };
    };
    const heapBytes = perfWithMem.memory?.usedJSHeapSize;
    const heapMb =
      typeof heapBytes === 'number' && Number.isFinite(heapBytes)
        ? Math.round((heapBytes / (1024 * 1024)) * 10) / 10
        : null;

    return {
      fps,
      triangles: info.render.triangles,
      drawCalls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      objectCount,
      heapMb,
    };
  }

  public dispose(): void {
    const canvas = this.webgl.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.webgl.dispose();
    if (canvas.parentElement) {
      canvas.parentElement.removeChild(canvas);
    }
  }
}
