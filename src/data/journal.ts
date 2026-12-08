export type JournalDraft = {
  slug: string;
  title: string;
  excerpt: string;
  status: "draft";
  category: string;
};

export const journalDrafts: JournalDraft[] = [
  {
    slug: "building-a-signature",
    title: "[FILL] Building a personal fragrance signature",
    excerpt: "[FILL: Editorial introduction to choosing a fragrance that feels personal.]",
    status: "draft",
    category: "THE PERSONAL EDIT",
  },
  {
    slug: "understanding-scent-notes",
    title: "[FILL] Understanding the layers of a fragrance",
    excerpt: "[FILL: Editorial introduction to top, heart and base notes.]",
    status: "draft",
    category: "SCENT JOURNAL",
  },
  {
    slug: "fragrance-through-the-seasons",
    title: "[FILL] Fragrance through the seasons",
    excerpt: "[FILL: Editorial introduction to seasonal fragrance preferences.]",
    status: "draft",
    category: "THE FRAGRANCE EDIT",
  },
];
