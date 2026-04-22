/**
 * Sidebar — Collapsible left panel over the globe.
 * Translucent, soft shadows, minimalist. Contains Add Video and thumbnail grid.
 */

import { AddVideoPanel } from './AddVideoPanel';
import { VideoGrid } from './VideoGrid';
import type { Video } from '../types/video';
import styles from './Sidebar.module.css';

interface SidebarProps {
  videos: Video[];
  onAddVideos: (entries: Array<{ video: Video; handle: FileSystemFileHandle }>) => Promise<void>;
  onVideoClick: (video: Video) => void;
  onDeleteVideo: (video: Video) => void;
  selectedId: string | null;
  collapsed: boolean;
}

export function Sidebar({
  videos,
  onAddVideos,
  onVideoClick,
  onDeleteVideo,
  selectedId,
  collapsed,
}: SidebarProps) {
  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''}`}>
      {!collapsed && (
        <div className={styles.content}>
          <AddVideoPanel onAddVideos={onAddVideos} />
          <VideoGrid
            videos={videos}
            selectedId={selectedId}
            onVideoClick={onVideoClick}
            onDeleteVideo={onDeleteVideo}
          />
        </div>
      )}
    </aside>
  );
}
