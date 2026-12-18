"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles } from "lucide-react";

import { recommendScent, type ScentQuizAnswers } from "@/lib/scent-quiz";
import type { FragranceMood, ProductConcept } from "@/data/products";

type QuizStep = "occasion" | "season" | "mood" | "intensity";
type QuizOption = { label: string; value: string; detail?: string };

const steps: { key: QuizStep; eyebrow: string; question: string; description: string; options: QuizOption[] }[] = [
  {
    key: "occasion",
    eyebrow: "01 — THE MOMENT",
    question: "Where will your scent take you?",
    description: "Think of the moments you want your fragrance to belong to.",
    options: [
      { label: "Everyday", value: "Everyday", detail: "A familiar part of your day" },
      { label: "Work", value: "Work", detail: "Considered and composed" },
      { label: "Evening", value: "Evening", detail: "For time after the day" },
      { label: "Special moments", value: "Special moments", detail: "A memory in the making" },
    ],
  },
  {
    key: "season",
    eyebrow: "02 — THE ATMOSPHERE",
    question: "Which season feels like you?",
    description: "Choose the atmosphere you naturally gravitate towards.",
    options: [
      { label: "Spring", value: "Spring", detail: "Soft air and new beginnings" },
      { label: "Summer", value: "Summer", detail: "Light, sunlit days" },
      { label: "Autumn", value: "Autumn", detail: "A little warmth in the air" },
      { label: "Winter", value: "Winter", detail: "Quiet, close and comforting" },
    ],
  },
  {
    key: "mood",
    eyebrow: "03 — YOUR MOOD",
    question: "What kind of feeling draws you in?",
    description: "Pick the fragrance direction that feels closest to your personality.",
    options: [
      { label: "Warm & Amber", value: "amber", detail: "Warmth, depth and soft richness" },
      { label: "Fresh & Aquatic", value: "aquatic", detail: "Freshness and open air" },
      { label: "Floral & Woody", value: "floral-woody", detail: "Floral character with a grounded mood" },
    ],
  },
  {
    key: "intensity",
    eyebrow: "04 — YOUR PRESENCE",
    question: "How would you like it to feel?",
    description: "Think about the level of presence you prefer.",
    options: [
      { label: "Soft", value: "soft", detail: "Close and understated" },
      { label: "Balanced", value: "balanced", detail: "Present, never overwhelming" },
      { label: "Bold", value: "bold", detail: "A more expressive presence" },
    ],
  },
];

const initialAnswers: ScentQuizAnswers = {
  occasion: "",
  season: "",
  mood: "amber",
  intensity: "balanced",
};

function getSelected(answers: ScentQuizAnswers, key: QuizStep) {
  return answers[key];
}

function ResultCard({ product, primary, matchedFactors }: { product: ProductConcept; primary: boolean; matchedFactors: string[] }) {
  const image = product.images[0];
  return (
    <article className={`scent-quiz-result-card ${primary ? "scent-quiz-result-card--primary" : ""}`}>
      <Link href={`/products/${product.slug}`} className="scent-quiz-result-card__image">
        {image ? <Image src={image.src} alt={image.alt} fill sizes="(max-width: 760px) 84vw, 38vw" /> : null}
      </Link>
      <div className="scent-quiz-result-card__copy">
        <span>{primary ? "YOUR PRIMARY MATCH" : "AN ALTERNATIVE DIRECTION"}</span>
        <h3>{product.name}</h3>
        <p>{product.collection}</p>
        <small>{matchedFactors.length ? `Matched on: ${matchedFactors.join(" · ")}` : "Mood direction selected; further profile details are pending."}</small>
        <Link href={`/products/${product.slug}`}>DISCOVER THIS FRAGRANCE <ArrowRight size={14} /></Link>
      </div>
    </article>
  );
}

