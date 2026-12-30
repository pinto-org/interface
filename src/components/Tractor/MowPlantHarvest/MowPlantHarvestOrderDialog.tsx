import { TV } from "@/classes/TokenValue";
import { Col, Row } from "@/components/Container";
import ReviewTractorOrderDialog from "@/components/ReviewTractorOrderDialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/Accordion";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import Warning from "@/components/ui/Warning";
import {
  type PreparedMowPlantHarvestOrder,
  useCreateMowPlantHarvestOrder,
} from "@/hooks/tractor/useCreateMowPlantHarvestOrder";
import {
  MOW_PLANT_HARVEST_DECIMALS as DECIMALS,
  MANY_PLOTS_NOTE,
  MAX_HARVESTABLE_PLOTS,
  MAX_PLOTS,
  type TipSource,
  formatExactAmount,
  tipSourceUsesLP,
} from "@/lib/Tractor/mowPlantHarvest";
import { useMowPlantHarvestOrders } from "@/state/tractor/useMowPlantHarvestOrders";
import useTractorOperatorAverageTipPaid from "@/state/tractor/useTractorOperatorAverageTipPaid";
import { useFarmerField } from "@/state/useFarmerField";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import useTokenData from "@/state/useTokenData";
import { tryExtractErrorMessage } from "@/utils/error";
import { formatter } from "@/utils/format";
import { stringEq } from "@/utils/string";
import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { FormProvider, useForm, useFormContext, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useAccount } from "wagmi";
import { toMowPlantHarvestOrderData } from "../farmer-orders/TractorFarmerOrderTypeRegistry";
import {
  type MowPlantHarvestAmountField,
  type MowPlantHarvestFormValues,
  defaultMowPlantHarvestValues,
  mowPlantHarvestSchema,
  readMowPlantHarvestForm,
  suggestMowPlantHarvestAmounts,
} from "../form/schema/mowPlantHarvest.schema";

