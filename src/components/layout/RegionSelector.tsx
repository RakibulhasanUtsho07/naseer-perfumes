"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import {
  DEFAULT_REGION_ID,
  REGION_STORAGE_KEY,
  storeRegions,
} from "@/config/regions";

export default function RegionSelector() {
  const [regionId, setRegionId] = useState(DEFAULT_REGION_ID);
  const [showNote, setShowNote] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REGION_STORAGE_KEY);
      if (saved && storeRegions.some((region) => region.id === saved)) {
        setRegionId(saved);
      }
    } catch {
      // The selector remains usable when browser storage is unavailable.
    }
  }, []);

  const selectedRegion = useMemo(
    () => storeRegions.find((region) => region.id === regionId) ?? storeRegions[0],
    [regionId],
  );

  function handleChange(nextId: string) {
    setRegionId(nextId);
    setShowNote(true);
    try {
      window.localStorage.setItem(REGION_STORAGE_KEY, nextId);
    } catch {
      // Region selection still updates for the current session.
    }
  }

  return (
    <div className="region-control">
      <label className="sr-only" htmlFor="store-region">Choose region and currency</label>
      <span className="region-control__label" aria-hidden="true">GLOBAL</span>
      <span className="region-control__select-wrap">
        <select
          id="store-region"
          className="region-control__select"
          value={regionId}
          onChange={(event) => handleChange(event.target.value)}
          onFocus={() => setShowNote(true)}
          onBlur={() => setShowNote(false)}
          aria-describedby="region-currency-note"
        >
          {storeRegions.map((region) => (
            <option key={region.id} value={region.id}>
              {region.label} · {region.currency}
            </option>
          ))}
        </select>
        <ChevronDown size={11} aria-hidden="true" />
      </span>
      <span id="region-currency-note" className="region-control__note" role="status">
        {showNote ? selectedRegion.note : `${selectedRegion.currency} · ${selectedRegion.currencyName}`}
      </span>
    </div>
  );
}
