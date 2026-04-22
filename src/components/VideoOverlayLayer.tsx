import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Video } from '../types/video';
import type { ThumbRect } from '../utils/clusteredTopViewLayout';
import { CountryScaleSlider, valueToScaleMult } from './CountryScaleSlider';
import { fetchPortfolioClusterScales, saveOwnerClusterScale, type CityPlacementDto } from '../services/ownerApi';
import { GlobeSpinPauseContext } from './GlobeScene';

interface VideoOverlayLayerProps {
  videos: Video[];
  selectedId: string | null;
  onVideoClick: (video: Video) => void;
  suppressControls?: boolean;
  onRegionOpen?: (payload: { regionName: string; videoIds: string[]; clusterId: string }) => void;
  ownerMode?: boolean;
  cityPlacementByCluster?: Record<string, CityPlacementDto>;
  placementTargetClusterId?: string | null;
  onPlacementPick?: (clusterId: string, next: { lat: number; lng: number }) => void;
  /** When true, globe thumbnails are hidden (clustered overlay is active). */
  clusteredTopView?: boolean;
  /** Increment to capture screen-space rects for all placed stills (enter or exit clustered mode). */
  clusteredSnapshotRequestId?: number;
  onGlobeStillsSnapshot?: (map: Record<string, ThumbRect>) => void;
}

interface PlacedVideo {
  video: Video;
  position: THREE.Vector3;
  width: number;
  height: number;
  clusterId: string;
}

interface ClusterMeta {
  id: string;
  label: string;
  sliderAnchor: THREE.Vector3;
  videoIds: string[];
}

interface PlacementLink {
  clusterId: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
}

const ITEMS_PER_LANE = 8;
const BASE_H = 0.07;
const BASE_GAP_X = 0.015;
const BASE_GAP_Y = 0.02;
const DEFAULT_SCALE_VALUE = 28;

function getAspectRatioValue(video: Video): number {
  if (video.aspectRatio === '16:9') return 16 / 9;
  if (video.aspectRatio === '5:4') return 5 / 4;
  if (video.aspectRatio === '4:5') return 4 / 5;
  return 9 / 16;
}

function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function vectorToLatLng(vec: THREE.Vector3): { lat: number; lng: number } {
  const v = vec.clone().normalize();
  const lat = 90 - (Math.acos(v.y) * 180) / Math.PI;
  const lng = (Math.atan2(v.z, -v.x) * 180) / Math.PI - 180;
  const normalizedLng = ((lng + 540) % 360) - 180;
  return { lat, lng: normalizedLng };
}

function clusterKey(v: Video): string {
  const lat = v.location.lat.toFixed(2);
  const lng = v.location.lng.toFixed(2);
  const country = v.location.country ?? '';
  const stateOrRegion = v.location.stateOrRegion ?? '';
  return `${lat}:${lng}:${country}:${stateOrRegion}`;
}

