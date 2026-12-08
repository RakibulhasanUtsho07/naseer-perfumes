export type StoreRegion = {
  id: string;
  label: string;
  currency: string;
  currencyName: string;
  pricingAvailable: boolean;
  note: string;
};

/**
 * Currency display preferences only. No exchange rates are configured here.
 * International price conversion remains disabled until official rates exist.
 */
export const storeRegions: StoreRegion[] = [
  {
    id: "global",
    label: "Global",
    currency: "USD",
    currencyName: "US Dollar",
    pricingAvailable: false,
    note: "USD pricing is not configured yet. No currency conversion has been applied.",
  },
  {
    id: "bd",
    label: "Bangladesh",
    currency: "BDT",
    currencyName: "Bangladeshi Taka",
    pricingAvailable: true,
    note: "Prices, when supplied, are shown in BDT.",
  },
  {
    id: "uk",
    label: "United Kingdom",
    currency: "GBP",
    currencyName: "British Pound",
    pricingAvailable: false,
    note: "GBP pricing is not configured yet. No currency conversion has been applied.",
  },
  {
    id: "eu",
    label: "Europe",
    currency: "EUR",
    currencyName: "Euro",
    pricingAvailable: false,
    note: "EUR pricing is not configured yet. No currency conversion has been applied.",
  },
];

export const DEFAULT_REGION_ID = "global";
export const REGION_STORAGE_KEY = "naseer-perfumes-region";
