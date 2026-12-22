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
  /** End place in the unharvested Pod Line (<= effectivePodLine) */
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
  /** Visible Pods inside the clipped [startPlace, endPlace] span of this window */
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
  /** Earliest visible owned plot start place in this zone */
  dataStart: number;
  /** Latest visible owned plot end place in this zone */
  dataEnd: number;
  /** Padded magnified window start on the Pod Line */
  windowStart: number;
  /** Padded magnified window end on the Pod Line */
  windowEnd: number;
  /** Exact sum of visible owned Pods inside [windowStart, windowEnd] */
  ownedPods: number;
  /** Window start as 0..1 fraction of podLine */
  startFrac: number;
  /** Window end as 0..1 fraction of podLine */
  endFrac: number;
  /** Magnified slices projected into [windowStart, windowEnd] */
  miniSlices: LoupeMiniSlice[];
}

export interface CardLayout {
  x: number;
  width: number;
  sourceX0: number;
  sourceX1: number;
}

export interface VisualBarSlice {
  id: string;
  plotKeys: string[];
  leftPercent: number;
  widthPercent: number;
  minWidthPx: number;
  /** 1 for true-scale or isolated markers; proportional density (0.15..1) for crowded sub-pixel runs */
  opacity: number;
}

export interface PodLineAxisTick {
  value: number;
  percent: number;
  label: string;
}

export type OverviewPointerResolution =
  | {
      kind: "rest";
      zone: LoupeZone;
      slice: LoupeMiniSlice | null;
      plotKey: string;
    }
  | {
      kind: "live";
      centerPlace: number;
      entry: RawPodEntry | null;
      plotKey: string | null;
    };

/** Default sub-pixel visual merge threshold (~0.75px on a 750px bar) when width is unknown. */
const OVERVIEW_MERGE_GAP_RATIO = 0.001;
/** Group plots into resting loupe clusters when separated by <= 3.5% of the pod line. */
const LOUPE_CLUSTER_GAP_RATIO = 0.035;
/** Maximum span of a single resting loupe cluster before splitting (~14% of pod line). */
const LOUPE_CLUSTER_MAX_SPAN_RATIO = 0.14;
/** Minimum separation between selected resting loupe centers (% of pod line) when pruning > maxZones. */
const LOUPE_MIN_CENTER_SEPARATION = 0.14;
/** Merge sub-pixel slices inside a loupe's zoomed mini-bar when gap <= 0.5% of the zoom window. */
const MINI_BAR_MERGE_GAP_RATIO = 0.005;

export const CARD_GAP = 14;
export const MIN_BRACKET_PX = 8;

const BILLION = 1_000_000_000;
const MILLION = 1_000_000;
const THOUSAND = 1_000;

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function formatCompactPods(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  // Promote cleanly across unit and precision-step boundaries (no "1000K" or "100.0K").
  if (value >= 999_500_000) {
    const num = value / BILLION;
    return `${num >= 99.95 ? num.toFixed(0) : num >= 9.995 ? num.toFixed(1) : num.toFixed(2)}B`;
  }
  if (value >= 999_500) {
    const num = value / MILLION;
    return `${num >= 99.95 ? num.toFixed(0) : num >= 9.995 ? num.toFixed(1) : num.toFixed(2)}M`;
  }
  if (value >= THOUSAND) {
    const num = value / THOUSAND;
    return `${num >= 99.95 ? num.toFixed(0) : num.toFixed(1)}K`;
  }
  return value >= 10 ? Math.round(value).toLocaleString("en-US") : value.toFixed(2);
}

export function formatAxisPods(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const stripTrailingZero = (s: string) => s.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
  // Promote before 1-decimal rounding reaches 1000.0K or 1000.0M
  if (value >= 999_950_000) return `${stripTrailingZero((value / BILLION).toFixed(1))}B`;
  if (value >= 999_950) return `${stripTrailingZero((value / MILLION).toFixed(1))}M`;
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
  const pct = clamp((place / total) * 100, 0, 100);
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return `${pct.toFixed(1)}%`;
}

