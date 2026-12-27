import type { TV } from "@/classes/TokenValue";
import { MORNING_AUCTION_DURATION } from "@/constants/morning";
import { scaleTemperatureWithMaxTemperature } from "@/state/protocol/field";
import { getBlockchainNow } from "@/state/protocol/sun";
import { useTemperature } from "@/state/useFieldData";
import { useMorning, useSunData, useTimeOffset } from "@/state/useSunData";
import { useEffect, useMemo, useState } from "react";
import { normalizeTV } from "./../utils/number";

/**
 * Hook that provides continuous time tracking during the morning auction period.
 * Updates at 60fps using requestAnimationFrame for smooth animations.
 *
 * @returns {number} Seconds elapsed since sunrise (fractional, e.g., 45.234)
 *                   Returns 0 when not in morning period or before sunrise
 */
export function useContinuousMorningTime(): number {
  const morning = useMorning();
  const season = useSunData();
  const timeOffsetMs = useTimeOffset();
  const [secondsElapsed, setSecondsElapsed] = useState<number>(0);

  const isMorning = morning.isMorning;

  // Use stable reference for sunrise timestamp (only changes when the actual timestamp value changes)
  const sunriseTimestampSeconds = useMemo(() => {
    return season.timestamp?.toSeconds() ?? 0;
  }, [season.timestamp?.toMillis()]);

  useEffect(() => {
    if (!isMorning || !sunriseTimestampSeconds) {
      setSecondsElapsed(0);
      return;
    }

    let animationFrameId: number;

    const updateTime = () => {
      // Use blockchain-synchronized time
      const blockchainNow = getBlockchainNow(timeOffsetMs);
      const nowSecs = blockchainNow.toSeconds();

      // Calculate fractional seconds elapsed since sunrise
      const elapsed = nowSecs - sunriseTimestampSeconds;

      // Clamp between 0 and MORNING_AUCTION_DURATION (600 seconds)
      const clampedElapsed = Math.max(0, Math.min(elapsed, MORNING_AUCTION_DURATION));

      setSecondsElapsed(clampedElapsed);

      // Continue the animation loop
      animationFrameId = requestAnimationFrame(updateTime);
    };

    // Start the animation loop
    animationFrameId = requestAnimationFrame(updateTime);

    // Cleanup on unmount or when dependencies change
    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [isMorning, sunriseTimestampSeconds, timeOffsetMs]);

  return secondsElapsed;
}

/**
 * Hook that provides scaled temperature updates during the morning auction period.
 * Updates at a configurable interval (default: 2 seconds) for efficient temperature tracking.
 *
 * @param {number} intervalMs - Interval in milliseconds for temperature updates (default: 2000ms)
 * @returns {{ max: TV, scaled: TV, isLoading: boolean }} Object containing max and scaled temperatures with loading state
 *
 * During morning: Calculates scaled temperature based on elapsed time using the logarithmic formula
 * After the Morning Auction: The contract maximum applies, even if the scaled read predates the boundary.
 */
export function useScaledTemperature(intervalMs: number = 2000): { max: TV; scaled: TV; isLoading: boolean } {
  const morning = useMorning();
  const season = useSunData();
  const timeOffsetMs = useTimeOffset();
  const contractTemperature = useTemperature();

  const { max, scaled, isLoading } = contractTemperature;
  const sunrise = season.timestamp?.toSeconds() ?? 0;
  const calculate = morning.isMorning && sunrise > 0 && !isLoading && !max.lt(0);
  // Only the clock needs local state. Mirroring the contract value here can
  // leave the loading sentinel in place after an asynchronous read completes.
  const [now, setNow] = useState<number>();
  useEffect(() => {
    if (!calculate) {
      setNow(undefined);
      return;
    }
    const update = () => setNow(getBlockchainNow(timeOffsetMs).toSeconds());
    update();
    const timer = setInterval(update, intervalMs);
    return () => clearInterval(timer);
  }, [calculate, intervalMs, timeOffsetMs]);

  return useMemo(() => {
    if (!calculate) {
      // The stored temperature() sample may still be from the first seconds of Morning.
      // Match the contract's inclusive cutoff without requiring a read at exactly that second.
      const ended =
        !isLoading &&
        !max.lt(0) &&
        sunrise > 0 &&
        getBlockchainNow(timeOffsetMs).toSeconds() - sunrise >= MORNING_AUCTION_DURATION;
      return { max, scaled: ended ? max : normalizeTV(scaled), isLoading };
    }
    const elapsed = (now ?? getBlockchainNow(timeOffsetMs).toSeconds()) - sunrise;
    const clamped = Math.max(0, Math.min(elapsed, MORNING_AUCTION_DURATION));
    return { max, scaled: scaleTemperatureWithMaxTemperature(max, clamped), isLoading };
  }, [calculate, max, scaled, isLoading, sunrise, timeOffsetMs, now]);
}
