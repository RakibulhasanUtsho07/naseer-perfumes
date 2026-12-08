export type PolicyPage = {
  slug: string;
  title: string;
  summary: string;
  sections: { heading: string; copy: string }[];
};

const pending = "[FILL: Add the approved policy wording before launch.]";

export const policies: PolicyPage[] = [
  {
    slug: "shipping",
    title: "Shipping",
    summary: "Delivery information will be published once fulfilment details are confirmed.",
    sections: [
      { heading: "Delivery coverage", copy: "[FILL: Confirm delivery locations and service areas.]" },
      { heading: "Delivery timelines and charges", copy: "[FILL: Confirm dispatch timelines, delivery estimates and charges.]" },
    ],
  },
  {
    slug: "returns",
    title: "Returns",
    summary: "Our return and exchange terms are being prepared for publication.",
    sections: [
      { heading: "Eligibility", copy: "[FILL: Confirm return and exchange eligibility.]" },
      { heading: "How to request a return", copy: "[FILL: Add the approved return request process.]" },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy",
    summary: "The official privacy notice will explain how customer information is handled.",
    sections: [
      { heading: "Information and use", copy: pending },
      { heading: "Contact and data requests", copy: pending },
    ],
  },
  {
    slug: "terms",
    title: "Terms",
    summary: "The terms of service will be published before transactions are enabled.",
    sections: [
      { heading: "Use of this website", copy: pending },
      { heading: "Orders and availability", copy: "[FILL: Add approved order, pricing and availability terms.]" },
    ],
  },
];

export function getPolicyBySlug(slug: string) {
  return policies.find((policy) => policy.slug === slug);
}
