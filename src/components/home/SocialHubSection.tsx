import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Instagram } from "lucide-react";

import { socialPosts } from "@/config/social-hub";

export default function SocialHubSection() {
  return (
    <section className="naseer-social-hub" id="social" aria-labelledby="social-hub-title">
      <div className="container-shell">
        <div className="naseer-social-hub__heading">
          <div>
            <span className="naseer-cinema-kicker"><span aria-hidden="true" />THE NASEER WORLD</span>
            <h2 id="social-hub-title">A visual note<br /><em>from our world.</em></h2>
          </div>
          <Link href="/social">VISIT THE SOCIAL HUB <ArrowUpRight size={14} /></Link>
        </div>

        {socialPosts.length ? (
          <div className="naseer-social-hub__grid">
            {socialPosts.map((post) => (
              <a href={post.href} className="naseer-social-hub__post" key={post.id} target="_blank" rel="noreferrer">
                <Image src={post.image} alt={post.alt} fill sizes="(max-width: 760px) 44vw, 23vw" />
                <span><Instagram size={16} /> {post.caption}</span>
              </a>
            ))}
          </div>
        ) : (
          <div className="naseer-social-hub__empty">
            <span><Instagram size={18} /></span>
            <p>Our visual journal is taking shape.</p>
            <small>Official social images and links will appear here when supplied.</small>
          </div>
        )}
      </div>
    </section>
  );
}
