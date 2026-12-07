
"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";

import {
  ContactShadows,
  Environment,
  OrbitControls,
} from "@react-three/drei";

import { useReducedMotion } from "framer-motion";

import PerfumeBottleModel from "./PerfumeBottleModel";

export default function Product3DViewer() {
  const reducedMotion = Boolean(useReducedMotion());

  return (
    <div className="product-3d-canvas">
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
          <div className="product-3d-fallback">
            3D viewer is not available on this device.
          </div>
        }
      >
        <Suspense fallback={null}>
          <Environment
            preset="studio"
            environmentIntensity={0.85}
          />

          <ambientLight intensity={0.4} />

          <directionalLight
            position={[-4, 6, 5]}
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

          <PerfumeBottleModel />

          <ContactShadows
            position={[0, -1.45, 0]}
            opacity={0.38}
            scale={4.5}
            blur={2.5}
            far={4}
            resolution={256}
          />

          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.06}
            enablePan={false}
            enableZoom
            minDistance={6}
            maxDistance={11}
            minPolarAngle={Math.PI / 2 - 0.4}
            maxPolarAngle={Math.PI / 2 + 0.4}
            autoRotate={!reducedMotion}
            autoRotateSpeed={0.4}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
