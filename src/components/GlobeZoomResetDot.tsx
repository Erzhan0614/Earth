import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import * as THREE from 'three';
import styles from './GlobeZoomResetDot.module.css';

/** Must match `Canvas` camera in App: `camera={{ position: [0, 0, 2.8], ... }}` with target at origin. */
export const DEFAULT_ORBIT_CAMERA_DISTANCE = 2.8;

/** Hysteresis: avoids flicker when distance hovers near default while zooming. */
const SHOW_WHEN_DIFF_GT = 0.16;
const HIDE_WHEN_DIFF_LT = 0.085;

/** Same feel as globe panel shift in GlobeScene (ease-out damp). */
const ZOOM_DAMP_FAST = 5.2;
const ZOOM_DAMP_SLOW = 2.4;
const ZOOM_DAMP_GAP_THRESHOLD = 0.12;
const ZOOM_SNAP_EPS = 0.004;

const _dir = new THREE.Vector3();
const _pos = new THREE.Vector3();

/** R3F canvas children must not return DOM/portals — attach UI in layout effect and return null. */
export function GlobeZoomResetDot({
  controlsRef,
  disabled = false,
  onRegisterCancel,
}: {
  controlsRef: React.RefObject<OrbitControlsType | null>;
  disabled?: boolean;
  /** GlobeScene wires this to OrbitControls `onStart` so user drag / wheel cancels reset animation (orbit stays user-controlled). */
  onRegisterCancel?: (cancel: (() => void) | null) => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const shownRef = useRef(false);
  const zoomResetAnimatingRef = useRef(false);

  useLayoutEffect(() => {
    const cancel = () => {
      zoomResetAnimatingRef.current = false;
    };
    onRegisterCancel?.(cancel);
    return () => onRegisterCancel?.(null);
  }, [onRegisterCancel]);

  useLayoutEffect(() => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = styles.dot;
    btn.hidden = true;
    btn.setAttribute('aria-label', 'Reset globe zoom');
    btn.style.pointerEvents = 'none';
    document.body.appendChild(btn);
    btnRef.current = btn;

    const onClick = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      zoomResetAnimatingRef.current = true;
    };
    btn.addEventListener('click', onClick);

    return () => {
      btn.removeEventListener('click', onClick);
      btnRef.current = null;
      btn.remove();
    };
  }, []);

  useFrame((_, delta) => {
    if (disabled) {
      zoomResetAnimatingRef.current = false;
    }

    const controls = controlsRef.current;
    if (!disabled && controls && zoomResetAnimatingRef.current) {
      const cam = controls.object;
      const target = controls.target;
      const len = cam.position.distanceTo(target);
      if (!Number.isFinite(len) || len < 1e-6) {
        zoomResetAnimatingRef.current = false;
      } else {
        const gap = Math.abs(len - DEFAULT_ORBIT_CAMERA_DISTANCE);
        const lambda = gap > ZOOM_DAMP_GAP_THRESHOLD ? ZOOM_DAMP_FAST : ZOOM_DAMP_SLOW;
        const nextLen = THREE.MathUtils.damp(len, DEFAULT_ORBIT_CAMERA_DISTANCE, lambda, delta);
        _dir.copy(cam.position).sub(target);
        _dir.normalize();
        _pos.copy(target).addScaledVector(_dir, nextLen);
        cam.position.copy(_pos);
        controls.update();
        if (Math.abs(nextLen - DEFAULT_ORBIT_CAMERA_DISTANCE) < ZOOM_SNAP_EPS) {
          _dir.copy(cam.position).sub(target);
          _dir.normalize();
          _pos.copy(target).addScaledVector(_dir, DEFAULT_ORBIT_CAMERA_DISTANCE);
          cam.position.copy(_pos);
          controls.update();
          zoomResetAnimatingRef.current = false;
        }
      }
    }

    const btn = btnRef.current;
    if (!btn) return;

    if (disabled) {
      if (btn.hidden === false) {
        btn.hidden = true;
        btn.style.pointerEvents = 'none';
      }
      return;
    }

    if (!controls) return;

    const dist = controls.object.position.distanceTo(controls.target);
    if (!Number.isFinite(dist)) return;

    const diff = Math.abs(dist - DEFAULT_ORBIT_CAMERA_DISTANCE);

    if (!shownRef.current) {
      if (diff > SHOW_WHEN_DIFF_GT) shownRef.current = true;
    } else {
      if (diff < HIDE_WHEN_DIFF_LT) shownRef.current = false;
    }

    const show = shownRef.current;
    const wantHidden = !show;
    if (btn.hidden !== wantHidden) {
      btn.hidden = wantHidden;
      btn.style.pointerEvents = show ? 'auto' : 'none';
    }
  });

  return null;
}
