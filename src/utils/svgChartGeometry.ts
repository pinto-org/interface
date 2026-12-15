import { useCallback, useEffect, useState } from "react";

export interface SvgRectLike {
  left: number;
  width: number;
  height: number;
}

/**
 * Converts a viewport `clientX` into the SVG's `viewBox` X coordinate, accounting for
 * SVG's default `preserveAspectRatio="xMidYMid meet"` letterboxing/pillarboxing when the
 * rendered `<svg>` aspect ratio differs from `vbWidth / vbHeight`.
 * Assumes axis-aligned, uniform scaling (standard responsive layout / browser zoom).
 */
export function clientXToSvgX(clientX: number, rect: SvgRectLike, vbWidth: number, vbHeight: number): number | null {
  if (!Number.isFinite(clientX) || rect.width <= 0 || vbWidth <= 0) return null;

  if (rect.height > 0 && vbHeight > 0) {
    const scale = Math.min(rect.width / vbWidth, rect.height / vbHeight);
    if (scale <= 0) return null;
    const renderedWidth = vbWidth * scale;
    const offsetX = (rect.width - renderedWidth) / 2;
    return (clientX - rect.left - offsetX) / scale;
  }

  return ((clientX - rect.left) / rect.width) * vbWidth;
}

/**
 * Converts an SVG `viewBox` X coordinate into the percentage (`0..100`) across the
 * `<svg>` element's CSS width, accounting for any `xMidYMid meet` horizontal offset so
 * HTML tooltips align with the rendered SVG crosshair at every screen width.
 */
export function svgXToContainerPct(
  svgX: number,
  rect: Pick<SvgRectLike, "width" | "height"> | null | undefined,
  vbWidth: number,
  vbHeight: number,
): number {
  if (vbWidth <= 0 || !Number.isFinite(svgX)) return 0;

  if (rect && rect.width > 0 && rect.height > 0 && vbHeight > 0) {
    const scale = Math.min(rect.width / vbWidth, rect.height / vbHeight);
    if (scale > 0) {
      const renderedWidth = vbWidth * scale;
      const offsetX = (rect.width - renderedWidth) / 2;
      const renderedX = offsetX + svgX * scale;
      return Math.max(0, Math.min(100, (renderedX / rect.width) * 100));
    }
  }

  return Math.max(0, Math.min(100, (svgX / vbWidth) * 100));
}

/**
 * Maps a viewport `clientX` to a continuous clamped fractional index in `[0, count - 1]`.
 */
export function clientXToFractionalIndex(
  clientX: number,
  svg: Pick<SVGSVGElement, "getBoundingClientRect"> | null,
  count: number,
  vbWidth: number,
  vbHeight: number,
  padX: number,
): number | null {
  if (!svg || count <= 0) return null;
  const svgX = clientXToSvgX(clientX, svg.getBoundingClientRect(), vbWidth, vbHeight);
  if (svgX === null) return null;
  if (count === 1) return 0;

  const innerW = vbWidth - padX * 2;
  if (innerW <= 0) return 0;

  const clamped = Math.max(0, Math.min(1, (svgX - padX) / innerW));
  return clamped * (count - 1);
}

/**
 * Finds the nearest plotted index (`0..count - 1`) for a viewport `clientX` on a
 * uniformly spaced SVG chart with horizontal padding `padX`.
 */
export function findNearestSvgIndex(
  clientX: number,
  svg: Pick<SVGSVGElement, "getBoundingClientRect"> | null,
  count: number,
  vbWidth: number,
  vbHeight: number,
  padX: number,
): number | null {
  const frac = clientXToFractionalIndex(clientX, svg, count, vbWidth, vbHeight, padX);
  return frac === null ? null : Math.round(frac);
}

/**
 * Finds the nearest observed index (`isObserved(i) === true`) using the continuous
 * fractional pointer position so missing-data gaps snap symmetrically to the closest
 * actually plotted point.
 */
export function findNearestObservedSvgIndex(
  clientX: number,
  svg: Pick<SVGSVGElement, "getBoundingClientRect"> | null,
  count: number,
  vbWidth: number,
  vbHeight: number,
  padX: number,
  isObserved: (index: number) => boolean,
): number | null {
  const frac = clientXToFractionalIndex(clientX, svg, count, vbWidth, vbHeight, padX);
  if (frac === null) return null;

  let best: number | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < count; i++) {
    if (!isObserved(i)) continue;
    const dist = Math.abs(i - frac);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Observes a chart container's rendered CSS width and height via ResizeObserver so the
 * SVG `viewBox` stays 1:1 with the container (no wide-screen pillarboxing or text distortion).
 * Uses a callback ref so conditional mounting (e.g. after data loads) always attaches cleanly.
 */
export function useResponsiveChartSize(fallbackWidth: number, fallbackHeight: number) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: fallbackWidth, height: fallbackHeight });

  const containerRef = useCallback((el: HTMLDivElement | null) => {
    setNode(el);
  }, []);

  useEffect(() => {
    if (!node) return;

    const updateFromRect = (rawW: number, rawH: number) => {
      const nextW = Math.round(rawW);
      const nextH = Math.round(rawH);
      if (nextW < 120 || nextH < 80) return;
      setSize((prev) => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }));
    };

    const syncFromDom = () => {
      const rect = node.getBoundingClientRect();
      updateFromRect(rect.width, rect.height);
    };

    syncFromDom();

    if (typeof ResizeObserver === "undefined") {
      if (typeof window === "undefined") return;
      window.addEventListener("resize", syncFromDom);
      return () => window.removeEventListener("resize", syncFromDom);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      updateFromRect(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return { containerRef, width: size.width, height: size.height };
}
