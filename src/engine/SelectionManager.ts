import * as THREE from 'three';

const SELECTION_ACCENT = 0xe87d2e;

export class SelectionManager {
  private scene: THREE.Scene;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private selectedObject: THREE.Mesh | null = null;
  private boxHelper: THREE.BoxHelper | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public get selected(): THREE.Mesh | null {
    return this.selectedObject;
  }

  public get selectedId(): string | null {
    return this.selectedObject ? (this.selectedObject.userData.studioId as string) : null;
  }

  public select(mesh: THREE.Mesh | null): void {
    if (this.selectedObject === mesh) {
      this.updateHelper();
      return;
    }

    this.clearHelper();
    this.selectedObject = mesh;

    if (mesh) {
      this.boxHelper = new THREE.BoxHelper(mesh, SELECTION_ACCENT);
      const mat = this.boxHelper.material as THREE.LineBasicMaterial;
      mat.depthTest = true;
      mat.transparent = true;
      mat.opacity = 0.92;
      this.boxHelper.name = '__selection_box__';
      this.scene.add(this.boxHelper);
    }
  }

  public updateHelper(): void {
    if (this.boxHelper && this.selectedObject) {
      this.boxHelper.visible = this.selectedObject.visible;
      this.boxHelper.update();
    }
  }

  public pick(
    clientX: number,
    clientY: number,
    domElement: HTMLCanvasElement,
    camera: THREE.Camera,
    candidates: THREE.Mesh[]
  ): THREE.Mesh | null {
    if (candidates.length === 0) return null;

    const rect = domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, camera);
    const hits = this.raycaster.intersectObjects(candidates, false);
    if (hits.length > 0 && hits[0].object instanceof THREE.Mesh) {
      return hits[0].object;
    }
    return null;
  }

  private clearHelper(): void {
    if (this.boxHelper) {
      this.scene.remove(this.boxHelper);
      this.boxHelper.geometry.dispose();
      const mat = this.boxHelper.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else {
        mat.dispose();
      }
      this.boxHelper = null;
    }
  }

  public dispose(): void {
    this.clearHelper();
    this.selectedObject = null;
  }
}
