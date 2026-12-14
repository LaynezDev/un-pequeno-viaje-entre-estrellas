import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { createPrincipitoCutoutTextures } from './principitoCanvasTextures';
import {
  invitationConfig,
  getCharacterPlanetTransform,
} from '../config/invitationConfig';

interface CharactersProps {
  currentPlanetIndex: number;
  reducedMotion?: boolean;
  isFocused?: boolean;
  liveWorldPosRef?: React.MutableRefObject<THREE.Vector3>;
}

export const LittlePrinceAndFox: React.FC<CharactersProps> = ({
  currentPlanetIndex,
  reducedMotion = false,
  isFocused = false,
  liveWorldPosRef,
}) => {
  const initialTransform = useMemo(
    () =>
      getCharacterPlanetTransform(
        invitationConfig.planets[currentPlanetIndex] ??
          invitationConfig.planets[0]
      ),
    []
  );

  const rootGroupRef = useRef<THREE.Group>(null);
  const postureGroupRef = useRef<THREE.Group>(null);
  const jumpTrailRef = useRef<THREE.Group>(null);
  const princeCutoutRef = useRef<THREE.Mesh>(null);
  const foxCutoutRef = useRef<THREE.Mesh>(null);

  const cutoutTextures = useMemo(() => createPrincipitoCutoutTextures(), []);

  useEffect(() => {
    return () => {
      cutoutTextures.dispose();
    };
  }, [cutoutTextures]);

  // Animated state for continuous 3D interplanetary jump
  const animatedBasePos = useRef(
    new THREE.Vector3(...initialTransform.position)
  );
  const animatedScale = useRef({ value: initialTransform.scale });
  const jumpState = useRef({
    arcHeight: 0,
    crouchY: 0,
    tiltX: 0,
    tiltZ: 0,
    inAir: 0,
  });
  const prevPlanetIdx = useRef(currentPlanetIndex);

  // Trail breadcrumbs in world space during jumps
  const trailPositions = useRef<THREE.Vector3[]>(
    Array.from(
      { length: 12 },
      () => new THREE.Vector3(...initialTransform.position)
    )
  );

  // Trigger continuous 3D parabolic jump whenever currentPlanetIndex changes
  useEffect(() => {
    const targetPlanet =
      invitationConfig.planets[currentPlanetIndex] ??
      invitationConfig.planets[0];
    const dest = getCharacterPlanetTransform(targetPlanet);

    if (prevPlanetIdx.current === currentPlanetIndex) {
      animatedBasePos.current.set(...dest.position);
      animatedScale.current.value = dest.scale;
      if (liveWorldPosRef) {
        liveWorldPosRef.current.set(...dest.position);
      }
      return;
    }

    const fromPlanet =
      invitationConfig.planets[prevPlanetIdx.current] ??
      invitationConfig.planets[0];
    prevPlanetIdx.current = currentPlanetIndex;

    gsap.killTweensOf(animatedBasePos.current);
    gsap.killTweensOf(animatedScale.current);
    gsap.killTweensOf(jumpState.current);

    if (reducedMotion) {
      gsap.to(animatedBasePos.current, {
        x: dest.position[0],
        y: dest.position[1],
        z: dest.position[2],
        duration: 1.4,
        ease: 'power2.inOut',
      });
      gsap.to(animatedScale.current, {
        value: dest.scale,
        duration: 1.4,
        ease: 'power2.inOut',
      });
      return;
    }

    const dx = dest.position[0] - fromPlanet.position[0];
    const flightDuration = 3.5;

    const tl = gsap.timeline();

    // 1. Anticipation crouch on the current planet (0.0s -> 0.42s)
    tl.to(jumpState.current, {
      crouchY: -0.14,
      tiltX: 0.14,
      duration: 0.42,
      ease: 'power2.out',
    });

    // 2. Launch into parabolic starlight leap (0.42s -> 3.92s)
    tl.to(
      animatedBasePos.current,
      {
        x: dest.position[0],
        y: dest.position[1],
        z: dest.position[2],
        duration: flightDuration,
        ease: 'power2.inOut',
      },
      0.42
    );

    tl.to(
      animatedScale.current,
      {
        value: dest.scale,
        duration: flightDuration,
        ease: 'power2.inOut',
      },
      0.42
    );

    // Parabolic jump arc height + mid-air posture
    tl.to(
      jumpState.current,
      {
        crouchY: 0,
        arcHeight: 2.35,
        inAir: 1,
        tiltZ: dx >= 0 ? -0.15 : 0.15,
        tiltX: 0.18,
        duration: flightDuration * 0.48,
        ease: 'sine.out',
      },
      0.42
    ).to(
      jumpState.current,
      {
        arcHeight: 0,
        inAir: 0,
        tiltZ: 0,
        tiltX: 0,
        duration: flightDuration * 0.52,
        ease: 'sine.inOut',
      },
      0.42 + flightDuration * 0.48
    );

    // 3. Soft landing cushion on arrival planet (3.92s -> 4.35s)
    tl.to(jumpState.current, {
      crouchY: -0.1,
      duration: 0.18,
      ease: 'power2.out',
    }).to(jumpState.current, {
      crouchY: 0,
      duration: 0.28,
      ease: 'back.out(2)',
    });
  }, [currentPlanetIndex, reducedMotion, liveWorldPosRef]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const targetPlanet =
      invitationConfig.planets[currentPlanetIndex] ??
      invitationConfig.planets[0];
    const phase = targetPlanet.order * 1.7;

    // Match the planet's gentle floating bob when standing on it
    const bobAmplitude = isFocused ? 0.018 : 0.085;
    const planetBobY = reducedMotion
      ? 0
      : Math.sin(t * 0.65 + phase) *
        bobAmplitude *
        (1 - jumpState.current.inAir);

    const breatheY = reducedMotion
      ? 0
      : Math.sin(t * 1.5) * 0.016 * (1 - jumpState.current.inAir);

    const worldX = animatedBasePos.current.x;
    const worldY =
      animatedBasePos.current.y +
      planetBobY +
      breatheY +
      jumpState.current.crouchY +
      jumpState.current.arcHeight;
    const worldZ = animatedBasePos.current.z;

    if (rootGroupRef.current) {
      rootGroupRef.current.position.set(worldX, worldY, worldZ);
      const s = animatedScale.current.value;
      const stretchY = 1 - jumpState.current.crouchY * 0.45;
      const squashXZ = 1 + jumpState.current.crouchY * 0.25;
      rootGroupRef.current.scale.set(s * squashXZ, s * stretchY, s * squashXZ);
    }

    if (postureGroupRef.current) {
      postureGroupRef.current.rotation.x = 0.04 + jumpState.current.tiltX;
      postureGroupRef.current.rotation.z = -0.02 + jumpState.current.tiltZ;
    }

    if (liveWorldPosRef) {
      liveWorldPosRef.current.set(worldX, worldY, worldZ);
    }

    // Update stardust trail following the jump
    if (jumpTrailRef.current) {
      for (let i = trailPositions.current.length - 1; i > 0; i--) {
        trailPositions.current[i].lerp(trailPositions.current[i - 1], 0.38);
      }
      trailPositions.current[0].set(worldX, worldY + 0.25, worldZ);

      jumpTrailRef.current.children.forEach((starMesh, idx) => {
        const p = trailPositions.current[idx];
        if (!p) return;
        starMesh.position.copy(p);
        const visibleScale =
          jumpState.current.inAir *
          (1 - idx / trailPositions.current.length) *
          0.11;
        starMesh.scale.setScalar(Math.max(0.0001, visibleScale));
        starMesh.rotation.z = t * 2 + idx;
      });
    }

    if (reducedMotion) return;

    if (princeCutoutRef.current) {
      princeCutoutRef.current.rotation.z =
        Math.sin(t * 1.15) * (isFocused ? 0.018 : 0.028);
      princeCutoutRef.current.rotation.y =
        Math.sin(t * 0.75) * (isFocused ? 0.045 : 0.03);
    }
    if (foxCutoutRef.current) {
      foxCutoutRef.current.rotation.z =
        Math.sin(t * 1.35 + 1.1) * (isFocused ? 0.022 : 0.032);
      foxCutoutRef.current.rotation.y =
        Math.sin(t * 0.9 + 0.6) * (isFocused ? 0.05 : 0.035);
    }
  });

  return (
    <>
      {/* Stardust Jump Trail in World Space */}
      <group ref={jumpTrailRef}>
        {trailPositions.current.map((_, idx) => (
          <mesh key={idx} scale={0.0001}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color="#ffe484" />
          </mesh>
        ))}
      </group>

      {/* Main Character Group in World Space */}
      <group ref={rootGroupRef}>
        <group ref={postureGroupRef} rotation={[0.04, 0.05, -0.02]}>
          {/* Soft contact shadows grounding both cutout figures on the planet */}
          <mesh position={[-0.14, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.26, 20]} />
            <meshBasicMaterial
              color="#1a1410"
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0.31, 0.01, 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.17, 18]} />
            <meshBasicMaterial
              color="#1a1410"
              transparent
              opacity={0.26}
              depthWrite={false}
            />
          </mesh>

          {/* El Principito Canvas Cutout */}
          <mesh
            ref={princeCutoutRef}
            position={[-0.14, 0.56, 0.01]}
          >
            <planeGeometry args={[1.12 * cutoutTextures.princeAspect, 1.12]} />
            <meshStandardMaterial
              map={cutoutTextures.princeTexture}
              emissiveMap={cutoutTextures.princeTexture}
              emissive="#ffffff"
              emissiveIntensity={0.48}
              transparent
              alphaTest={0.05}
              roughness={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* El Zorro Canvas Cutout */}
          <mesh ref={foxCutoutRef} position={[0.31, 0.29, 0.08]}>
            <planeGeometry args={[0.58 * cutoutTextures.foxAspect, 0.58]} />
            <meshStandardMaterial
              map={cutoutTextures.foxTexture}
              emissiveMap={cutoutTextures.foxTexture}
              emissive="#ffffff"
              emissiveIntensity={0.48}
              transparent
              alphaTest={0.05}
              roughness={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      </group>
    </>
  );
};
