import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Video } from '../types/video';
import {
  computeClusteredTopViewLayout,
  type ThumbRect,
} from '../utils/clusteredTopViewLayout';
import type { ClusterViewportBounds } from '../utils/clusterViewportBounds';
import styles from './ClusteredTopViewOverlay.module.css';

export type { ClusterViewportBounds } from '../utils/clusterViewportBounds';

const V_TRACK = 10;
const H_TRACK = 10;
const CORNER = 8;
const SCROLLBAR_HIDE_MS = 2000;
const ENTER_DURATION_MS = 700;
const EXIT_DURATION_MS = 780;

function easeOutCubic(t: number): number {
  const p = 1 - t;
  return 1 - p * p * p;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function lerpRect(a: ThumbRect, b: ThumbRect, t: number): ThumbRect {
  return {
    left: a.left + (b.left - a.left) * t,
    top: a.top + (b.top - a.top) * t,
    width: a.width + (b.width - a.width) * t,
    height: a.height + (b.height - a.height) * t,
  };
}

function lerpRectExit(a: ThumbRect, b: ThumbRect, t: number): ThumbRect {
  const tp = easeInOutCubic(t);
  const ts = easeOutQuart(t);
  return {
    left: a.left + (b.left - a.left) * tp,
    top: a.top + (b.top - a.top) * tp,
    width: a.width + (b.width - a.width) * ts,
    height: a.height + (b.height - a.height) * ts,
  };
}

type Phase = 'idle' | 'enter' | 'hold' | 'exit';

function toScreenRect(
  r: ThumbRect,
  bounds: ClusterViewportBounds,
  scrollX: number,
  scrollY: number
): ThumbRect {
  return {
    left: bounds.left + V_TRACK + r.left - scrollX,
    top: bounds.top + r.top - scrollY,
    width: r.width,
    height: r.height,
  };
}

interface ClusteredTopViewOverlayProps {
  active: boolean;
  videos: Video[];
  enterGlobeRects: Record<string, ThumbRect> | null;
  exitGlobeRects: Record<string, ThumbRect> | null;
  onExitComplete: () => void;
  selectedId: string | null;
  onVideoClick: (video: Video) => void;
  onGlobeInteract?: () => void;
  viewportBounds: ClusterViewportBounds | null;
}

export function ClusteredTopViewOverlay({
  active,
  videos,
  enterGlobeRects,
  exitGlobeRects,
  onExitComplete,
  selectedId,
  onVideoClick,
  onGlobeInteract,
  viewportBounds,
}: ClusteredTopViewOverlayProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [displayRects, setDisplayRects] = useState<Record<string, ThumbRect>>({});
  const [displayOpacity, setDisplayOpacity] = useState<Record<string, number>>({});
  const [scrollX, setScrollX] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  const [scrollbarsVisible, setScrollbarsVisible] = useState(false);

  const layout = useMemo(() => computeClusteredTopViewLayout(videos), [videos]);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const displayRectsRef = useRef(displayRects);
  displayRectsRef.current = displayRects;

  const scrollRef = useRef({ x: 0, y: 0 });
  scrollRef.current = { x: scrollX, y: scrollY };

  const rafRef = useRef<number | null>(null);
  const enterRunIdRef = useRef(0);
  const exitRunIdRef = useRef(0);
  const scrollHideTimerRef = useRef<number | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);

  const orderedIds = useMemo(() => videos.map((v) => v.id), [videos]);

  const viewW = viewportBounds ? Math.max(0, viewportBounds.width - V_TRACK) : 0;
  const viewH = viewportBounds ? Math.max(0, viewportBounds.height - H_TRACK) : 0;

  const maxScrollX = Math.max(0, layout.contentWidth - viewW);
  const maxScrollY = Math.max(0, layout.contentHeight - viewH);

  const showScrollbars = useCallback(() => {
    setScrollbarsVisible(true);
    if (scrollHideTimerRef.current != null) window.clearTimeout(scrollHideTimerRef.current);
    scrollHideTimerRef.current = window.setTimeout(() => {
      setScrollbarsVisible(false);
      scrollHideTimerRef.current = null;
    }, SCROLLBAR_HIDE_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollHideTimerRef.current != null) window.clearTimeout(scrollHideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setScrollX((sx) => Math.min(sx, maxScrollX));
    setScrollY((sy) => Math.min(sy, maxScrollY));
  }, [maxScrollX, maxScrollY]);

  useEffect(() => {
    const el = dockRef.current;
    if (!el || !active) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      showScrollbars();
      setScrollX((sx) => {
        const nx = sx + e.deltaX;
        return Math.max(0, Math.min(maxScrollX, nx));
      });
      setScrollY((sy) => {
        const ny = sy + e.deltaY;
        return Math.max(0, Math.min(maxScrollY, ny));
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [active, maxScrollX, maxScrollY, showScrollbars]);

  const stopRaf = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!active || !enterGlobeRects || !viewportBounds) {
      if (!active) {
        stopRaf();
        setPhase('idle');
        setDisplayRects({});
        setDisplayOpacity({});
        setScrollX(0);
        setScrollY(0);
      }
      return;
    }

    const from = enterGlobeRects;
    const b = viewportBounds;
    const to: Record<string, ThumbRect> = {};
    for (const id of orderedIds) {
      const r = layoutRef.current.thumbs[id];
      if (r) to[id] = toScreenRect(r, b, 0, 0);
    }

    const runId = ++enterRunIdRef.current;
    const start = performance.now();
    const MAX_STAGGER = 220;
    const staggerFor = (index: number) => Math.min((index % 18) * 14, MAX_STAGGER);

    setPhase('enter');
    setScrollX(0);
    setScrollY(0);
    setDisplayRects(from);
    setDisplayOpacity({});

    const tick = (now: number) => {
      if (runId !== enterRunIdRef.current) return;
      const elapsed = now - start;
      let allDone = true;
      const next: Record<string, ThumbRect> = {};
      const nextOpacity: Record<string, number> = {};

      for (let i = 0; i < orderedIds.length; i += 1) {
        const id = orderedIds[i];
        const a = from[id];
        const tRect = to[id];
        if (!a || !tRect) continue;
        const raw = (elapsed - staggerFor(i)) / ENTER_DURATION_MS;
        const t = Math.min(1, Math.max(0, raw));
        if (t < 1) allDone = false;
        next[id] = lerpRect(a, tRect, easeOutCubic(t));
        nextOpacity[id] = 1;
      }

      setDisplayRects(next);
      setDisplayOpacity(nextOpacity);

      if (allDone) {
        setDisplayRects(to);
        setPhase('hold');
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      enterRunIdRef.current += 1;
      stopRaf();
    };
  }, [active, enterGlobeRects, orderedIds, stopRaf, viewportBounds]);

  useEffect(() => {
    if (!exitGlobeRects || !active || !viewportBounds) return;

    enterRunIdRef.current += 1;
    stopRaf();

    const b = viewportBounds;
    const { x: sx, y: sy } = scrollRef.current;
    const from: Record<string, ThumbRect> = {};
    for (const id of orderedIds) {
      const r = layoutRef.current.thumbs[id];
      if (r) {
        from[id] = toScreenRect(r, b, sx, sy);
      }
    }

    const to = exitGlobeRects;
    const runId = ++exitRunIdRef.current;
    const start = performance.now();
    const MAX_STAGGER = 160;
    const staggerFor = (index: number) => Math.min((index % 18) * 10, MAX_STAGGER);

    setPhase('exit');

    const tick = (now: number) => {
      if (runId !== exitRunIdRef.current) return;
      const elapsed = now - start;
      let allDone = true;
      const next: Record<string, ThumbRect> = {};
      const nextOpacity: Record<string, number> = {};

      for (let i = 0; i < orderedIds.length; i += 1) {
        const id = orderedIds[i];
        const startRect = from[id];
        const bRect = to[id];
        if (!startRect || !bRect) continue;
        const raw = (elapsed - staggerFor(i)) / EXIT_DURATION_MS;
        const t = Math.min(1, Math.max(0, raw));
        if (t < 1) allDone = false;
        next[id] = lerpRectExit(startRect, bRect, t);
        // Keep stills fully readable for most of the travel, then fade near destination.
        const fadeStart = 0.72;
        const fadeRaw = (t - fadeStart) / (1 - fadeStart);
        const fadeT = Math.min(1, Math.max(0, fadeRaw));
        nextOpacity[id] = 1 - 0.8 * easeInOutCubic(fadeT);
      }

      setDisplayRects(next);
      setDisplayOpacity(nextOpacity);

      if (allDone) {
        rafRef.current = null;
        onExitComplete();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      exitRunIdRef.current += 1;
      stopRaf();
    };
  }, [active, exitGlobeRects, onExitComplete, orderedIds, stopRaf, viewportBounds]);

  if (!active || !enterGlobeRects || !viewportBounds) return null;

  const vTrackH = Math.max(0, viewportBounds.height - H_TRACK);
  const hTrackW = Math.max(0, viewportBounds.width - V_TRACK - CORNER);
  const vThumbRatio = layout.contentHeight > 0 ? Math.min(1, viewH / layout.contentHeight) : 1;
  const hThumbRatio = layout.contentWidth > 0 ? Math.min(1, viewW / layout.contentWidth) : 1;
  const vThumbH = Math.max(24, vTrackH * vThumbRatio);
  const hThumbW = Math.max(24, hTrackW * hThumbRatio);
  const vThumbTop =
    maxScrollY <= 0 ? 0 : (scrollY / maxScrollY) * Math.max(0, vTrackH - vThumbH);
  const hThumbLeft =
    maxScrollX <= 0 ? 0 : (scrollX / maxScrollX) * Math.max(0, hTrackW - hThumbW);

  const showFixedThumbs = phase === 'enter' || phase === 'exit';
  const showScrollLayer = phase === 'hold';

  const showLabels = phase === 'hold' && layout.countryBlocks.length <= 14;

  return createPortal(
    <div className={styles.root} aria-hidden={phase === 'exit'}>
      <div className={styles.backdrop} />
      <div
        ref={dockRef}
        className={styles.clusterDock}
        style={{
          left: viewportBounds.left,
          top: viewportBounds.top,
          width: viewportBounds.width,
          height: viewportBounds.height,
        }}
        onPointerMove={showScrollbars}
      >
        <div className={styles.clusterRowMain}>
          <div
            className={`${styles.vTrack} ${scrollbarsVisible ? styles.trackVisible : ''}`}
            style={{ height: vTrackH }}
          >
            {maxScrollY > 0 && (
              <div
                className={styles.vThumb}
                style={{
                  height: vThumbH,
                  top: vThumbTop,
                }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  showScrollbars();
                  const startY = e.clientY;
                  const startScroll = scrollY;
                  const onMove = (ev: PointerEvent) => {
                    const dy = ev.clientY - startY;
                    const trackRange = Math.max(1, vTrackH - vThumbH);
                    const deltaScroll = (dy / trackRange) * maxScrollY;
                    setScrollY(Math.max(0, Math.min(maxScrollY, startScroll + deltaScroll)));
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
              />
            )}
          </div>
          <div className={styles.clip} style={{ width: viewW, height: viewH }}>
            {showScrollLayer && (
              <div
                className={styles.scrollContent}
                style={{
                  width: layout.contentWidth,
                  height: layout.contentHeight,
                  transform: `translate(${-scrollX}px, ${-scrollY}px)`,
                }}
              >
                {showLabels &&
                  layout.countryBlocks.map((b) => (
                    <span
                      key={`lbl-${b.country}-${b.labelTop}`}
                      className={styles.countryLabelInner}
                      style={{ left: b.labelLeft, top: b.labelTop - 2 }}
                    >
                      {b.country}
                    </span>
                  ))}
                {videos.map((video, index) => {
                  const r = layout.thumbs[video.id];
                  if (!r) return null;
                  return (
                    <button
                      key={video.id}
                      type="button"
                      className={`${styles.thumbInner} ${selectedId === video.id ? styles.thumbSelected : ''}`}
                      style={{
                        left: r.left,
                        top: r.top,
                        width: r.width,
                        height: r.height,
                        zIndex: 20 + (index % 5),
                      }}
                      onPointerDown={() => onGlobeInteract?.()}
                      onClick={() => onVideoClick(video)}
                    >
                      <img src={video.thumbnailPath} alt="" draggable={false} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className={styles.clusterRowBottom}>
          <div className={styles.cornerSpacer} style={{ width: V_TRACK + CORNER }} />
          <div
            className={`${styles.hTrack} ${scrollbarsVisible ? styles.trackVisible : ''}`}
            style={{ width: hTrackW }}
          >
            {maxScrollX > 0 && (
              <div
                className={styles.hThumb}
                style={{
                  width: hThumbW,
                  left: hThumbLeft,
                }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  showScrollbars();
                  const startX = e.clientX;
                  const startScroll = scrollX;
                  const onMove = (ev: PointerEvent) => {
                    const dx = ev.clientX - startX;
                    const trackRange = Math.max(1, hTrackW - hThumbW);
                    const deltaScroll = (dx / trackRange) * maxScrollX;
                    setScrollX(Math.max(0, Math.min(maxScrollX, startScroll + deltaScroll)));
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
              />
            )}
          </div>
        </div>
      </div>
      {showFixedThumbs &&
        videos.map((video, index) => {
          const r = displayRects[video.id];
          if (!r) return null;
          return (
            <button
              key={`fixed-${video.id}`}
              type="button"
              className={`${styles.thumb} ${selectedId === video.id ? styles.thumbSelected : ''}`}
              style={{
                left: r.left,
                top: r.top,
                width: r.width,
                height: r.height,
                opacity: displayOpacity[video.id] ?? 1,
                zIndex: 40 + (index % 5),
                border: 'none',
                padding: 0,
                background: 'transparent',
              }}
              onPointerDown={() => onGlobeInteract?.()}
              onClick={() => onVideoClick(video)}
            >
              <img src={video.thumbnailPath} alt="" draggable={false} />
            </button>
          );
        })}
    </div>,
    document.body
  );
}
