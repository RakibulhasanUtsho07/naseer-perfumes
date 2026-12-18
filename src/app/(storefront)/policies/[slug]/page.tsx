import type { Metadata } from "next";
import { notFound } from "next/navigation";

import EditorialPage from "@/components/ui/EditorialPage";
import { getPolicyBySlug, policies } from "@/data/policies";

type PolicyRouteProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return policies.map((policy) => ({ slug: policy.slug }));
}

export async function generateMetadata({ params }: PolicyRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const policy = getPolicyBySlug(slug);
  return {
    title: policy?.title ?? "Policy",
    alternates: { canonical: `/policies/${slug}` },
    robots: { index: false, follow: false },
  };
}

export default async function PolicyPage({ params }: PolicyRouteProps) {
  const { slug } = await params;
  const policy = getPolicyBySlug(slug);
  if (!policy) notFound();

  return (
    <EditorialPage eyebrow="NASEER PERFUMES · INFORMATION" title={<>{policy.title}<br /><em>at a glance.</em></>} description={policy.summary}>
      {policy.sections.map((section) => (
        <section className="policy-section" key={section.heading}>
          <h2>{section.heading}</h2>
          <p>{section.copy}</p>
        </section>
      ))}
      <p className="editorial-page__placeholder">POLICY COPY PENDING APPROVAL — NOT FINAL LEGAL ADVICE</p>
    </EditorialPage>
  );
}
