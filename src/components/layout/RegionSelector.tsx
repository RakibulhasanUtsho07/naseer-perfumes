"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";

import {
  DEFAULT_REGION_ID,
  REGION_STORAGE_KEY,
  storeRegions,
} from "@/config/regions";

const subscribers = new Set<() => void>();
let fallbackRegion = DEFAULT_REGION_ID;

function getRegionSnapshot() {
  try {
    const saved = window.localStorage.getItem(REGION_STORAGE_KEY);
    return saved && storeRegions.some((region) => region.id === saved)
      ? saved
      : DEFAULT_REGION_ID;
  } catch {
    return fallbackRegion;
  }
}

function getServerRegionSnapshot() {
  return DEFAULT_REGION_ID;
}

function subscribeToRegion(listener: () => void) {
  subscribers.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    subscribers.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function setRegionSnapshot(nextRegionId: string) {
  fallbackRegion = nextRegionId;
  try {
    window.localStorage.setItem(REGION_STORAGE_KEY, nextRegionId);
  } catch {
    // Keep the selection for this session when storage is blocked.
  }
  subscribers.forEach((listener) => listener());
}

export default function RegionSelector({ id = "store-region" }: { id?: string }) {
  const regionId = useSyncExternalStore(
    subscribeToRegion,
    getRegionSnapshot,
    getServerRegionSnapshot,
  );
  const [showNote, setShowNote] = useState(false);

  const selectedRegion = useMemo(
    () => storeRegions.find((region) => region.id === regionId) ?? storeRegions[0],
    [regionId],
  );
  const noteId = `${id}-note`;

  return (
    <div className="region-control">
      <label className="sr-only" htmlFor={id}>Choose region and currency</label>
      <span className="region-control__label" aria-hidden="true">GLOBAL</span>
      <span className="region-control__select-wrap">
        <select
          id={id}
          className="region-control__select"
          value={regionId}
          onChange={(event) => {
            setRegionSnapshot(event.target.value);
            setShowNote(true);
          }}
          onFocus={() => setShowNote(true)}
          onBlur={() => setShowNote(false)}
          aria-describedby={noteId}
        >
          {storeRegions.map((region) => (
            <option key={region.id} value={region.id}>
              {region.label} · {region.currency}
            </option>
          ))}
        </select>
        <ChevronDown size={11} aria-hidden="true" />
      </span>
      <span id={noteId} className="region-control__note" role="status">
        {showNote ? selectedRegion.note : `${selectedRegion.currency} · ${selectedRegion.currencyName}`}
      </span>
    </div>
  );
}
