import {
  clientXToSvgX,
  findNearestObservedSvgIndex,
  findNearestSvgIndex,
  svgXToContainerPct,
} from "@/utils/svgChartGeometry";
import { describe, expect, it } from "vitest";

describe("svgChartGeometry", () => {
  it("maps clientX accurately when a 760x210 viewBox is pillarboxed inside a 1200x210 SVG", () => {
    // Default preserveAspectRatio="xMidYMid meet": scale = min(1200/760, 210/210) = 1
    // renderedWidth = 760, horizontal offsetX = (1200 - 760) / 2 = 220px
    const rect = { left: 100, width: 1200, height: 210 };

    // Left edge of rendered viewBox (clientX = 100 + 220 = 320) -> svgX = 0
    expect(clientXToSvgX(320, rect, 760, 210)).toBeCloseTo(0, 6);
    // Center of rendered viewBox (clientX = 100 + 600 = 700) -> svgX = 380
    expect(clientXToSvgX(700, rect, 760, 210)).toBeCloseTo(380, 6);
    // Right plot edge (svgX = 760 - 56 = 704 -> clientX = 100 + 220 + 704 = 1024)
    expect(clientXToSvgX(1024, rect, 760, 210)).toBeCloseTo(704, 6);

    // Nearest point on 11 points (indices 0..10), padX = 56, innerW = 648
    const mockSvg = { getBoundingClientRect: () => rect as DOMRect };
    // Point 0 is at svgX = 56 -> clientX = 100 + 220 + 56 = 376
    expect(findNearestSvgIndex(376, mockSvg, 11, 760, 210, 56)).toBe(0);
    // Point 2 is at svgX = 56 + 0.2 * 648 = 185.6 -> clientX = 100 + 220 + 185.6 = 505.6
    expect(findNearestSvgIndex(505.6, mockSvg, 11, 760, 210, 56)).toBe(2);
    // Point 9 is at svgX = 56 + 0.9 * 648 = 639.2 -> clientX = 100 + 220 + 639.2 = 959.2
    expect(findNearestSvgIndex(959.2, mockSvg, 11, 760, 210, 56)).toBe(9);
    // Point 10 is at svgX = 704 -> clientX = 100 + 220 + 704 = 1024
    expect(findNearestSvgIndex(1024, mockSvg, 11, 760, 210, 56)).toBe(10);
  });

  it("maps clientX accurately when viewBox is vertically letterboxed on narrow mobile screens", () => {
    // 320x210 container with 760x210 viewBox: scale = 320/760, renderedWidth = 320, offsetX = 0
    const rect = { left: 16, width: 320, height: 210 };
    expect(clientXToSvgX(16, rect, 760, 210)).toBeCloseTo(0, 6);
    expect(clientXToSvgX(16 + 160, rect, 760, 210)).toBeCloseTo(380, 6);
    expect(clientXToSvgX(16 + 320, rect, 760, 210)).toBeCloseTo(760, 6);
  });

  it("converts svgX to rendered container percentage accounting for horizontal pillarbox offset", () => {
    const rect = { width: 1200, height: 210 };
    // svgX = 56 inside 760x210 rendered at offsetX = 220 -> renderedX = 276 -> 276/1200 = 23%
    expect(svgXToContainerPct(56, rect, 760, 210)).toBeCloseTo(23, 5);
    // svgX = 704 -> renderedX = 924 -> 924/1200 = 77%
    expect(svgXToContainerPct(704, rect, 760, 210)).toBeCloseTo(77, 5);
    // 1:1 container (width matches viewBox): svgX = 380 -> 50%
    expect(svgXToContainerPct(380, { width: 760, height: 210 }, 760, 210)).toBeCloseTo(50, 5);
  });

  it("falls back cleanly when rect.height is 0 (JSDOM partial mocks) and guards invalid inputs", () => {
    expect(clientXToSvgX(380, { left: 0, width: 760, height: 0 }, 760, 210)).toBeCloseTo(380, 6);
    expect(clientXToSvgX(100, { left: 0, width: 0, height: 210 }, 760, 210)).toBeNull();
    expect(findNearestSvgIndex(100, null, 5, 760, 210, 56)).toBeNull();
    const mockSvg = { getBoundingClientRect: () => ({ left: 0, width: 760, height: 210 }) as DOMRect };
    expect(findNearestSvgIndex(100, mockSvg, 0, 760, 210, 56)).toBeNull();
    expect(findNearestSvgIndex(100, mockSvg, 1, 760, 210, 56)).toBe(0);
    // Degenerate padding (padX >= width / 2) safely returns index 0
    expect(findNearestSvgIndex(100, mockSvg, 5, 100, 100, 56)).toBe(0);
    // Out-of-bounds pointer positions clamp to first/last point
    expect(findNearestSvgIndex(-500, mockSvg, 5, 760, 210, 56)).toBe(0);
    expect(findNearestSvgIndex(5000, mockSvg, 5, 760, 210, 56)).toBe(4);
  });

  it("snaps symmetrically to the nearest observed point across missing-data gaps", () => {
    // 3 points at svgX = 56, 380, 704 with middle observation (index 1) missing
    const mockSvg = { getBoundingClientRect: () => ({ left: 0, width: 760, height: 210 }) as DOMRect };
    const isObserved = (i: number) => i !== 1;
    // Hovering at 500 (right of midpoint 380) snaps to index 2, not index 0
    expect(findNearestObservedSvgIndex(500, mockSvg, 3, 760, 210, 56, isObserved)).toBe(2);
    // Hovering at 260 (left of midpoint 380) snaps to index 0
    expect(findNearestObservedSvgIndex(260, mockSvg, 3, 760, 210, 56, isObserved)).toBe(0);
  });
});
