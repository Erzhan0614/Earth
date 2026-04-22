/**
 * One-shot camera journey from deep space (stars / nebula) to the Earth globe.
 */

import { useRef, useLayoutEffect, useEffect } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import * as THREE from 'three';

const DURATION = 5.1;
const START_POS = new THREE.Vector3(2.5, 14, 58);
const END_POS = new THREE.Vector3(0, 0, 2.8);
const START_FOV = 56;
const END_FOV = 45;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

interface CinematicLoginFlyInProps {
  active: boolean;
  onComplete: () => void;
  controlsRef: React.RefObject<OrbitControlsType | null>;
}

export function CinematicLoginFlyIn({ active, onComplete, controlsRef }: CinematicLoginFlyInProps) {
  const { camera } = useThree();
  const startTime = useRef<number | null>(null);
  const completed = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) {
      startTime.current = null;
      completed.current = false;
    }
  }, [active]);

  useLayoutEffect(() => {
    if (!active) return;
    const p = camera as THREE.PerspectiveCamera;
    camera.position.copy(START_POS);
    camera.lookAt(0, 0, 0);
    if ('fov' in p) {
      p.fov = START_FOV;
      p.updateProjectionMatrix();
    }
    startTime.current = null;
    completed.current = false;
  }, [active, camera]);

  useFrame((state) => {
    if (!active || completed.current) return;

    if (startTime.current === null) {
      startTime.current = state.clock.elapsedTime;
    }

    const rawT = (state.clock.elapsedTime - startTime.current) / DURATION;
    const t = Math.min(1, rawT);
    const e = easeInOutCubic(t);

    camera.position.lerpVectors(START_POS, END_POS, e);
    camera.lookAt(0, 0, 0);

    const p = camera as THREE.PerspectiveCamera;
    if ('fov' in p) {
      p.fov = THREE.MathUtils.lerp(START_FOV, END_FOV, e);
      p.updateProjectionMatrix();
    }

    if (t >= 1) {
      completed.current = true;
      camera.position.copy(END_POS);
      camera.lookAt(0, 0, 0);
      p.fov = END_FOV;
      p.updateProjectionMatrix();
      controlsRef.current?.target.set(0, 0, 0);
      controlsRef.current?.update();
      onCompleteRef.current();
    }
  });

  return null;
}
