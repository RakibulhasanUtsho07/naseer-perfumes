export type SocialPost = {
  id: string;
  image: string;
  alt: string;
  href: string;
  caption: string;
};

/**
 * Add only approved brand-owned images and direct public post URLs.
 * Images must be stored locally in /public or on a configured trusted CDN.
 * This data source is intentionally not populated by scraping.
 */
export const socialPosts: SocialPost[] = [];