function layout(
  videos: Video[],
  scaleByCluster: Record<string, number>,
  cityPlacementByCluster: Record<string, CityPlacementDto>,
  radius: number
): { placed: PlacedVideo[]; clusters: ClusterMeta[]; links: PlacementLink[] } {
  const groups = new Map<string, Video[]>();
  for (const video of videos) {
    const key = clusterKey(video);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)?.push(video);
  }

  const worldUp = new THREE.Vector3(0, 1, 0);
  const fallbackUp = new THREE.Vector3(1, 0, 0);
  const placed: PlacedVideo[] = [];
  const clusters: ClusterMeta[] = [];
  const links: PlacementLink[] = [];
  for (const [id, arr] of groups.entries()) {
    const sorted = [...arr].sort((a, b) => {
      const aOrder = a.sortOrder ?? Number.POSITIVE_INFINITY;
      const bOrder = b.sortOrder ?? Number.POSITIVE_INFINITY;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.title.localeCompare(b.title);
    });
    const center = sorted[0].location;
    const originalCenterPos = latLngToVector3(center.lat, center.lng, radius);
    const normal = originalCenterPos.clone().normalize();
    const east = new THREE.Vector3().crossVectors(worldUp, normal);
    if (east.lengthSq() < 1e-6) {
      east.crossVectors(fallbackUp, normal);
    }
    east.normalize();
    const north = new THREE.Vector3().crossVectors(normal, east).normalize();
    const placement = cityPlacementByCluster[id];
    const useOffsetPlacement = Boolean(placement?.enabled);
    const hasManualPlacement =
      typeof placement?.latitude === 'number' &&
      Number.isFinite(placement.latitude) &&
      typeof placement?.longitude === 'number' &&
      Number.isFinite(placement.longitude);
    const centerPos = useOffsetPlacement
      ? hasManualPlacement
        ? latLngToVector3(placement!.latitude as number, placement!.longitude as number, radius)
        : originalCenterPos
            .clone()
            .addScaledVector(east, 0.16)
            .normalize()
            .multiplyScalar(radius)
      : originalCenterPos;

    if (useOffsetPlacement) {
      links.push({
        clusterId: id,
        start: originalCenterPos.clone().normalize().multiplyScalar(radius * 0.996),
        end: centerPos.clone().normalize().multiplyScalar(radius * 0.996),
      });
    }

    const scaleMult = valueToScaleMult(scaleByCluster[id] ?? DEFAULT_SCALE_VALUE);
    const thumbHeight = BASE_H * scaleMult;
    const gapX = BASE_GAP_X * scaleMult;
    const gapY = BASE_GAP_Y * scaleMult;
    const rows = Math.ceil(sorted.length / ITEMS_PER_LANE);
    const laneHalfHeight = (rows * thumbHeight + Math.max(0, rows - 1) * gapY) / 2;

    for (let row = 0; row < rows; row += 1) {
      const rowStart = row * ITEMS_PER_LANE;
      const rowVideos = sorted.slice(rowStart, rowStart + ITEMS_PER_LANE);
      const widths = rowVideos.map((video) => thumbHeight * getAspectRatioValue(video));
      const totalRowWidth = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * gapX;
      let xCursor = -totalRowWidth / 2;
      const yOffset = ((rows - 1) * (thumbHeight + gapY)) / 2 - row * (thumbHeight + gapY);

      rowVideos.forEach((video, idx) => {
        const width = widths[idx];
        const xCenter = xCursor + width / 2;
        xCursor += width + gapX;

        const worldPos = centerPos
          .clone()
          .addScaledVector(east, xCenter)
          .addScaledVector(north, yOffset)
          .normalize()
          .multiplyScalar(radius);

        placed.push({
          video,
          position: worldPos,
          width,
          height: thumbHeight,
          clusterId: id,
        });
      });
    }

    const label = sorted[0].location.stateOrRegion || sorted[0].location.country || 'Location';
    const sliderAnchor = centerPos
      .clone()
      .addScaledVector(north, -(laneHalfHeight + 0.065))
      .normalize()
      .multiplyScalar(radius * 1.02);
    clusters.push({ id, label, sliderAnchor, videoIds: sorted.map((video) => video.id) });
  }
  return { placed, clusters, links };
}

