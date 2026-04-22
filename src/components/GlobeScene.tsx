/**
 * GlobeScene — Google Earth-style 3D globe with layered rendering.
 * Optional login fly-in from deep space (stars + nebula veils).
 * Globe keeps rotating continuously during normal interaction.
 */

import { createContext, useRef, useState, useEffect, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useTexture, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import * as THREE from 'three';
import { CinematicLoginFlyIn } from './CinematicLoginFlyIn';
import { GlobeZoomResetDot } from './GlobeZoomResetDot';

const EARTH_RADIUS = 1;
const INITIAL_GLOBE_SCALE = 0.82; // slightly smaller than original, but larger than 0.75
const MIN_DIST = 1.5;
const MAX_DIST = 4;

/** Screen-space shift amounts (world units along camera right / down), not fixed world X/Y — stays bottom-right as globe spins. */
const ARTIST_PANEL_SHIFT_RIGHT = 0.26;
const ARTIST_PANEL_SHIFT_DOWN = 0.22;
const MEDIA_PANEL_SHIFT_RIGHT = 0.14;
const CHAT_PANEL_SHIFT_LEFT = 0.22;
const CHAT_PANEL_SHIFT_UP = 0.18;

const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _shiftTarget = new THREE.Vector3();

const EARTH_URL = 'https://cdn.jsdelivr.net/npm/three-globe@2.41.0/example/img/earth-blue-marble.jpg';

/** Pause auto-rotate (e.g. after globe interaction); used by overlays. */
export const GlobeSpinPauseContext = createContext<(() => void) | null>(null);

/** Pause after interaction or after closing the still panel, before auto-rotate ramps back on. */
const AUTO_ROTATE_PAUSE_MS = 2000;
const DEFAULT_AUTO_ROTATE_SPEED = 0.2;
const AUTO_ROTATE_RAMP_LAMBDA = 3.8;

function NebulaClouds() {
  const positions: [number, number, number][] = [
    [80, 40, -60],
    [-70, -30, 50],
    [50, -60, -40],
    [-40, 50, 70],
  ];
  return (
    <group>
      {positions.map((pos, i) => (
        <mesh key={i} position={pos} frustumCulled={false}>
          <sphereGeometry args={[4 + i * 0.5, 16, 16]} />
          <meshBasicMaterial
            color={i % 2 === 0 ? '#1a1a2e' : '#16213e'}
            transparent
            opacity={0.06}
            depthWrite={false}
            depthTest={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

function GalaxyVeils() {
  const blobs: { pos: [number, number, number]; scale: number; color: string }[] = [
    { pos: [120, -35, 80], scale: 28, color: '#0d1117' },
    { pos: [-95, 45, -110], scale: 35, color: '#12182a' },
    { pos: [40, 90, -75], scale: 22, color: '#151b2e' },
  ];
  return (
    <group>
      {blobs.map((b, i) => (
        <mesh key={i} position={b.pos} scale={[1, 0.35, 1]} frustumCulled={false}>
          <sphereGeometry args={[b.scale, 24, 24]} />
          <meshBasicMaterial
            color={b.color}
            transparent
            opacity={0.045}
            depthWrite={false}
            depthTest={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

interface GlobeSceneProps {
  children?: React.ReactNode;
  cinematicLoginFlyIn?: boolean;
  onCinematicLoginFlyInComplete?: () => void;
  /** While true (e.g. still detail open), auto-rotate stays off; no camera/globe reset. */
  detailOpen?: boolean;
  artistShiftActive?: boolean;
  mediaShiftActive?: boolean;
  chatShiftActive?: boolean;
}

export function GlobeScene({
  children,
  cinematicLoginFlyIn = false,
  onCinematicLoginFlyInComplete,
  detailOpen = false,
  artistShiftActive = false,
  mediaShiftActive = false,
  chatShiftActive = false,
}: GlobeSceneProps) {
  const earthTexture = useTexture(EARTH_URL);
  const { gl } = useThree();
  const [autoRotate] = useState(true);
  const controlsRef = useRef<OrbitControlsType>(null);
  const globeGroupRef = useRef<THREE.Group>(null);
  const cancelZoomResetAnimationRef = useRef<(() => void) | null>(null);
  const registerZoomResetCancel = useCallback((fn: (() => void) | null) => {
    cancelZoomResetAnimationRef.current = fn;
  }, []);
  const autoRotatePauseUntilRef = useRef(0);
  const autoRotateSpeedInitRef = useRef(false);

  const pauseGlobeAutoRotate = useCallback(() => {
    autoRotatePauseUntilRef.current = performance.now() + AUTO_ROTATE_PAUSE_MS;
  }, []);

  useEffect(() => {
    if (!cinematicLoginFlyIn) {
      autoRotateSpeedInitRef.current = false;
    }
  }, [cinematicLoginFlyIn]);

  useEffect(() => {
    const el = gl.domElement;
    const onPointerDown = () => pauseGlobeAutoRotate();
    el.addEventListener('pointerdown', onPointerDown);
    return () => el.removeEventListener('pointerdown', onPointerDown);
  }, [gl, pauseGlobeAutoRotate]);

  const detailWasOpenRef = useRef(false);
  /** After closing the still panel only: wait, then ramp spin back (no camera move). */
  useEffect(() => {
    if (detailOpen) {
      detailWasOpenRef.current = true;
      return;
    }
    if (detailWasOpenRef.current) {
      detailWasOpenRef.current = false;
      autoRotatePauseUntilRef.current = performance.now() + AUTO_ROTATE_PAUSE_MS;
    }
  }, [detailOpen]);

  useFrame(({ camera }, delta) => {
    const controls = controlsRef.current;
    if (controls && autoRotate && !cinematicLoginFlyIn) {
      if (!autoRotateSpeedInitRef.current) {
        autoRotateSpeedInitRef.current = true;
        controls.autoRotateSpeed = DEFAULT_AUTO_ROTATE_SPEED;
      }
      const now = performance.now();
      if (detailOpen || now < autoRotatePauseUntilRef.current) {
        controls.autoRotateSpeed = 0;
      } else {
        controls.autoRotateSpeed = THREE.MathUtils.damp(
          controls.autoRotateSpeed,
          DEFAULT_AUTO_ROTATE_SPEED,
          AUTO_ROTATE_RAMP_LAMBDA,
          delta
        );
      }
    }

    const group = globeGroupRef.current;
    if (!group) return;
    _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    _shiftTarget.set(0, 0, 0);
    if (artistShiftActive) {
      _shiftTarget.addScaledVector(_camRight, ARTIST_PANEL_SHIFT_RIGHT);
      _shiftTarget.addScaledVector(_camUp, -ARTIST_PANEL_SHIFT_DOWN);
    }
    if (mediaShiftActive) {
      _shiftTarget.addScaledVector(_camRight, MEDIA_PANEL_SHIFT_RIGHT);
    }
    if (chatShiftActive) {
      _shiftTarget.addScaledVector(_camRight, -CHAT_PANEL_SHIFT_LEFT);
      _shiftTarget.addScaledVector(_camUp, CHAT_PANEL_SHIFT_UP);
    }
    const dist = group.position.distanceTo(_shiftTarget);
    // Ease-out style: quicker at first, then a gentler final settle (less mechanical than fixed lerp).
    const lambda = dist > 0.04 ? 5.2 : 2.4;
    group.position.x = THREE.MathUtils.damp(group.position.x, _shiftTarget.x, lambda, delta);
    group.position.y = THREE.MathUtils.damp(group.position.y, _shiftTarget.y, lambda, delta);
    group.position.z = THREE.MathUtils.damp(group.position.z, _shiftTarget.z, lambda, delta);
  });

  return (
    <GlobeSpinPauseContext.Provider value={pauseGlobeAutoRotate}>
      <Stars
        radius={200}
        depth={100}
        count={3500}
        factor={10}
        saturation={0.12}
        fade
        speed={0.12}
      />
      <NebulaClouds />
      <GalaxyVeils />
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 4, 4]} intensity={1.1} />
      <directionalLight position={[-2, 2, 2]} intensity={0.35} />
      <pointLight position={[5, 5, 5]} intensity={0.4} distance={8} decay={2} />

      <group ref={globeGroupRef} scale={[INITIAL_GLOBE_SCALE, INITIAL_GLOBE_SCALE, INITIAL_GLOBE_SCALE]}>
        <mesh>
          <sphereGeometry args={[EARTH_RADIUS, 72, 72]} />
          <meshStandardMaterial map={earthTexture} roughness={0.75} metalness={0.05} />
        </mesh>

        <mesh>
          <sphereGeometry args={[EARTH_RADIUS * 1.018, 64, 64]} />
          <meshBasicMaterial
            color="#87ceeb"
            transparent
            opacity={0.12}
            depthWrite={false}
            side={THREE.BackSide}
          />
        </mesh>
        <mesh>
          <sphereGeometry args={[EARTH_RADIUS * 1.012, 64, 64]} />
          <meshBasicMaterial
            color="#b8d4e8"
            transparent
            opacity={0.08}
            depthWrite={false}
            side={THREE.FrontSide}
          />
        </mesh>
        {children}
      </group>

      <OrbitControls
        ref={controlsRef}
        onStart={() => cancelZoomResetAnimationRef.current?.()}
        enabled={!cinematicLoginFlyIn}
        enablePan={false}
        minDistance={MIN_DIST}
        maxDistance={MAX_DIST}
        enableDamping
        dampingFactor={0.04}
        autoRotate={autoRotate && !cinematicLoginFlyIn}
      />

      {/* After OrbitControls so useFrame runs after controls and wins each tick */}
      <CinematicLoginFlyIn
        active={cinematicLoginFlyIn}
        onComplete={onCinematicLoginFlyInComplete ?? (() => {})}
        controlsRef={controlsRef}
      />

      <GlobeZoomResetDot
        controlsRef={controlsRef}
        disabled={cinematicLoginFlyIn}
        onRegisterCancel={registerZoomResetCancel}
      />
    </GlobeSpinPauseContext.Provider>
  );
}

export { MIN_DIST, MAX_DIST };
