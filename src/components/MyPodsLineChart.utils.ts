import { TokenValue } from "@/classes/TokenValue";
import { Plot } from "@/utils/types";

export interface PodLineSegment {
  id: string;
  plots: Plot[];
  plotKeys: string[];
  /** Start place in the unharvested Pod Line (0 = front of line) */
  startPlace: number;
  /** End place in the unharvested Pod Line (<= podLine) */
  endPlace: number;
  /** Exact sum of user's unharvestable Pods in this segment */
  ownedPods: number;
  /** Left offset along the bar (0..100) */
  leftPercent: number;
  /** Proportional width along the bar (0..100) */
  widthPercent: number;
  /** Center position along the bar (0..100) for the indicator line */
  centerPercent: number;
  /** Percentage through the Pod Line where this segment starts (0..100) */
  startLinePercent: number;
  /** Percentage through the Pod Line where this segment ends (0..100) */
  endLinePercent: number;
}

export interface PodLineAxisTick {
  value: number;
  percent: number;
  label: string;
}

/** Merge plots only when separated by <= 0.15% of the pod line (sub-pixel / touching). */
const MERGE_GAP_RATIO = 0.0015;
/** Minimum spacing (% of bar) between static indicator tick lines above the bar so dense clusters stay clean. */
const MIN_TICK_SPACING_PERCENT = 0.65;

const BILLION = 1_000_000_000;
const MILLION = 1_000_000;
const THOUSAND = 1_000;

export function formatCompactPods(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= BILLION) {
    const num = value / BILLION;
    return `${num >= 100 ? num.toFixed(0) : num >= 10 ? num.toFixed(1) : num.toFixed(2)}B`;
  }
  if (value >= MILLION) {
    const num = value / MILLION;
    return `${num >= 100 ? num.toFixed(0) : num >= 10 ? num.toFixed(1) : num.toFixed(2)}M`;
  }
  if (value >= THOUSAND) {
    const num = value / THOUSAND;
    return `${num >= 100 ? num.toFixed(0) : num >= 10 ? num.toFixed(1) : num.toFixed(1)}K`;
  }
  return value >= 10 ? Math.round(value).toLocaleString("en-US") : value.toFixed(2);
}

export function formatAxisPods(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const stripTrailingZero = (s: string) => s.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
  if (value >= BILLION) return `${stripTrailingZero((value / BILLION).toFixed(1))}B`;
  if (value >= MILLION) return `${stripTrailingZero((value / MILLION).toFixed(1))}M`;
  if (value >= THOUSAND) return `${stripTrailingZero((value / THOUSAND).toFixed(1))}K`;
  return Math.round(value).toLocaleString("en-US");
}

