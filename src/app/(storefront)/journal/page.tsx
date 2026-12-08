import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

import EditorialPage from "@/components/ui/EditorialPage";
import { journalDrafts } from "@/data/journal";
import { products } from "@/data/products";

export const metadata: Metadata = {
  title: "Journal",
  description: "Notes and stories from the world of Naseer Perfumes.",
};

export default function JournalPage() {
  return (
    <EditorialPage
      eyebrow="THE NASEER JOURNAL"
      title={<>Notes on<br /><em>fragrance.</em></>}
      description="A space for scent, memory and personal expression. Our first journal stories are being prepared."
    >
      <div className="journal-draft-grid">
        {journalDrafts.map((post, index) => {
          const image = products[index]?.images[0];
          return (
            <article className="journal-draft-card" key={post.slug}>
              <Link href={`/journal/${post.slug}`} className="journal-draft-card__image">
                {image ? <Image src={image.src} alt={image.alt} fill sizes="(max-width: 760px) 88vw, 30vw" /> : null}
                <span>DRAFT</span>
              </Link>
              <div className="journal-draft-card__meta">0{index + 1} · {post.category}</div>
              <h2><Link href={`/journal/${post.slug}`}>{post.title}</Link></h2>
              <p>{post.excerpt}</p>
              <Link href={`/journal/${post.slug}`} className="journal-draft-card__link">READ DRAFT <ArrowUpRight size={14} /></Link>
            </article>
          );
        })}
      </div>
      <p><span className="editorial-page__placeholder">THESE ARE DRAFT STORIES — NOT PUBLISHED ARTICLES</span></p>
    </EditorialPage>
  );
}
