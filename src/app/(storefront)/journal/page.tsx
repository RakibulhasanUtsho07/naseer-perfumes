import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import EditorialPage from "@/components/ui/EditorialPage";
import { journalDrafts } from "@/data/journal";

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
      <div className="editorial-list">
        {journalDrafts.map((post, index) => (
          <Link className="editorial-list__item" href={`/journal/${post.slug}`} key={post.slug}>
            <small>0{index + 1}</small>
            <strong>{post.title}</strong>
            <span>{post.category} · DRAFT <ArrowUpRight size={14} /></span>
          </Link>
        ))}
      </div>
      <p><span className="editorial-page__placeholder">DRAFT CONTENT — NOT PUBLISHED</span></p>
    </EditorialPage>
  );
}