export function formatLineShare(owned: number, total: number): string {
  if (!Number.isFinite(owned) || !Number.isFinite(total) || total <= 0 || owned <= 0) {
    return "0%";
  }
  const pct = (owned / total) * 100;
  if (pct < 0.01) return "<0.01%";
  if (pct < 1) return `${pct.toFixed(2)}%`;
  if (pct < 10) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

export function formatPositionPercent(place: number, total: number): string {
  if (!Number.isFinite(place) || !Number.isFinite(total) || total <= 0 || place <= 0) {
    return "0%";
  }
  const pct = Math.min(100, Math.max(0, (place / total) * 100));
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return `${pct.toFixed(1)}%`;
}

export function buildPodLineSegments(
  plots: Plot[],
  harvestableIndex: TokenValue,
  podLine: TokenValue,
): PodLineSegment[] {
  const podLineNum = podLine.toNumber();
  if (!Number.isFinite(podLineNum) || podLineNum <= 0 || plots.length === 0) {
    return [];
  }

  const harvestableNum = harvestableIndex.toNumber();
  const mergeGap = podLineNum * MERGE_GAP_RATIO;

  type RawEntry = {
    plot: Plot;
    key: string;
    startPlace: number;
    endPlace: number;
    ownedPods: number;
  };

  const entries: RawEntry[] = [];
  for (const plot of plots) {
    const unharvestable = plot.unharvestablePods?.toNumber() ?? 0;
    if (!Number.isFinite(unharvestable) || unharvestable <= 0) continue;

    const rawStart = plot.index.toNumber() - harvestableNum;
    const startPlace = Math.max(0, Math.min(podLineNum, rawStart));
    const endPlace = Math.max(startPlace, Math.min(podLineNum, startPlace + unharvestable));

    entries.push({
      plot,
      key: plot.index.toHuman(),
      startPlace,
      endPlace,
      ownedPods: unharvestable,
    });
  }

  if (entries.length === 0) return [];
  entries.sort((a, b) => a.startPlace - b.startPlace);

  const merged: Array<{
    plots: Plot[];
    plotKeys: string[];
    startPlace: number;
    endPlace: number;
    ownedPods: number;
  }> = [];

  for (const entry of entries) {
    const last = merged[merged.length - 1];
    if (last && entry.startPlace - last.endPlace <= mergeGap) {
      last.plots.push(entry.plot);
      last.plotKeys.push(entry.key);
      last.endPlace = Math.max(last.endPlace, entry.endPlace);
      last.ownedPods += entry.ownedPods;
    } else {
      merged.push({
        plots: [entry.plot],
        plotKeys: [entry.key],
        startPlace: entry.startPlace,
        endPlace: entry.endPlace,
        ownedPods: entry.ownedPods,
      });
    }
  }

  return merged.map((group) => {
    const leftPercent = Math.min(100, Math.max(0, (group.startPlace / podLineNum) * 100));
    const rightPercent = Math.min(100, Math.max(leftPercent, (group.endPlace / podLineNum) * 100));
    const widthPercent = rightPercent - leftPercent;
    const centerPercent = Math.min(100, Math.max(0, leftPercent + widthPercent / 2));

    return {
      id: group.plotKeys[0],
      plots: group.plots,
      plotKeys: group.plotKeys,
      startPlace: group.startPlace,
      endPlace: group.endPlace,
      ownedPods: group.ownedPods,
      leftPercent,
      widthPercent,
      centerPercent,
      startLinePercent: leftPercent,
      endLinePercent: rightPercent,
    };
  });
}

/**
 * Selects which segments render static indicator lines above the bar so dense clusters
 * don't stack overlapping hairlines on top of each other.
 */
export function selectIndicatorLineSegments(segments: PodLineSegment[]): PodLineSegment[] {
  if (segments.length <= 1) return segments;
  const selected: PodLineSegment[] = [];
  for (const seg of segments) {
    const prev = selected[selected.length - 1];
    if (!prev || seg.centerPercent - prev.centerPercent >= MIN_TICK_SPACING_PERCENT) {
      selected.push(seg);
    } else if (seg.ownedPods > prev.ownedPods) {
      // Keep the larger plot's indicator line when two segments are nearly on top of each other.
      selected[selected.length - 1] = seg;
    }
  }
  return selected;
}

/**
 * Generates clean interior axis ticks (excluding 0 and podLine endpoints, which are rendered
 * explicitly at the left and right edges).
 */
export function buildPodLineAxisTicks(podLineNum: number): PodLineAxisTick[] {
  if (!Number.isFinite(podLineNum) || podLineNum <= 0) return [];

  // Target ~4 interior ticks using a clean 1 / 2 / 2.5 / 5 × 10^n step.
  const roughStep = podLineNum / 4.5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  let stepMultiplier = 1;
  if (normalized > 5) stepMultiplier = 10;
  else if (normalized > 2.5) stepMultiplier = 5;
  else if (normalized > 2) stepMultiplier = 2.5;
  else if (normalized > 1) stepMultiplier = 2;

  const step = stepMultiplier * magnitude;
  if (step <= 0) return [];

  const ticks: PodLineAxisTick[] = [];
  for (let value = step; value < podLineNum; value += step) {
    const percent = (value / podLineNum) * 100;
    // Skip ticks too close to either edge label ("0" or end total)
    if (percent < 12 || percent > 86) continue;
    ticks.push({
      value,
      percent,
      label: formatAxisPods(value),
    });
  }
  return ticks;
}

/**
 * Finds the segment directly under `pointerPercent`, or the nearest segment within
 * `snapRadiusPercent` so narrow 2px slices remain easy to hover or tap.
 */
export function findNearestSegment(
  segments: PodLineSegment[],
  pointerPercent: number,
  snapRadiusPercent = 2.5,
): PodLineSegment | null {
  if (segments.length === 0) return null;

  let best: PodLineSegment | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const seg of segments) {
    const start = seg.leftPercent;
    const end = seg.leftPercent + seg.widthPercent;
    if (pointerPercent >= start && pointerPercent <= end) {
      return seg;
    }
    const dist = pointerPercent < start ? start - pointerPercent : pointerPercent - end;
    if (dist <= snapRadiusPercent && dist < bestDistance) {
      bestDistance = dist;
      best = seg;
    }
  }

  return best;
}
