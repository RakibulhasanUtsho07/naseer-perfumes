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

export default async function FindYourScentPage({ searchParams }: FindYourScentPageProps) {
  const params = await searchParams;
  const requestedMood = Array.isArray(params.mood) ? params.mood[0] : params.mood;
  const initialMood: FragranceMood | undefined =
    requestedMood === "amber" || requestedMood === "aquatic" || requestedMood === "floral-woody"
      ? requestedMood
      : undefined;

  return <FindScentQuiz initialMood={initialMood} />;
}
