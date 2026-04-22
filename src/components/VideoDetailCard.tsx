import { useEffect, useState } from 'react';
import { useRef } from 'react';
import type { Video } from '../types/video';
import { resolveVideoSrc } from '../services/videoStorage';
import styles from './VideoDetailCard.module.css';

interface VideoDetailCardProps {
  video: Video | null;
  onClose: () => void;
  onVideoUpdate?: (video: Video) => Promise<void> | void;
}

export function VideoDetailCard({ video, onClose, onVideoUpdate }: VideoDetailCardProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [inlinePlaybackFailed, setInlinePlaybackFailed] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canEdit = Boolean(onVideoUpdate);
  const viewerMode = !canEdit;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!video) return;
    (async () => {
      const res = await resolveVideoSrc(video);
      if (!active) return;
      setPermissionRequired(res.permissionRequired);
      setSrc(res.src);
      objectUrl =
        res.src && !video.filePath.startsWith('http') && !video.filePath.startsWith('/api/') ? res.src : null;
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [video]);

  useEffect(() => {
    setInlinePlaybackFailed(false);
  }, [video?.id]);

  useEffect(() => {
    setEditingNotes(false);
    setDraftNotes(video?.notes ?? '');
  }, [video?.id, video?.notes]);

  useEffect(() => {
    if (!src || inlinePlaybackFailed) return;
    const el = videoRef.current;
    if (!el) return;
    const tryPlay = () => {
      const p = el.play();
      if (p) {
        p.catch(() => {
          // Keep controls available; user can still press play manually.
        });
      }
    };
    tryPlay();
    el.addEventListener('loadeddata', tryPlay);
    el.addEventListener('canplay', tryPlay);
    return () => {
      el.removeEventListener('loadeddata', tryPlay);
      el.removeEventListener('canplay', tryPlay);
    };
  }, [src, inlinePlaybackFailed]);

  useEffect(() => {
    if (!video) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [video, onClose]);

  if (!video) return null;

  const refreshVideoAccess = async () => {
    const res = await resolveVideoSrc(video);
    setPermissionRequired(res.permissionRequired);
    setSrc(res.src);
  };

  const openSystemPlayer = async () => {
    const current = await resolveVideoSrc(video);
    setPermissionRequired(current.permissionRequired);
    setSrc(current.src);
    if (current.src) window.open(current.src, '_blank');
  };

  const saveNotes = async () => {
    if (!video) return;
    const nextNotes = draftNotes.trim();
    const updated: Video = {
      ...video,
      notes: nextNotes.length > 0 ? nextNotes : undefined,
    };
    await onVideoUpdate?.(updated);
    setEditingNotes(false);
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <aside className={styles.card} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className={styles.preview}>
          {video.ownerFileMissing && (
            <p className={styles.ownerMissingBanner}>
              {video.ownerFileMissingMessage ??
                'Video file is missing at the saved path on the server. Update the path or restore the file.'}
            </p>
          )}
          {src ? (
            <video
              ref={videoRef}
              className={styles.video}
              src={src}
              controls={!viewerMode}
              autoPlay={!viewerMode}
              muted
              loop
              playsInline
              preload="auto"
              poster={video.thumbnailPath}
              onError={() => setInlinePlaybackFailed(true)}
            />
          ) : (
            <img className={styles.thumbnail} src={video.thumbnailPath} alt={video.title} />
          )}
        </div>
        <div className={styles.infoRow}>
          <h2 className={styles.title}>{video.title}</h2>
          <p className={styles.detail}>
            <span>Location</span> {[video.country, video.stateOrRegion].filter(Boolean).join(', ') || 'Unknown'}
          </p>
        </div>
        <div className={styles.notesBlock}>
          <span className={styles.notesLabel}>Notes</span>
          {canEdit && editingNotes ? (
            <div className={styles.noteEditor}>
              <textarea
                className={styles.noteTextarea}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Add notes..."
                rows={4}
              />
              <div className={styles.noteEditorActions}>
                <button type="button" className={styles.noteLink} onClick={() => setEditingNotes(false)}>
                  Cancel
                </button>
                <button type="button" className={styles.noteLink} onClick={saveNotes}>
                  Save
                </button>
              </div>
            </div>
          ) : (
            <p className={styles.noteText}>
              {video.notes || 'No notes added yet.'}{' '}
              {canEdit && (
                <button type="button" className={styles.noteLink} onClick={() => setEditingNotes(true)}>
                  Edit
                </button>
              )}
            </p>
          )}
        </div>
        <div className={styles.footer}>
          <div className={styles.footerText}>
            {!viewerMode && (
              <button type="button" className={styles.systemLink} onClick={openSystemPlayer}>
                Open in system player
              </button>
            )}
            {!viewerMode && (
              <span className={styles.footerHint}>
                {inlinePlaybackFailed ? 'Inline playback failed for this file.' : 'Inline playback available.'}
              </span>
            )}
          </div>
          {permissionRequired && (
            <button type="button" className={styles.regrantBtn} onClick={refreshVideoAccess}>
              Re-grant access
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
