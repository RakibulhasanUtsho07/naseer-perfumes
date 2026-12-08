import type { Metadata } from "next";
import FindScentQuiz from "@/components/quiz/FindScentQuiz";

export const metadata: Metadata = {
  title: "Find Your Scent",
  description: "Answer four questions to discover a fragrance direction from Naseer Perfumes.",
  alternates: { canonical: "/find-your-scent" },
};

export default function FindYourScentPage() {
  return <FindScentQuiz />;
}
