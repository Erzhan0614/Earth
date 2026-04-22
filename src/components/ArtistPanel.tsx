import { useEffect, useRef, useState } from 'react';
import styles from './ArtistPanel.module.css';
import { fetchArtistProfile, saveArtistProfile, type ArtistProfileDto } from '../services/ownerApi';

const DEFAULT_AVATAR_SRC = '/favicon.svg';
const DEFAULT_ARTIST_PANEL_SETTINGS: ArtistPanelSettings = {
  avatarSrc: DEFAULT_AVATAR_SRC,
  name: 'Erzhan (Jerry) Jiang',
  role: 'Cinematographer / Visual Artist',
  bio: 'Erzhan earned his undergraduate degree in California, United States, and has now moved back to Shanghai, China. This website is dedicated to his works.',
  instagramUrl: 'https://www.instagram.com/hazakura_14/',
  linkedinUrl: 'https://www.linkedin.com/in/jerryerzhan',
  portfolioUrl: '#',
  email: 'erzhanjiang@outlook.com',
  avatarZoom: 1,
  avatarOffsetX: 0,
  avatarOffsetY: 0,
};

type ArtistPanelSettings = {
  avatarSrc: string;
  name: string;
  role: string;
  bio: string;
  instagramUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  email: string;
  avatarZoom: number;
  avatarOffsetX: number;
  avatarOffsetY: number;
};

interface ArtistPanelProps {
  expanded: boolean;
  onToggle: () => void;
  onClose: () => void;
  ownerMode: boolean;
  onOwnerPathClick: () => void;
  onOwnerLogout: () => void;
  selectedWorksCount: number;
}

