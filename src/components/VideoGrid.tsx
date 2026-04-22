import type { Video } from '../types/video';
import styles from './VideoGrid.module.css';

interface VideoGridProps {
  videos: Video[];
  selectedId: string | null;
  onVideoClick: (video: Video) => void;
  onDeleteVideo: (video: Video) => void;
}

export function VideoGrid({ videos, selectedId, onVideoClick, onDeleteVideo }: VideoGridProps) {
  return (
    <div className={styles.grid}>
      {videos.map((video) => (
        <div key={video.id} className={`${styles.cell} ${selectedId === video.id ? styles.selected : ''}`}>
          <button type="button" className={styles.thumb} onClick={() => onVideoClick(video)}>
            <img src={video.thumbnailPath} alt={video.title} />
          </button>
          <button
            type="button"
            className={styles.deleteBtn}
            onClick={() => onDeleteVideo(video)}
            aria-label={`Delete ${video.title}`}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
