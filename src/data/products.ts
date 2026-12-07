
export type ProductConcept = {
  slug: string;
  number: string;
  name: string;
  category: string;
  description: string;
  size: string;
  price: string;
  priceBDT: number | null;
  notes: {
    top: string;
    heart: string;
    base: string;
  };
};

export const products: ProductConcept[] = [
  {
    slug: "fragrance-concept-01",
    number: "01",
    name: "Fragrance Concept 01",
    category: "WARM & AMBER",
    description:
      "A visual concept exploring the warmth and character of an amber-inspired fragrance.",
    size: "To be confirmed",
    price: "Price to be confirmed",
    priceBDT: null,
    notes: {
      top: "To be announced",
      heart: "To be announced",
      base: "To be announced",
    },
  },
  {
    slug: "fragrance-concept-02",
    number: "02",
    name: "Fragrance Concept 02",
    category: "FRESH & AQUATIC",
    description:
      "A visual concept exploring a fresh and aquatic fragrance direction.",
    size: "To be confirmed",
    price: "Price to be confirmed",
    priceBDT: null,
    notes: {
      top: "To be announced",
      heart: "To be announced",
      base: "To be announced",
    },
  },
  {
    slug: "fragrance-concept-03",
    number: "03",
    name: "Fragrance Concept 03",
    category: "FLORAL & WOODY",
    description:
      "A visual concept exploring floral and woody fragrance character.",
    size: "To be confirmed",
    price: "Price to be confirmed",
    priceBDT: null,
    notes: {
      top: "To be announced",
      heart: "To be announced",
      base: "To be announced",
    },
  },
];

export function getProductBySlug(slug: string) {
  return products.find((product) => product.slug === slug);
}
