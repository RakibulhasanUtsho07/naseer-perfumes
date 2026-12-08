export type SocialChannel = {
  label: string;
  href: string;
  platform: "instagram" | "facebook" | "pinterest" | "tiktok";
};

/**
 * Keep empty until official, brand-owned profile URLs are supplied.
 * Never populate this list with guessed or placeholder external links.
 */
export const socialChannels: SocialChannel[] = [];

/**
 * Payment provider marks are intentionally not listed until acceptance is confirmed.
 */
export const paymentProviders: string[] = [];
