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
  return { title: post?.title ?? "Journal story" };
}

export default async function JournalPostPage({ params }: JournalPostProps) {
  const { slug } = await params;
  const post = journalDrafts.find((item) => item.slug === slug);
  if (!post) notFound();

  return (
    <EditorialPage
      eyebrow={`THE NASEER JOURNAL · ${post.category}`}
      title={<>A story<br /><em>in progress.</em></>}
      description={post.title}
    >
      <p>{post.excerpt}</p>
      <p><span className="editorial-page__placeholder">DRAFT — REPLACE WITH APPROVED ARTICLE COPY</span></p>
      <Link href="/journal" className="text-link">← BACK TO JOURNAL</Link>
    </EditorialPage>
  );
}
