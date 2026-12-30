import pintoIcon from "@/assets/tokens/PINTO.png";
import { Col, Row } from "@/components/Container";
import { OrderVisualization } from "@/components/OrderVisualization";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  MOW_PLANT_HARVEST_DECIMALS,
  type MowPlantHarvestOrderEntry,
  describeMowPlantHarvest,
  formatExactAmount,
  mowPlantHarvestCosts,
  tipTokenName,
} from "@/lib/Tractor/mowPlantHarvest";
import { CalendarIcon, Cross1Icon } from "@radix-ui/react-icons";
import { format } from "date-fns";

interface FarmerMowPlantHarvestOrderCardProps {
  req: MowPlantHarvestOrderEntry;
  onOrderClick: () => void;
  onCancelClick: (e: React.MouseEvent) => void;
  isSubmitting?: boolean;
  isConfirming?: boolean;
}

export default function FarmerMowPlantHarvestOrderCard({
  req,
  onOrderClick,
  onCancelClick,
  isSubmitting = false,
  isConfirming = false,
}: FarmerMowPlantHarvestOrderCardProps) {
  const { actions } = describeMowPlantHarvest(req.decodedData, tipTokenName);
  const { highest } = mowPlantHarvestCosts(req.decodedData);
  const runs = req.executionCount;

  return (
    <Col className="gap-2">
      <Card
        className="box-border flex cursor-pointer flex-col gap-3 rounded-xl border border-pinto-gray-2 bg-white p-4 transition-colors hover:border-pinto-green-4"
        onClick={onOrderClick}
      >
        <div className="flex w-full items-start justify-between gap-4">
          <ul className="flex flex-col gap-2">
            {actions.map(({ id, title, condition }) => (
              <li key={id} className="flex items-start gap-3 text-sm">
                <span className="rounded-xl bg-pinto-green-4 px-2 py-1 text-white">{title}</span>
                <span className="pt-1 text-pinto-gray-4">{condition}</span>
              </li>
            ))}
          </ul>
          <Col className="items-end gap-2">
            <OrderVisualization.TipDisplay
              amount={`up to ${formatExactAmount(highest, MOW_PLANT_HARVEST_DECIMALS.pinto)}`}
              token="PINTO"
              icon={pintoIcon}
            />
            <span className="whitespace-nowrap text-sm text-pinto-gray-4">
              {runs === 0 ? "Has not run yet" : `Ran ${runs} ${runs === 1 ? "time" : "times"}`}
            </span>
          </Col>
        </div>
      </Card>
      <Row className="self-end gap-2 pinto-sm text-pinto-light">
        <div className="inline-flex items-center gap-2">
          <CalendarIcon className="h-4 w-4" />
          <span className="inline-block whitespace-nowrap">
            Published {req.timestamp ? format(new Date(req.timestamp), "dd MMM yyyy") : "Unknown"}
          </span>
        </div>
        <Button
          variant="ghost"
          className="text-sm text-pinto-red-2 hover:bg-pinto-red-1"
          onClick={onCancelClick}
          disabled={isSubmitting || isConfirming}
        >
          <Cross1Icon className="h-4 w-4" />
          <span className="ml-1 inline">Cancel</span>
        </Button>
      </Row>
    </Col>
  );
}
