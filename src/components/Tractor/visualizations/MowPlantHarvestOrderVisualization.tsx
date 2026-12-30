import { Col, Row } from "@/components/Container";
import { describeMowPlantHarvest, tipTokenName } from "@/lib/Tractor/mowPlantHarvest";
import { cn } from "@/utils/utils";
import type { ReactNode } from "react";
import type { TractorOrderVisualizationProps } from "../types";

const Section = ({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) => (
  <section aria-label={title} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
    <Row className="items-start justify-between gap-4 pb-2">
      <h3 className="pinto-sm font-medium text-pinto-green-4">{title}</h3>
      {aside && <span className="pinto-sm-light text-right text-pinto-secondary">{aside}</span>}
    </Row>
    <Col className="gap-1 pinto-sm-light text-pinto-secondary">{children}</Col>
  </section>
);

const Lines = ({ lines }: { lines: string[] }) => (
  <ul className="list-disc space-y-1 pl-4">
    {lines.map((line) => (
      <li key={line}>{line}</li>
    ))}
  </ul>
);

/** Explains the order in words. All text comes from the signed data. */
export default function MowPlantHarvestOrderVisualization({ orderData, className }: TractorOrderVisualizationProps) {
  if (orderData.type !== "mowPlantHarvest") {
    throw new Error("MowPlantHarvestOrderVisualization requires Mow, Plant and Harvest order data");
  }
  const text = describeMowPlantHarvest(orderData.terms, tipTokenName);

  return (
    <div className={cn("relative max-h-[60vh] overflow-y-auto bg-gray-50 p-6", className)}>
      <Col className="mx-auto w-full max-w-[56rem] gap-4">
        {text.actions.map(({ id, title, condition, result, cost }) => (
          <Section key={id} title={title} aside={`Tip: ${cost}`}>
            <p>{condition}</p>
            <p className="text-pinto-light">{result}</p>
          </Section>
        ))}
        {text.excluded && <p className="px-4 pinto-sm-light text-pinto-light">{text.excluded}</p>}
        <Section title="Runs and cost">
          <Lines lines={text.runs} />
        </Section>
        <Section title="Paying the tips">
          <Lines lines={text.tips} />
        </Section>
      </Col>
    </div>
  );
}
