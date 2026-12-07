
"use client";

import { Suspense } from "react";

import {
  Canvas,
} from "@react-three/fiber";

import {
  ContactShadows,
  Environment,
  Float,
  PresentationControls,
  Sparkles,
} from "@react-three/drei";

import PerfumeBottleModel from "./PerfumeBottleModel";

type Hero3DSceneProps = {
  reducedMotion?: boolean;
};

function SceneContents({
  reducedMotion,
}: Hero3DSceneProps) {
  return (
    <>
      {/* Studio HDR environment */}
      <Environment
        preset="studio"
        environmentIntensity={0.85}
      />

      {/* Soft base lighting */}
      <ambientLight intensity={0.35} />

      {/* Main white studio light */}
      <directionalLight
        position={[-4, 6, 6]}
        intensity={2.5}
        color="#FFFFFF"
      />

      {/* Champagne gold reflection */}
      <pointLight
        position={[3, 2, 4]}
        intensity={18}
        color="#E2BB72"
      />

      {/* Cool glass rim light */}
      <pointLight
        position={[-3, 1, -2]}
        intensity={14}
        color="#A9C8E8"
      />

      {/* Top light */}
      <spotLight
        position={[0, 5, 3]}
        angle={0.45}
        penumbra={0.8}
        intensity={18}
        color="#FFF3D8"
      />

      {/* Bottle interaction */}
      <PresentationControls
        global={false}
        cursor={true}
        snap={true}
        speed={1.2}
        zoom={0.9}
        rotation={[0, -0.15, 0]}
        polar={[-0.3, 0.3]}
        azimuth={[-Math.PI, Math.PI]}
      >
        {reducedMotion ? (
          <PerfumeBottleModel />
        ) : (
          <Float
            speed={1.2}
            rotationIntensity={0.07}
            floatIntensity={0.16}
          >
            <PerfumeBottleModel />
          </Float>
        )}
      </PresentationControls>

      {/* Ground shadow */}
      <ContactShadows
        position={[0, -1.45, 0]}
        opacity={0.38}
        scale={4.5}
        blur={2.5}
        far={4}
        resolution={256}
      />

      {/* Subtle gold particles */}
      {!reducedMotion && (
        <Sparkles
          count={18}
          scale={[4.5, 4.5, 2]}
          size={1.1}
          speed={0.2}
          color="#C6A767"
          opacity={0.4}
        />
      )}
    </>
  );
}

export default function Hero3DScene({
  reducedMotion = false,
}: Hero3DSceneProps) {
  return (
    <div className="hero-3d-canvas">
      <Canvas
        camera={{
          position: [0, 0, 8],
          fov: 34,
          near: 0.1,
          far: 50,
        }}
        dpr={[1, 1.3]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        performance={{ min: 0.6 }}
        fallback={
          <div className="hero-3d-fallback">
            Explore Naseer Perfumes
          </div>
        }
      >
        <Suspense fallback={null}>
          <SceneContents
            reducedMotion={reducedMotion}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