interface MowPlantHarvestOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Creates an order that Mows, Plants and Harvests for the user: fill in, review, sign and publish. */
export default function MowPlantHarvestOrderDialog({ open, onOpenChange }: MowPlantHarvestOrderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[44rem] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-[1.25rem] font-normal tracking-normal">
            🚜 Automate Mow, Plant and Harvest
          </DialogTitle>
          <DialogDescription className="pinto-sm-light text-pinto-light">
            Choose what to automate and when. An Operator runs the order once your conditions are met, and you pay a tip
            for each run. The order stays open until you cancel it.
          </DialogDescription>
        </DialogHeader>
        <MowPlantHarvestOrderForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function MowPlantHarvestOrderForm({ onClose }: { onClose: () => void }) {
  const { address } = useAccount();
  const farmerSilo = useFarmerSilo();
  const farmerField = useFarmerField();
  const openOrders = useMowPlantHarvestOrders(address).data?.orders.length ?? 0;
  const { createOrder, isLoading } = useCreateMowPlantHarvestOrder();
  const [prepared, setPrepared] = useState<PreparedMowPlantHarvestOrder>();
  const [submitted, setSubmitted] = useState(false);

  const form = useForm<MowPlantHarvestFormValues>({
    resolver: zodResolver(mowPlantHarvestSchema),
    defaultValues: defaultMowPlantHarvestValues,
  });
  const values = useWatch({ control: form.control }) as MowPlantHarvestFormValues;
  const funding = useTipFunding(farmerSilo.deposits, values);
  const depositsKnown = !farmerSilo.isLoadingLessFlood && !farmerSilo.depositsError;
  useSuggestedAmounts(form, farmerSilo, funding.suggestedSource);

  const review = async () => {
    setSubmitted(true);
    if (!(await form.trigger())) return;
    try {
      setPrepared(await createOrder(form.getValues(), farmerSilo.deposits));
    } catch (error) {
      console.error("[MowPlantHarvestOrderForm] Could not prepare the order:", error);
      toast.error(tryExtractErrorMessage(error, "Failed to create order"));
    }
  };

  const actionError = submitted ? form.formState.errors.mow?.message : undefined;
  const noAction = !values.mow && !values.plant && !values.harvest;
  const harvestablePlots = farmerField.plots.filter((plot) => plot.harvestablePods.gt(0)).length;
  const hasManyPlots = harvestablePlots > MAX_HARVESTABLE_PLOTS || farmerField.plots.length > MAX_PLOTS;

  return (
    <FormProvider {...form}>
      <fieldset disabled={isLoading} className="contents">
        <Col className="gap-4">
          {openOrders > 0 && (
            <Warning variant="info">
              You already have {openOrders} open {openOrders === 1 ? "order" : "orders"} of this type. A new order does
              not replace {openOrders === 1 ? "it" : "them"}. To change an order, cancel it and create a new one.
            </Warning>
          )}

          <ActionSection
            name="mow"
            title="Mow"
            description="Adds your Grown Stalk to your Stalk at the end of a Season, before the next Pinto is minted."
            status={`${amount(farmerSilo.grownStalkReward)} Grown Stalk now`}
          >
            <AmountField
              name="minGrownStalk"
              label="When Grown Stalk is more than"
              unit="Stalk"
              submitted={submitted}
            />
            <AmountField
              name="minDeltaP"
              label="And average ΔP this Season is above"
              unit="PINTO"
              submitted={submitted}
              hint="0 means whenever new Pinto is expected."
            />
            <AmountField name="mowTip" label="Tip for a Mow" unit="PINTO" submitted={submitted} />
          </ActionSection>

          <ActionSection
            name="plant"
            title="Plant"
            description="Deposits your Earned Pinto in the Silo. This also Mows."
            status={`${amount(farmerSilo.earnedBeansBalance)} Earned Pinto now`}
          >
            <AmountField
              name="minEarnedPinto"
              label="When Earned Pinto is at least"
              unit="PINTO"
              submitted={submitted}
            />
            <AmountField
              name="plantTip"
              label={values.mow ? "Tip for a Plant, plus the Mow tip" : "Tip for a Plant"}
              unit="PINTO"
              submitted={submitted}
            />
          </ActionSection>

          <ActionSection
            name="harvest"
            title="Harvest"
            description="Harvests your Pods and Deposits the Pinto in the Silo, not in your wallet. This also Mows."
            status={`${amount(farmerField.totalHarvestablePods)} harvestable Pods now`}
          >
            <AmountField name="minPods" label="When harvestable Pods are at least" unit="Pods" submitted={submitted} />
            <AmountField
              name="harvestTip"
              label={values.mow ? "Tip for a Harvest, plus the Mow tip" : "Tip for a Harvest"}
              unit="PINTO"
              submitted={submitted}
            />
          </ActionSection>

          {!noAction && (
            <>
              {values.harvest && hasManyPlots && (
                <Warning variant="caution">
                  You have {farmerField.plots.length} Plots, {harvestablePlots} of them harvestable. {MANY_PLOTS_NOTE}
                </Warning>
              )}
              <TipSourceSection options={funding.options} submitted={submitted} />
              {funding.warning && depositsKnown && <Warning variant="caution">{funding.warning}</Warning>}
              <CostSummary values={values} />
            </>
          )}

          {actionError && (
            <p role="alert" className="pinto-sm text-pinto-red-2">
              {actionError}
            </p>
          )}

          <Row className="gap-4">
            <Button
              type="button"
              variant="outline"
              size="xlargest"
              rounded="full"
              className="flex-1 bg-pinto-gray-1 text-pinto-light"
              onClick={onClose}
            >
              Close
            </Button>
            <Button
              type="button"
              size="xlargest"
              rounded="full"
              className="flex-1"
              disabled={isLoading || !address || noAction}
              onClick={() => void review()}
            >
              {isLoading ? "Preparing..." : "Review"}
            </Button>
          </Row>
        </Col>
      </fieldset>

      {prepared && stringEq(prepared.blueprint.publisher, address) && (
        <ReviewTractorOrderDialog
          open
          onOpenChange={(isOpen) => !isOpen && setPrepared(undefined)}
          onSuccess={onClose}
          orderData={toMowPlantHarvestOrderData(prepared.terms)}
          encodedData={prepared.blueprint.data}
          operatorPasteInstrs={prepared.blueprint.operatorPasteInstrs}
          blueprint={prepared.blueprint}
          includesDepositOptimization={prepared.depositOptimizationCalls.length > 0}
          depositOptimizationCalls={prepared.depositOptimizationCalls}
        />
      )}
    </FormProvider>
  );
}

// ────────────────────────────────────────────────────────────────────────────────
// Fields
// ────────────────────────────────────────────────────────────────────────────────

const amount = (value: TV) => formatter.number(value, { minDecimals: 0, maxDecimals: 2 });

/** The minimum of one field depends on the tip in another, so every change checks the whole form. */
function useUpdateField() {
  const { setValue, trigger } = useFormContext<MowPlantHarvestFormValues>();
  return <K extends keyof MowPlantHarvestFormValues>(name: K, value: MowPlantHarvestFormValues[K]) => {
    setValue(name, value as never, { shouldDirty: true });
    void trigger();
  };
}

function ActionSection({
  name,
  title,
  description,
  status,
  children,
}: {
  name: "mow" | "plant" | "harvest";
  title: string;
  description: string;
  status: string;
  children: ReactNode;
}) {
  const selected = useWatch<MowPlantHarvestFormValues, typeof name>({ name });
  const update = useUpdateField();
  return (
    <section aria-label={title} className="rounded-xl border border-pinto-gray-2 bg-white p-4">
      <Row className="items-start justify-between gap-4">
        <Col className="gap-1">
          <span className="pinto-body text-pinto-secondary">{title}</span>
          <span className="pinto-sm-light text-pinto-light">{description}</span>
          <span className="pinto-sm-light text-pinto-light">{status}</span>
        </Col>
        <Switch checked={selected} onCheckedChange={(checked) => update(name, checked)} aria-label={title} />
      </Row>
      {selected && <div className="grid gap-4 pt-4 sm:grid-cols-2">{children}</div>}
    </section>
  );
}

function AmountField({
  name,
  label,
  unit,
  hint,
  submitted,
}: {
  name: MowPlantHarvestAmountField;
  label: string;
  unit: string;
  hint?: string;
  submitted: boolean;
}) {
  const id = useId();
  const { formState } = useFormContext<MowPlantHarvestFormValues>();
  const value = useWatch<MowPlantHarvestFormValues, typeof name>({ name });
  const update = useUpdateField();
  // An empty field only becomes an error once the user moves on.
  const error = value || submitted || formState.dirtyFields[name] ? formState.errors[name]?.message : undefined;
  const note = error ?? hint;
  return (
    <Col className="gap-1">
      <label htmlFor={id} className="pinto-sm-light text-pinto-secondary">
        {label}
      </label>
      <Input
        id={id}
        outlined
        isError={!!error}
        inputMode="decimal"
        autoComplete="off"
        className="h-10 pr-20 text-[1rem]"
        value={value}
        onChange={(e) => update(name, e.target.value)}
        aria-invalid={!!error}
        aria-describedby={note ? `${id}-note` : undefined}
        endIcon={<span className="pr-3 pinto-sm-light text-pinto-light">{unit}</span>}
      />
      {note && (
        <p
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={error ? "pinto-sm text-pinto-red-2" : "pinto-sm-light text-pinto-light"}
        >
          {note}
        </p>
      )}
    </Col>
  );
}

type TipSourceOption = { value: TipSource; label: string };

function TipSourceSection({ options, submitted }: { options: TipSourceOption[]; submitted: boolean }) {
  const id = useId();
  const { formState } = useFormContext<MowPlantHarvestFormValues>();
  const source = useWatch<MowPlantHarvestFormValues, "tipSource">({ name: "tipSource" });
  const update = useUpdateField();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const usesLP = tipSourceUsesLP(source);
  const hasAdvancedError = !!formState.errors.maxGrownStalkPerPdv || !!formState.errors.slippage;

  return (
    <section aria-label="Tips" className="rounded-xl border border-pinto-gray-2 bg-white p-4">
      <Col className="gap-1">
        <label htmlFor={id} className="pinto-sm-light text-pinto-secondary">
          Pay tips from
        </label>
        <select
          id={id}
          value={source}
          onChange={(e) => update("tipSource", e.target.value as TipSource)}
          className="h-10 w-full rounded-[0.75rem] border border-pinto-gray-2 bg-white px-3 text-[1rem] text-black focus:border-pinto-green focus:outline-none"
        >
          {options.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <p className="pinto-sm-light text-pinto-light">
          {tipSourceHint(source)} Paying from a Deposit gives up its Stalk.
        </p>
      </Col>
      <Accordion
        type="single"
        collapsible
        value={advancedOpen || hasAdvancedError ? "advanced" : ""}
        onValueChange={(value) => setAdvancedOpen(value === "advanced")}
      >
        <AccordionItem value="advanced">
          <AccordionTrigger className="pb-0 pt-4 pinto-sm-light text-pinto-secondary">Advanced</AccordionTrigger>
          <AccordionContent className="pb-0">
            <div className="grid gap-4 pt-4 sm:grid-cols-2">
              <AmountField
                name="maxGrownStalkPerPdv"
                label="Use Deposits with at most"
                unit="per PDV"
                submitted={submitted}
                hint="Grown Stalk per PDV. The Deposits with the least are used first."
              />
              {usesLP && (
                <AmountField
                  name="slippage"
                  label="Slippage for LP tokens"
                  unit="%"
                  submitted={submitted}
                  hint="A run fails while the pool price is further than this from its recent average."
                />
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
}

function tipSourceHint(source: TipSource) {
  switch (source) {
    case "PINTO":
      return "Uses the Pinto of a Harvest or Plant first, then your Pinto Deposits.";
    case "PINTO_THEN_LP":
      return "Uses the Pinto of a Harvest or Plant first, then your Pinto Deposits, then your LP Deposits.";
    case "LEAST_SEEDS":
    case "BEST_PRICE":
      return "The token is chosen among your Deposits when the order runs.";
    default:
      return "Exchanges LP tokens for the tip. Pinto from a Harvest or Plant stays Deposited.";
  }
}

function CostSummary({ values }: { values: MowPlantHarvestFormValues }) {
  const { tips } = readMowPlantHarvestForm(values);
  const perRun = tips.mow + tips.plant + tips.harvest;
  const pinto = (value: bigint) => `${formatExactAmount(value, DECIMALS.pinto)} PINTO`;
  return (
    <Col className="gap-1 rounded-xl bg-pinto-gray-1 p-4 pinto-sm-light text-pinto-secondary">
      <Row className="justify-between gap-4">
        <span>Highest tip per run</span>
        <span data-testid="cost-per-run">{pinto(perRun)}</span>
      </Row>
      <Row className="justify-between gap-4">
        <span>Highest tips per day, with a run every Season</span>
        <span data-testid="cost-per-day">{pinto(perRun * 24n)}</span>
      </Row>
    </Col>
  );
}

// ────────────────────────────────────────────────────────────────────────────────
// Starting values
// ────────────────────────────────────────────────────────────────────────────────

type FarmerDeposits = ReturnType<typeof useFarmerSilo>["deposits"];

/** Which Deposits can pay tips, and whether the chosen ones can. */
function useTipFunding(deposits: FarmerDeposits, values: MowPlantHarvestFormValues) {
  const { mainToken, whitelistedTokens } = useTokenData();
  return useMemo(() => {
    const { tips, order } = readMowPlantHarvestForm(values);
    const limit = order && TV.fromBigInt(order.maxGrownStalkPerPdv, DECIMALS.grownStalkPerPdv);
    // The contract leaves out Deposits with more Grown Stalk per PDV than the limit.
    const deposited = (address: string) => {
      const entry = Array.from(deposits).find(([token]) => stringEq(token.address, address));
      return (entry?.[1].deposits ?? [])
        .filter((deposit) => !limit || deposit.stalk.grown.lte(limit.mul(deposit.depositBdv)))
        .reduce((sum, deposit) => sum.add(deposit.unlockedAmount ?? deposit.amount), TV.ZERO);
    };
    const pintoDeposits = deposited(mainToken.address);
    const depositedLP = whitelistedTokens.filter((token) => token.isLP && deposited(token.address).gt(0));

    const options: TipSourceOption[] = [
      { value: "PINTO", label: "Pinto" },
      { value: "PINTO_THEN_LP", label: "Pinto, then LP tokens" },
      { value: "LEAST_SEEDS", label: "Token with Least Seeds" },
      { value: "BEST_PRICE", label: "Token with Best Price" },
      ...depositedLP.map((token) => ({ value: token.address, label: token.name })),
    ];

    const source = values.tipSource;
    const pintoCoversMow = !values.mow || pintoDeposits.gte(TV.fromBigInt(tips.mow, DECIMALS.pinto));
    let warning: string | undefined;
    if ((source === "LEAST_SEEDS" || source === "BEST_PRICE") && pintoDeposits.eq(0) && !depositedLP.length) {
      warning = "You have no Deposits that can pay a tip, so this order cannot run until you do.";
    } else if (source === "PINTO" && !pintoCoversMow) {
      warning = "Your Pinto Deposits cannot pay for a Mow, so this order cannot Mow until they can.";
    } else if (source === "PINTO_THEN_LP" && !pintoCoversMow && !depositedLP.length) {
      warning = "Your Deposits cannot pay for a Mow, so this order cannot Mow until they can.";
    }

    const suggestedSource: TipSource = pintoDeposits.eq(0) && depositedLP.length ? "PINTO_THEN_LP" : "PINTO";
    return { options, warning, suggestedSource };
  }, [deposits, mainToken, whitelistedTokens, values]);
}

/** Fills in the starting values once, when they are known. A field the user has changed keeps its value. */
function useSuggestedAmounts(
  form: ReturnType<typeof useForm<MowPlantHarvestFormValues>>,
  farmerSilo: ReturnType<typeof useFarmerSilo>,
  suggestedSource: TipSource,
) {
  const { data, isError } = useTractorOperatorAverageTipPaid();
  // The same fallback as for Sow orders.
  const averageTip = data ?? (isError ? 1 : undefined);
  const [done, setDone] = useState(false);
  const { address } = useAccount();
  const ready = !!address && averageTip !== undefined && !farmerSilo.isLoadingLessFlood;
  const stalk = farmerSilo.activeStalkBalance.toNumber();

  useEffect(() => {
    if (done || !ready) return;
    const suggested = { ...suggestMowPlantHarvestAmounts(averageTip, stalk), tipSource: suggestedSource };
    for (const [name, value] of Object.entries(suggested) as [keyof typeof suggested, string][]) {
      if (!form.getFieldState(name).isDirty) form.setValue(name, value as never);
    }
    setDone(true);
    void form.trigger();
  }, [done, ready, averageTip, stalk, suggestedSource, form]);
}
