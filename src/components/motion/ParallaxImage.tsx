"use client";

import Image from "next/image";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";

type ParallaxImageProps = {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  imageClassName?: string;
  fit?: "cover" | "contain";
  priority?: boolean;
};

export default function ParallaxImage({
  src,
  alt,
  sizes,
  className = "",
  imageClassName = "",
  fit = "cover",
  priority = false,
}: ParallaxImageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const reduceMotion = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-24, 24]);

  return (
    <div ref={frameRef} className={`parallax-image-frame ${className}`}>
      <motion.div className="parallax-image-frame__inner" style={{ y: reduceMotion ? 0 : y }}>
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className={imageClassName}
          style={{ objectFit: fit }}
        />
      </motion.div>
    </div>
  );
}