export function getPlotEffectiveTemp(plot: Plot): number | null {
  const bpp = plot.beansPerPod?.toNumber();
  if (!bpp || !Number.isFinite(bpp) || bpp <= 0) return null;
  return (1 / bpp) * 100 - 100;
}

/**
 * Computes the effective Pod Line upper bound so plots from a slightly fresher snapshot than
 * `podLine` are never crushed to zero width at 100% while retaining full ownership.
 */
export function resolveEffectivePodLine(plots: Plot[], harvestableIndex: TokenValue, podLine: TokenValue): number {
  const baseLine = podLine.toNumber();
  if (!Number.isFinite(baseLine) || baseLine <= 0) return 0;

  const harvestableNum = harvestableIndex.toNumber();
  let maxEnd = baseLine;
  for (const plot of plots) {
    const unharvestable = plot.unharvestablePods?.toNumber() ?? 0;
    if (!Number.isFinite(unharvestable) || unharvestable <= 0) continue;
    const rawStart = Math.max(0, plot.index.toNumber() - harvestableNum);
    const rawEnd = rawStart + unharvestable;
    if (Number.isFinite(rawEnd) && rawEnd > maxEnd) {
      maxEnd = rawEnd;
    }
  }
  return maxEnd;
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
    const startPlace = clamp(rawStart, 0, podLineNum);
    const endPlace = clamp(startPlace + unharvestable, startPlace, podLineNum);
    const clippedSpan = endPlace - startPlace;
    const ownedPods = clippedSpan > 0 ? Math.min(unharvestable, clippedSpan) : 0;
    if (ownedPods <= 0) continue;

    entries.push({
      plot,
      key: plot.index.toHuman(),
      startPlace,
      endPlace,
      ownedPods,
    });
  }

  entries.sort((a, b) => a.startPlace - b.startPlace);
  return entries;
}

/**
 * Merges visually adjacent overview slices while bounding accumulated unowned gaps so dense
 * micro-plot portfolios never chain into exaggerated solid blocks.
 */
