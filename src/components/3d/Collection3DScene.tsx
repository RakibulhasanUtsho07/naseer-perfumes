
"use client";

import { Canvas, useThree } from "@react-three/fiber";

import {
  ContactShadows,
  Environment,
  Float,
  OrthographicCamera,
  PresentationControls,
  RoundedBox,
  Text,
} from "@react-three/drei";

type BottleProps = {
  position: [number, number, number];
  liquid: string;
  number: string;
  active: boolean;
};

function CollectionBottle({
  position,
  liquid,
  number,
  active,
}: BottleProps) {
  return (
    <group
      position={position}
      scale={active ? 1 : 0.87}
    >
      <Float
        speed={active ? 1.4 : 1}
        floatIntensity={active ? 0.18 : 0.1}
        rotationIntensity={0.06}
      >
        {/* Perfume Liquid */}
        <RoundedBox
          args={[0.98, 1.12, 0.30]}
          radius={0.09}
          smoothness={6}
          position={[0, -0.29, 0]}
        >
          <meshPhysicalMaterial
            color={liquid}
            roughness={0.16}
            metalness={0.02}
            clearcoat={1}
          />
        </RoundedBox>

        {/* Glass Body */}
        <RoundedBox
          args={[1.22, 1.85, 0.48]}
          radius={0.17}
          smoothness={9}
          position={[0, -0.05, 0]}
        >
          <meshPhysicalMaterial
            color="#E4EDF3"
            transmission={0.48}
            thickness={0.5}
            ior={1.46}
            roughness={0.075}
            clearcoat={1}
            clearcoatRoughness={0.04}
          />
        </RoundedBox>

        {/* Bottle Neck */}
        <mesh position={[0, 0.99, 0]}>
          <cylinderGeometry
            args={[0.22, 0.24, 0.32, 48]}
          />

          <meshPhysicalMaterial
            color="#DBE6EF"
            transmission={0.65}
            thickness={0.3}
            roughness={0.08}
            ior={1.46}
          />
        </mesh>

        {/* Golden Collar */}
        <mesh position={[0, 1.19, 0]}>
          <cylinderGeometry
            args={[0.31, 0.31, 0.1, 48]}
          />

          <meshStandardMaterial
            color="#C6A767"
            metalness={1}
            roughness={0.18}
          />
        </mesh>

        {/* Golden Cap */}
        <mesh position={[0, 1.49, 0]}>
          <cylinderGeometry
            args={[0.31, 0.31, 0.48, 48]}
          />

          <meshStandardMaterial
            color="#C6A767"
            metalness={1}
            roughness={0.17}
          />
        </mesh>

        {/* Gold Label Frame */}
        <RoundedBox
          args={[0.88, 0.53, 0.035]}
          radius={0.035}
          smoothness={5}
          position={[0, -0.05, 0.255]}
        >
          <meshStandardMaterial
            color="#C6A767"
            metalness={0.85}
            roughness={0.22}
          />
        </RoundedBox>

        {/* Dark Label */}
        <RoundedBox
          args={[0.81, 0.46, 0.025]}
          radius={0.025}
          smoothness={5}
          position={[0, -0.05, 0.28]}
        >
          <meshStandardMaterial
            color="#08090D"
            roughness={0.3}
          />
        </RoundedBox>

        {/* Brand Name */}
        <Text
          position={[0, 0.015, 0.296]}
          fontSize={0.105}
          color="#C6A767"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.06}
        >
          NASEER
        </Text>

        {/* Brand Subtitle */}
        <Text
          position={[0, -0.13, 0.296]}
          fontSize={0.042}
          color="#F3F0E8"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.1}
        >
          PERFUMES
        </Text>

        {/* Product Number */}
        <Text
          position={[0, -0.68, 0.255]}
          fontSize={0.065}
          color="#F3F0E8"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.04}
        >
          {number}
        </Text>
      </Float>
    </group>
  );
}

function CollectionSceneContent({
  activeIndex,
}: {
  activeIndex: number;
}) {
  // Read canvas size without modifying Three.js camera.
  const isMobile = useThree(
    (state) => state.size.width < 680
  );

  const spacing = isMobile ? 0.94 : 1.72;
  const scale = isMobile ? 0.88 : 0.92;

  const bottles = [
    {
      liquid: "#B98542",
      number: "01",
    },
    {
      liquid: "#849FB7",
      number: "02",
    },
    {
      liquid: "#A86D78",
      number: "03",
    },
  ];

  return (
    <>
      {/* Responsive Orthographic Camera */}
      <OrthographicCamera
        makeDefault
        position={[0, 0, 8]}
        zoom={isMobile ? 122 : 178}
        near={0.1}
        far={50}
      />

      {/* Studio Environment */}
      <Environment
        preset="studio"
        environmentIntensity={0.8}
      />

      {/* Lighting */}
      <ambientLight intensity={0.45} />

      <directionalLight
        position={[-4, 5, 5]}
        intensity={2}
      />

      <pointLight
        position={[3, 2, 4]}
        intensity={15}
        color="#E3C17E"
      />

      <pointLight
        position={[-3, 1, -2]}
        intensity={12}
        color="#A9C8E8"
      />

      {/* Interactive Collection */}
      <PresentationControls
        global={false}
        cursor
        snap
        speed={1.2}
        rotation={[0, -0.08, 0]}
        polar={[-0.18, 0.18]}
        azimuth={[-0.55, 0.55]}
      >
        <group scale={scale}>
          {bottles.map((bottle, index) => (
            <CollectionBottle
              key={bottle.number}
              position={[
                (index - 1) * spacing,
                0,
                0,
              ]}
              liquid={bottle.liquid}
              number={bottle.number}
              active={activeIndex === index}
            />
          ))}
        </group>
      </PresentationControls>

      {/* Ground Shadow */}
      <ContactShadows
        position={[0, -1.3, 0]}
        opacity={0.38}
        scale={7}
        blur={2.5}
        far={4}
        resolution={256}
      />
    </>
  );
}

export default function Collection3DScene({
  activeIndex,
}: {
  activeIndex: number;
}) {
  return (
    <div className="collection-3d-canvas">
      <Canvas
        orthographic
        dpr={[1, 1.25]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        performance={{ min: 0.6 }}
        fallback={
          <div className="collection-3d-fallback">
            Explore our fragrance collection
          </div>
        }
      >
        <CollectionSceneContent
          activeIndex={activeIndex}
        />
      </Canvas>
    </div>
  );
}
