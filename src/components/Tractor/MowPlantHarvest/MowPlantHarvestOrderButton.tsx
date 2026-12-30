import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import { trackSimpleEvent } from "@/utils/analytics";
import { useState } from "react";
import { useAccount } from "wagmi";
import TractorCard from "../TractorCard";
import MowPlantHarvestOrderDialog from "./MowPlantHarvestOrderDialog";

/** Opens the form for a new Mow, Plant and Harvest order. */
export default function MowPlantHarvestOrderButton({ sourcePage }: { sourcePage: string }) {
  const { address } = useAccount();
  const [open, setOpen] = useState(false);
  if (!address) return null;

  return (
    <>
      <TractorCard
        label="🚜 Automate Mow, Plant and Harvest"
        subLabel="Set up a Tractor Order that runs when your conditions are met"
        onClick={() => {
          trackSimpleEvent(ANALYTICS_EVENTS.SILO.MOW_PLANT_HARVEST_ORDER_CLICK, { source_page: sourcePage });
          setOpen(true);
        }}
      />
      {open && <MowPlantHarvestOrderDialog open onOpenChange={setOpen} />}
    </>
  );
}
