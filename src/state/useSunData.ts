import { InvalidateOptions, InvalidateQueryFilters, useQueryClient } from "@tanstack/react-query";
import { atom, useAtomValue } from "jotai";
import { useCallback } from "react";
import { SunQueryKeys } from "./protocol/sun";
import {
  morningAtom,
  seasonAtom,
  seasonTimeAtom,
  sunQueryKeysAtom,
  sunriseRemainingAtom,
  timeOffsetAtom,
} from "./protocol/sun/sun.atoms";

// Atoms
const currentSeasonAtom = atom((get) => get(seasonAtom).current);

// Hooks
export function useSunData() {
  return useAtomValue(seasonAtom);
}

export function useSeasonTime() {
  return useAtomValue(seasonTimeAtom);
}

export function useSeason() {
  return useAtomValue(currentSeasonAtom);
}

export const useRemainingUntilSunrise = () => {
  return useAtomValue(sunriseRemainingAtom);
};

export function useMorning() {
  return useAtomValue(morningAtom);
}

export function useTimeOffset() {
  return useAtomValue(timeOffsetAtom);
}

export function useSeasonQueryKeys() {
  return useAtomValue(sunQueryKeysAtom);
}

// Query keys Invalidation
type SunQueryKey = keyof SunQueryKeys;

export function useInvalidateSun() {
  const queryKeys = useSeasonQueryKeys();
  const qc = useQueryClient();

  return useCallback(
    (key: SunQueryKey | SunQueryKey[] | "all", filters?: InvalidateQueryFilters, options?: InvalidateOptions) => {
      const keys = key === "all" ? (Object.keys(queryKeys) as SunQueryKey[]) : Array.isArray(key) ? key : [key];

      keys.forEach((k) => {
        const targetKey = queryKeys[k];
        if (!targetKey || targetKey.length === 0) return;
        qc.invalidateQueries({ queryKey: targetKey, ...filters, ...options });
      });
    },
    [queryKeys, qc],
  );
}