export function ArtistPanel({
  expanded,
  onToggle,
  onClose,
  ownerMode,
  onOwnerPathClick,
  onOwnerLogout,
  selectedWorksCount,
}: ArtistPanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [loadedFromBackend, setLoadedFromBackend] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.avatarSrc);
  const [name, setName] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.name);
  const [role, setRole] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.role);
  const [bio, setBio] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.bio);
  const [instagramUrl, setInstagramUrl] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.instagramUrl);
  const [linkedinUrl, setLinkedinUrl] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.linkedinUrl);
  const [portfolioUrl, setPortfolioUrl] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.portfolioUrl);
  const [email, setEmail] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.email);
  const [avatarZoom, setAvatarZoom] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.avatarZoom);
  const [avatarOffsetX, setAvatarOffsetX] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.avatarOffsetX);
  const [avatarOffsetY, setAvatarOffsetY] = useState(DEFAULT_ARTIST_PANEL_SETTINGS.avatarOffsetY);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!panelRef.current) return;
      if (!panelRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [expanded, onClose]);

  useEffect(() => {
    if (!expanded || !ownerMode) {
      setEditOpen(false);
    }
  }, [expanded, ownerMode]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const profile = await fetchArtistProfile();
        if (!active) return;
        setAvatarSrc(profile.avatarSrc || DEFAULT_ARTIST_PANEL_SETTINGS.avatarSrc);
        setName(profile.name || DEFAULT_ARTIST_PANEL_SETTINGS.name);
        setRole(profile.role || DEFAULT_ARTIST_PANEL_SETTINGS.role);
        setBio(profile.bio || DEFAULT_ARTIST_PANEL_SETTINGS.bio);
        setInstagramUrl(profile.instagramUrl || DEFAULT_ARTIST_PANEL_SETTINGS.instagramUrl);
        setLinkedinUrl(profile.linkedinUrl || DEFAULT_ARTIST_PANEL_SETTINGS.linkedinUrl);
        setPortfolioUrl(profile.portfolioUrl || DEFAULT_ARTIST_PANEL_SETTINGS.portfolioUrl);
        setEmail(profile.email || DEFAULT_ARTIST_PANEL_SETTINGS.email);
        setAvatarZoom(profile.avatarZoom ?? DEFAULT_ARTIST_PANEL_SETTINGS.avatarZoom);
        setAvatarOffsetX(profile.avatarOffsetX ?? DEFAULT_ARTIST_PANEL_SETTINGS.avatarOffsetX);
        setAvatarOffsetY(profile.avatarOffsetY ?? DEFAULT_ARTIST_PANEL_SETTINGS.avatarOffsetY);
      } catch {
        // Keep defaults if backend profile is unavailable.
      } finally {
        if (active) setLoadedFromBackend(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ownerMode || !loadedFromBackend) return;
    const payload: Partial<ArtistProfileDto> = {
      avatarSrc,
      name,
      role,
      bio,
      instagramUrl,
      linkedinUrl,
      portfolioUrl,
      email,
      avatarZoom,
      avatarOffsetX,
      avatarOffsetY,
    };
    const timer = window.setTimeout(() => {
      void saveArtistProfile(payload).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    ownerMode,
    loadedFromBackend,
    avatarSrc,
    name,
    role,
    bio,
    instagramUrl,
    linkedinUrl,
    portfolioUrl,
    email,
    avatarZoom,
    avatarOffsetX,
    avatarOffsetY,
  ]);

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      id="artist-panel-portfolio"
      ref={panelRef}
      className={`${styles.panel} ${expanded ? styles.expanded : styles.collapsed}`}
      onClick={onToggle}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onToggle();
      }}
      aria-label={expanded ? 'Collapse artist panel' : 'Expand artist panel'}
    >
      <div className={styles.header}>
        <div className={styles.avatarFrame}>
          <img
            className={styles.avatar}
            src={avatarSrc}
            alt="Artist profile"
            style={{
              transform: `translate(${avatarOffsetX}%, ${avatarOffsetY}%) scale(${avatarZoom})`,
            }}
          />
        </div>
        {expanded && (
          <div className={styles.identity}>
            {ownerMode && editOpen ? (
              <>
                <input
                  className={styles.nameInput}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                />
                <input
                  className={styles.roleInput}
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                />
              </>
            ) : (
              <>
                <h3 className={styles.name}>{name}</h3>
                <p className={styles.role}>{role}</p>
              </>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <div className={styles.body}>
          {ownerMode && editOpen ? (
            <textarea
              className={styles.bioInput}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <p className={styles.bio}>{bio}</p>
          )}
          <p className={styles.meta}>Selected Works: {selectedWorksCount}</p>
          <div className={styles.links}>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              Instagram
            </a>
            <a
              href={linkedinUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              LinkedIn
            </a>
            <a href={portfolioUrl} onClick={(e) => e.stopPropagation()}>
              Portfolio
            </a>
            <a href={`mailto:${email}`} onClick={(e) => e.stopPropagation()}>
              Email
            </a>
          </div>
          {ownerMode && editOpen && (
            <div
              className={styles.ownerEditor}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Profile picture
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className={styles.fileInput}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Zoom
                  <input
                    type="range"
                    min={1}
                    max={2.5}
                    step={0.05}
                    value={avatarZoom}
                    onChange={(e) => setAvatarZoom(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Offset X
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={1}
                    value={avatarOffsetX}
                    onChange={(e) => setAvatarOffsetX(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Offset Y
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={1}
                    value={avatarOffsetY}
                    onChange={(e) => setAvatarOffsetY(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Instagram URL
                  <input
                    className={styles.linkInput}
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  LinkedIn URL
                  <input
                    className={styles.linkInput}
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Portfolio URL
                  <input
                    className={styles.linkInput}
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.ownerEditorRow}>
                <label className={styles.ownerLabel}>
                  Email
                  <input
                    className={styles.linkInput}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              </div>
            </div>
          )}
          <div className={styles.ownerRow}>
            {!ownerMode ? (
              <button
                type="button"
                className={styles.ownerPath}
                onClick={(e) => {
                  e.stopPropagation();
                  onOwnerPathClick();
                }}
              >
                owner path
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.ownerPath}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditOpen((value) => !value);
                  }}
                >
                  {editOpen ? 'close edit' : 'edit'}
                </button>
                <button
                  type="button"
                  className={styles.ownerPath}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOwnerLogout();
                  }}
                >
                  owner logout
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
