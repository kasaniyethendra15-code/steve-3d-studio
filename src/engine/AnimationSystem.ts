import type {
  AnimationData,
  InterpolationMode,
  Keyframe,
  ObjectAnimationTrack,
  Vec3,
} from '../types/studio';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

function applyInterpolation(rawT: number, mode: InterpolationMode): number {
  const clamped = Math.max(0, Math.min(1, rawT));
  if (mode === 'step') return clamped >= 1 ? 1 : 0;
  if (mode === 'ease_in_out') return easeInOut(clamped);
  return clamped;
}

export function createDefaultAnimationData(): AnimationData {
  return {
    fps: 24,
    startFrame: 0,
    endFrame: 120,
    currentFrame: 0,
    loop: true,
    tracks: [],
  };
}

export function cloneAnimationData(data: AnimationData): AnimationData {
  return {
    fps: data.fps,
    startFrame: data.startFrame,
    endFrame: data.endFrame,
    currentFrame: data.currentFrame,
    loop: data.loop,
    tracks: data.tracks.map((track) => ({
      objectId: track.objectId,
      keyframes: track.keyframes.map((kf) => ({
        frame: kf.frame,
        position: { ...kf.position },
        rotation: { ...kf.rotation },
        scale: { ...kf.scale },
        interpolation: kf.interpolation,
      })),
    })),
  };
}

export function evaluateTrackAtFrame(
  track: ObjectAnimationTrack,
  frame: number
): { position: Vec3; rotation: Vec3; scale: Vec3 } | null {
  const kfs = track.keyframes;
  if (kfs.length === 0) return null;

  if (frame <= kfs[0].frame) {
    return {
      position: { ...kfs[0].position },
      rotation: { ...kfs[0].rotation },
      scale: { ...kfs[0].scale },
    };
  }

  const last = kfs[kfs.length - 1];
  if (frame >= last.frame) {
    return {
      position: { ...last.position },
      rotation: { ...last.rotation },
      scale: { ...last.scale },
    };
  }

  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const span = b.frame - a.frame;
      if (span <= 0) {
        return {
          position: { ...b.position },
          rotation: { ...b.rotation },
          scale: { ...b.scale },
        };
      }
      const rawT = (frame - a.frame) / span;
      const t = applyInterpolation(rawT, a.interpolation);
      return {
        position: lerpVec3(a.position, b.position, t),
        rotation: lerpVec3(a.rotation, b.rotation, t),
        scale: lerpVec3(a.scale, b.scale, t),
      };
    }
  }

  return null;
}

export class AnimationSystem {
  private data: AnimationData;
  private playing = false;
  private fractionalFrame = 0;

  constructor() {
    this.data = createDefaultAnimationData();
  }

  public getData(): AnimationData {
    return cloneAnimationData(this.data);
  }

  public get isPlaying(): boolean {
    return this.playing;
  }

  public get currentFrame(): number {
    return Math.round(this.fractionalFrame);
  }

  public load(data: AnimationData): void {
    this.data = cloneAnimationData(data);
    this.data.fps = Math.max(1, Math.min(120, Math.round(this.data.fps || 24)));
    this.data.startFrame = Math.max(0, Math.round(this.data.startFrame || 0));
    this.data.endFrame = Math.max(this.data.startFrame + 1, Math.round(this.data.endFrame || 120));
    this.fractionalFrame = Math.max(
      this.data.startFrame,
      Math.min(this.data.endFrame, this.data.currentFrame || 0)
    );
    this.data.currentFrame = Math.round(this.fractionalFrame);
    for (const track of this.data.tracks) {
      track.keyframes.sort((a, b) => a.frame - b.frame);
    }
  }

  public reset(): void {
    this.playing = false;
    this.data = createDefaultAnimationData();
    this.fractionalFrame = 0;
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    if (playing && this.fractionalFrame >= this.data.endFrame && this.data.loop) {
      this.fractionalFrame = this.data.startFrame;
    }
  }

  public togglePlay(): boolean {
    this.setPlaying(!this.playing);
    return this.playing;
  }

  public setFrame(frame: number): number {
    const clamped = Math.max(this.data.startFrame, Math.min(this.data.endFrame, Math.round(frame)));
    this.fractionalFrame = clamped;
    this.data.currentFrame = clamped;
    return clamped;
  }

  public stepFrame(delta: number): number {
    return this.setFrame(this.currentFrame + delta);
  }

  public setFps(fps: number): void {
    this.data.fps = Math.max(1, Math.min(120, Math.round(fps)));
  }

  public setRange(startFrame: number, endFrame: number): void {
    const s = Math.max(0, Math.round(startFrame));
    const e = Math.max(s + 1, Math.round(endFrame));
    this.data.startFrame = s;
    this.data.endFrame = e;
    this.setFrame(this.currentFrame);
  }

