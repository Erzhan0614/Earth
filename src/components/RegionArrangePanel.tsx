import { useEffect, useMemo, useState } from 'react';
import type { Video } from '../types/video';
import styles from './RegionArrangePanel.module.css';

interface RegionArrangePanelProps {
  open: boolean;
  regionName: string;
  placementEnabled: boolean;
  videos: Video[];
  onClose: () => void;
  onTogglePlacement: () => Promise<void> | void;
  onReorder: (orderedIds: string[]) => Promise<void> | void;
  onDeleteCommitted: (video: Video) => Promise<void> | void;
}

interface PendingDeletion {
  video: Video;
  index: number;
}

function orderVideos(videos: Video[]): Video[] {
  return [...videos].sort((a, b) => {
    const aOrder = a.sortOrder ?? Number.POSITIVE_INFINITY;
    const bOrder = b.sortOrder ?? Number.POSITIVE_INFINITY;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.title.localeCompare(b.title);
  });
}

export function RegionArrangePanel({
  open,
  regionName,
  placementEnabled,
  videos,
  onClose,
  onTogglePlacement,
  onReorder,
  onDeleteCommitted,
}: RegionArrangePanelProps) {
  const [items, setItems] = useState<Video[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [trashActive, setTrashActive] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);

  useEffect(() => {
    if (!open) return;
    setItems(orderVideos(videos));
  }, [open, videos]);

  const itemIds = useMemo(() => items.map((video) => video.id), [items]);

  const commitPendingDeletion = async () => {
    if (!pendingDeletion) return;
    await onDeleteCommitted(pendingDeletion.video);
    setPendingDeletion(null);
  };

  const startDrag = async (id: string) => {
    if (pendingDeletion) {
      await commitPendingDeletion();
    }
    setDraggingId(id);
  };

  const handleDropOnItem = async (targetId: string) => {
    if (!draggingId || draggingId === targetId) return;
    const next = [...items];
    const from = next.findIndex((v) => v.id === draggingId);
    const to = next.findIndex((v) => v.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setItems(next);
    await onReorder(next.map((v) => v.id));
  };

  const handleDropToTrash = () => {
    if (!draggingId) return;
    const index = items.findIndex((video) => video.id === draggingId);
    if (index < 0) return;
    const removed = items[index];
    const next = items.filter((video) => video.id !== draggingId);
    setItems(next);
    setPendingDeletion({ video: removed, index });
  };

  const restorePending = async () => {
    if (!pendingDeletion) return;
    const next = [...items];
    const insertAt = Math.min(pendingDeletion.index, next.length);
    next.splice(insertAt, 0, pendingDeletion.video);
    setItems(next);
    setPendingDeletion(null);
    await onReorder(next.map((v) => v.id));
  };

  const closePanel = async () => {
    await commitPendingDeletion();
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      void closePanel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, pendingDeletion, items]);

  if (!open) return null;

  return (
    <div className={styles.overlay} onClick={() => void closePanel()}>
      <aside className={styles.card} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 className={styles.title}>{regionName}</h3>
          <button type="button" className={styles.closeBtn} onClick={() => void closePanel()}>
            ×
          </button>
        </div>
        <p className={styles.hint}>Drag stills to reorder</p>

        <div className={styles.grid}>
          {items.map((video) => (
            <div
              key={video.id}
              className={`${styles.tile} ${draggingId === video.id ? styles.dragging : ''}`}
              draggable
              onDragStart={() => void startDrag(video.id)}
              onDragEnd={() => {
                setDraggingId(null);
                setTrashActive(false);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => void handleDropOnItem(video.id)}
            >
              <img src={video.thumbnailPath} alt={video.title} />
            </div>
          ))}
        </div>

        <div className={styles.bottomRight}>
          <button
            type="button"
            className={`${styles.placementBtn} ${placementEnabled ? styles.placementBtnActive : ''}`}
            onClick={() => void onTogglePlacement()}
            title={placementEnabled ? 'Return city portfolio to exact city point' : 'Offset city portfolio near city with connector line'}
            aria-label="Toggle city portfolio placement"
          >
            ⊕
          </button>
          {pendingDeletion && !draggingId ? (
            <button type="button" className={styles.recallBtn} onClick={() => void restorePending()}>
              Recall
            </button>
          ) : (
            <div
              className={`${styles.trash} ${trashActive ? styles.trashActive : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setTrashActive(true);
              }}
              onDragLeave={() => setTrashActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setTrashActive(false);
                handleDropToTrash();
              }}
            >
              🗑
            </div>
          )}
        </div>

        <div className={styles.footerCount}>
          {itemIds.length} item{itemIds.length === 1 ? '' : 's'}
        </div>
      </aside>
    </div>
  );
}
