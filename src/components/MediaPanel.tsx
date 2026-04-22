import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AddVideoPanel } from './AddVideoPanel';
import type { Video } from '../types/video';
import type { CreateOwnerMovieInput } from '../services/ownerApi';
import styles from './MediaPanel.module.css';

interface MediaPanelProps {
  videos: Video[];
  activeVideoId: string | null;
  onVideoClick: (video: Video) => void;
  onDeleteVideo: (video: Video) => Promise<void> | void;
  onUpdateVideo: (video: Video) => Promise<void> | void;
  onAddVideos: (entries: Array<{ video: Video; handle: FileSystemFileHandle }>) => Promise<void>;
  ownerMode?: boolean;
  onPromoteToPortfolio?: (items: Array<{ video: Video; localFilePath: string }>) => Promise<void>;
  onAddOwnerVideos?: (payloads: CreateOwnerMovieInput[]) => Promise<void>;
  expanded: boolean;
  onExpandChange: (expanded: boolean) => void;
}

export function MediaPanel({
  videos,
  activeVideoId,
  onVideoClick,
  onDeleteVideo,
  onUpdateVideo,
  onAddVideos,
  ownerMode = false,
  onPromoteToPortfolio,
  onAddOwnerVideos,
  expanded,
  onExpandChange,
}: MediaPanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startX: number; startY: number; originLeft: number; originTop: number } | null>(null);
  const resizeStateRef = useRef<{ startX: number; startY: number; originWidth: number; originHeight: number } | null>(
    null
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [portfolioMode, setPortfolioMode] = useState(false);
  const [selectedForPortfolio, setSelectedForPortfolio] = useState<Set<string>>(new Set());
  const [savingPortfolio, setSavingPortfolio] = useState(false);
  const [pathModalOpen, setPathModalOpen] = useState(false);
  const [pathById, setPathById] = useState<Record<string, string>>({});
  const [draftTitleById, setDraftTitleById] = useState<Record<string, string>>({});
  const [draftNotesById, setDraftNotesById] = useState<Record<string, string>>({});
  const [draftPathById, setDraftPathById] = useState<Record<string, string>>({});
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1400,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [panelLayout, setPanelLayout] = useState(() => ({
    left: 24,
    top: 220,
    width: 360,
    height: 560,
    initialized: false,
  }));

  useEffect(() => {
    const onResize = () => setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const panelMetrics = useMemo(() => {
    const LEFT_MIDDLE_ANCHOR_RATIO = 0.46;
    const MIN_TOP = 88;
    const top = Math.max(MIN_TOP, Math.round(viewportSize.height * LEFT_MIDDLE_ANCHOR_RATIO));
    const height = Math.min(560, Math.max(320, viewportSize.height - 140));
    return { top, width: 360, height };
  }, [viewportSize.height]);

  useEffect(() => {
    if (!expanded) return;
    setPanelLayout((prev) => {
      if (prev.initialized) return prev;
      return {
        left: 24,
        top: panelMetrics.top,
        width: panelMetrics.width,
        height: panelMetrics.height,
        initialized: true,
      };
    });
  }, [expanded, panelMetrics.height, panelMetrics.top, panelMetrics.width]);

  const clampLayout = (left: number, top: number, width: number, height: number) => {
    const minWidth = 320;
    const minHeight = 320;
    const maxWidth = Math.max(minWidth, viewportSize.width - 24);
    const maxHeight = Math.max(minHeight, viewportSize.height - 24);
    const clampedWidth = Math.min(Math.max(width, minWidth), maxWidth);
    const clampedHeight = Math.min(Math.max(height, minHeight), maxHeight);
    const maxLeft = Math.max(8, viewportSize.width - clampedWidth - 8);
    const maxTop = Math.max(8, viewportSize.height - clampedHeight - 8);
    const clampedLeft = Math.min(Math.max(left, 8), maxLeft);
    const clampedTop = Math.min(Math.max(top, 8), maxTop);
    return { left: clampedLeft, top: clampedTop, width: clampedWidth, height: clampedHeight };
  };

  const onPointerMove = useCallback(
    (event: PointerEvent) => {
    if (dragStateRef.current) {
      const state = dragStateRef.current;
      const nextLeft = state.originLeft + (event.clientX - state.startX);
      const nextTop = state.originTop + (event.clientY - state.startY);
      setPanelLayout((prev) => ({ ...prev, ...clampLayout(nextLeft, nextTop, prev.width, prev.height) }));
      return;
    }
    if (resizeStateRef.current) {
      const state = resizeStateRef.current;
      const nextWidth = state.originWidth + (event.clientX - state.startX);
      const nextHeight = state.originHeight + (event.clientY - state.startY);
      setPanelLayout((prev) => ({ ...prev, ...clampLayout(prev.left, prev.top, nextWidth, nextHeight) }));
    }
    },
    [viewportSize.height, viewportSize.width]
  );

  const stopPointerTracking = useCallback(() => {
    dragStateRef.current = null;
    resizeStateRef.current = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', stopPointerTracking);
  }, [onPointerMove]);

  useEffect(() => {
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopPointerTracking);
    };
  }, [onPointerMove, stopPointerTracking]);

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, input, textarea, select, a, label')) return;
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originLeft: panelLayout.left,
      originTop: panelLayout.top,
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopPointerTracking);
  };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    resizeStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originWidth: panelLayout.width,
      originHeight: panelLayout.height,
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopPointerTracking);
  };

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!panelRef.current) return;
      if (panelRef.current.contains(event.target as Node)) return;
      if (pickerOpen) return;
      if (pathModalOpen) return;
      const active = document.activeElement as HTMLElement | null;
      if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
      onExpandChange(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [expanded, onExpandChange, pickerOpen, pathModalOpen]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (pathModalOpen) {
        event.preventDefault();
        setPathModalOpen(false);
        return;
      }
      if (!pickerOpen) {
        event.preventDefault();
        onExpandChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, onExpandChange, pathModalOpen, pickerOpen]);

  useEffect(() => {
    setSelectedForPortfolio((prev) => {
      const next = new Set<string>();
      videos.forEach((video) => {
        if (prev.has(video.id)) next.add(video.id);
      });
      return next;
    });
  }, [videos]);

  useEffect(() => {
    setDraftTitleById((prev) => {
      const next: Record<string, string> = {};
      videos.forEach((video) => {
        next[video.id] = prev[video.id] ?? video.title;
      });
      return next;
    });
    setDraftNotesById((prev) => {
      const next: Record<string, string> = {};
      videos.forEach((video) => {
        next[video.id] = prev[video.id] ?? (video.notes ?? '');
      });
      return next;
    });
    setDraftPathById((prev) => {
      const next: Record<string, string> = {};
      videos.forEach((video) => {
        next[video.id] = prev[video.id] ?? (video.ownerLocalPath ?? '');
      });
      return next;
    });
  }, [videos]);

  const openPathModal = () => {
    const next: Record<string, string> = {};
    videos.forEach((v) => {
      if (selectedForPortfolio.has(v.id)) {
        next[v.id] = pathById[v.id] ?? (v.ownerLocalPath ?? '');
      }
    });
    setPathById(next);
    setPathModalOpen(true);
  };

  const commitPortfolioPaths = async () => {
    if (!onPromoteToPortfolio || savingPortfolio) return;
    const items: Array<{ video: Video; localFilePath: string }> = [];
    for (const id of selectedForPortfolio) {
      const path = (pathById[id] ?? '').trim();
      const video = videos.find((v) => v.id === id);
      if (!video) continue;
      if (!path) {
        window.alert('Each selected video needs a non-empty server file path.');
        return;
      }
      items.push({ video, localFilePath: path });
    }
    if (items.length !== selectedForPortfolio.size) {
      window.alert('Could not match selected videos.');
      return;
    }
    setSavingPortfolio(true);
    try {
      await onPromoteToPortfolio(items);
      setSelectedForPortfolio(new Set());
      setPortfolioMode(false);
      setPathModalOpen(false);
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handlePortfolioAction = () => {
    if (savingPortfolio) return;
    if (!portfolioMode) {
      setPortfolioMode(true);
      return;
    }
    if (selectedForPortfolio.size > 0) {
      openPathModal();
      return;
    }
    setPortfolioMode(false);
  };

  const pathModal =
    pathModalOpen && ownerMode && typeof document !== 'undefined'
      ? createPortal(
          <div className={styles.pathModalOverlay}>
            <div className={styles.pathModalCard}>
              <h3 className={styles.pathModalTitle}>Server file paths</h3>
              <p className={styles.pathModalHint}>
                Enter the absolute path on the machine where the API runs (same path the Node server can read).
              </p>
              <div className={styles.pathModalList}>
                {videos
                  .filter((v) => selectedForPortfolio.has(v.id))
                  .map((video) => (
                    <div key={video.id} className={styles.pathModalRow}>
                      <span className={styles.pathModalLabel}>{video.title}</span>
                      <input
                        className={styles.pathModalInput}
                        value={pathById[video.id] ?? ''}
                        onChange={(e) => setPathById((prev) => ({ ...prev, [video.id]: e.target.value }))}
                        placeholder="/absolute/path/to/video.mp4"
                      />
                    </div>
                  ))}
              </div>
              <div className={styles.pathModalActions}>
                <button type="button" className={styles.pathModalCancel} onClick={() => setPathModalOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.pathModalSave}
                  onClick={() => void commitPortfolioPaths()}
                  disabled={savingPortfolio}
                >
                  {savingPortfolio ? 'Saving…' : 'Save to portfolio'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  const commitTitle = (video: Video) => {
    const draft = draftTitleById[video.id];
    if (draft == null) return;
    if (draft === video.title) return;
    void onUpdateVideo({ ...video, title: draft });
  };

  const commitNotes = (video: Video) => {
    const draft = draftNotesById[video.id];
    if (draft == null) return;
    const current = video.notes ?? '';
    if (draft === current) return;
    void onUpdateVideo({ ...video, notes: draft.length > 0 ? draft : undefined });
  };

  const commitOwnerPath = (video: Video) => {
    const draft = draftPathById[video.id];
    if (draft == null) return;
    const current = video.ownerLocalPath ?? '';
    if (draft === current) return;
    void onUpdateVideo({ ...video, ownerLocalPath: draft });
  };

  return (
    <aside
      ref={panelRef}
      className={`${styles.panel} ${expanded ? styles.expanded : styles.collapsed}`}
      style={
        expanded
          ? {
              left: `${panelLayout.left}px`,
              top: `${panelLayout.top}px`,
              width: `${panelLayout.width}px`,
              height: `${panelLayout.height}px`,
            }
          : undefined
      }
    >
      {!expanded ? (
        <button
          type="button"
          className={styles.collapsedCard}
          onClick={() => onExpandChange(true)}
          aria-label="Expand media panel"
        >
          <div className={styles.stackIcon} aria-hidden />
          <div>
            <p className={styles.collapsedTitle}>Media</p>
            <p className={styles.collapsedSubtitle}>Add videos</p>
          </div>
        </button>
      ) : (
        <div className={styles.expandedBody}>
          <div className={styles.header} onPointerDown={startDrag}>
            <h3 className={styles.heading}>Media Panel</h3>
            <button
              type="button"
              className={styles.collapseBtn}
              onClick={() => onExpandChange(false)}
              aria-label="Collapse media panel"
            >
              ×
            </button>
          </div>

          <div className={styles.scrollContent}>
            <div className={styles.section}>
              <p className={styles.sectionLabel}>Upload controls</p>
              <AddVideoPanel
                onAddVideos={onAddVideos}
                onFlowOpenChange={setPickerOpen}
                ownerMode={ownerMode}
                onAddOwnerVideos={onAddOwnerVideos}
              />
              {ownerMode && (
                <button
                  type="button"
                  className={styles.sampleActionBtn}
                  onClick={handlePortfolioAction}
                >
                  {savingPortfolio
                    ? 'Saving…'
                    : selectedForPortfolio.size > 0
                      ? 'Add to portfolio'
                      : 'Select portfolio'}
                </button>
              )}
            </div>

            <div className={styles.section}>
              <p className={styles.sectionLabel}>{ownerMode ? 'Local & portfolio media' : 'Selected media'}</p>
              <div className={styles.videoList}>
                {videos.length === 0 && <p className={styles.empty}>No videos yet.</p>}
                {videos.map((video) => (
                  <div
                    key={video.id}
                    className={`${styles.videoCard} ${activeVideoId === video.id ? styles.videoCardActive : ''}`}
                  >
                    <button
                      type="button"
                      className={styles.thumbnailOpenBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onVideoClick(video);
                      }}
                      aria-label={`Open ${video.title}`}
                    >
                      <img src={video.thumbnailPath} alt={video.title} className={styles.videoThumb} />
                    </button>
                    <div className={styles.videoMeta}>
                      {video.id.startsWith('owner-') && (
                        <p className={styles.portfolioBadge}>
                          {video.ownerFileMissing ? 'Portfolio (file missing)' : 'Portfolio'}
                        </p>
                      )}
                      <input
                        className={styles.field}
                        value={draftTitleById[video.id] ?? video.title}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => setDraftTitleById((prev) => ({ ...prev, [video.id]: e.target.value }))}
                        onBlur={() => commitTitle(video)}
                        placeholder="Title"
                      />
                      <textarea
                        className={styles.fieldTextarea}
                        value={draftNotesById[video.id] ?? (video.notes ?? '')}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => setDraftNotesById((prev) => ({ ...prev, [video.id]: e.target.value }))}
                        onBlur={() => commitNotes(video)}
                        placeholder="Notes"
                        rows={2}
                      />
                      {video.id.startsWith('owner-') && (
                        <input
                          className={styles.field}
                          value={draftPathById[video.id] ?? (video.ownerLocalPath ?? '')}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                          onChange={(e) => setDraftPathById((prev) => ({ ...prev, [video.id]: e.target.value }))}
                          onBlur={() => commitOwnerPath(video)}
                          placeholder="Server file path (absolute)"
                        />
                      )}
                    </div>
                    <div className={styles.videoActions}>
                      <button
                        type="button"
                        className={styles.removeBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteVideo(video);
                        }}
                        aria-label={`Remove ${video.title}`}
                      >
                        Remove
                      </button>
                      {portfolioMode && !video.id.startsWith('owner-') && (
                        <label
                          className={styles.sampleSelector}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedForPortfolio.has(video.id)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSelectedForPortfolio((prev) => {
                                const next = new Set(prev);
                                if (checked) next.add(video.id);
                                else next.delete(video.id);
                                return next;
                              });
                            }}
                          />
                          <span>Select</span>
                        </label>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {pathModal}
          <div
            className={styles.resizeHandle}
            onPointerDown={startResize}
            role="separator"
            aria-label="Resize media panel"
          />
        </div>
      )}
    </aside>
  );
}
