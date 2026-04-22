import { useState, useCallback, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { GlobeScene } from './components/GlobeScene';
import { GlobeLabels } from './components/GlobeLabels';
import { VideoOverlayLayer } from './components/VideoOverlayLayer';
import { MediaPanel } from './components/MediaPanel';
import { VideoDetailCard } from './components/VideoDetailCard';
import { ArtistPanel } from './components/ArtistPanel';
import { LabelFilterPanel } from './components/LabelFilterPanel';
import { RegionArrangePanel } from './components/RegionArrangePanel';
import { ClusteredTopViewOverlay } from './components/ClusteredTopViewOverlay';
import { ChatAgentPanel } from './components/ChatAgentPanel';
import type { Video } from './types/video';
import type { ThumbRect } from './utils/clusteredTopViewLayout';
import {
  buildTasteProfile,
  type MediaEngagementEvent,
  type TasteProfile,
} from './utils/tasteProfiler';
import {
  measureClusterViewportBounds,
  type ClusterViewportBounds,
} from './utils/clusterViewportBounds';
import {
  createOwnerMovie,
  deleteOwnerMovie,
  fetchCityPlacements,
  fetchPortfolioMovies,
  ownerLogin,
  ownerLogout,
  repairOwnerMovieThumbnails,
  saveOwnerCityPlacement,
  updateOwnerMovie,
  type CityPlacementDto,
  type CreateOwnerMovieInput,
} from './services/ownerApi';
import styles from './App.module.css';

function SceneContent({
  videos,
  selectedId,
  onVideoClick,
  showContinents,
  showCountries,
  showCities,
  detailOpen,
  artistPanelExpanded,
  mediaPanelExpanded,
  suppressOverlayControls,
  onRegionOpen,
  ownerMode,
  cityPlacementByCluster,
  placementTargetClusterId,
  onPlacementPick,
  clusteredTopView,
  clusteredSnapshotRequestId,
  onGlobeStillsSnapshot,
  chatPanelOpen,
}: {
  videos: Video[];
  selectedId: string | null;
  onVideoClick: (video: Video) => void;
  showContinents: boolean;
  showCountries: boolean;
  showCities: boolean;
  detailOpen: boolean;
  artistPanelExpanded: boolean;
  mediaPanelExpanded: boolean;
  suppressOverlayControls: boolean;
  onRegionOpen?: (payload: { regionName: string; videoIds: string[]; clusterId: string }) => void;
  ownerMode: boolean;
  cityPlacementByCluster: Record<string, CityPlacementDto>;
  placementTargetClusterId: string | null;
  onPlacementPick: (clusterId: string, next: { lat: number; lng: number }) => void;
  clusteredTopView: boolean;
  clusteredSnapshotRequestId: number;
  onGlobeStillsSnapshot: (map: Record<string, ThumbRect>) => void;
  chatPanelOpen: boolean;
}) {
  return (
    <GlobeScene
      artistShiftActive={artistPanelExpanded}
      mediaShiftActive={mediaPanelExpanded}
      chatShiftActive={chatPanelOpen}
      detailOpen={detailOpen}
    >
      <GlobeLabels
        showContinents={showContinents && !detailOpen}
        showCountries={showCountries && !detailOpen}
        showCities={showCities && !detailOpen}
      />
      <VideoOverlayLayer
        videos={videos}
        selectedId={selectedId}
        onVideoClick={onVideoClick}
        suppressControls={suppressOverlayControls}
        onRegionOpen={onRegionOpen}
        ownerMode={ownerMode}
        cityPlacementByCluster={cityPlacementByCluster}
        placementTargetClusterId={placementTargetClusterId}
        onPlacementPick={onPlacementPick}
        clusteredTopView={clusteredTopView}
        clusteredSnapshotRequestId={clusteredSnapshotRequestId}
        onGlobeStillsSnapshot={onGlobeStillsSnapshot}
      />
    </GlobeScene>
  );
}

export default function App() {
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [introComplete, setIntroComplete] = useState(false);
  const [mediaPanelExpanded, setMediaPanelExpanded] = useState(false);
  const [showContinents, setShowContinents] = useState(true);
  const [showCountries, setShowCountries] = useState(false);
  const [showCities, setShowCities] = useState(false);
  const [portfolioVideos, setPortfolioVideos] = useState<Video[]>([]);
  const [ownerMode, setOwnerMode] = useState(false);
  const [ownerPromptOpen, setOwnerPromptOpen] = useState(false);
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerError, setOwnerError] = useState('');
  const [artistPanelExpanded, setArtistPanelExpanded] = useState(false);
  const [regionArrangePanel, setRegionArrangePanel] = useState<{ regionName: string; videoIds: string[]; clusterId: string } | null>(null);
  const [cityPlacementByCluster, setCityPlacementByCluster] = useState<Record<string, CityPlacementDto>>({});
  const [placementTargetClusterId, setPlacementTargetClusterId] = useState<string | null>(null);
  const [clusteredTopView, setClusteredTopView] = useState(false);
  const [clusteredEnterGlobeRects, setClusteredEnterGlobeRects] = useState<Record<string, ThumbRect> | null>(null);
  const [clusteredExitGlobeRects, setClusteredExitGlobeRects] = useState<Record<string, ThumbRect> | null>(null);
  const [clusteredSnapshotRequestId, setClusteredSnapshotRequestId] = useState(0);
  const [clusterExitPending, setClusterExitPending] = useState(false);
  const [chatPanelOpen, setChatPanelOpen] = useState(false);
  const [tasteProfile, setTasteProfile] = useState<TasteProfile>({
    summary: 'Engagement is still early; no reliable style pattern yet.',
    engagementSummary: 'No strong interaction pattern yet.',
    styleSignals: [],
    topDwellItems: [],
    likedWorkIds: [],
    dislikedWorkIds: [],
  });
  const sessionEventsRef = useRef<MediaEngagementEvent[]>([]);
  const activeVideoRef = useRef<{ videoId: string; startAt: number } | null>(null);
  const clusteredSnapshotReasonRef = useRef<'enter' | 'exit' | null>(null);
  const leftControlsRef = useRef<HTMLDivElement>(null);
  const [clusterViewportBounds, setClusterViewportBounds] = useState<ClusterViewportBounds | null>(null);
  const mainVisible = introComplete;

  const refetchPortfolioMovies = useCallback(async () => {
    try {
      setPortfolioVideos(await fetchPortfolioMovies());
    } catch {
      setPortfolioVideos([]);
    }
  }, []);

  useEffect(() => {
    void refetchPortfolioMovies();
  }, [refetchPortfolioMovies]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const rows = await fetchCityPlacements();
        if (!cancelled) setCityPlacementByCluster(rows);
      } catch {
        if (!cancelled) setCityPlacementByCluster({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const panelVideos = useMemo(
    () => [...portfolioVideos].sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9)),
    [portfolioVideos]
  );

  const displayedVideos = panelVideos;

  const canvasCamera = useMemo(
    () => ({ position: [0, 0, 2.8] as const, fov: 45 }),
    []
  );

  const handleVideoClick = useCallback((video: Video) => {
    sessionEventsRef.current.push({
      type: 'click',
      videoId: video.id,
      at: Date.now(),
    });
    setSelectedVideo(video);
  }, []);

  const flushActiveDwell = useCallback(() => {
    const now = Date.now();
    const prev = activeVideoRef.current;
    if (!prev) return;
    sessionEventsRef.current.push({
      type: 'close',
      videoId: prev.videoId,
      at: now,
      dwellMs: Math.max(0, now - prev.startAt),
    });
    activeVideoRef.current = null;
  }, []);

  useEffect(() => {
    const now = Date.now();
    const prev = activeVideoRef.current;
    if (prev && prev.videoId !== selectedVideo?.id) {
      sessionEventsRef.current.push({
        type: 'close',
        videoId: prev.videoId,
        at: now,
        dwellMs: Math.max(0, now - prev.startAt),
      });
      activeVideoRef.current = null;
    }
    if (selectedVideo) {
      sessionEventsRef.current.push({
        type: 'open',
        videoId: selectedVideo.id,
        at: now,
      });
      activeVideoRef.current = { videoId: selectedVideo.id, startAt: now };
    }
    setTasteProfile(buildTasteProfile(sessionEventsRef.current, displayedVideos));
  }, [selectedVideo, displayedVideos]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        flushActiveDwell();
      } else if (selectedVideo) {
        // Start a fresh dwell segment after returning to tab.
        activeVideoRef.current = { videoId: selectedVideo.id, startAt: Date.now() };
      }
      setTasteProfile(buildTasteProfile(sessionEventsRef.current, displayedVideos));
    };
    const onBeforeUnload = () => {
      flushActiveDwell();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [displayedVideos, flushActiveDwell, selectedVideo]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTasteProfile(buildTasteProfile(sessionEventsRef.current, displayedVideos));
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [displayedVideos]);

  const handleGlobeStillsSnapshot = useCallback((map: Record<string, ThumbRect>) => {
    const reason = clusteredSnapshotReasonRef.current;
    clusteredSnapshotReasonRef.current = null;
    if (reason === 'enter') {
      setClusterViewportBounds(measureClusterViewportBounds(leftControlsRef.current));
      setClusteredEnterGlobeRects(map);
      setClusteredTopView(true);
    } else if (reason === 'exit') {
      setClusteredExitGlobeRects(map);
    }
  }, []);

  const toggleClusteredTopView = useCallback(() => {
    if (clusteredTopView) {
      if (clusterExitPending) return;
      setClusterExitPending(true);
      clusteredSnapshotReasonRef.current = 'exit';
      setClusteredSnapshotRequestId((n) => n + 1);
    } else {
      clusteredSnapshotReasonRef.current = 'enter';
      setClusteredSnapshotRequestId((n) => n + 1);
    }
  }, [clusteredTopView, clusterExitPending]);

  const handleClusteredExitComplete = useCallback(() => {
    setClusterExitPending(false);
    setClusteredTopView(false);
    setClusteredEnterGlobeRects(null);
    setClusteredExitGlobeRects(null);
    setClusterViewportBounds(null);
  }, []);

  useLayoutEffect(() => {
    if (!clusteredTopView) return;
    setClusterViewportBounds(measureClusterViewportBounds(leftControlsRef.current));
    const ro = new ResizeObserver(() => {
      setClusterViewportBounds(measureClusterViewportBounds(leftControlsRef.current));
    });
    const artist = document.getElementById('artist-panel-portfolio');
    if (artist) ro.observe(artist);
    if (leftControlsRef.current) ro.observe(leftControlsRef.current);
    const onResize = () => {
      setClusterViewportBounds(measureClusterViewportBounds(leftControlsRef.current));
    };
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [clusteredTopView, artistPanelExpanded]);

  const handleAddVideos = useCallback(async (_entries: Array<{ video: Video; handle: FileSystemFileHandle }>) => {}, []);

  const handleDeleteVideo = useCallback(async (video: Video) => {
    await deleteOwnerMovie(video.id);
    await refetchPortfolioMovies();
    setSelectedVideo((prev) => (prev?.id === video.id ? null : prev));
  }, [refetchPortfolioMovies]);

  const handleCloseDetail = useCallback(() => {
    setSelectedVideo(null);
  }, []);

  const handleVideoUpdate = useCallback(
    async (updated: Video) => {
      if (updated.id.startsWith('owner-')) {
        await updateOwnerMovie(updated.id, {
          title: updated.title,
          notes: updated.notes,
          localFilePath: updated.ownerLocalPath,
          country: updated.country,
          stateOrRegion: updated.stateOrRegion,
          city: updated.city,
          tags: updated.tags,
          latitude: updated.location.lat,
          longitude: updated.location.lng,
          aspectRatio: updated.aspectRatio,
        });
        const rows = await fetchPortfolioMovies();
        setPortfolioVideos(rows);
        const next = rows.find((v) => v.id === updated.id);
        if (next) setSelectedVideo(next);
        return;
      }
    },
    []
  );

  const handleAddOwnerVideos = useCallback(
    async (payloads: CreateOwnerMovieInput[]) => {
      for (const p of payloads) {
        await createOwnerMovie(p);
      }
      await refetchPortfolioMovies();
    },
    [refetchPortfolioMovies]
  );

  const handleIntroComplete = useCallback(() => setIntroComplete(true), []);

  const handleOwnerLogin = async () => {
    const ok = await ownerLogin(ownerPassword);
    if (!ok) {
      setOwnerError('Invalid password');
      return;
    }
    setOwnerMode(true);
    await repairOwnerMovieThumbnails();
    await refetchPortfolioMovies();
    setOwnerPromptOpen(false);
    setOwnerPassword('');
    setOwnerError('');
  };

  const handleOwnerLogout = async () => {
    await ownerLogout();
    setOwnerMode(false);
    setMediaPanelExpanded(false);
    setRegionArrangePanel(null);
    setPlacementTargetClusterId(null);
    void refetchPortfolioMovies();
  };

  const handleRegionOpen = useCallback((payload: { regionName: string; videoIds: string[]; clusterId: string }) => {
    setSelectedVideo(null);
    setRegionArrangePanel(payload);
  }, []);

  const handleToggleRegionPlacement = useCallback(
    async (clusterId: string) => {
      setPlacementTargetClusterId(clusterId);
    },
    []
  );

  const handlePlacementPick = useCallback(
    async (clusterId: string, next: { lat: number; lng: number }) => {
      setPlacementTargetClusterId(null);
      const previous = cityPlacementByCluster[clusterId];
      const nextPlacement: CityPlacementDto = {
        enabled: true,
        latitude: next.lat,
        longitude: next.lng,
      };
      setCityPlacementByCluster((prev) => ({ ...prev, [clusterId]: nextPlacement }));
      try {
        const saved = await saveOwnerCityPlacement(clusterId, nextPlacement);
        setCityPlacementByCluster((prev) => ({ ...prev, [clusterId]: saved }));
      } catch {
        setCityPlacementByCluster((prev) => ({
          ...prev,
          [clusterId]: previous ?? { enabled: false },
        }));
      }
    },
    [cityPlacementByCluster]
  );

  const handleRegionReorder = useCallback(
    async (orderedIds: string[]) => {
      const ownerById = new Map(portfolioVideos.map((video) => [video.id, video]));
      const ownerPatches: Array<{ id: string; sortOrder: number }> = [];

      orderedIds.forEach((id, idx) => {
        const video = ownerById.get(id);
        if (!video || video.sortOrder === idx) return;
        ownerPatches.push({ id, sortOrder: idx });
      });

      await Promise.all(ownerPatches.map(({ id, sortOrder }) => updateOwnerMovie(id, { sortOrder })));
      if (ownerPatches.length > 0) {
        await refetchPortfolioMovies();
      }
    },
    [portfolioVideos, refetchPortfolioMovies]
  );

  useEffect(() => {
    const t = setTimeout(() => setIntroComplete(true), 4500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        let handled = false;
        if (ownerPromptOpen) {
          setOwnerPromptOpen(false);
          handled = true;
        }
        if (artistPanelExpanded) {
          setArtistPanelExpanded(false);
          handled = true;
        }
        if (clusteredTopView && !clusterExitPending && !selectedVideo && !regionArrangePanel) {
          setClusterExitPending(true);
          clusteredSnapshotReasonRef.current = 'exit';
          setClusteredSnapshotRequestId((n) => n + 1);
          handled = true;
        }
        if (handled) {
          event.preventDefault();
        }
        return;
      }
      if (event.shiftKey && (event.key === 'c' || event.key === 'C')) {
        if (
          clusterExitPending ||
          selectedVideo != null ||
          regionArrangePanel != null ||
          artistPanelExpanded ||
          (ownerMode && mediaPanelExpanded) ||
          ownerPromptOpen
        ) {
          return;
        }
        event.preventDefault();
        toggleClusteredTopView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    ownerPromptOpen,
    artistPanelExpanded,
    clusteredTopView,
    clusterExitPending,
    selectedVideo,
    regionArrangePanel,
    artistPanelExpanded,
    ownerMode,
    mediaPanelExpanded,
    ownerPromptOpen,
    toggleClusteredTopView,
  ]);

  return (
    <div className={`${styles.app} ${mainVisible ? styles.mainVisible : ''}`}>
      <div
        className={`${styles.hero} ${introComplete ? styles.heroExited : ''}`}
        onClick={handleIntroComplete}
        onKeyDown={(e) => e.key === 'Enter' && handleIntroComplete()}
        role="button"
        tabIndex={0}
      >
        <img className={styles.heroLogo} src="/intro-logo.png" alt="Hazakura logo" />
      </div>

      <div className={styles.canvasContainer}>
        <Canvas
          camera={canvasCamera}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
        >
          <Suspense fallback={null}>
            <SceneContent
              videos={displayedVideos}
              selectedId={selectedVideo?.id ?? null}
              onVideoClick={handleVideoClick}
              showContinents={showContinents}
              showCountries={showCountries}
              showCities={showCities}
              detailOpen={selectedVideo != null}
              artistPanelExpanded={artistPanelExpanded}
              mediaPanelExpanded={ownerMode && mediaPanelExpanded}
              suppressOverlayControls={
                selectedVideo != null ||
                artistPanelExpanded ||
                (ownerMode && mediaPanelExpanded) ||
                regionArrangePanel != null
              }
              onRegionOpen={ownerMode ? handleRegionOpen : undefined}
              ownerMode={ownerMode}
              cityPlacementByCluster={cityPlacementByCluster}
              placementTargetClusterId={placementTargetClusterId}
              onPlacementPick={handlePlacementPick}
              clusteredTopView={clusteredTopView}
              clusteredSnapshotRequestId={clusteredSnapshotRequestId}
              onGlobeStillsSnapshot={handleGlobeStillsSnapshot}
              chatPanelOpen={chatPanelOpen}
            />
          </Suspense>
        </Canvas>
      </div>

      <div className={styles.mainContent}>
      <ArtistPanel
        expanded={artistPanelExpanded}
        onToggle={() => setArtistPanelExpanded((v) => !v)}
        onClose={() => setArtistPanelExpanded(false)}
        ownerMode={ownerMode}
        selectedWorksCount={displayedVideos.length}
        onOwnerPathClick={() => {
          setOwnerPromptOpen(true);
          setOwnerError('');
          setOwnerPassword('');
        }}
        onOwnerLogout={() => void handleOwnerLogout()}
      />
      {ownerMode && (
        <MediaPanel
          videos={panelVideos}
          activeVideoId={selectedVideo?.id ?? null}
          onUpdateVideo={handleVideoUpdate}
          onAddVideos={handleAddVideos}
          onVideoClick={handleVideoClick}
          onDeleteVideo={handleDeleteVideo}
          ownerMode={ownerMode}
          onAddOwnerVideos={handleAddOwnerVideos}
          expanded={mediaPanelExpanded}
          onExpandChange={setMediaPanelExpanded}
        />
      )}

      <VideoDetailCard
        video={selectedVideo}
        onClose={handleCloseDetail}
        onVideoUpdate={ownerMode ? handleVideoUpdate : undefined}
      />

      <RegionArrangePanel
        open={regionArrangePanel != null}
        regionName={regionArrangePanel?.regionName ?? ''}
        placementEnabled={regionArrangePanel ? Boolean(cityPlacementByCluster[regionArrangePanel.clusterId]?.enabled) : false}
        videos={
          regionArrangePanel
            ? displayedVideos.filter((video) => regionArrangePanel.videoIds.includes(video.id))
            : []
        }
        onClose={() => setRegionArrangePanel(null)}
        onTogglePlacement={async () => {
          if (!regionArrangePanel) return;
          setRegionArrangePanel(null);
          await handleToggleRegionPlacement(regionArrangePanel.clusterId);
        }}
        onReorder={handleRegionReorder}
        onDeleteCommitted={ownerMode ? handleDeleteVideo : async () => {}}
      />

      {ownerPromptOpen && (
        <div className={styles.ownerOverlay} onClick={() => setOwnerPromptOpen(false)}>
          <div className={styles.ownerModal} onClick={(e) => e.stopPropagation()}>
            <p className={styles.ownerTitle}>Owner Path</p>
            <input
              type="password"
              className={styles.ownerInput}
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              placeholder="Enter owner password"
            />
            {ownerError && <p className={styles.ownerError}>{ownerError}</p>}
            <div className={styles.ownerActions}>
              <button type="button" className={styles.ownerBtn} onClick={() => setOwnerPromptOpen(false)}>
                Cancel
              </button>
              <button type="button" className={styles.ownerBtn} onClick={() => void handleOwnerLogin()}>
                Enter
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.leftControls} ref={leftControlsRef}>
        <button
          type="button"
          className={styles.clusterToggle}
          title={clusteredTopView ? 'Exit Cluster Mode (Shift+C)' : 'Enter Cluster Mode (Shift+C)'}
          aria-pressed={clusteredTopView}
          disabled={
            clusterExitPending ||
            selectedVideo != null ||
            regionArrangePanel != null ||
            artistPanelExpanded ||
            (ownerMode && mediaPanelExpanded) ||
            ownerPromptOpen
          }
          onClick={toggleClusteredTopView}
        >
          {clusteredTopView ? 'Exit Cluster Mode' : 'Enter Cluster Mode'}
        </button>
        <LabelFilterPanel
        showContinents={showContinents}
        showCountries={showCountries}
        showCities={showCities}
        onContinentsChange={setShowContinents}
        onCountriesChange={setShowCountries}
        onCitiesChange={setShowCities}
      />
      </div>
      </div>

      <ClusteredTopViewOverlay
        active={clusteredTopView}
        videos={displayedVideos}
        enterGlobeRects={clusteredEnterGlobeRects}
        exitGlobeRects={clusteredExitGlobeRects}
        onExitComplete={handleClusteredExitComplete}
        selectedId={selectedVideo?.id ?? null}
        onVideoClick={handleVideoClick}
        viewportBounds={clusterViewportBounds}
      />
      <ChatAgentPanel
        open={chatPanelOpen}
        onToggleOpen={() => setChatPanelOpen((v) => !v)}
        videos={displayedVideos}
        selectedVideoId={selectedVideo?.id ?? null}
        tasteProfile={tasteProfile}
        onNavigateToReel={handleVideoClick}
      />
    </div>
  );
}
