// @vitest-environment jsdom
import { TV } from "@/classes/TokenValue";
import { useScaledTemperature } from "@/hooks/useContinuousMorningTime";
import { DateTime } from "luxon";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let reading: { max: TV; scaled: TV; isLoading: boolean };
let morning = false;
let timestamp: DateTime | undefined;

vi.mock("@/state/useFieldData", () => ({ useTemperature: () => reading }));
vi.mock("@/state/useSunData", () => ({
  useSunData: () => ({ timestamp }),
  useMorning: () => ({ isMorning: morning }),
  useTimeOffset: () => 0,
}));

describe("current Field Temperature", () => {
  let root: Root;
  let container: HTMLDivElement;
  const max = TV.fromHuman(5213, 6);
  const load = () => {
    reading = { max: TV.NEGATIVE_ONE, scaled: TV.NEGATIVE_ONE, isLoading: true };
  };
  function Probe() {
    const value = useScaledTemperature();
    return <div>{value.isLoading ? "loading" : value.scaled.toNumber()}</div>;
  }
  function render() {
    act(() => root.render(<Probe />));
    return container.textContent;
  }
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-27T03:15:00Z"));
    morning = false;
    timestamp = DateTime.now().minus({ minutes: 15 });
    container = document.createElement("div");
    root = createRoot(container);
    load();
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
  });

  it("recovers after the first read arrives outside Morning", () => {
    expect(render()).toBe("loading");
    reading = { max, scaled: max, isLoading: false };
    expect(render()).toBe("5213");
    const next = TV.fromHuman(5213.5, 6);
    reading = { max: next, scaled: next, isLoading: false };
    expect(render()).toBe("5213.5");
  });

  it("survives a second loading cycle, a missing timestamp and genuine zero", () => {
    reading = { max, scaled: max, isLoading: false };
    expect(render()).toBe("5213");
    load();
    expect(render()).toBe("loading");
    timestamp = undefined;
    morning = true;
    reading = { max, scaled: TV.fromHuman(127, 6), isLoading: false };
    expect(render()).toBe("127");
    reading = { max, scaled: TV.ZERO, isLoading: false };
    expect(render()).toBe("0");
  });

  it("does not substitute the maximum before the auction has elapsed", () => {
    timestamp = DateTime.now().minus({ seconds: 599 });
    reading = { max, scaled: TV.fromHuman(5212.5, 6), isLoading: false };
    expect(render()).toBe("5212.5");
    timestamp = DateTime.now().plus({ seconds: 2 });
    expect(render()).toBe("5212.5");
  });

  it("uses the maximum when Morning ends even if the last contract sample is still from Sunrise", () => {
    morning = true;
    timestamp = DateTime.now();
    expect(render()).toBe("loading");
    reading = { max, scaled: TV.fromHuman(52.13, 6), isLoading: false };
    expect(render()).toBe("52.13");
    act(() => vi.advanceTimersByTime(4000));
    expect(Number(container.textContent)).toBeGreaterThan(52.13);
    expect(Number(container.textContent)).toBeLessThan(5213);
    act(() => vi.advanceTimersByTime(596_000));
    morning = false;
    expect(render()).toBe("5213");
    expect(vi.getTimerCount()).toBe(0);
  });
});