  public setLoop(loop: boolean): void {
    this.data.loop = loop;
  }

  public setKeyframeInterpolationAtFrame(
    objectId: string,
    frame: number,
    interpolation: InterpolationMode
  ): boolean {
    const track = this.data.tracks.find((t) => t.objectId === objectId);
    if (!track) return false;
    const kf = track.keyframes.find((k) => k.frame === Math.round(frame));
    if (!kf) return false;
    kf.interpolation = interpolation;
    return true;
  }

  public hasKeyframeAt(objectId: string, frame: number): boolean {
    const track = this.data.tracks.find((t) => t.objectId === objectId);
    if (!track) return false;
    return track.keyframes.some((k) => k.frame === Math.round(frame));
  }

  public insertKeyframe(
    objectId: string,
    frame: number,
    transform: { position: Vec3; rotation: Vec3; scale: Vec3 },
    interpolation: InterpolationMode = 'ease_in_out'
  ): Keyframe {
    const f = Math.max(this.data.startFrame, Math.min(this.data.endFrame, Math.round(frame)));
    let track = this.data.tracks.find((t) => t.objectId === objectId);
    if (!track) {
      track = { objectId, keyframes: [] };
      this.data.tracks.push(track);
    }

    const kf: Keyframe = {
      frame: f,
      position: { ...transform.position },
      rotation: { ...transform.rotation },
      scale: { ...transform.scale },
      interpolation,
    };

    const existingIdx = track.keyframes.findIndex((k) => k.frame === f);
    if (existingIdx !== -1) {
      track.keyframes[existingIdx] = kf;
    } else {
      track.keyframes.push(kf);
      track.keyframes.sort((a, b) => a.frame - b.frame);
    }

    return kf;
  }

  public deleteKeyframe(objectId: string, frame: number): boolean {
    const trackIdx = this.data.tracks.findIndex((t) => t.objectId === objectId);
    if (trackIdx === -1) return false;

    const track = this.data.tracks[trackIdx];
    const targetFrame = Math.round(frame);
    const nextKfs = track.keyframes.filter((k) => k.frame !== targetFrame);
    if (nextKfs.length === track.keyframes.length) return false;

    if (nextKfs.length === 0) {
      this.data.tracks.splice(trackIdx, 1);
    } else {
      track.keyframes = nextKfs;
    }
    return true;
  }

  public removeObjectTrack(objectId: string): void {
    this.data.tracks = this.data.tracks.filter((t) => t.objectId !== objectId);
  }

  public duplicateTrack(sourceObjectId: string, targetObjectId: string): void {
    const src = this.data.tracks.find((t) => t.objectId === sourceObjectId);
    if (!src) return;
    this.data.tracks.push({
      objectId: targetObjectId,
      keyframes: src.keyframes.map((k) => ({
        frame: k.frame,
        position: { ...k.position },
        rotation: { ...k.rotation },
        scale: { ...k.scale },
        interpolation: k.interpolation,
      })),
    });
  }

  /**
   * Advances playback by `dtSeconds`. Returns true when the scene should be evaluated.
   */
  public advance(dtSeconds: number): { frameChanged: boolean; stoppedAtEnd: boolean } {
    if (!this.playing) return { frameChanged: false, stoppedAtEnd: false };

    const safeDt = Math.min(Math.max(dtSeconds, 0), 0.1);
    const prevRounded = Math.round(this.fractionalFrame);
    this.fractionalFrame += safeDt * this.data.fps;

    let stoppedAtEnd = false;
    if (this.fractionalFrame > this.data.endFrame) {
      if (this.data.loop) {
        const span = this.data.endFrame - this.data.startFrame;
        this.fractionalFrame =
          this.data.startFrame + ((this.fractionalFrame - this.data.startFrame) % span);
      } else {
        this.fractionalFrame = this.data.endFrame;
        this.playing = false;
        stoppedAtEnd = true;
      }
    }

    const nextRounded = Math.round(this.fractionalFrame);
    this.data.currentFrame = nextRounded;
    return {
      frameChanged: nextRounded !== prevRounded || this.playing || stoppedAtEnd,
      stoppedAtEnd,
    };
  }

  /** Evaluates every animated track at the current (fractional or rounded) frame. */
  public evaluateAll(useFractional = true): Array<{
    objectId: string;
    position: Vec3;
    rotation: Vec3;
    scale: Vec3;
  }> {
    const sampleFrame = useFractional ? this.fractionalFrame : this.data.currentFrame;
    const results: Array<{
      objectId: string;
      position: Vec3;
      rotation: Vec3;
      scale: Vec3;
    }> = [];

    for (const track of this.data.tracks) {
      const evaluated = evaluateTrackAtFrame(track, sampleFrame);
      if (evaluated) {
        results.push({
          objectId: track.objectId,
          ...evaluated,
        });
      }
    }

    return results;
  }
}
