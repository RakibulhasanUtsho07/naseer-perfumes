"use client";

import { Star } from "lucide-react";
import { reviewsConfig } from "@/config/storefront";

export default function ReviewsSection() {
  if (!reviewsConfig.enabled || reviewsConfig.entries.length === 0) return null;

  return (
    <section className="naseer-reviews" aria-labelledby="naseer-reviews-title">
      <div className="container-shell">
        <span className="naseer-cinema-kicker"><span aria-hidden="true" />A NOTE FROM OUR COMMUNITY</span>
        <h2 id="naseer-reviews-title">Words from <em>you.</em></h2>
        {reviewsConfig.summaryRating !== null && reviewsConfig.reviewCount !== null && (
          <div className="naseer-reviews__summary">
            <strong>{reviewsConfig.summaryRating.toFixed(1)}</strong>
            <span>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={13} fill={index < Math.round(reviewsConfig.summaryRating ?? 0) ? "currentColor" : "none"} />)}</span>
            <small>{reviewsConfig.reviewCount} verified reviews</small>
          </div>
        )}
        <div className="naseer-reviews__grid">
          {reviewsConfig.entries.map((review) => (
            <article key={review.id}>
              <span className="naseer-reviews__stars" aria-label={`${review.rating} out of 5 stars`}>
                {Array.from({ length: review.rating }, (_, index) => <Star key={index} size={12} fill="currentColor" />)}
              </span>
              <h3>{review.title}</h3>
              <p>{review.body}</p>
              <small>{review.author} · {review.date}</small>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
