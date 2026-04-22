/**
 * GlobeLabels — Quiet white premium map annotations.
 * Progressive city density by zoom. Viewport-aware. Grid anti-clutter.
 */

import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  CONTINENTS,
  OCEANS,
  COUNTRIES,
  CITIES,
  type GlobeLabel,
} from '../data/globeLabels';

const LABEL_RADIUS = 1.008;

const DIST_FAR = 3.2;
const DIST_MID = 2.6;
const DIST_CITY_0 = 2.0;   // first city level: importance 5 only
const DIST_CITY_1 = 1.85;  // + importance 4
const DIST_CITY_2 = 1.7;   // + importance 3
const DIST_CITY_3 = 1.6;   // + importance 2
const DIST_CITY_4 = 1.55;  // + importance 1

const MIN_DOT_FRONT = 0.08;

function latLngToVector3(lat: number, lng: number, r: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function getCellKey(lat: number, lng: number, cellSizeDeg: number): string {
  const cx = Math.floor(lng / cellSizeDeg);
  const cy = Math.floor(lat / cellSizeDeg);
  return `${cx},${cy}`;
}

function filterCitiesByZoomAndViewport(
  cities: GlobeLabel[],
  distance: number,
  viewDir: THREE.Vector3,
  maxCount: number
): GlobeLabel[] {
  let minImportance = 6;
  if (distance <= DIST_CITY_4) minImportance = 1;
  else if (distance <= DIST_CITY_3) minImportance = 2;
  else if (distance <= DIST_CITY_2) minImportance = 3;
  else if (distance <= DIST_CITY_1) minImportance = 4;
  else if (distance <= DIST_CITY_0) minImportance = 5;
  else return [];

  const filtered: Array<{ label: GlobeLabel; dot: number }> = [];
  for (const c of cities) {
    const imp = c.importance ?? 5;
    if (imp < minImportance) continue;
    const pos = latLngToVector3(c.lat, c.lng, 1);
    const dot = pos.clone().normalize().dot(viewDir);
    if (dot <= MIN_DOT_FRONT) continue;
    filtered.push({ label: c, dot });
  }

  filtered.sort((a, b) => {
    const impA = a.label.importance ?? 5;
    const impB = b.label.importance ?? 5;
    if (impB !== impA) return impB - impA;
    return b.dot - a.dot;
  });

  const cellSize = distance > DIST_CITY_2 ? 12 : distance > DIST_CITY_1 ? 8 : distance > DIST_CITY_0 ? 6 : 4;
  const used = new Set<string>();
  const result: GlobeLabel[] = [];
  for (const { label } of filtered) {
    if (result.length >= maxCount) break;
    const key = getCellKey(label.lat, label.lng, cellSize);
    if (used.has(key)) continue;
    used.add(key);
    result.push(label);
  }
  return result;
}

function GlobeLabelNode({
  label,
  pos,
  baseOpacity,
  fontSize,
}: {
  label: GlobeLabel;
  pos: THREE.Vector3;
  baseOpacity: number;
  fontSize: number;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useFrame(({ camera }) => {
    const span = spanRef.current;
    if (!span) return;

    const anchorDir = pos.clone().normalize();
    const viewDir = camera.position.clone().normalize();
    const dot = anchorDir.dot(viewDir);

    let alpha = 0;
    if (dot <= MIN_DOT_FRONT) alpha = 0;
    else {
      const facing = Math.min(1, Math.pow(dot, 0.55));
      alpha = facing * baseOpacity;
    }

    span.style.opacity = String(alpha);
    span.style.visibility = alpha > 0.015 ? 'visible' : 'hidden';
  });

  return (
    <group position={pos}>
      <Html
        center
        distanceFactor={4.5}
        pointerEvents="none"
        wrapperClass="globe-label-node"
        style={{
          background: 'transparent',
          backgroundColor: 'transparent',
          padding: 0,
          margin: 0,
          border: 'none',
          boxShadow: 'none',
          outline: 'none',
          pointerEvents: 'none',
          userSelect: 'none',
          touchAction: 'none',
        }}
      >
        <span
          ref={spanRef}
          style={{
            fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontSize: `${fontSize}px`,
            fontWeight: 300,
            letterSpacing: '0.06em',
            color: 'rgba(255, 252, 248, 0.88)',
            whiteSpace: 'nowrap',
            opacity: 0,
            background: 'none',
            textShadow: '0 0 10px rgba(0,0,0,0.2), 0 0 4px rgba(0,0,0,0.15)',
            pointerEvents: 'none',
          }}
        >
          {label.name}
        </span>
      </Html>
    </group>
  );
}

interface GlobeLabelsProps {
  showContinents?: boolean;
  showCountries?: boolean;
  showCities?: boolean;
}

export function GlobeLabels({
  showContinents = true,
  showCountries = true,
  showCities = true,
}: GlobeLabelsProps = {}) {
  const distanceRef = useRef(2.8);
  const viewDirRef = useRef(new THREE.Vector3(0, 0, 1));
  const prevIdsRef = useRef('');
  const [zone, setZone] = useState<'far' | 'mid' | 'near' | 'city'>('mid');
  const [visibleCities, setVisibleCities] = useState<GlobeLabel[]>([]);

  useFrame(({ camera }) => {
    const d = camera.position.length();
    viewDirRef.current.copy(camera.position).normalize();
    const prev = distanceRef.current;
    distanceRef.current = d;

    const prevZone = prev > DIST_FAR ? 'far' : prev > DIST_MID ? 'mid' : prev > DIST_CITY_0 ? 'near' : 'city';
    const newZone = d > DIST_FAR ? 'far' : d > DIST_MID ? 'mid' : d > DIST_CITY_0 ? 'near' : 'city';

    if (prevZone !== newZone) setZone(newZone);

    if (showCities && d <= DIST_CITY_0) {
      const maxCities = d <= DIST_CITY_4 ? 80 : d <= DIST_CITY_3 ? 50 : d <= DIST_CITY_2 ? 35 : d <= DIST_CITY_1 ? 25 : 15;
      const cities = filterCitiesByZoomAndViewport(
        CITIES,
        d,
        viewDirRef.current,
        maxCities
      );
      const ids = cities.map((c) => c.id).join(',');
      if (prevIdsRef.current !== ids) {
        prevIdsRef.current = ids;
        setVisibleCities(cities);
      }
    } else {
      if (prevIdsRef.current !== '') {
        prevIdsRef.current = '';
        setVisibleCities([]);
      }
    }
  });

  const d = distanceRef.current;
  const citiesByZoom = d <= DIST_CITY_0;
  const citiesToRender = showCities && citiesByZoom ? visibleCities : [];

  return (
    <group>
      {showContinents && zone === 'far' && (
        <>
          {CONTINENTS.map((l) => (
            <GlobeLabelNode
              key={l.id}
              label={l}
              pos={latLngToVector3(l.lat, l.lng, LABEL_RADIUS)}
              baseOpacity={0.48}
              fontSize={7}
            />
          ))}
          {OCEANS.map((l) => (
            <GlobeLabelNode
              key={l.id}
              label={l}
              pos={latLngToVector3(l.lat, l.lng, LABEL_RADIUS)}
              baseOpacity={0.4}
              fontSize={6}
            />
          ))}
        </>
      )}
      {showCountries && zone === 'mid' &&
        COUNTRIES.map((l) => (
          <GlobeLabelNode
            key={l.id}
            label={l}
            pos={latLngToVector3(l.lat, l.lng, LABEL_RADIUS)}
            baseOpacity={0.52}
            fontSize={6}
          />
        ))}
      {citiesToRender.map((l) => (
        <GlobeLabelNode
          key={l.id}
          label={l}
          pos={latLngToVector3(l.lat, l.lng, LABEL_RADIUS)}
          baseOpacity={0.5}
          fontSize={5}
        />
      ))}
    </group>
  );
}