export default function FindScentQuiz() {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<ScentQuizAnswers>(initialAnswers);
  const [showResults, setShowResults] = useState(false);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const requestedMood = new URLSearchParams(window.location.search).get("mood");
    if (
      requestedMood === "amber" ||
      requestedMood === "aquatic" ||
      requestedMood === "floral-woody"
    ) {
      setAnswers((current) => ({ ...current, mood: requestedMood }));
    }
  }, []);
  const step = steps[stepIndex];
  const progress = showResults ? 100 : ((stepIndex + 1) / steps.length) * 100;

  const results = useMemo(
    () => showResults ? recommendScent(answers) : null,
    [answers, showResults],
  );

  function selectAnswer(value: string) {
    if (!step) return;
    switch (step.key) {
      case "occasion":
        setAnswers((current) => ({ ...current, occasion: value }));
        break;
      case "season":
        setAnswers((current) => ({ ...current, season: value }));
        break;
      case "mood":
        setAnswers((current) => ({ ...current, mood: value as FragranceMood }));
        break;
      case "intensity":
        setAnswers((current) => ({ ...current, intensity: value as ScentQuizAnswers["intensity"] }));
        break;
    }
  }

  function handleNext() {
    if (!step || !getSelected(answers, step.key)) return;
    if (stepIndex === steps.length - 1) setShowResults(true);
    else setStepIndex((current) => Math.min(steps.length - 1, current + 1));
  }

  function handleBack() {
    if (showResults) {
      setShowResults(false);
      setStepIndex(steps.length - 1);
      return;
    }
    setStepIndex((current) => Math.max(0, current - 1));
  }

  function handleReset() {
    setAnswers(initialAnswers);
    setStepIndex(0);
    setShowResults(false);
  }

  return (
    <main className="scent-quiz-page">
      <div className="scent-quiz-shell">
        <div className="scent-quiz-heading">
          <span><Sparkles size={14} /> THE NASEER SCENT FINDER</span>
          <h1>Find the scent<br /><em>that feels like you.</em></h1>
          <p>Four small questions. A more personal place to begin.</p>
        </div>

        <div className="scent-quiz-progress" aria-label={`Quiz progress: ${Math.round(progress)} percent`}>
          <div className="scent-quiz-progress__topline">
            <span>{showResults ? "YOUR RESULT" : `QUESTION 0${stepIndex + 1} / 04`}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="scent-quiz-progress__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {!showResults && step ? (
            <motion.section
              key={step.key}
              className="scent-quiz-step"
              aria-labelledby="scent-quiz-question"
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: reduceMotion ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="scent-quiz-step__eyebrow">{step.eyebrow}</span>
              <h2 id="scent-quiz-question">{step.question}</h2>
              <p>{step.description}</p>
              <div className={`scent-quiz-options scent-quiz-options--${step.key}`} role="group" aria-label={step.question}>
                {step.options.map((option) => {
                  const selected = getSelected(answers, step.key) === option.value;
                  return (
                    <button type="button" key={option.value} className={selected ? "is-selected" : ""} aria-pressed={selected} onClick={() => selectAnswer(option.value)}>
                      <span>{option.label}</span>
                      {option.detail ? <small>{option.detail}</small> : null}
                    </button>
                  );
                })}
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="results"
              className="scent-quiz-results"
              aria-labelledby="scent-quiz-results-heading"
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: reduceMotion ? 0 : 0.38 }}
            >
              <span className="scent-quiz-step__eyebrow">A PERSONAL PLACE TO BEGIN</span>
              <h2 id="scent-quiz-results-heading">Your fragrance <em>directions.</em></h2>
              <p className="scent-quiz-results__note">
                Recommendations are ranked from the mood you selected and any confirmed season, occasion or wear details in the product catalogue. Unfilled product facts are not treated as matches.
              </p>
              {results?.primary && (
                <div className="scent-quiz-results__grid">
                  <ResultCard product={results.primary.product} primary matchedFactors={results.primary.matchedFactors} />
                  {results.alternate && <ResultCard product={results.alternate.product} primary={false} matchedFactors={results.alternate.matchedFactors} />}
                </div>
              )}
              <p className="scent-quiz-results__footnote">Your answers are used in this session only. Product notes, prices and availability remain subject to confirmation.</p>
            </motion.section>
          )}
        </AnimatePresence>

        <div className="scent-quiz-actions">
          {(stepIndex > 0 || showResults) && <button type="button" className="scent-quiz-back" onClick={handleBack}><ArrowLeft size={15} /> BACK</button>}
          {!showResults ? (
            <button type="button" className="scent-quiz-next" onClick={handleNext} disabled={!step || !getSelected(answers, step.key)}>
              {stepIndex === steps.length - 1 ? "SEE MY RESULTS" : "CONTINUE"} <ArrowRight size={15} />
            </button>
          ) : (
            <button type="button" className="scent-quiz-reset" onClick={handleReset}><RotateCcw size={14} /> START AGAIN</button>
          )}
        </div>
      </div>
    </main>
  );
}
