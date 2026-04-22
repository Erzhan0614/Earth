/**
 * StarfieldBackground — Subtle stars and galaxy elements behind the globe.
 * Renders in world space; shifts naturally as the camera orbits via OrbitControls.
 */

import { useMemo } from 'react';
import * as THREE from 'three';

const SPHERE_RADIUS = 100;
const STAR_COUNT = 3200;
const NEBULA_COUNT = 4;

function fibonacciSphere(count: number, radius: number): Float32Array {
  const positions = new Float32Array(count * 3);
  const phi = Math.PI * (3 - Math.sqrt(5)); // golden angle

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2; // -1 to 1
    const radiusAtY = Math.sqrt(1 - y * y);
    const theta = phi * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;
    positions[i * 3] = x * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = z * radius;
  }
  return positions;
}

function createStarTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.2, 'rgba(255,255,255,0.3)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function StarfieldBackground() {
  const starTexture = useMemo(() => createStarTexture(), []);

  const starGeometry = useMemo(() => {
    const positions = fibonacciSphere(STAR_COUNT, SPHERE_RADIUS);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }, []);

  const nebulaPositions = useMemo(() => {
    const positions: [number, number, number][] = [];
    const seed = (i: number) => ((i * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < NEBULA_COUNT; i++) {
      const phi = Math.acos(2 * seed(i) - 1);
      const theta = seed(i + 10) * Math.PI * 2;
      const r = SPHERE_RADIUS * 0.88;
      positions.push([
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta),
      ]);
    }
    return positions;
  }, []);

  return (
    <group renderOrder={-1}>
      <points geometry={starGeometry} frustumCulled={false} renderOrder={-2}>
        <pointsMaterial
          map={starTexture}
          size={2}
          sizeAttenuation={false}
          transparent
          opacity={0.45}
          depthWrite={false}
          depthTest={false}
          vertexColors={false}
          color="#e0e4ea"
        />
      </points>

      {nebulaPositions.map((pos, i) => (
        <mesh key={i} position={pos} frustumCulled={false}>
          <sphereGeometry args={[3 + i * 0.5, 16, 16]} />
          <meshBasicMaterial
            color={i % 2 === 0 ? '#1a1a2e' : '#16213e'}
            transparent
            opacity={0.04}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}
