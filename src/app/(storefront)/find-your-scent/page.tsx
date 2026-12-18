import { Suspense } from "react";
import type { Metadata } from "next";

import FindScentQuiz from "@/components/quiz/FindScentQuiz";
import type { FragranceMood } from "@/data/products";

export const metadata: Metadata = {
  title: "Find Your Scent",
  description: "Answer four questions to discover a fragrance direction from Naseer Perfumes.",
  alternates: { canonical: "/find-your-scent" },
};

type FindYourScentPageProps = {
  searchParams: Promise<{ mood?: string | string[] }>;
};

async function FindScentQuizWithMood({ searchParams }: FindYourScentPageProps) {
  const params = await searchParams;
  const requestedMood = Array.isArray(params.mood) ? params.mood[0] : params.mood;
  const initialMood: FragranceMood | undefined =
    requestedMood === "amber" || requestedMood === "aquatic" || requestedMood === "floral-woody"
      ? requestedMood
      : undefined;

  return <FindScentQuiz initialMood={initialMood} />;
}

function FindScentLoading() {
  return (
    <main className="scent-quiz-page">
      <div className="scent-quiz-shell">
        <div className="scent-quiz-heading">
          <span>THE NASEER SCENT FINDER</span>
          <h1>Find the scent<br /><em>that feels like you.</em></h1>
          <p>Preparing your fragrance discovery…</p>
        </div>
      </div>
    </main>
  );
}

export default function FindYourScentPage({ searchParams }: FindYourScentPageProps) {
  return (
    <Suspense fallback={<FindScentLoading />}>
      <FindScentQuizWithMood searchParams={searchParams} />
    </Suspense>
  );
}
