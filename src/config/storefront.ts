export type TrustHighlight = {
  label: string;
  value: string;
  state: "confirmed" | "pending";
};

export const trustHighlights: TrustHighlight[] = [
  { label: "PRODUCT AUTHENTICITY", value: "Verification details to be confirmed", state: "pending" },
  { label: "DELIVERY", value: "Timelines and coverage to be confirmed", state: "pending" },
  { label: "RETURNS", value: "Eligibility and process to be confirmed", state: "pending" },
  { label: "PAYMENT", value: "Payment providers not connected", state: "pending" },
];

export const discoverySetConfig = {
  visible: true,
  formatsMl: [5, 10],
  availability: "pending" as const,
  priceBDT: null as number | null,
  note: "[FILL: Confirm sampler formats, contents, availability and pricing before accepting orders.]",
};

export const giftingConfig = {
  visible: true,
  giftWrapAvailability: "pending" as const,
  messageCardAvailability: "pending" as const,
  priceBDT: null as number | null,
  note: "[FILL: Confirm gift wrap availability, price and message card details.]",
};

export type ReviewEntry = {
  id: string;
  author: string;
  rating: number;
  title: string;
  body: string;
  date: string;
};

export const reviewsConfig: {
  enabled: boolean;
  summaryRating: number | null;
  reviewCount: number | null;
  entries: ReviewEntry[];
} = {
  enabled: false,
  summaryRating: null,
  reviewCount: null,
  entries: [],
};
