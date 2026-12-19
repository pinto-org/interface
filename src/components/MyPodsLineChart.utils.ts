import { TokenValue } from "@/classes/TokenValue";
import { Plot } from "@/utils/types";

export interface RawPodEntry {
  plot: Plot;
  key: string;
  startPlace: number;
  endPlace: number;
  ownedPods: number;
}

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
  /** Center position along the bar (0..100) */
  centerPercent: number;
}

export interface LoupeMiniSlice {
  id: string;
  plots: Plot[];
  plotKeys: string[];
  startPlace: number;
  endPlace: number;
  ownedPods: number;
  /** Left offset within the loupe's zoomed mini-bar (0..100) */
  leftPercent: number;
  /** Proportional width within the loupe's zoomed mini-bar (0..100) */
  widthPercent: number;
}

export interface LoupeZone {
  id: string;
  plots: Plot[];
  plotKeys: string[];
  /** Earliest owned plot start place in this zone */
  dataStart: number;
  /** Latest owned plot end place in this zone */
  dataEnd: number;
  /** Padded magnified window start on the Pod Line */
  windowStart: number;
  /** Padded magnified window end on the Pod Line */
  windowEnd: number;
  /** Exact sum of user's unharvestable Pods in this zone */
  ownedPods: number;
  /** Window start as 0..1 fraction of podLine */
  startFrac: number;
  /** Window end as 0..1 fraction of podLine */
  endFrac: number;
  /** Magnified slices projected into [windowStart, windowEnd] */
  miniSlices: LoupeMiniSlice[];
}

export interface PodLineAxisTick {
  value: number;
  percent: number;
  label: string;
}

/** Merge overview bar slices only when separated by <= 0.12% of the pod line (sub-pixel). */
const OVERVIEW_MERGE_GAP_RATIO = 0.0012;
/** Group plots into resting loupe clusters when separated by <= 3.5% of the pod line. */
const LOUPE_CLUSTER_GAP_RATIO = 0.035;
/** Maximum span of a single resting loupe cluster before splitting (~14% of pod line). */
const LOUPE_CLUSTER_MAX_SPAN_RATIO = 0.14;
/** Minimum separation between selected resting loupe centers (% of pod line) so trapezoids stay clean. */
const LOUPE_MIN_CENTER_SEPARATION = 0.14;
/** Merge sub-pixel slices inside a loupe's zoomed mini-bar when gap <= 0.6% of the zoom window. */
const MINI_BAR_MERGE_GAP_RATIO = 0.006;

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
    return `${num >= 100 ? num.toFixed(0) : num.toFixed(1)}K`;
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

export function formatRangeLabel(startPlace: number, endPlace: number): string {
  const startLabel = formatAxisPods(startPlace);
  const endLabel = formatAxisPods(endPlace);
  if (startLabel === endLabel || endPlace - startPlace < 1_000) {
    return formatCompactPods(startPlace);
  }
  return `${startLabel}–${endLabel}`;
}

export function formatLineShare(owned: number, total: number): string {
  if (!Number.isFinite(owned) || !Number.isFinite(total) || total <= 0 || owned <= 0) {
    return "0%";
  }
  const pct = (owned / total) * 100;
  if (pct < 0.01) return "<0.01%";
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

export function getPlotEffectiveTemp(plot: Plot): number | null {
  const bpp = plot.beansPerPod?.toNumber();
  if (!bpp || !Number.isFinite(bpp) || bpp <= 0) return null;
  return (1 / bpp) * 100 - 100;
}

export function extractPodEntries(plots: Plot[], harvestableIndex: TokenValue, podLineNum: number): RawPodEntry[] {
  if (!Number.isFinite(podLineNum) || podLineNum <= 0 || plots.length === 0) {
    return [];
  }

  const harvestableNum = harvestableIndex.toNumber();
  const entries: RawPodEntry[] = [];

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

  entries.sort((a, b) => a.startPlace - b.startPlace);
  return entries;
}

export function buildPodLineSegments(
  plots: Plot[],
  harvestableIndex: TokenValue,
  podLine: TokenValue,
): PodLineSegment[] {
  const podLineNum = podLine.toNumber();
  const entries = extractPodEntries(plots, harvestableIndex, podLineNum);
  if (entries.length === 0) return [];

  const mergeGap = podLineNum * OVERVIEW_MERGE_GAP_RATIO;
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
    };
  });
}

