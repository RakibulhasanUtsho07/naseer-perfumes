
"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, ContactShadows } from "@react-three/drei";
import type { Group } from "three";

import PerfumeBottleModel from "./PerfumeBottleModel";

type ScrollStorySceneProps = {
  progress: MotionValue<number>;
  reducedMotion: boolean;
};

function ScrollDrivenBottle({
  progress,
  reducedMotion,
}: ScrollStorySceneProps) {
  const bottleRef = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);

  // Ask R3F to render whenever the page scroll changes.
  useEffect(() => {
    const unsubscribe = progress.on("change", () => {
      invalidate();
    });

    invalidate();

    return unsubscribe;
  }, [progress, invalidate]);

  // Read the Motion value directly. No React state updates per frame.
  useFrame(({ camera }) => {
    const amount = progress.get();

    if (!bottleRef.current) return;

    if (reducedMotion) {
      bottleRef.current.rotation.set(0, -0.15, 0);
      bottleRef.current.position.set(0, 0, 0);

      camera.position.set(0, 0, 8);
      camera.lookAt(0, 0, 0);
      return;
    }

    // Full bottle rotation throughout the story.
    bottleRef.current.rotation.y =
      -0.15 + amount * Math.PI * 2;

    // Subtle cinematic tilt.
    bottleRef.current.rotation.x =
      Math.sin(amount * Math.PI * 2) * 0.045;

    // Small horizontal camera-relative movement.
    bottleRef.current.position.x =
      Math.sin(amount * Math.PI * 2) * 0.16;

    // Camera movement follows scroll progress.
    camera.position.set(
      Math.sin(amount * Math.PI * 2) * 0.22,
      Math.sin(amount * Math.PI) * 0.15,
      8 - Math.sin(amount * Math.PI) * 1.25
    );

    camera.lookAt(0, 0, 0);
  });

  return (
    <group ref={bottleRef}>
      <PerfumeBottleModel />
    </group>
  );
}

export default function ScrollStoryScene({
  progress,
  reducedMotion,
}: ScrollStorySceneProps) {
  return (
    <div className="scroll-story-canvas">
      <Canvas
        frameloop="demand"
        camera={{
          position: [0, 0, 8],
          fov: 35,
          near: 0.1,
          far: 50,
        }}
        dpr={[1, 1.25]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        performance={{ min: 0.6 }}
        fallback={
          <div className="scroll-story-fallback">
            Discover the Naseer experience
          </div>
        }
      >
        <Environment
          preset="studio"
          environmentIntensity={0.8}
        />

        <ambientLight intensity={0.4} />

        <directionalLight
          position={[-4, 5, 5]}
          intensity={2.5}
        />

        <pointLight
          position={[3, 2, 4]}
          intensity={18}
          color="#C6A767"
        />

        <pointLight
          position={[-3, 1, -2]}
          intensity={14}
          color="#8EABC9"
        />

        <ScrollDrivenBottle
          progress={progress}
          reducedMotion={reducedMotion}
        />

        <ContactShadows
          position={[0, -1.5, 0]}
          opacity={0.32}
          scale={4.5}
          blur={2.5}
          far={4}
          resolution={256}
        />
      </Canvas>
    </div>
  );
}
