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
    title: "Building a Personal Fragrance Signature",
    excerpt: "[FILL: Approved introduction about choosing a personal fragrance signature.]",
    status: "draft",
    category: "THE PERSONAL EDIT",
  },
  {
    slug: "understanding-scent-notes",
    title: "Understanding the Layers of a Fragrance",
    excerpt: "[FILL: Approved introduction to top, heart and base notes.]",
    status: "draft",
    category: "SCENT JOURNAL",
  },
  {
    slug: "fragrance-through-the-seasons",
    title: "Fragrance Through the Seasons",
    excerpt: "[FILL: Approved editorial introduction to seasonal fragrance preferences.]",
    status: "draft",
    category: "THE FRAGRANCE EDIT",
  },
];