/**
 * Projects plots overlapping `[windowStart, windowEnd]` into magnified slices (0..100%)
 * for a Loupe card's zoomed mini-bar.
 */
export function buildMiniBarSlices(entries: RawPodEntry[], windowStart: number, windowEnd: number): LoupeMiniSlice[] {
  const windowSpan = windowEnd - windowStart;
  if (windowSpan <= 0 || entries.length === 0) return [];

  const visible = entries.filter((e) => e.endPlace >= windowStart && e.startPlace <= windowEnd);
  if (visible.length === 0) return [];

  const mergeGap = windowSpan * MINI_BAR_MERGE_GAP_RATIO;
  const merged: Array<{
    plots: Plot[];
    plotKeys: string[];
    startPlace: number;
    endPlace: number;
    ownedPods: number;
  }> = [];

  for (const entry of visible) {
    const clippedStart = Math.max(windowStart, entry.startPlace);
    const clippedEnd = Math.min(windowEnd, entry.endPlace);
    const last = merged[merged.length - 1];
    if (last && clippedStart - last.endPlace <= mergeGap) {
      last.plots.push(entry.plot);
      last.plotKeys.push(entry.key);
      last.endPlace = Math.max(last.endPlace, clippedEnd);
      last.ownedPods += entry.ownedPods;
    } else {
      merged.push({
        plots: [entry.plot],
        plotKeys: [entry.key],
        startPlace: clippedStart,
        endPlace: clippedEnd,
        ownedPods: entry.ownedPods,
      });
    }
  }

  return merged.map((group) => {
    const leftPercent = Math.min(100, Math.max(0, ((group.startPlace - windowStart) / windowSpan) * 100));
    const rightPercent = Math.min(100, Math.max(leftPercent, ((group.endPlace - windowStart) / windowSpan) * 100));
    return {
      id: group.plotKeys[0],
      plots: group.plots,
      plotKeys: group.plotKeys,
      startPlace: group.startPlace,
      endPlace: group.endPlace,
      ownedPods: group.ownedPods,
      leftPercent,
      widthPercent: rightPercent - leftPercent,
    };
  });
}

function makeLoupeZone(
  id: string,
  zoneEntries: RawPodEntry[],
  allEntries: RawPodEntry[],
  podLineNum: number,
  explicitWindow?: { start: number; end: number },
): LoupeZone {
  const dataStart = zoneEntries[0]?.startPlace ?? explicitWindow?.start ?? 0;
  const dataEnd = zoneEntries.reduce((max, e) => Math.max(max, e.endPlace), dataStart);
  const ownedPods = zoneEntries.reduce((sum, e) => sum + e.ownedPods, 0);

  let windowStart: number;
  let windowEnd: number;
  if (explicitWindow) {
    windowStart = Math.max(0, explicitWindow.start);
    windowEnd = Math.min(podLineNum, Math.max(windowStart + 1, explicitWindow.end));
  } else {
    const rawSpan = Math.max(0, dataEnd - dataStart);
    const minWindow = Math.max(podLineNum * 0.012, rawSpan * 1.28);
    const pad = Math.max((minWindow - rawSpan) / 2, rawSpan * 0.14);
    windowStart = Math.max(0, dataStart - pad);
    windowEnd = Math.min(podLineNum, dataEnd + pad);
    // Keep minimum window width when clamped at either edge
    if (windowEnd - windowStart < minWindow) {
      if (windowStart === 0) {
        windowEnd = Math.min(podLineNum, minWindow);
      } else if (windowEnd === podLineNum) {
        windowStart = Math.max(0, podLineNum - minWindow);
      }
    }
  }

  return {
    id,
    plots: zoneEntries.map((e) => e.plot),
    plotKeys: zoneEntries.map((e) => e.key),
    dataStart,
    dataEnd,
    windowStart,
    windowEnd,
    ownedPods,
    startFrac: Math.min(1, Math.max(0, windowStart / podLineNum)),
    endFrac: Math.min(1, Math.max(0, windowEnd / podLineNum)),
    miniSlices: buildMiniBarSlices(allEntries, windowStart, windowEnd),
  };
}

/**
 * Selects 1 to `maxZones` (default 3) well-separated, non-overlapping resting Loupe zones
 * sorted left-to-right along the Pod Line so resting trapezoids never cross.
 */