function VideoThumb({
  video,
  position,
  width,
  height,
  selected,
  clusterId,
  hidden,
  onHoverIn,
  onHoverOut,
  onClick,
  onGlobeInteract,
}: {
  video: Video;
  position: THREE.Vector3;
  width: number;
  height: number;
  selected: boolean;
  clusterId: string;
  hidden?: boolean;
  onHoverIn: (clusterId: string) => void;
  onHoverOut: (clusterId: string) => void;
  onClick: () => void;
  onGlobeInteract?: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const darkOverlayRef = useRef<THREE.Mesh>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [hovered, setHovered] = useState(false);
  const hoverMixRef = useRef(0);

  useEffect(() => {
    if (!video.thumbnailPath) return;
    const loader = new THREE.TextureLoader();
    let tex: THREE.Texture | null = null;
    loader.load(
      video.thumbnailPath,
      (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        tex = loaded;
        setTexture(loaded);
      },
      undefined,
      () => setTexture(null)
    );
    return () => tex?.dispose();
  }, [video.thumbnailPath]);

  useFrame(({ camera }) => {
    const mesh = meshRef.current;
    if (!mesh || hidden) return;
    mesh.quaternion.copy(camera.quaternion);

    // Smooth hover: thumbnail subtly recedes and darkens before click.
    const targetHover = hovered ? 1 : 0;
    hoverMixRef.current = THREE.MathUtils.lerp(hoverMixRef.current, targetHover, 0.16);
    const mix = hoverMixRef.current;

    const retreat = 0.02 * mix;
    const retreatPos = position.clone().multiplyScalar(1 - retreat);
    mesh.position.copy(retreatPos);
    mesh.scale.setScalar(1 - 0.04 * mix);

    if (darkOverlayRef.current) {
      const overlayMat = darkOverlayRef.current.material as THREE.MeshBasicMaterial;
      overlayMat.opacity = (selected ? 0.28 : 0.0) + 0.16 * mix;
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={position}
      visible={!hidden}
      renderOrder={12}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHoverIn(clusterId);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        onHoverOut(clusterId);
        document.body.style.cursor = 'default';
      }}
      onPointerDown={(e) => {
        onGlobeInteract?.();
        e.stopPropagation();
      }}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        map={texture}
        color="#ffffff"
        transparent
        opacity={selected ? 0.92 : 1}
        side={THREE.DoubleSide}
        depthWrite={false}
        toneMapped={false}
      />
      <mesh ref={darkOverlayRef} position={[0, 0, 0.0005]}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial
            color="#000000"
            transparent
            opacity={selected ? 0.28 : 0}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
      </mesh>
    </mesh>
  );
}

export function VideoOverlayLayer({
  videos,
  selectedId,
  onVideoClick,
  suppressControls = false,
  onRegionOpen,
  ownerMode = false,
  cityPlacementByCluster = {},
  placementTargetClusterId = null,
  onPlacementPick,
  clusteredTopView = false,
  clusteredSnapshotRequestId = 0,
  onGlobeStillsSnapshot,
}: VideoOverlayLayerProps) {
  const pauseGlobeSpin = useContext(GlobeSpinPauseContext);
  const groupRef = useRef<THREE.Group>(null);
  const lastSnapshotIdRef = useRef(-1);
  const { camera, gl } = useThree();
  const [scaleByCluster, setScaleByCluster] = useState<Record<string, number>>({});
  const saveTimeoutByCluster = useRef<Record<string, number>>({});
  const { placed: placedVideos, clusters, links } = useMemo(
    () => layout(videos, scaleByCluster, cityPlacementByCluster, 1.08),
    [videos, scaleByCluster, cityPlacementByCluster]
  );
  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);
  const clearHoverTimeout = useRef<number | null>(null);

  const activeCluster = useMemo(
    () => (hoveredClusterId ? clusters.find((cluster) => cluster.id === hoveredClusterId) ?? null : null),
    [clusters, hoveredClusterId]
  );

  const handleHoverIn = (clusterId: string) => {
    if (clearHoverTimeout.current != null) {
      window.clearTimeout(clearHoverTimeout.current);
      clearHoverTimeout.current = null;
    }
    setHoveredClusterId(clusterId);
  };

  const handleHoverOut = (clusterId: string) => {
    clearHoverTimeout.current = window.setTimeout(() => {
      setHoveredClusterId((prev) => (prev === clusterId ? null : prev));
    }, 1500);
  };

  useEffect(() => {
    if (suppressControls) {
      setHoveredClusterId(null);
    }
  }, [suppressControls]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchPortfolioClusterScales();
        if (!cancelled) setScaleByCluster(rows);
      } catch {
        if (!cancelled) setScaleByCluster({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (clearHoverTimeout.current != null) {
        window.clearTimeout(clearHoverTimeout.current);
      }
      Object.values(saveTimeoutByCluster.current).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const updateScaleForCluster = (clusterId: string, value: number) => {
    setScaleByCluster((prev) => ({ ...prev, [clusterId]: value }));
    if (!ownerMode) return;
    const prevTimeout = saveTimeoutByCluster.current[clusterId];
    if (prevTimeout != null) window.clearTimeout(prevTimeout);
    saveTimeoutByCluster.current[clusterId] = window.setTimeout(() => {
      void saveOwnerClusterScale(clusterId, value);
    }, 250);
  };

  useFrame(() => {
    if (!onGlobeStillsSnapshot) return;
    if (clusteredSnapshotRequestId === lastSnapshotIdRef.current) return;
    lastSnapshotIdRef.current = clusteredSnapshotRequestId;
    const g = groupRef.current;
    if (!g) return;
    const rect = gl.domElement.getBoundingClientRect();
    const pixelH = Math.min(96, Math.max(44, rect.height * 0.082));
    const map: Record<string, ThumbRect> = {};
    for (const pv of placedVideos) {
      const world = pv.position.clone().applyMatrix4(g.matrixWorld);
      world.project(camera);
      const cx = (world.x * 0.5 + 0.5) * rect.width + rect.left;
      const cy = (-world.y * 0.5 + 0.5) * rect.height + rect.top;
      const ar = getAspectRatioValue(pv.video);
      const pixelW = pixelH * ar;
      map[pv.video.id] = {
        left: cx - pixelW / 2,
        top: cy - pixelH / 2,
        width: pixelW,
        height: pixelH,
      };
    }
    onGlobeStillsSnapshot(map);
  });

  const overlayUiBlocked = suppressControls || clusteredTopView;

  return (
    <group ref={groupRef}>
      {placedVideos.map(({ video, position, width, height, clusterId }) => (
        <VideoThumb
          key={video.id}
          video={video}
          position={position}
          width={width}
          height={height}
          selected={selectedId === video.id}
          clusterId={clusterId}
          hidden={clusteredTopView}
          onHoverIn={handleHoverIn}
          onHoverOut={handleHoverOut}
          onGlobeInteract={pauseGlobeSpin ?? undefined}
          onClick={() => {
            setHoveredClusterId(null);
            onVideoClick(video);
          }}
        />
      ))}
      {activeCluster && !overlayUiBlocked && (
        <Html position={activeCluster.sliderAnchor.toArray() as [number, number, number]} center>
          <div
            onPointerDown={() => pauseGlobeSpin?.()}
            style={{
              display: 'grid',
              justifyItems: 'center',
              gap: '4px',
              pointerEvents: 'auto',
              userSelect: 'none',
            }}
          >
            <span
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontSize: '13px',
                fontWeight: 300,
                letterSpacing: '0.06em',
                color: 'rgba(255, 252, 248, 0.9)',
                textShadow: '0 0 10px rgba(0,0,0,0.24), 0 0 4px rgba(0,0,0,0.16)',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                pointerEvents: 'auto',
              }}
              onClick={() =>
                onRegionOpen?.({
                  regionName: activeCluster.label,
                  videoIds: activeCluster.videoIds,
                  clusterId: activeCluster.id,
                })
              }
            >
              {activeCluster.label}
            </span>
            {ownerMode && (
              <div style={{ pointerEvents: 'auto' }}>
                <CountryScaleSlider
                  value={scaleByCluster[activeCluster.id] ?? DEFAULT_SCALE_VALUE}
                  onChange={(next) => updateScaleForCluster(activeCluster.id, next)}
                  opacity={0.95}
                />
              </div>
            )}
          </div>
        </Html>
      )}
      {!clusteredTopView &&
        links.map((link) => (
          <line
            key={`city-link-${link.clusterId}-${link.start.x.toFixed(5)}-${link.start.y.toFixed(5)}-${link.start.z.toFixed(5)}-${link.end.x.toFixed(5)}-${link.end.y.toFixed(5)}-${link.end.z.toFixed(5)}`}
            ref={(obj) => {
              if (obj) (obj as unknown as THREE.Line).renderOrder = 2;
            }}
          >
            <bufferGeometry
              attach="geometry"
              onUpdate={(geometry) => {
                const g = geometry as THREE.BufferGeometry;
                g.setFromPoints([link.start, link.end]);
                g.computeBoundingSphere();
              }}
            />
            <lineBasicMaterial
              attach="material"
              color="#f4f4f4"
              transparent
              opacity={0.8}
              depthWrite={false}
              toneMapped={false}
            />
          </line>
        ))}
      {ownerMode && placementTargetClusterId && onPlacementPick && !clusteredTopView && (
        <>
          <mesh
            onPointerDown={(event) => {
              pauseGlobeSpin?.();
              event.stopPropagation();
              const worldPoint = event.point.clone().normalize().multiplyScalar(1.08);
              const ll = vectorToLatLng(worldPoint);
              onPlacementPick(placementTargetClusterId, ll);
            }}
          >
            <sphereGeometry args={[1.08, 48, 48]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Html position={[0, 1.45, 0]} center>
            <div
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(8,8,10,0.72)',
                color: 'rgba(245,245,245,0.92)',
                fontSize: '12px',
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
              }}
            >
              Click the globe to set new portfolio placement
            </div>
          </Html>
        </>
      )}
    </group>
  );
}
