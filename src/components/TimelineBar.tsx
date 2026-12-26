import { useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Repeat,
  Diamond,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { InterpolationMode } from '../types/studio';

interface TimelineBarProps {
  onTogglePlay: () => void;
  onSetFrame: (frame: number) => void;
  onStepFrame: (delta: number) => void;
  onSetFps: (fps: number) => void;
  onSetEndFrame: (endFrame: number) => void;
  onToggleLoop: () => void;
  onInsertKeyframe: (interpolation: InterpolationMode) => void;
  onDeleteKeyframe: () => void;
  onSetInterpolation: (mode: InterpolationMode) => void;
}

export function TimelineBar({
  onTogglePlay,
  onSetFrame,
  onStepFrame,
  onSetFps,
  onSetEndFrame,
  onToggleLoop,
  onInsertKeyframe,
  onDeleteKeyframe,
  onSetInterpolation,
}: TimelineBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);

  const animation = useStudioStore((s) => s.animation);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const open = useStudioStore((s) => s.timelineOpen);
  const setOpen = useStudioStore((s) => s.setTimelineOpen);
  const selectedId = useStudioStore((s) => s.selectedId);
  const preferredInterpolation = useStudioStore((s) => s.preferredInterpolation);
  const setPreferredInterpolation = useStudioStore((s) => s.setPreferredInterpolation);

  const span = Math.max(1, animation.endFrame - animation.startFrame);
  const pct = (frame: number) =>
    `${Math.max(0, Math.min(100, ((frame - animation.startFrame) / span) * 100))}%`;

  const selectedTrack = selectedId
    ? animation.tracks.find((t) => t.objectId === selectedId) ?? null
    : null;
  const activeKeyframe = selectedTrack
    ? selectedTrack.keyframes.find((k) => k.frame === animation.currentFrame) ?? null
    : null;

  const otherKeyframeFrames = new Set<number>();
  for (const track of animation.tracks) {
    if (track.objectId === selectedId) continue;
    for (const kf of track.keyframes) {
      otherKeyframeFrames.add(kf.frame);
    }
  }

  const scrubFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSetFrame(Math.round(animation.startFrame + ratio * span));
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubbingRef.current = true;
    scrubFromClientX(e.clientX);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    scrubFromClientX(e.clientX);
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrubbingRef.current) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      scrubbingRef.current = false;
    }
  };

  const activeInterp: InterpolationMode = activeKeyframe
    ? activeKeyframe.interpolation
    : preferredInterpolation;

  // Build evenly spaced ruler ticks
  const tickCount = 6;
  const ticks: number[] = [];
  for (let i = 0; i <= tickCount; i++) {
    ticks.push(Math.round(animation.startFrame + (span * i) / tickCount));
  }

  return (
    <section
      className={`timeline-bar ${open ? 'expanded' : 'collapsed'}`}
      aria-label="Animation timeline"
    >
      <div className="tl-controls-row">
        <div className="tl-transport">
          <button
            type="button"
            className="tl-btn"
            title="Jump to start"
            aria-label="Jump to start frame"
            onClick={() => onSetFrame(animation.startFrame)}
          >
            <SkipBack size={13} />
          </button>
          <button
            type="button"
            className="tl-btn"
            title="Previous frame (Left)"
            aria-label="Previous frame"
            onClick={() => onStepFrame(-1)}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            id="btn-timeline-play"
            className={`tl-btn play ${isPlaying ? 'playing' : ''}`}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            onClick={onTogglePlay}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            className="tl-btn"
            title="Next frame (Right)"
            aria-label="Next frame"
            onClick={() => onStepFrame(1)}
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            className="tl-btn"
            title="Jump to end"
            aria-label="Jump to end frame"
            onClick={() => onSetFrame(animation.endFrame)}
          >
            <SkipForward size={13} />
          </button>
        </div>

        <div className="tl-frame-readout">
          <span className="tl-badge">F {animation.currentFrame}</span>
          <span className="tl-slash">/</span>
          <input
            type="number"
            className="tl-mini-input"
            aria-label="End frame"
            min={animation.startFrame + 1}
            max={1000}
            value={animation.endFrame}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(v) && v > animation.startFrame) {
                onSetEndFrame(v);
              }
            }}
          />
          <select
            className="tl-select"
            aria-label="Frames per second"
            value={animation.fps}
            onChange={(e) => onSetFps(Number.parseInt(e.target.value, 10))}
          >
            <option value={12}>12 fps</option>
            <option value={24}>24 fps</option>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>
        </div>

        <div className="tl-key-actions">
          <button
            type="button"
            className={`tl-btn ${animation.loop ? 'active' : ''}`}
            title="Toggle loop playback"
            aria-pressed={animation.loop}
            aria-label="Loop playback"
            onClick={onToggleLoop}
          >
            <Repeat size={13} />
          </button>

          <select
            className="tl-select hide-narrow"
            aria-label="Keyframe interpolation"
            value={activeInterp}
            onChange={(e) => {
              const mode = e.target.value as InterpolationMode;
              setPreferredInterpolation(mode);
              onSetInterpolation(mode);
            }}
          >
            <option value="ease_in_out">Ease</option>
            <option value="linear">Linear</option>
            <option value="step">Step</option>
          </select>

          <button
            type="button"
            id="btn-insert-keyframe"
            className={`tl-btn key ${activeKeyframe ? 'has-key' : ''}`}
            title="Insert/Update keyframe for selected object (K)"
            disabled={!selectedId}
            onClick={() => onInsertKeyframe(preferredInterpolation)}
          >
            <Diamond size={12} fill={activeKeyframe ? 'currentColor' : 'none'} />
            <span className="tl-btn-label">Key</span>
          </button>

          <button
            type="button"
            id="btn-delete-keyframe"
            className="tl-btn danger"
            title="Delete keyframe at current frame"
            disabled={!activeKeyframe}
            onClick={onDeleteKeyframe}
          >
            <Trash2 size={13} />
          </button>

          <button
            type="button"
            id="btn-toggle-timeline"
            className="tl-btn"
            title={open ? 'Collapse timeline' : 'Expand timeline'}
            aria-expanded={open}
            aria-label={open ? 'Collapse timeline' : 'Expand timeline'}
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
      </div>

      {open && (
        <div
          ref={trackRef}
          className="tl-scrubber"
          role="slider"
          tabIndex={0}
          aria-label="Timeline frame scrubber"
          aria-valuemin={animation.startFrame}
          aria-valuemax={animation.endFrame}
          aria-valuenow={animation.currentFrame}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerUp}
        >
          <div className="tl-ruler">
            {ticks.map((f) => (
              <span
                key={f}
                className="tl-tick"
                style={{ left: pct(f) }}
              >
                {f}
              </span>
            ))}
          </div>

          <div className="tl-track-lane">
            {Array.from(otherKeyframeFrames).map((f) => (
              <span
                key={`other_${f}`}
                className="tl-key-dot other"
                style={{ left: pct(f) }}
                aria-hidden="true"
              />
            ))}

            {selectedTrack?.keyframes.map((kf) => (
              <span
                key={`sel_${kf.frame}`}
                className={`tl-key-dot selected ${kf.frame === animation.currentFrame ? 'current' : ''}`}
                style={{ left: pct(kf.frame) }}
                title={`Frame ${kf.frame} (${kf.interpolation})`}
              />
            ))}

            <div
              className="tl-playhead"
              style={{ left: pct(animation.currentFrame) }}
              aria-hidden="true"
            />
          </div>
        </div>
      )}
    </section>
  );
}
