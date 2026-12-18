import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import EditorialPage from "@/components/ui/EditorialPage";
import { journalDrafts } from "@/data/journal";

type JournalPostProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return journalDrafts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: JournalPostProps): Promise<Metadata> {
  const { slug } = await params;
  const post = journalDrafts.find((item) => item.slug === slug);
  if (!post) return { title: "Journal story", robots: { index: false, follow: false } };
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/journal/${slug}` },
    robots: { index: false, follow: false },
  };
}

export default async function JournalPostPage({ params }: JournalPostProps) {
  const { slug } = await params;
  const post = journalDrafts.find((item) => item.slug === slug);
  if (!post) notFound();

  return (
    <EditorialPage
      eyebrow={`THE NASEER JOURNAL · ${post.category} · DRAFT`}
      title={<>{post.title.split(" ").slice(0, 2).join(" ")}<br /><em>in progress.</em></>}
      description={post.excerpt}
    >
      <p><span className="editorial-page__placeholder">DRAFT — REPLACE WITH APPROVED ARTICLE COPY</span></p>
      <p>This article is not published yet. Its final editorial copy will be added after review.</p>
      <Link href="/journal" className="text-link">← BACK TO JOURNAL</Link>
    </EditorialPage>
  );
}
