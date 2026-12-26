import * as THREE from 'three';
import type { GraphicsQuality } from '../types/studio';
import { LightManager } from './LightManager';

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly helpersGroup: THREE.Group;
  public readonly userObjectsGroup: THREE.Group;
  public readonly lightManager: LightManager;

  private gridMinor: THREE.GridHelper;
  private gridMajor: THREE.GridHelper;
  private axesGroup: THREE.Group;
  private shadowGround: THREE.Mesh;

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x202124);
    this.scene.fog = new THREE.Fog(0x202124, 28, 75);

    this.helpersGroup = new THREE.Group();
    this.helpersGroup.name = '__studio_helpers__';
    this.scene.add(this.helpersGroup);

    this.userObjectsGroup = new THREE.Group();
    this.userObjectsGroup.name = '__studio_objects__';
    this.scene.add(this.userObjectsGroup);

    // Dynamic lights & environment presets managed by LightManager
    this.lightManager = new LightManager(this.scene);

    // Shadow catcher ground plane so objects sit solidly in the viewport
    const groundGeo = new THREE.PlaneGeometry(60, 60);
    const groundMat = new THREE.ShadowMaterial({
      color: 0x0b0c0e,
      opacity: 0.34,
    });
    this.shadowGround = new THREE.Mesh(groundGeo, groundMat);
    this.shadowGround.rotation.x = -Math.PI / 2;
    this.shadowGround.position.y = -0.002;
    this.shadowGround.receiveShadow = true;
    this.shadowGround.name = '__shadow_ground__';
    this.helpersGroup.add(this.shadowGround);

    // Dual-layer studio grid (minor subdivisions + major meter lines)
    this.gridMinor = new THREE.GridHelper(40, 40, 0x3b3d42, 0x2d2f34);
    this.gridMinor.position.y = -0.001;
    this.setGridOpacity(this.gridMinor, 0.65);
    this.helpersGroup.add(this.gridMinor);

    this.gridMajor = new THREE.GridHelper(40, 8, 0x4c4f57, 0x3f4249);
    this.gridMajor.position.y = 0;
    this.setGridOpacity(this.gridMajor, 0.9);
    this.helpersGroup.add(this.gridMajor);

    // Colored axis lines matching studio RGB axes (X red, Y green, Z blue)
    this.axesGroup = this.buildAxesOverlay();
    this.helpersGroup.add(this.axesGroup);
  }

  private setGridOpacity(grid: THREE.GridHelper, opacity: number): void {
    const mat = grid.material;
    const materials = Array.isArray(mat) ? mat : [mat];
    for (const m of materials) {
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
    }
  }

  private buildAxesOverlay(): THREE.Group {
    const group = new THREE.Group();
    group.name = '__studio_axes__';

    const span = 20;
    const makeLine = (
      from: THREE.Vector3,
      to: THREE.Vector3,
      color: number,
      opacity: number
    ) => {
      const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      return new THREE.Line(geo, mat);
    };

    group.add(
      makeLine(new THREE.Vector3(-span, 0.002, 0), new THREE.Vector3(span, 0.002, 0), 0xc84e4e, 0.75)
    );
    group.add(
      makeLine(new THREE.Vector3(0, 0.002, -span), new THREE.Vector3(0, 0.002, span), 0x447ec8, 0.75)
    );
    group.add(
      makeLine(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.5, 0), 0x5aa653, 0.55)
    );

    const originAxes = new THREE.AxesHelper(1.2);
    originAxes.position.y = 0.004;
    group.add(originAxes);

    return group;
  }

  public setGridVisible(visible: boolean): void {
    this.gridMinor.visible = visible;
    this.gridMajor.visible = visible;
  }

  public setAxesVisible(visible: boolean): void {
    this.axesGroup.visible = visible;
  }

  public setQuality(quality: GraphicsQuality): void {
    this.shadowGround.visible = quality === 'high';
    this.lightManager.setQuality(quality);
  }

  public dispose(): void {
    this.lightManager.dispose();
    const disposeObject = (obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else {
          mat.dispose();
        }
      }
    };
    this.helpersGroup.traverse(disposeObject);
  }
}
