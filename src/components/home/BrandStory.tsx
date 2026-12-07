
"use client";

import { motion } from "framer-motion";

export default function BrandStory() {
  return (
    <section id="story" className="story-section section-padding">
      <div className="container-shell story-layout">
        <motion.div
          className="story-visual"
          initial={{ opacity: 0, scale: 0.94 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
        >
          <span className="story-monogram">N.</span>
        </motion.div>

        <motion.div
          className="story-copy"
          initial={{ opacity: 0, x: 35 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
        >
          <span className="section-kicker">
            The Naseer Experience
          </span>

          <h2 className="section-title">
            More Than Just
            <br />
            A <em>Fragrance.</em>
          </h2>

          <p>
            A fragrance can become a part of your identity.
            Naseer Perfumes invites you to explore scents
            that reflect your personal style and expression.
          </p>
        </motion.div>
      </div>
    </section>
  );
}
