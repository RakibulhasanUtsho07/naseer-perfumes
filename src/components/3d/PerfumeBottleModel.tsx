
import {
  RoundedBox,
  Text,
  MeshTransmissionMaterial,
} from "@react-three/drei";

export default function PerfumeBottleModel() {
  return (
    <group scale={0.86} position={[0, -0.1, 0]}>

      {/* Perfume liquid inside the bottle */}
      <RoundedBox
        args={[1.76, 1.76, 0.34]}
        radius={0.1}
        smoothness={8}
        position={[0, -0.53, 0]}
      >
        <meshPhysicalMaterial
          color="#C18A43"
          roughness={0.13}
          metalness={0.02}
          clearcoat={1}
          clearcoatRoughness={0.08}
          transparent
          opacity={0.88}
          depthWrite={false}
        />
      </RoundedBox>

      {/* Main premium glass bottle */}
      <RoundedBox
        args={[2.15, 2.76, 0.64]}
        radius={0.22}
        smoothness={12}
        position={[0, -0.08, 0]}
        castShadow
      >
        <MeshTransmissionMaterial
          color="#E6F0F7"
          transmission={1}
          thickness={0.48}
          roughness={0.045}
          ior={1.46}
          chromaticAberration={0.018}
          anisotropicBlur={0.04}
          distortion={0.025}
          distortionScale={0.12}
          samples={4}
          resolution={256}
          attenuationColor="#DCE8F0"
          attenuationDistance={2.2}
          clearcoat={1}
          clearcoatRoughness={0.04}
        />
      </RoundedBox>

      {/* Glass neck */}
      <mesh position={[0, 1.48, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.34, 0.48, 48]} />
        <meshPhysicalMaterial
          color="#DCEAF3"
          metalness={0}
          roughness={0.045}
          transmission={0.92}
          thickness={0.35}
          ior={1.46}
          clearcoat={1}
        />
      </mesh>

      {/* Golden neck collar */}
      <mesh position={[0, 1.77, 0]} castShadow>
        <cylinderGeometry args={[0.43, 0.43, 0.12, 64]} />
        <meshStandardMaterial
          color="#C6A767"
          metalness={1}
          roughness={0.19}
        />
      </mesh>

      {/* Main gold cap */}
      <mesh position={[0, 2.12, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.42, 0.58, 64]} />
        <meshStandardMaterial
          color="#C6A767"
          metalness={1}
          roughness={0.17}
        />
      </mesh>

      {/* Cap top */}
      <mesh position={[0, 2.42, 0]}>
        <cylinderGeometry args={[0.4, 0.42, 0.035, 64]} />
        <meshStandardMaterial
          color="#E5CC93"
          metalness={1}
          roughness={0.16}
        />
      </mesh>

      {/* Gold label frame */}
      <RoundedBox
        args={[1.52, 0.84, 0.055]}
        radius={0.055}
        smoothness={6}
        position={[0, -0.08, 0.34]}
      >
        <meshStandardMaterial
          color="#C6A767"
          metalness={0.85}
          roughness={0.22}
        />
      </RoundedBox>

      {/* Black label */}
      <RoundedBox
        args={[1.42, 0.74, 0.035]}
        radius={0.04}
        smoothness={6}
        position={[0, -0.08, 0.385]}
      >
        <meshStandardMaterial
          color="#08090D"
          metalness={0.25}
          roughness={0.3}
        />
      </RoundedBox>

      {/* Brand name */}
      <Text
        position={[0, 0.025, 0.407]}
        fontSize={0.17}
        color="#C6A767"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.08}
      >
        NASEER
      </Text>

      {/* Brand subtitle */}
      <Text
        position={[0, -0.19, 0.407]}
        fontSize={0.065}
        color="#F3F0E8"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.15}
      >
        PERFUMES
      </Text>

    </group>
  );
}
