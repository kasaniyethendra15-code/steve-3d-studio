import * as THREE from 'three';
import type {
  GraphicsQuality,
  LightingPresetId,
  LightType,
  SceneEnvironmentData,
  SceneLightData,
} from '../types/studio';

interface ManagedLight {
  data: SceneLightData;
  light: THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight;
  target?: THREE.Object3D;
  helper: THREE.Object3D;
}

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  environment: SceneEnvironmentData;
  lights: SceneLightData[];
}

export const LIGHTING_PRESETS: LightingPresetConfig[] = [
  {
    id: 'studio',
    label: 'Studio',
    environment: {
      preset: 'studio',
      ambientColor: '#dce2ec',
      ambientIntensity: 0.65,
      backgroundColor: '#202124',
    },
    lights: [
      {
        id: 'light_1',
        name: 'Key Light',
        type: 'directional',
        color: '#fff6eb',
        intensity: 1.9,
        position: { x: 8, y: 12, z: 7 },
        rotation: { x: -45, y: 42, z: 0 },
        castShadow: true,
        distance: 0,
        angleDeg: 35,
        penumbra: 0.35,
        visible: true,
      },
      {
        id: 'light_2',
        name: 'Fill Light',
        type: 'directional',
        color: '#c8d8f0',
        intensity: 0.65,
        position: { x: -9, y: 5, z: -4 },
        rotation: { x: -25, y: -115, z: 0 },
        castShadow: false,
        distance: 0,
        angleDeg: 35,
        penumbra: 0.35,
        visible: true,
      },
      {
        id: 'light_3',
        name: 'Rim Light',
        type: 'point',
        color: '#ffe6cf',
        intensity: 18,
        position: { x: -2, y: 6.5, z: -7 },
        rotation: { x: 0, y: 0, z: 0 },
        castShadow: false,
        distance: 28,
        angleDeg: 35,
        penumbra: 0.35,
        visible: true,
      },
    ],
  },
  {
    id: 'dramatic',
    label: 'Dramatic',
    environment: {
      preset: 'dramatic',
      ambientColor: '#3a4254',
      ambientIntensity: 0.25,
      backgroundColor: '#121318',
    },
    lights: [
      {
        id: 'light_1',
        name: 'Hero Spot',
        type: 'spot',
        color: '#ffd8aa',
        intensity: 65,
        position: { x: 6, y: 8.5, z: 5 },
        rotation: { x: -50, y: 42, z: 0 },
        castShadow: true,
        distance: 32,
        angleDeg: 36,
        penumbra: 0.45,
        visible: true,
      },
      {
        id: 'light_2',
        name: 'Cool Back Rim',
        type: 'point',
        color: '#6ca0ff',
        intensity: 24,
        position: { x: -5.5, y: 3.5, z: -5.5 },
        rotation: { x: 0, y: 0, z: 0 },
        castShadow: false,
        distance: 24,
        angleDeg: 35,
        penumbra: 0.3,
        visible: true,
      },
    ],
  },
  {
    id: 'daylight',
    label: 'Daylight',
    environment: {
      preset: 'daylight',
      ambientColor: '#c9e0ff',
      ambientIntensity: 1.05,
      backgroundColor: '#4a5b73',
    },
    lights: [
      {
        id: 'light_1',
        name: 'Sun',
        type: 'directional',
        color: '#fff4d6',
        intensity: 2.8,
        position: { x: 11, y: 15, z: 9 },
        rotation: { x: -48, y: 45, z: 0 },
        castShadow: true,
        distance: 0,
        angleDeg: 35,
        penumbra: 0.35,
        visible: true,
      },
      {
        id: 'light_2',
        name: 'Sky Bounce',
        type: 'directional',
        color: '#9ec4ff',
        intensity: 0.7,
        position: { x: -8, y: 6, z: -7 },
        rotation: { x: -30, y: -135, z: 0 },
        castShadow: false,
        distance: 0,
        angleDeg: 35,
        penumbra: 0.35,
        visible: true,
      },
    ],
  },
  {
    id: 'neon_night',
    label: 'Night',
    environment: {
      preset: 'neon_night',
      ambientColor: '#1e2738',
      ambientIntensity: 0.3,
      backgroundColor: '#0e1116',
    },
    lights: [
      {
        id: 'light_1',
        name: 'Amber Lamp',
        type: 'point',
        color: '#ff9642',
        intensity: 34,
        position: { x: 4.5, y: 3.5, z: 4 },
        rotation: { x: 0, y: 0, z: 0 },
        castShadow: true,
        distance: 22,
        angleDeg: 35,
        penumbra: 0.4,
        visible: true,
      },
      {
        id: 'light_2',
        name: 'Cyan Rim',
        type: 'point',
        color: '#3ec7e0',
        intensity: 36,
        position: { x: -4.5, y: 3.2, z: -4 },
        rotation: { x: 0, y: 0, z: 0 },
        castShadow: false,
        distance: 22,
        angleDeg: 35,
        penumbra: 0.4,
        visible: true,
      },
    ],
  },
  {
    id: 'flat_clay',
    label: 'Clay',
    environment: {
      preset: 'flat_clay',
      ambientColor: '#eef0f4',
      ambientIntensity: 1.55,
      backgroundColor: '#2a2c30',
    },
    lights: [
      {
        id: 'light_1',
        name: 'Soft Top',
        type: 'directional',
        color: '#ffffff',
        intensity: 0.9,
        position: { x: 4, y: 12, z: 5 },
        rotation: { x: -60, y: 30, z: 0 },
        castShadow: false,
        distance: 0,
        angleDeg: 35,
        penumbra: 0.35,
        visible: true,
      },
    ],
  },
];