export function buildRestingLoupeZones(
  plots: Plot[],
  harvestableIndex: TokenValue,
  podLine: TokenValue,
  maxZones = 3,
): LoupeZone[] {
  const podLineNum = podLine.toNumber();
  const entries = extractPodEntries(plots, harvestableIndex, podLineNum);
  if (entries.length === 0) return [];

  const maxGap = podLineNum * LOUPE_CLUSTER_GAP_RATIO;
  const maxSpan = podLineNum * LOUPE_CLUSTER_MAX_SPAN_RATIO;

  const clusters: RawPodEntry[][] = [];
  for (const entry of entries) {
    const current = clusters[clusters.length - 1];
    if (
      current &&
      entry.startPlace - current[current.length - 1].endPlace <= maxGap &&
      entry.endPlace - current[0].startPlace <= maxSpan
    ) {
      current.push(entry);
    } else {
      clusters.push([entry]);
    }
  }

  const candidateZones = clusters.map((cluster) =>
    makeLoupeZone(`zone-${cluster[0].key}`, cluster, entries, podLineNum),
  );

  if (candidateZones.length <= maxZones) {
    return candidateZones;
  }

  // Greedily select the top-Pod zones that maintain clean horizontal separation,
  // then sort left-to-right so trapezoids never cross.
  const ranked = [...candidateZones].sort((a, b) => b.ownedPods - a.ownedPods);
  const picked: LoupeZone[] = [];

  for (const candidate of ranked) {
    if (picked.length >= maxZones) break;
    const candCenter = (candidate.startFrac + candidate.endFrac) / 2;
    const overlapsOrTooClose = picked.some((existing) => {
      const existingCenter = (existing.startFrac + existing.endFrac) / 2;
      const windowsOverlap = candidate.windowStart < existing.windowEnd && candidate.windowEnd > existing.windowStart;
      return windowsOverlap || Math.abs(candCenter - existingCenter) < LOUPE_MIN_CENTER_SEPARATION;
    });
    if (!overlapsOrTooClose) {
      picked.push(candidate);
    }
  }

  // If separation was strict and left slots open, fill with next largest non-overlapping clusters
  if (picked.length < maxZones) {
    for (const candidate of ranked) {
      if (picked.length >= maxZones) break;
      if (picked.includes(candidate)) continue;
      const windowsOverlap = picked.some(
        (existing) => candidate.windowStart < existing.windowEnd && candidate.windowEnd > existing.windowStart,
      );
      if (!windowsOverlap) {
        picked.push(candidate);
      }
    }
  }

  picked.sort((a, b) => a.windowStart - b.windowStart);
  return picked;
}

/**
 * Builds a live magnified Loupe zone centered around a scrubbed place (or specific plot)
 * when hovering outside the resting loupes.
 */
export function buildLiveLoupeZone(entries: RawPodEntry[], centerPlace: number, podLineNum: number): LoupeZone {
  const halfWindow = podLineNum * 0.015; // 3% total window (~1.3M on 43.7M line)
  let windowStart = Math.max(0, centerPlace - halfWindow);
  const windowEnd = Math.min(podLineNum, windowStart + halfWindow * 2);
  if (windowEnd - windowStart < halfWindow * 2) {
    windowStart = Math.max(0, windowEnd - halfWindow * 2);
  }

  const contained = entries.filter((e) => e.endPlace >= windowStart && e.startPlace <= windowEnd);
  return makeLoupeZone("live-loupe", contained, entries, podLineNum, {
    start: windowStart,
    end: windowEnd,
  });
}

/**
 * Generates clean interior axis ticks (excluding 0 and podLine endpoints).
 */
export function buildPodLineAxisTicks(podLineNum: number): PodLineAxisTick[] {
  if (!Number.isFinite(podLineNum) || podLineNum <= 0) return [];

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
 * Finds the nearest overview segment within `snapRadiusPercent` of `pointerPercent`.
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

/**
 * Finds the nearest mini-bar slice inside a Loupe card for a pointer fraction (0..100).
 */
export function findNearestMiniSlice(
  slices: LoupeMiniSlice[],
  pointerPercent: number,
  snapRadiusPercent = 6,
): LoupeMiniSlice | null {
  if (slices.length === 0) return null;
  let best: LoupeMiniSlice | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const slice of slices) {
    const start = slice.leftPercent;
    const end = slice.leftPercent + slice.widthPercent;
    if (pointerPercent >= start && pointerPercent <= end) return slice;
    const dist = pointerPercent < start ? start - pointerPercent : pointerPercent - end;
    if (dist <= snapRadiusPercent && dist < bestDist) {
      bestDist = dist;
      best = slice;
    }
  }
  return best;
}
