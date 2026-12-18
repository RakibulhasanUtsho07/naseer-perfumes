export type CollectionName = "Warm & Amber" | "Fresh & Aquatic" | "Floral & Woody";
export type FragranceMood = "amber" | "aquatic" | "floral-woody";
export type ProductBadge = "NEW" | "BESTSELLER" | null;

export type ProductSize = {
  /** Null until the official size is confirmed. */
  ml: number | null;
  /** Base price in BDT. Null means pricing has not been supplied. */
  price: number | null;
};

export type ProductImage = {
  view: "front" | "angle-45" | "side" | "back";
  src: string;
  alt: string;
};

export type ProductConcept = {
  slug: string;
  number: string;
  name: string;
  tagline: string;
  collection: CollectionName;
  mood: FragranceMood;
  /** Retained for existing cart/admin integrations. */
  category: string;
  sizes: ProductSize[];
  notes: {
    top: string[];
    heart: string[];
    base: string[];
  };
  longevity: { value: number | null; label: string };
  projection: { value: number | null; label: string };
  season: string[];
  occasion: string[];
  description: string;
  images: ProductImage[];
  badge: ProductBadge;
  /** Null means stock status is not yet confirmed. */
  inStock: boolean | null;
  /** Compatibility fields for the existing cart and checkout. */
  size: string;
  price: string;
  priceBDT: number | null;
};

const fill = "[FILL]";

export const products: ProductConcept[] = [
  {
    slug: "fragrance-concept-01",
    number: "01",
    name: "Fragrance Concept 01",
    tagline: fill,
    collection: "Warm & Amber",
    mood: "amber",
    category: "WARM & AMBER",
    sizes: [{ ml: null, price: null }],
    notes: { top: [fill], heart: [fill], base: [fill] },
    longevity: { value: null, label: fill },
    projection: { value: null, label: fill },
    season: [fill],
    occasion: [fill],
    description: "A visual concept exploring the warmth and character of an amber-inspired fragrance.",
    images: [
      { view: "front", src: "/images/products/amber/front.webp", alt: "Naseer Perfumes Fragrance Concept 01, front view" },
      { view: "angle-45", src: "/images/products/amber/angle-45.webp", alt: "Naseer Perfumes Fragrance Concept 01, 45-degree view" },
      { view: "side", src: "/images/products/amber/side.webp", alt: "Naseer Perfumes Fragrance Concept 01, side view" },
      { view: "back", src: "/images/products/amber/back.webp", alt: "Naseer Perfumes Fragrance Concept 01, back view" },
    ],
    badge: null,
    inStock: null,
    size: "To be confirmed",
    price: "Price to be confirmed",
    priceBDT: null,
  },
  {
    slug: "fragrance-concept-02",
    number: "02",
    name: "Fragrance Concept 02",
    tagline: fill,
    collection: "Fresh & Aquatic",
    mood: "aquatic",
    category: "FRESH & AQUATIC",
    sizes: [{ ml: null, price: null }],
    notes: { top: [fill], heart: [fill], base: [fill] },
    longevity: { value: null, label: fill },
    projection: { value: null, label: fill },
    season: [fill],
    occasion: [fill],
    description: "A visual concept exploring a fresh and aquatic fragrance direction.",
    images: [
      { view: "front", src: "/images/products/aquatic/front.webp", alt: "Naseer Perfumes Fragrance Concept 02, front view" },
      { view: "angle-45", src: "/images/products/aquatic/angle-45.webp", alt: "Naseer Perfumes Fragrance Concept 02, 45-degree view" },
      { view: "side", src: "/images/products/aquatic/side.webp", alt: "Naseer Perfumes Fragrance Concept 02, side view" },
      { view: "back", src: "/images/products/aquatic/back.webp", alt: "Naseer Perfumes Fragrance Concept 02, back view" },
    ],
    badge: null,
    inStock: null,
    size: "To be confirmed",
    price: "Price to be confirmed",
    priceBDT: null,
  },
  {
    slug: "fragrance-concept-03",
    number: "03",
    name: "Fragrance Concept 03",
    tagline: fill,
    collection: "Floral & Woody",
    mood: "floral-woody",
    category: "FLORAL & WOODY",
    sizes: [{ ml: null, price: null }],
    notes: { top: [fill], heart: [fill], base: [fill] },
    longevity: { value: null, label: fill },
    projection: { value: null, label: fill },
    season: [fill],
    occasion: [fill],
    description: "A visual concept exploring floral and woody fragrance character.",
    images: [
      { view: "front", src: "/images/products/floral-woody/front.webp", alt: "Naseer Perfumes Fragrance Concept 03, front view" },
      { view: "angle-45", src: "/images/products/floral-woody/angle-45.webp", alt: "Naseer Perfumes Fragrance Concept 03, 45-degree view" },
      { view: "side", src: "/images/products/floral-woody/side.webp", alt: "Naseer Perfumes Fragrance Concept 03, side view" },
      { view: "back", src: "/images/products/floral-woody/back.webp", alt: "Naseer Perfumes Fragrance Concept 03, back view" },
    ],
    badge: null,
    inStock: null,
    size: "To be confirmed",
    price: "Price to be confirmed",
    priceBDT: null,
  },
];

export function getProductBySlug(slug: string): ProductConcept | undefined {
  return products.find((product) => product.slug === slug);
}

export function getProductNotes(product: ProductConcept): string[] {
  return [...product.notes.top, ...product.notes.heart, ...product.notes.base]
    .filter((note) => note !== fill);
}

export function formatProductSize(size: ProductSize): string {
  return size.ml === null ? "Size to be confirmed" : `${size.ml} ml`;
}

/**
 * Product catalogue publication gate. Product search, structured data and
 * sitemap entries must not expose the current concept placeholders as facts.
 */
export function isProductPublishable(product: ProductConcept): boolean {
  const isConfirmed = (value: string) => Boolean(value.trim()) && value !== "[FILL]";
  const hasConfirmedNotes = Object.values(product.notes).every(
    (notes) => notes.length > 0 && notes.every(isConfirmed),
  );
  const hasPricedSize = product.sizes.some(
    (size) => size.ml !== null && size.ml > 0 && size.price !== null && size.price >= 0,
  );

  return (
    !/^Fragrance Concept /i.test(product.name) &&
    isConfirmed(product.name) &&
    isConfirmed(product.tagline) &&
    isConfirmed(product.description) &&
    !product.description.toLocaleLowerCase().includes("visual concept") &&
    hasConfirmedNotes &&
    hasPricedSize &&
    product.priceBDT !== null &&
    product.priceBDT >= 0 &&
    product.inStock !== null &&
    product.longevity.value !== null &&
    product.projection.value !== null &&
    product.season.length > 0 &&
    product.season.every(isConfirmed) &&
    product.occasion.length > 0 &&
    product.occasion.every(isConfirmed) &&
    product.images.length > 0 &&
    product.images.every((image) => image.src.startsWith("/") && isConfirmed(image.alt))
  );
}