export function buildPodLineSegments(
  plots: Plot[],
  harvestableIndex: TokenValue,
  podLine: TokenValue,
  barWidthPx?: number,
): PodLineSegment[] {
  const podLineNum = resolveEffectivePodLine(plots, harvestableIndex, podLine);
  const entries = extractPodEntries(plots, harvestableIndex, podLineNum);
  if (entries.length === 0) return [];

  // Scale sub-pixel merge threshold to actual bar width when measured (~0.75px),
  // and cap accumulated unowned gap inside any merged run so tiny sparse plots cannot chain.
  const pixelMergeGap =
    barWidthPx && barWidthPx > 0 ? (podLineNum / barWidthPx) * 0.75 : podLineNum * OVERVIEW_MERGE_GAP_RATIO;
  const maxGap = Math.min(podLineNum * OVERVIEW_MERGE_GAP_RATIO, pixelMergeGap);

  const merged: Array<{
    plots: Plot[];
    plotKeys: string[];
    startPlace: number;
    endPlace: number;
    ownedPods: number;
    accumulatedGap: number;
  }> = [];

  for (const entry of entries) {
    const last = merged[merged.length - 1];
    const gap = last ? Math.max(0, entry.startPlace - last.endPlace) : Number.POSITIVE_INFINITY;
    const nextOwned = last ? last.ownedPods + entry.ownedPods : entry.ownedPods;
    const nextGapTotal = last ? last.accumulatedGap + gap : 0;

    // Only merge if the immediate gap is sub-pixel AND total unowned gap stays bounded by owned width
    // (or strictly zero-gap touching plots).
    const canMerge = last !== undefined && gap <= maxGap && (gap === 0 || nextGapTotal <= nextOwned);

    if (canMerge && last) {
      last.plots.push(entry.plot);
      last.plotKeys.push(entry.key);
      last.endPlace = Math.max(last.endPlace, entry.endPlace);
      last.ownedPods = nextOwned;
      last.accumulatedGap = nextGapTotal;
    } else {
      merged.push({
        plots: [entry.plot],
        plotKeys: [entry.key],
        startPlace: entry.startPlace,
        endPlace: entry.endPlace,
        ownedPods: entry.ownedPods,
        accumulatedGap: 0,
      });
    }
  }

  return merged.map((group) => {
    const leftPercent = clamp((group.startPlace / podLineNum) * 100, 0, 100);
    const rightPercent = clamp((group.endPlace / podLineNum) * 100, leftPercent, 100);
    const widthPercent = rightPercent - leftPercent;
    const centerPercent = clamp(leftPercent + widthPercent / 2, 0, 100);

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

function getClippedEntryPods(entry: RawPodEntry, clippedStart: number, clippedEnd: number): number {
  const fullSpan = entry.endPlace - entry.startPlace;
  const visibleSpan = Math.max(0, clippedEnd - clippedStart);
  if (fullSpan <= 0 || visibleSpan <= 0) return 0;
  if (visibleSpan >= fullSpan) return entry.ownedPods;
  return entry.ownedPods * (visibleSpan / fullSpan);
}

/**
 * Projects plots strictly overlapping `[windowStart, windowEnd]` into magnified slices (0..100%)
 * for a Loupe card's zoomed mini-bar, with clipped ownership matching the visible span and
 * bounded accumulated gaps so sparse micro-plots cannot chain.
 */
export function buildMiniBarSlices(entries: RawPodEntry[], windowStart: number, windowEnd: number): LoupeMiniSlice[] {
  const windowSpan = windowEnd - windowStart;
  if (windowSpan <= 0 || entries.length === 0) return [];

  // Strict positive overlap prevents boundary-touching zero-width slices from sneaking into adjacent windows.
  const visible = entries.filter((e) => e.endPlace > windowStart && e.startPlace < windowEnd);
  if (visible.length === 0) return [];

  const maxGap = windowSpan * MINI_BAR_MERGE_GAP_RATIO;
  const merged: Array<{
    plots: Plot[];
    plotKeys: string[];
    startPlace: number;
    endPlace: number;
    ownedPods: number;
    accumulatedGap: number;
  }> = [];

  for (const entry of visible) {
    const clippedStart = Math.max(windowStart, entry.startPlace);
    const clippedEnd = Math.min(windowEnd, entry.endPlace);
    const visiblePods = getClippedEntryPods(entry, clippedStart, clippedEnd);
    if (visiblePods <= 0) continue;

    const last = merged[merged.length - 1];
    const gap = last ? Math.max(0, clippedStart - last.endPlace) : Number.POSITIVE_INFINITY;
    const nextOwned = last ? last.ownedPods + visiblePods : visiblePods;
    const nextGapTotal = last ? last.accumulatedGap + gap : 0;

    const canMerge = last !== undefined && gap <= maxGap && (gap === 0 || nextGapTotal <= nextOwned);

    if (canMerge && last) {
      last.plots.push(entry.plot);
      last.plotKeys.push(entry.key);
      last.endPlace = Math.max(last.endPlace, clippedEnd);
      last.ownedPods = nextOwned;
      last.accumulatedGap = nextGapTotal;
    } else {
      merged.push({
        plots: [entry.plot],
        plotKeys: [entry.key],
        startPlace: clippedStart,
        endPlace: clippedEnd,
        ownedPods: visiblePods,
        accumulatedGap: 0,
      });
    }
  }

  return merged.map((group) => {
    const leftPercent = clamp(((group.startPlace - windowStart) / windowSpan) * 100, 0, 100);
    const rightPercent = clamp(((group.endPlace - windowStart) / windowSpan) * 100, leftPercent, 100);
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

function buildZoneForWindow(
  id: string,
  entriesInScope: RawPodEntry[],
  podLineNum: number,
  windowStart: number,
  windowEnd: number,
): LoupeZone {
  const safeStart = clamp(windowStart, 0, podLineNum);
  const minSpan = Math.min(podLineNum, Math.max(1e-6, podLineNum * 1e-6));
  const safeEnd = clamp(Math.max(windowEnd, safeStart + minSpan), safeStart, podLineNum);

  const overlapping = entriesInScope.filter((e) => e.endPlace > safeStart && e.startPlace < safeEnd);
  const clippedDataStart = overlapping.length > 0 ? Math.max(safeStart, overlapping[0].startPlace) : safeStart;
  const clippedDataEnd =
    overlapping.length > 0
      ? Math.min(
          safeEnd,
          overlapping.reduce((max, e) => Math.max(max, e.endPlace), clippedDataStart),
        )
      : safeEnd;

  const ownedPods = overlapping.reduce((sum, e) => {
    const cStart = Math.max(safeStart, e.startPlace);
    const cEnd = Math.min(safeEnd, e.endPlace);
    return sum + getClippedEntryPods(e, cStart, cEnd);
  }, 0);

  return {
    id,
    plots: overlapping.map((e) => e.plot),
    plotKeys: overlapping.map((e) => e.key),
    dataStart: clippedDataStart,
    dataEnd: clippedDataEnd,
    windowStart: safeStart,
    windowEnd: safeEnd,
    ownedPods,
    startFrac: clamp(safeStart / podLineNum, 0, 1),
    endFrac: clamp(safeEnd / podLineNum, 0, 1),
    miniSlices: buildMiniBarSlices(overlapping, safeStart, safeEnd),
  };
}

/**
 * Selects 1 to `maxZones` (default 3) strictly non-overlapping resting Loupe zones
 * sorted left-to-right along the Pod Line so resting trapezoids never cross and plots
 * are never duplicated across cards (including for <= 3 clusters).
 */
export function buildRestingLoupeZones(
  plots: Plot[],
  harvestableIndex: TokenValue,
  podLine: TokenValue,
  maxZones = 3,
): LoupeZone[] {
  const podLineNum = resolveEffectivePodLine(plots, harvestableIndex, podLine);
  const entries = extractPodEntries(plots, harvestableIndex, podLineNum);
  if (entries.length === 0 || maxZones <= 0) return [];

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

  // Constrain each cluster's padding to the midpoint between neighboring clusters so adjacent
  // clusters never generate overlapping zoom windows or duplicate each other's plots.
  const clusterBounds = clusters.map((cluster) => ({
    entries: cluster,
    dataStart: cluster[0].startPlace,
    dataEnd: cluster.reduce((max, e) => Math.max(max, e.endPlace), cluster[0].startPlace),
  }));

  const candidateZones: LoupeZone[] = clusterBounds.map((cluster, idx) => {
    const prevEnd = idx > 0 ? clusterBounds[idx - 1].dataEnd : 0;
    const nextStart = idx < clusterBounds.length - 1 ? clusterBounds[idx + 1].dataStart : podLineNum;
    const leftLimit = idx > 0 ? (prevEnd + cluster.dataStart) / 2 : 0;
    const rightLimit = idx < clusterBounds.length - 1 ? (cluster.dataEnd + nextStart) / 2 : podLineNum;

    const rawSpan = Math.max(0, cluster.dataEnd - cluster.dataStart);
    const desiredWindow = Math.max(podLineNum * 0.012, rawSpan * 1.28);
    const desiredPad = Math.max((desiredWindow - rawSpan) / 2, rawSpan * 0.14);

    let windowStart = Math.max(leftLimit, cluster.dataStart - desiredPad);
    let windowEnd = Math.min(rightLimit, cluster.dataEnd + desiredPad);

    // Keep minimum desired window if room exists within [leftLimit, rightLimit]
    const availableSpan = rightLimit - leftLimit;
    if (windowEnd - windowStart < desiredWindow && availableSpan > windowEnd - windowStart) {
      const targetSpan = Math.min(desiredWindow, availableSpan);
      if (windowStart === leftLimit) {
        windowEnd = Math.min(rightLimit, leftLimit + targetSpan);
      } else if (windowEnd === rightLimit) {
        windowStart = Math.max(leftLimit, rightLimit - targetSpan);
      }
    }

    return buildZoneForWindow(`zone-${cluster.entries[0].key}`, cluster.entries, podLineNum, windowStart, windowEnd);
  });

  // Always enforce strict non-overlap (even when candidateZones.length <= maxZones),
  // prioritizing highest-Pod zones when pruning down to maxZones.
  const ranked = [...candidateZones].sort((a, b) => b.ownedPods - a.ownedPods);
  const picked: LoupeZone[] = [];

  for (const candidate of ranked) {
    if (picked.length >= maxZones) break;
    const candCenter = (candidate.startFrac + candidate.endFrac) / 2;
    const conflicts = picked.some((existing) => {
      const existingCenter = (existing.startFrac + existing.endFrac) / 2;
      const windowsOverlap = candidate.windowStart < existing.windowEnd && candidate.windowEnd > existing.windowStart;
      const tooClose =
        candidateZones.length > maxZones && Math.abs(candCenter - existingCenter) < LOUPE_MIN_CENTER_SEPARATION;
      return windowsOverlap || tooClose;
    });
    if (!conflicts) {
      picked.push(candidate);
    }
  }

  // If strict separation left slots open, fill with next largest strictly non-overlapping candidates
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
 * when hovering outside the resting loupes. Finalizes window bounds BEFORE filtering plots.
 */
export function buildLiveLoupeZone(entries: RawPodEntry[], centerPlace: number, podLineNum: number): LoupeZone {
  const halfWindow = podLineNum * 0.015; // 3% total window
  let windowStart = Math.max(0, centerPlace - halfWindow);
  const windowEnd = Math.min(podLineNum, windowStart + halfWindow * 2);
  if (windowEnd - windowStart < halfWindow * 2) {
    windowStart = Math.max(0, windowEnd - halfWindow * 2);
  }
  return buildZoneForWindow("live-loupe", entries, podLineNum, windowStart, windowEnd);
}

/**
 * Shared hover & click resolution on the overview bar so hovering and clicking ALWAYS agree
 * on the exact plot/zone. Direct ownership always takes precedence over padded zone brackets.
 */
export function resolveOverviewPointer(
  place: number,
  podLineNum: number,
  entries: RawPodEntry[],
  restingZones: LoupeZone[],
): OverviewPointerResolution {
  const frac = podLineNum > 0 ? clamp(place / podLineNum, 0, 1) : 0;

  // 1. Direct ownership check first so a pointer inside Plot A can never be hijacked by Plot B's padded bracket.
  const directEntry = entries.find((e) => place >= e.startPlace && place <= e.endPlace) ?? null;
  if (directEntry) {
    const ownerZone = restingZones.find((z) => z.plotKeys.includes(directEntry.key)) ?? null;
    if (ownerZone) {
      const ownerSlice = ownerZone.miniSlices.find((s) => s.plotKeys.includes(directEntry.key)) ?? null;
      return {
        kind: "rest",
        zone: ownerZone,
        slice: ownerSlice,
        plotKey: directEntry.key,
      };
    }
    return {
      kind: "live",
      centerPlace: place,
      entry: directEntry,
      plotKey: directEntry.key,
    };
  }

  // 2. Not directly inside an entry: check if pointer sits inside a resting zone's source bracket
  let matchedZone: LoupeZone | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  const hitPad = 0.006;
  for (const zone of restingZones) {
    if (frac >= zone.startFrac - hitPad && frac <= zone.endFrac + hitPad) {
      const dist = Math.abs(frac - (zone.startFrac + zone.endFrac) / 2);
      if (dist < bestDist) {
        bestDist = dist;
        matchedZone = zone;
      }
    }
  }

  if (matchedZone) {
    const relPct = clamp(
      ((place - matchedZone.windowStart) / Math.max(1e-6, matchedZone.windowEnd - matchedZone.windowStart)) * 100,
      0,
      100,
    );
    const nearestSlice = findNearestMiniSlice(matchedZone.miniSlices, relPct, 10);
    const exactEntry = nearestSlice ? findEntryAtPlace(entries, nearestSlice.plotKeys, place) : null;
    return {
      kind: "rest",
      zone: matchedZone,
      slice: nearestSlice,
      plotKey: exactEntry?.key ?? nearestSlice?.plotKeys[0] ?? matchedZone.plotKeys[0],
    };
  }

  // 3. In empty space outside resting zones: snap gently to nearest narrow entry within 2.5% of the line
  const snapRadius = podLineNum * 0.025;
  let nearest: RawPodEntry | null = null;
  let nearestDist = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    const dist = place < entry.startPlace ? entry.startPlace - place : place - entry.endPlace;
    if (dist <= snapRadius && dist < nearestDist) {
      nearestDist = dist;
      nearest = entry;
    }
  }

  if (nearest) {
    return {
      kind: "live",
      centerPlace: (nearest.startPlace + nearest.endPlace) / 2,
      entry: nearest,
      plotKey: nearest.key,
    };
  }

  return {
    kind: "live",
    centerPlace: place,
    entry: null,
    plotKey: null,
  };
}

export function findEntryAtPlace(entries: RawPodEntry[], allowedKeys: string[], place: number): RawPodEntry | null {
  if (allowedKeys.length === 0) return null;
  const keySet = new Set(allowedKeys);
  let best: RawPodEntry | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const entry of entries) {
    if (!keySet.has(entry.key)) continue;
    if (place >= entry.startPlace && place <= entry.endPlace) return entry;
    const dist = place < entry.startPlace ? entry.startPlace - place : place - entry.endPlace;
    if (dist < bestDist) {
      bestDist = dist;
      best = entry;
    }
  }
  return best;
}

/**
 * Converts logical segments/slices into honest visual bars so CSS `minWidth` makes isolated
 * tiny plots legible while crowded sub-pixel runs (e.g. 220 1-Pod plots spaced < minSlicePx apart)
 * never fuse into opaque solid blocks that visually exaggerate ownership.
 */
export function computeVisualBarSlices(
  slices: Array<{
    id: string;
    plotKeys: string[];
    leftPercent: number;
    widthPercent: number;
    ownedPods: number;
  }>,
  totalSpanPods: number,
  barWidthPx: number,
  minSlicePx: number,
): VisualBarSlice[] {
  if (slices.length === 0) return [];
  const safeBarWidth = barWidthPx > 0 ? barWidthPx : 720;
  const minSlicePercent = (minSlicePx / safeBarWidth) * 100;

  // Classify each slice as either true-scale/isolated (full opacity, minWidthPx when isolated)
  // or crowded sub-pixel (would visually overlap neighbors if expanded to minSlicePx).
  const isCrowdedSubPixel = slices.map((slice, idx) => {
    if (slice.widthPercent >= minSlicePercent) return false;
    const prev = idx > 0 ? slices[idx - 1] : null;
    const next = idx < slices.length - 1 ? slices[idx + 1] : null;
    const prevGap = prev ? slice.leftPercent - (prev.leftPercent + prev.widthPercent) : Number.POSITIVE_INFINITY;
    const nextGap = next ? next.leftPercent - (slice.leftPercent + slice.widthPercent) : Number.POSITIVE_INFINITY;
    return Math.min(prevGap, nextGap) < minSlicePercent;
  });

  const result: VisualBarSlice[] = [];
  let i = 0;
  while (i < slices.length) {
    if (!isCrowdedSubPixel[i]) {
      const s = slices[i];
      result.push({
        id: s.id,
        plotKeys: s.plotKeys,
        leftPercent: s.leftPercent,
        widthPercent: s.widthPercent,
        minWidthPx: minSlicePx,
        opacity: 1,
      });
      i += 1;
      continue;
    }

    // Group contiguous crowded sub-pixel slices into density-binned pixel columns (~minSlicePx wide)
    // whose opacity reflects true local ownership density (never exaggerating 0.02% into 22% solid green).
    const runStart = i;
    while (i < slices.length && isCrowdedSubPixel[i]) {
      i += 1;
    }
    const run = slices.slice(runStart, i);
    const binWidthPercent = Math.max(minSlicePercent, 0.5);
    let binStart = run[0].leftPercent;
    let binEnd = binStart + binWidthPercent;
    let binOwned = 0;
    let binKeys: string[] = [];
    let binId = run[0].id;

    const flushBin = () => {
      if (binKeys.length === 0) return;
      const clampedEnd = Math.min(100, binEnd);
      const widthPct = Math.max(0.01, clampedEnd - binStart);
      const binSpanPods = totalSpanPods * (widthPct / 100);
      const density = binSpanPods > 0 ? clamp(binOwned / binSpanPods, 0, 1) : 0;
      // Scale opacity honestly with true local fill density (subtle floor 0.14 so plots remain detectable)
      const opacity = clamp(0.14 + density * 0.86, 0.14, 1);
      result.push({
        id: binId,
        plotKeys: binKeys,
        leftPercent: binStart,
        widthPercent: widthPct,
        minWidthPx: 1,
        opacity,
      });
    };

    for (const s of run) {
      if (s.leftPercent >= binEnd) {
        flushBin();
        binStart = s.leftPercent;
        binEnd = binStart + binWidthPercent;
        binOwned = 0;
        binKeys = [];
        binId = s.id;
      }
      binOwned += s.ownedPods;
      binKeys.push(...s.plotKeys);
    }
    flushBin();
  }

  return result;
}

export function getSourceBracket(zone: LoupeZone, containerWidth: number): { x0: number; x1: number } {
  const rawX0 = zone.startFrac * containerWidth;
  const rawX1 = zone.endFrac * containerWidth;
  if (rawX1 - rawX0 >= MIN_BRACKET_PX) {
    return { x0: rawX0, x1: rawX1 };
  }
  const center = (rawX0 + rawX1) / 2;
  const half = MIN_BRACKET_PX / 2;
  const x0 = clamp(center - half, 0, Math.max(0, containerWidth - MIN_BRACKET_PX));
  return { x0, x1: Math.min(containerWidth, x0 + MIN_BRACKET_PX) };
}

export function computeRestingCardLayouts(zones: LoupeZone[], containerWidth: number): Map<string, CardLayout> {
  const map = new Map<string, CardLayout>();
  const n = zones.length;
  if (n === 0 || containerWidth <= 0) return map;

  const maxCardW = n === 1 ? Math.min(340, containerWidth) : Math.min(260, (containerWidth - (n - 1) * CARD_GAP) / n);
  const cardW = Math.max(120, Math.min(maxCardW, (containerWidth - (n - 1) * CARD_GAP) / n));
  const maxX = Math.max(0, containerWidth - cardW);

  const brackets = zones.map((zone) => getSourceBracket(zone, containerWidth));

  // Center each card directly over its source zone, then relax collisions left-to-right and right-to-left
  // so 1- and 2-plot wallets stay centered right above their plots while 3-zone wallets never overlap.
  const xs = brackets.map(({ x0, x1 }) => clamp((x0 + x1) / 2 - cardW / 2, 0, maxX));
  for (let i = 1; i < n; i += 1) {
    xs[i] = Math.max(xs[i], xs[i - 1] + cardW + CARD_GAP);
  }
  if (xs[n - 1] > maxX) {
    xs[n - 1] = maxX;
    for (let i = n - 2; i >= 0; i -= 1) {
      xs[i] = Math.min(xs[i], xs[i + 1] - cardW - CARD_GAP);
    }
  }

  zones.forEach((zone, idx) => {
    const { x0, x1 } = brackets[idx];
    map.set(zone.id, { x: clamp(xs[idx], 0, maxX), width: cardW, sourceX0: x0, sourceX1: x1 });
  });

  return map;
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