function createLightHelper(type: LightType, colorHex: string): THREE.Object3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    wireframe: true,
  });

  if (type === 'point') {
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mat);
    group.add(bulb);
  } else if (type === 'spot') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 8, 1, true), mat);
    cone.rotation.x = Math.PI / 2;
    group.add(cone);
  } else {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.14), mat);
    const dirLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -0.9),
    ]);
    const dirLine = new THREE.Line(
      dirLineGeo,
      new THREE.LineBasicMaterial({ color: new THREE.Color(colorHex) })
    );
    group.add(frame);
    group.add(dirLine);
  }

  return group;
}

export class LightManager {
  private scene: THREE.Scene;
  private lightsGroup: THREE.Group;
  private ambientLight: THREE.AmbientLight;
  private lights = new Map<string, ManagedLight>();
  private environment: SceneEnvironmentData;
  private quality: GraphicsQuality = 'high';
  private helpersVisible = true;
  private counter = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.lightsGroup = new THREE.Group();
    this.lightsGroup.name = '__studio_lights__';
    this.scene.add(this.lightsGroup);

    this.ambientLight = new THREE.AmbientLight(0xdce2ec, 0.65);
    this.scene.add(this.ambientLight);

    const studio = LIGHTING_PRESETS[0];
    this.environment = { ...studio.environment };
    this.applyPreset('studio');
  }

  public getEnvironment(): SceneEnvironmentData {
    return { ...this.environment };
  }

  public setEnvironment(partial: Partial<SceneEnvironmentData>): SceneEnvironmentData {
    this.environment = { ...this.environment, ...partial };
    this.ambientLight.color.set(this.environment.ambientColor);
    this.ambientLight.intensity = Math.max(0, this.environment.ambientIntensity);
    const bg = new THREE.Color(this.environment.backgroundColor);
    this.scene.background = bg;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(bg);
    }
    return this.getEnvironment();
  }

  public applyPreset(presetId: LightingPresetId): void {
    const preset = LIGHTING_PRESETS.find((p) => p.id === presetId) ?? LIGHTING_PRESETS[0];
    this.setEnvironment({ ...preset.environment });
    this.loadLights(preset.lights);
  }

  public listLights(): SceneLightData[] {
    return Array.from(this.lights.values()).map((entry) => ({
      ...entry.data,
      position: { ...entry.data.position },
      rotation: { ...entry.data.rotation },
    }));
  }

  public addLight(type: LightType): SceneLightData {
    let id = `light_${this.counter}`;
    while (this.lights.has(id)) {
      this.counter += 1;
      id = `light_${this.counter}`;
    }
    this.counter += 1;

    const label =
      type === 'point' ? 'Point' : type === 'spot' ? 'Spot' : 'Sun';
    const data: SceneLightData = {
      id,
      name: `${label}.${String(this.counter - 1).padStart(3, '0')}`,
      type,
      color: '#fff6e8',
      intensity: type === 'directional' ? 1.8 : type === 'spot' ? 40 : 20,
      position: {
        x: Math.round(Math.cos(this.counter * 1.3) * 4 * 10) / 10,
        y: type === 'directional' ? 8 : 4.2,
        z: Math.round(Math.sin(this.counter * 1.3) * 4 * 10) / 10,
      },
      rotation: { x: -45, y: 35, z: 0 },
      castShadow: false,
      distance: type === 'directional' ? 0 : 28,
      angleDeg: 35,
      penumbra: 0.35,
      visible: true,
    };

    this.mountLight(data);
    return { ...data, position: { ...data.position }, rotation: { ...data.rotation } };
  }

  public updateLight(
    id: string,
    partial: Partial<Omit<SceneLightData, 'id' | 'type'>>
  ): SceneLightData | null {
    const entry = this.lights.get(id);
    if (!entry) return null;

    entry.data = {
      ...entry.data,
      ...partial,
      position: partial.position ? { ...partial.position } : { ...entry.data.position },
      rotation: partial.rotation ? { ...partial.rotation } : { ...entry.data.rotation },
      id: entry.data.id,
      type: entry.data.type,
    };

    this.syncManagedLight(entry);
    return {
      ...entry.data,
      position: { ...entry.data.position },
      rotation: { ...entry.data.rotation },
    };
  }

  public deleteLight(id: string): boolean {
    const entry = this.lights.get(id);
    if (!entry) return false;
    this.unmountLight(entry);
    this.lights.delete(id);
    return true;
  }

  public loadLights(items: SceneLightData[]): void {
    this.clearLights();
    let maxNum = 0;
    for (const item of items) {
      const m = /^light_(\d+)$/.exec(item.id);
      if (m) maxNum = Math.max(maxNum, Number.parseInt(m[1], 10));
      this.mountLight({
        ...item,
        position: { ...item.position },
        rotation: { ...item.rotation },
      });
    }
    this.counter = Math.max(this.counter, maxNum + 1);
  }

  public areHelpersVisible(): boolean {
    return this.helpersVisible;
  }

  public setHelpersVisible(visible: boolean): void {
    this.helpersVisible = visible;
    for (const entry of this.lights.values()) {
      entry.helper.visible = visible && entry.data.visible;
    }
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    for (const entry of this.lights.values()) {
      this.syncManagedLight(entry);
    }
  }

  private mountLight(data: SceneLightData): void {
    let light: THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight;
    let target: THREE.Object3D | undefined;

    if (data.type === 'directional') {
      const dir = new THREE.DirectionalLight(data.color, data.intensity);
      dir.shadow.mapSize.set(1024, 1024);
      dir.shadow.camera.near = 0.5;
      dir.shadow.camera.far = 42;
      dir.shadow.camera.left = -12;
      dir.shadow.camera.right = 12;
      dir.shadow.camera.top = 12;
      dir.shadow.camera.bottom = -12;
      dir.shadow.bias = -0.0004;
      dir.shadow.normalBias = 0.025;
      target = dir.target;
      this.lightsGroup.add(target);
      light = dir;
    } else if (data.type === 'spot') {
      const spot = new THREE.SpotLight(
        data.color,
        data.intensity,
        data.distance,
        THREE.MathUtils.degToRad(data.angleDeg),
        data.penumbra,
        1.6
      );
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.bias = -0.0004;
      target = spot.target;
      this.lightsGroup.add(target);
      light = spot;
    } else {
      const pt = new THREE.PointLight(data.color, data.intensity, data.distance, 1.6);
      pt.shadow.mapSize.set(512, 512);
      light = pt;
    }

    const helper = createLightHelper(data.type, data.color);
    this.lightsGroup.add(light);
    this.lightsGroup.add(helper);

    const entry: ManagedLight = { data, light, target, helper };
    this.lights.set(data.id, entry);
    this.syncManagedLight(entry);
  }

  private syncManagedLight(entry: ManagedLight): void {
    const { data, light, target, helper } = entry;
    light.name = data.name;
    light.color.set(data.color);
    light.intensity = Math.max(0, data.intensity);
    light.position.set(data.position.x, data.position.y, data.position.z);
    light.visible = data.visible;
    light.castShadow = data.castShadow && this.quality === 'high';

    helper.position.copy(light.position);
    helper.visible = this.helpersVisible && data.visible;
    helper.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line) {
        const mat = node.material as THREE.MeshBasicMaterial | THREE.LineBasicMaterial;
        mat.color.set(data.color);
      }
    });

    if (light instanceof THREE.DirectionalLight || light instanceof THREE.SpotLight) {
      const euler = new THREE.Euler(
        THREE.MathUtils.degToRad(data.rotation.x),
        THREE.MathUtils.degToRad(data.rotation.y),
        THREE.MathUtils.degToRad(data.rotation.z),
        'YXZ'
      );
      const forward = new THREE.Vector3(0, 0, -1).applyEuler(euler);
      if (target) {
        target.position.copy(light.position).addScaledVector(forward, 6);
        target.updateMatrixWorld(true);
      }
      helper.lookAt(light.position.clone().addScaledVector(forward, 2));
    }

    if (light instanceof THREE.SpotLight) {
      light.distance = Math.max(0, data.distance);
      light.angle = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(data.angleDeg, 5, 85));
      light.penumbra = THREE.MathUtils.clamp(data.penumbra, 0, 1);
    } else if (light instanceof THREE.PointLight) {
      light.distance = Math.max(0, data.distance);
    }
  }

  private unmountLight(entry: ManagedLight): void {
    this.lightsGroup.remove(entry.light);
    if (entry.target) this.lightsGroup.remove(entry.target);
    this.lightsGroup.remove(entry.helper);
    if (entry.light.shadow.map) {
      entry.light.shadow.map.dispose();
    }
    entry.helper.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line) {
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

  private clearLights(): void {
    for (const entry of this.lights.values()) {
      this.unmountLight(entry);
    }
    this.lights.clear();
  }

  public dispose(): void {
    this.clearLights();
    this.scene.remove(this.lightsGroup);
    this.scene.remove(this.ambientLight);
  }
}
