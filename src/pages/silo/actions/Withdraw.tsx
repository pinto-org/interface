import arrowDown from "@/assets/misc/ChevronDown.svg";
import { TokenValue } from "@/classes/TokenValue";
import { ComboInputField } from "@/components/ComboInputField";
import { Col, Row } from "@/components/Container";
import FarmBalanceToggle from "@/components/FarmBalanceToggle";
import MobileActionBar from "@/components/MobileActionBar";
import RoutingAndSlippageInfo, { useRoutingAndSlippageWarning } from "@/components/RoutingAndSlippageInfo";
import SiloOutputDisplay from "@/components/SiloOutputDisplay";
import SlippageButton from "@/components/SlippageButton";
import TextSkeleton from "@/components/TextSkeleton";
import TooltipSimple from "@/components/TooltipSimple";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/Dialog";
import IconImage from "@/components/ui/IconImage";
import { Label } from "@/components/ui/Label";
import { Separator } from "@/components/ui/Separator";
import VerticalAccordion from "@/components/ui/VerticalAccordion";
import Warning from "@/components/ui/Warning";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import { MAIN_TOKEN } from "@/constants/tokens";
import encoders from "@/encoders";
import { beanstalkAbi, beanstalkAddress } from "@/generated/contractHooks";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useLPTokenToNonPintoUnderlyingMap, useTokenMap } from "@/hooks/pinto/useTokenMap";
import useSiloConvert, { useSiloConvertQuote } from "@/hooks/silo/useSiloConvert";
import { useSiloConvertResult } from "@/hooks/silo/useSiloConvertResult";
import useBuildSwapQuote from "@/hooks/swap/useBuildSwapQuote";
import useSwap from "@/hooks/swap/useSwap";
import useSwapSummary from "@/hooks/swap/useSwapSummary";
import { useFarmTogglePreference } from "@/hooks/useFarmTogglePreference";
import useSafeTokenValue from "@/hooks/useSafeTokenValue";
import useTransaction from "@/hooks/useTransaction";
import usePriceImpactSummary from "@/hooks/wells/usePriceImpactSummary";
import { AdvancedFarmWorkflow } from "@/lib/farm/workflow";
import { useFarmerBalances } from "@/state/useFarmerBalances";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import useFieldSnapshots from "@/state/useFieldSnapshots";
import { usePriceData } from "@/state/usePriceData";
import { useSiloData } from "@/state/useSiloData";
import useSiloSnapshots from "@/state/useSiloSnapshots";
import { useInvalidateSun } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { trackSimpleEvent } from "@/utils/analytics";
import { getChainConstant, useChainConstant } from "@/utils/chain";
import { sortAndPickCrates } from "@/utils/convert";
import { formatter } from "@/utils/format";
import { getSiloLabels } from "@/utils/silo";
import { stringToNumber } from "@/utils/string";
import { getTokenIndex, tokensEqual } from "@/utils/token";
import { FarmFromMode, FarmToMode, Token } from "@/utils/types";
import { AddressLookup } from "@/utils/types.generic";
import { cn, exists, noop } from "@/utils/utils";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { encodeFunctionData } from "viem";
import { useConfig } from "wagmi";
import { useAccount, useChainId } from "wagmi";

const getInitialWithdrawToken = (siloToken: Token) => {
  // Return undefined to show "Select Token" initially for LP tokens
  if (siloToken.isLP && siloToken.tokens?.length) {
    return undefined;
  } else if (siloToken.isMain) {
    return siloToken;
  }

  throw new Error("Invalid silo token");
};

interface WithdrawOutput {
  amount: TokenValue;
  stalkLost: TokenValue;
  seedsLost: TokenValue;
  bdvLost: TokenValue;
}

function Withdraw({
  siloToken,
  onBusyChange,
  unified,
}: {
  siloToken: Token;
  onBusyChange?: (busy: boolean) => void;
  unified?: { amount: string; setAmount: (value: string) => void; output: ReactNode };
}) {
  const config = useConfig();
  const account = useAccount();
  const chainId = useChainId();
  const farmerSilo = useFarmerSilo();
  const siloData = useSiloData();
  const fieldSnapshots = useFieldSnapshots();
  const siloSnapshots = useSiloSnapshots();
  const invalidateSun = useInvalidateSun();
  const farmerBalances = useFarmerBalances();
  const farmerDeposits = farmerSilo.deposits;
  const tokenMap = useTokenMap();
  const prices = usePriceData();
  const underlyingMap = useLPTokenToNonPintoUnderlyingMap();
  const mainToken = useChainConstant(MAIN_TOKEN);
  const queryClient = useQueryClient();

  const diamondAddress = useProtocolAddress();

  const [mode, toFarm, setMode] = useFarmTogglePreference();
  const [localAmount, setLocalAmount] = useState("");
  const amount = unified?.amount ?? localAmount;
  const setAmount = unified?.setAmount ?? setLocalAmount;

  const [shouldConvertWithdraw, setShouldConvertWithdraw] = useState(false);

  const [tokenOut, setTokenOut] = useState<Token | undefined>(unified ? siloToken : getInitialWithdrawToken(siloToken));
  const [slippage, setSlippage] = useState(0.1);

  const underlyingPairToken = siloToken.isLP ? underlyingMap[getTokenIndex(siloToken)] : undefined;
  const amountTV = useSafeTokenValue(amount, siloToken);
  // Track destination changes
  const handleDestinationChange = useCallback(
    (newDestination: FarmToMode) => {
      trackSimpleEvent(ANALYTICS_EVENTS.SILO.WITHDRAW_DESTINATION_SELECT, {
        previous_destination: mode === FarmToMode.EXTERNAL ? "external" : "internal",
        new_destination: newDestination === FarmToMode.EXTERNAL ? "external" : "internal",
        token_symbol: siloToken.symbol,
      });
      setMode(newDestination);
    },
    [mode, siloToken.symbol],
  );

  // Track token selection
  const handleTokenOutChange = useCallback(
    (newToken: Token) => {
      if (!tokensEqual(newToken, tokenOut)) {
        trackSimpleEvent(ANALYTICS_EVENTS.SILO.WITHDRAW_TOKEN_SELECTED, {
          previous_token: tokenOut?.symbol,
          new_token: newToken.symbol,
          source_token: siloToken.symbol,
          requires_swap: !tokensEqual(siloToken, newToken),
        });
        setTokenOut(newToken);
      }
    },
    [tokenOut, siloToken],
  );

  const farmerDepositData = farmerDeposits.get(siloToken);
  const deposits = farmerDepositData?.deposits;

  const convertibleAmount = farmerDepositData?.convertibleAmount;
  const convertibleDeposits = farmerDepositData?.convertibleDeposits;

  const convertQuoteEnabled = shouldConvertWithdraw && convertibleAmount?.gt(0) && amountTV.gt(0) && !!account.address;

  const siloConvert = useSiloConvert();
  const {
    data: convertQuote,
    rebuildConvertWithdrawal,
    ...convertQuery
  } = useSiloConvertQuote(
    siloConvert,
    siloToken,
    mainToken,
    amount,
    convertibleDeposits,
    slippage,
    { isPairWithdrawal: true },
    convertQuoteEnabled,
  );
  const { results: convertResults, sortedIndexes } = useSiloConvertResult(siloToken, mainToken, convertQuote);

  const [convertRouteIndex, setConvertRouteIndex] = useState<number | undefined>(undefined);

  const convertResult =
    exists(convertRouteIndex) && exists(convertResults) ? convertResults?.[convertRouteIndex] : undefined;

  // initialize the route index to the first sorted index
  useEffect(() => {
    if (!sortedIndexes?.length || convertRouteIndex !== undefined) {
      return;
    }

    setConvertRouteIndex(sortedIndexes[0]);
  }, [sortedIndexes, convertRouteIndex]);

  const tokenList = useMemo(() => {
    if (siloToken.isMain) return [siloToken];
    if (siloToken.isLP && siloToken.tokens?.length) {
      return [...siloToken.tokens.map((t) => tokenMap[getTokenIndex(t)]), siloToken].reverse();
    }
    return [];
  }, [tokenMap, siloToken]);

  const convertData = useMemo(() => {
    const data = new Map<Token, TokenValue>();
    data.set(
      siloToken,
      farmerDepositData ? farmerDepositData.unlockedAmount ?? farmerDepositData.amount : TokenValue.ZERO,
    );
    return data;
  }, [siloToken, farmerDepositData]);

  const hasBalance = (farmerDepositData?.unlockedAmount ?? farmerDepositData?.amount)?.gt(0);

  const exceedsBalance = (farmerDepositData?.unlockedAmount ?? farmerDepositData?.amount)?.lt(amountTV);
  const inputError = Boolean(exceedsBalance);

  const shouldSwap = tokenOut && !tokensEqual(siloToken, tokenOut) && !siloToken.isMain && !shouldConvertWithdraw;

  const swapDisabled = amountTV.lte(0) || !account.address || !shouldSwap || inputError;

  const { data: swapData, resetSwap } = useSwap({
    tokenIn: siloToken,
    tokenOut,
    amountIn: amountTV,
    slippage,
    disabled: swapDisabled || shouldConvertWithdraw,
  });

  const swapBuild = useBuildSwapQuote(swapData, FarmFromMode.INTERNAL, mode);
  const swapSummary = useSwapSummary(swapData);

  // have to do the withdraw step first
  const withdrawFarm = useMemo(() => {
    if (!shouldSwap || !swapBuild?.advFarm?.length || inputError || exceedsBalance) return undefined;
    if (!deposits || amountTV.lte(0)) return undefined;

    const transferData = sortAndPickCrates("withdraw", amountTV, deposits);

    const stems = transferData.crates.map((crate) => crate.stem);
    const amounts = transferData.crates.map((crate) => crate.amount);
    const advFarm = new AdvancedFarmWorkflow(chainId, config, "silo-withdraw");
    advFarm.add(encoders.silo.withdraw(siloToken, stems, amounts, FarmToMode.INTERNAL));

    swapBuild.advFarm.getSteps().forEach((node) => {
      advFarm.add(node);
    });
    return advFarm;
  }, [shouldSwap, amountTV, siloToken, deposits, chainId, config, swapBuild, exceedsBalance, inputError]);

  const priceImpactQuery = usePriceImpactSummary(withdrawFarm, undefined, undefined, swapDisabled);
  const priceImpactSummary = priceImpactQuery?.get(siloToken);

  const { slippageWarning, canProceed } = useRoutingAndSlippageWarning({
    totalSlippage: swapSummary?.swap.totalSlippage,
    priceImpact: priceImpactSummary?.priceImpact,
    txnType: "Withdraw",
  });

  const onSuccess = useCallback(() => {
    setAmount("");
    const allQueryKeys = [
      ...farmerSilo.queryKeys,
      fieldSnapshots.queryKey,
      siloSnapshots.queryKey,
      ...farmerBalances.queryKeys,
    ];
    allQueryKeys.forEach((query) => queryClient.invalidateQueries({ queryKey: query, refetchType: "active" }));
    siloConvert.clear();
    invalidateSun("all", { refetchType: "active" });
    resetSwap();
    priceImpactQuery.clear();
  }, [
    farmerBalances.queryKeys,
    farmerSilo.queryKeys,
    fieldSnapshots.queryKey,
    siloSnapshots.queryKey,
    invalidateSun,
    queryClient,
    resetSwap,
    priceImpactQuery,
    siloConvert,
  ]);

  const { isConfirming, writeWithEstimateGas, submitting, setSubmitting } = useTransaction({
    successMessage: "Withdraw successful",
    errorMessage: "Withdraw failed",
    successCallback: onSuccess,
  });

  useEffect(() => {
    onBusyChange?.(submitting || isConfirming);
    return () => onBusyChange?.(false);
  }, [submitting, isConfirming, onBusyChange]);

  const handleWithdrawConvert = async (convQuote: ReturnType<typeof useSiloConvertQuote>["data"]) => {
    if (!convQuote) {
      throw new Error("Quote required");
    }

    try {
      const argsAndStrategies = rebuildConvertWithdrawal(convQuote, mode);

      if (!argsAndStrategies || !argsAndStrategies.length) {
        throw new Error("No quote found");
      }

      const advFarmCalls = argsAndStrategies.flatMap(({ farmStructs }) => farmStructs);

      return writeWithEstimateGas({
        address: diamondAddress,
        abi: beanstalkAbi,
        functionName: "advancedFarm",
        args: [advFarmCalls],
      });
    } catch (e) {
      console.error("Error in handleWithdrawConvert: ", e);
      setSubmitting(false);
      toast.dismiss();
      toast.error("Convert withdraw failed");
      throw e;
    }
  };

  const onSubmit = async () => {
    if (amountTV.lte(0) || !account.address || !deposits || inputError) return;

    try {
      // Track withdraw submission
      trackSimpleEvent(ANALYTICS_EVENTS.SILO.WITHDRAW_SUBMIT, {
        source_token: siloToken.symbol,
        target_token: tokenOut?.symbol || "none",
      });

      setSubmitting(true);
      toast.loading(`Withdrawing...`);
      const transferData = sortAndPickCrates("withdraw", amountTV, deposits);

      if (shouldConvertWithdraw) {
        return await handleWithdrawConvert(convertQuote);
      }

      const stems = transferData.crates.map((crate) => crate.stem);
      const amounts = transferData.crates.map((crate) => crate.amount);

      if (!stems.length || !amounts.length) throw new Error("No crates to withdraw");

      if (!shouldSwap) {
        if (transferData.crates.length === 1) {
          return await writeWithEstimateGas({
            address: beanstalkAddress[chainId as keyof typeof beanstalkAddress],
            abi: beanstalkAbi,
            functionName: "withdrawDeposit",
            args: [siloToken.address, stems[0].toBigInt(), amounts[0].toBigInt(), Number(mode)],
          });
        }
        return await writeWithEstimateGas({
          address: beanstalkAddress[chainId as keyof typeof beanstalkAddress],
          abi: beanstalkAbi,
          functionName: "withdrawDeposits",
          args: [siloToken.address, stems.map((s) => s.toBigInt()), amounts.map((a) => a.toBigInt()), Number(mode)],
        });
      }

      if (!swapData || !swapBuild || !withdrawFarm) throw new Error("No swap data");

      return await writeWithEstimateGas({
        address: beanstalkAddress[chainId as keyof typeof beanstalkAddress],
        abi: beanstalkAbi,
        functionName: "advancedFarm",
        args: [withdrawFarm?.getSteps()],
      });
    } catch (e) {
      console.error(e);
      setSubmitting(false);
      toast.dismiss();
      toast.error("Withdraw failed");
      throw e;
    } finally {
      setSubmitting(false);
    }
  };

  const withdrawOutput: WithdrawOutput | undefined = useMemo(() => {
    if (shouldConvertWithdraw) {
      return undefined;
    }

    if (
      !amount ||
      !amountTV?.gt(0) ||
      !deposits ||
      inputError ||
      exceedsBalance ||
      (shouldSwap && !swapData?.buyAmount?.gt(0))
    )
      return undefined;

    const siloTokenToRemove = TokenValue.fromHuman(amount, siloToken.decimals);

    const amountAsTV = shouldSwap ? (swapData?.buyAmount?.gt(0) ? swapData.buyAmount : undefined) : amountTV;

    if (!amountAsTV) return undefined;
    const transferData = sortAndPickCrates("withdraw", siloTokenToRemove, deposits);

    return {
      amount: amountAsTV,
      stalkLost: transferData.stalk,
      seedsLost: transferData.seeds,
      bdvLost: transferData.bdv,
    };
  }, [
    amount,
    deposits,
    siloToken.decimals,
    shouldSwap,
    swapData,
    inputError,
    exceedsBalance,
    shouldConvertWithdraw,
    amountTV,
  ]);

  // Calculate seasons of grown stalk being withdrawn
  const seasonsOfGrownStalkWithdrawn = useMemo(() => {
    const averageGrownStalkPerBdvPerSeason = siloData.averageGrownStalkPerBdvPerSeason;

    // Grown stalk = total stalk - base stalk (1 stalk per BDV)
    const grownStalkLost = withdrawOutput ? withdrawOutput.stalkLost.sub(withdrawOutput.bdvLost) : TokenValue.ZERO;

    // Average grown stalk this BDV would generate per season
    const expectedGrownStalkPerSeason =
      withdrawOutput && grownStalkLost.gt(0)
        ? withdrawOutput.bdvLost.mul(averageGrownStalkPerBdvPerSeason)
        : TokenValue.ZERO;

    // Calculate how many seasons worth of grown stalk is being lost
    const seasonsOfGrownStalkWithdrawn = expectedGrownStalkPerSeason.gt(0)
      ? Math.ceil(grownStalkLost.div(expectedGrownStalkPerSeason).toNumber())
      : 0;

    return seasonsOfGrownStalkWithdrawn;
  }, [withdrawOutput, siloData.averageGrownStalkPerBdvPerSeason]);

  // Amount of non-Pinto token being withdrawn (e.g., WSOL)
  const tokenOutAmount =
    shouldConvertWithdraw && exists(convertRouteIndex)
      ? convertQuote?.[convertRouteIndex]?.quotes?.reduce((prev, curr) => {
          const target = curr.summary?.target;
          // Type guard to check if target has withdrawalAmount property
          const withdrawalAmount = target && "withdrawalAmount" in target ? target.withdrawalAmount : TokenValue.ZERO;
          return prev.add(withdrawalAmount);
        }, TokenValue.ZERO)
      : undefined;

  // Calculate the Pinto amount that remains in the Silo during convert withdraw
  const pintoKeptInSilo = useMemo(() => {
    if (!shouldConvertWithdraw || !exists(convertRouteIndex) || !convertQuote?.[convertRouteIndex]) {
      return undefined;
    }

    return convertQuote[convertRouteIndex].quotes.reduce(
      (prev, curr) => prev.add(curr.summary?.target?.amountOut || TokenValue.ZERO),
      TokenValue.ZERO,
    );
  }, [shouldConvertWithdraw, convertRouteIndex, convertQuote]);

  const outputAmount = shouldConvertWithdraw ? convertResult?.withdrawalAmount : withdrawOutput?.amount;

  const tokenOutUSD = tokenOut ? prices.tokenPrices.get(tokenOut) : undefined;
  const amountOutUSD = tokenOutUSD
    ? shouldConvertWithdraw
      ? tokenOutAmount?.mul(tokenOutUSD.instant)
      : withdrawOutput
        ? withdrawOutput?.amount.mul(tokenOutUSD.instant)
        : undefined
    : undefined;

  const swapReady = Boolean(swapBuild && swapData?.buyAmount?.gt(0));

  const convertWithdrawalReady = shouldConvertWithdraw
    ? Boolean(convertResults && convertQuote && amountTV?.gt(0))
    : true;

  const defaultWithdrawReady = shouldConvertWithdraw
    ? true
    : Boolean(withdrawOutput && amountTV?.gt(0) && (shouldSwap ? swapReady : true));

  const disabled =
    !account.address ||
    submitting ||
    isConfirming ||
    !convertWithdrawalReady ||
    !defaultWithdrawReady ||
    exceedsBalance;

  const outputLoading =
    (shouldSwap && (!swapData?.buyAmount || swapData.buyAmount.eq(0))) ||
    (shouldConvertWithdraw && (!tokenOutAmount || tokenOutAmount.eq(0))) ||
    (!shouldSwap && !shouldConvertWithdraw && (!outputAmount || outputAmount.eq(0)));

  const withdrawalOutputSiloLabels = withdrawOutput
    ? getSiloLabels(withdrawOutput.stalkLost.mul(-1), withdrawOutput.seedsLost.mul(-1))
    : undefined;
  const convertOutputSiloLabels =
    convertResult && shouldConvertWithdraw
      ? getSiloLabels(convertResult.deltaStalk, convertResult.deltaSeed)
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="h-10 flex flex-row justify-between items-center">
          <div className="pinto-sm sm:pinto-body-light text-pinto-light sm:text-pinto-light">Amount to Withdraw</div>
          {!unified && <SlippageButton slippage={slippage} setSlippage={setSlippage} />}
        </div>
        <ComboInputField
          amount={amount}
          error={inputError}
          disableInput={isConfirming || !hasBalance}
          setAmount={setAmount}
          setToken={noop}
          // Auto Convert can reduce this balance while the form is open. Keep the
          // user's amount visible until they edit it or press Max; do not silently
          // clamp only the child input while the transaction retains the old amount.
          disableClamping
          disableDebounce
          selectedToken={siloToken}
          tokenAndBalanceMap={convertData}
          mode="balance"
          disableButton
        />
      </div>
      <FarmBalanceToggle
        checked={toFarm}
        onCheckedChange={(checked) => setMode(checked ? FarmToMode.INTERNAL : FarmToMode.EXTERNAL)}
        label={`Withdraw ${tokenOut?.symbol || "Assets"} to Farm Wallet`}
      />
      {siloToken.isLP && !unified && (
        <Col className="w-full py-2 gap-2">
          <div className="pinto-body-light text-pinto-light whitespace-nowrap">
            {tokenOut ? "Withdraw" : "Withdraw as"}
          </div>
          <div className="flex flex-col w-full gap-1">
            <div className="flex flex-row items-center justify-between w-full">
              <div className="flex flex-col gap-1">
                <div className="pinto-h3">
                  {tokenOut && amount && amountTV?.gt(0) ? (
                    <TextSkeleton loading={outputLoading} height="h4" className="w-24">
                      {shouldConvertWithdraw
                        ? formatter.token(tokenOutAmount, tokenOut)
                        : formatter.token(outputAmount, tokenOut)}
                    </TextSkeleton>
                  ) : (
                    ""
                  )}
                </div>
              </div>
              <WithdrawTokenSelect
                shouldConvertWithdraw={shouldConvertWithdraw}
                setShouldConvertWithdraw={setShouldConvertWithdraw}
                selected={tokenOut}
                tokens={tokenList}
                selectToken={handleTokenOutChange}
                underlyingPairToken={underlyingPairToken}
                disableOpen={false}
              />
            </div>
            <div className="pinto-sm-light text-pinto-light">
              {tokenOut && amount && amountTV?.gt(0) ? (
                <TextSkeleton loading={outputLoading} height="sm" className="w-16">
                  {formatter.usd(amountOutUSD)}
                </TextSkeleton>
              ) : (
                ""
              )}
            </div>
          </div>
        </Col>
      )}
      {siloToken.isLP && shouldConvertWithdraw && (
        <div className="flex flex-col w-full py-4 gap-2">
          <div className="pinto-body-light text-pinto-light">Amount kept Deposited in the Silo</div>
          <div className="flex flex-col w-full gap-1">
            <div className="flex flex-row items-center justify-between w-full">
              <div className="flex flex-col gap-1">
                <div className="pinto-h3">{formatter.token(pintoKeptInSilo || TokenValue.ZERO, mainToken)}</div>
              </div>
              <div className="flex flex-row items-center gap-1 px-4 py-2 bg-pinto-gray-1 rounded-full">
                <IconImage src={mainToken.logoURI} size={6} />
                <div className="pinto-body-light">DEP.{mainToken.symbol}</div>
              </div>
            </div>
            <div className="pinto-sm-light text-pinto-light">
              {formatter.usd(
                (pintoKeptInSilo || TokenValue.ZERO).mul(prices.tokenPrices.get(mainToken)?.instant || TokenValue.ZERO),
              )}
            </div>
          </div>
        </div>
      )}
      <AnimatePresence mode="wait">
        {(withdrawOutput || (convertResult && shouldConvertWithdraw)) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.1 }}
            className="relative overflow-hidden"
          >
            {withdrawOutput && withdrawalOutputSiloLabels ? (
              <SiloOutputDisplay
                title=""
                stalk={withdrawOutput?.stalkLost}
                seeds={withdrawOutput?.seedsLost}
                stalkLabel={withdrawalOutputSiloLabels?.stalkLabel}
                seedsLabel={withdrawalOutputSiloLabels?.seedsLabel}
                showNegativeDeltas
                showGrownStalkSeasonsNotice
                grownStalkSeasons={seasonsOfGrownStalkWithdrawn}
              />
            ) : null}
            {convertResult && shouldConvertWithdraw && convertOutputSiloLabels ? (
              <SiloOutputDisplay
                title=""
                stalk={convertResult.deltaStalk.abs()}
                seeds={convertResult.deltaSeed.abs()}
                stalkLabel={convertOutputSiloLabels?.stalkLabel}
                seedsLabel={convertOutputSiloLabels?.seedsLabel}
                stalkDelta={convertResult.deltaStalk.toNumber()}
                seedsDelta={convertResult.deltaSeed.toNumber()}
                showNegativeDeltas
                showGrownStalkSeasonsNotice
                grownStalkSeasons={seasonsOfGrownStalkWithdrawn}
              />
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
      {unified?.output}
      {shouldSwap && withdrawOutput && (
        <RoutingAndSlippageInfo
          title="Total Withdraw Slippage"
          swapSummary={swapSummary}
          priceImpactSummary={priceImpactSummary}
          preferredSummary={"priceImpact"}
          txnType="Withdraw"
          tokenIn={siloToken}
          tokenOut={tokenOut}
          wellToken={siloToken}
        />
      )}
      {slippageWarning}
      <div className="hidden sm:flex">
        <Button onClick={onSubmit} disabled={disabled || !canProceed} {...sharedButtonProps}>
          {exceedsBalance ? "Insufficient Balance" : "Withdraw"}
        </Button>
      </div>
      <MobileActionBar>
        <Button onClick={onSubmit} disabled={disabled || !canProceed} {...sharedButtonProps} className="h-full">
          {exceedsBalance ? "Insufficient Balance" : "Withdraw"}
        </Button>
      </MobileActionBar>
    </div>
  );
}

const sharedButtonProps = {
  variant: "gradient",
  type: "button",
  rounded: "full",
  width: "full",
  size: "xxl",
} as const;

export default Withdraw;

// const ConvertWithdrawOutput = ({
//   convertResult,
//   shouldConvertWithdraw,
// }: {
//   convertResult: SiloConvertResult;
//   shouldConvertWithdraw: boolean;
// }) => {
//   if (!convertResult || !shouldConvertWithdraw) return null;
// }

const WithdrawTokenSelectRow = ({ token, onClick }: { token: Token; onClick: () => void }) => {
  return (
    <div
      className="flex flex-row w-full items-center gap-4 p-4 cursor-pointer hover:bg-pinto-gray-1 rounded-sm"
      onClick={onClick}
    >
      <IconImage src={token.logoURI} size={12} />
      <div className="flex flex-col gap-1 items-start">
        <div className="pinto-body text-pinto-secondary">{token.symbol}</div>
        <div className="pinto-sm-light text-pinto-light">{token.name}</div>
      </div>
    </div>
  );
};

const WithdrawTokenSelect = ({
  selected,
  tokens,
  selectToken,
  setShouldConvertWithdraw,
  underlyingPairToken,
  disableOpen = false,
}: {
  selected: Token | undefined;
  tokens: Token[];
  selectToken: (t: Token) => void;
  shouldConvertWithdraw: boolean;
  setShouldConvertWithdraw: (value: boolean) => void;
  underlyingPairToken?: Token;
  disableOpen?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [showOtherOptions, setShowOtherOptions] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (disableOpen) return;
    setOpen(open);
    if (!open) {
      setShowOtherOptions(false);
    }
  };

  const { mainToken } = useTokenData();

  const handleConvertWithdrawalSelect = () => {
    if (underlyingPairToken) {
      setShouldConvertWithdraw(true);
      selectToken(underlyingPairToken);
      setOpen(false);
      setShowOtherOptions(false);
    }
  };

  const handleStandardTokenSelect = (token: Token) => {
    setShouldConvertWithdraw(false);
    selectToken(token);
    setOpen(false);
    setShowOtherOptions(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline-gray-shadow" size="xl" rounded="full">
          <div className="flex flex-row items-center gap-1">
            {selected ? (
              <>
                <IconImage src={selected.logoURI} size={6} />
                <div className="pinto-body-light">{selected.symbol}</div>
              </>
            ) : (
              <div className="pinto-body-light">Select Token</div>
            )}
            <IconImage src={arrowDown} size={3} alt={"open token select dialog"} />
          </div>
        </Button>
      </DialogTrigger>
      <DialogContent className="w-full max-w-xl flex flex-col gap-3 overflow-x-clip">
        <div className="flex flex-col">
          <div className="flex flex-col gap-3">
            <DialogTitle>
              <DialogHeader>
                <div className="pinto-body">Select withdrawal option</div>
              </DialogHeader>
            </DialogTitle>
          </div>
          <Separator className="w-[120%] -ml-6 mt-4 sm:mt-6" />
          <div className="flex flex-col -m-2 sm:-m-4 mt-2 sm:mt-3">
            {tokens.map((token) => (
              <WithdrawTokenSelectRow
                key={`withdraw-token-select${token.symbol}`}
                token={token}
                onClick={() => handleStandardTokenSelect(token)}
              />
            ))}
            {underlyingPairToken && (
              <div className="mt-2 mx-2 sm:mx-4">
                <VerticalAccordion
                  title="Show other options"
                  open={showOtherOptions}
                  onOpenChange={setShowOtherOptions}
                  marginOnOpen={true}
                >
                  <div className="flex flex-col w-full gap-2">
                    <div className="pinto-sm text-pinto-light px-4 py-2">Other</div>
                    <div
                      className="flex flex-row w-full items-start gap-4 p-4 cursor-pointer hover:bg-pinto-gray-1 rounded-sm"
                      onClick={handleConvertWithdrawalSelect}
                    >
                      <div className="flex flex-row items-center gap-2 flex-shrink-0">
                        <IconImage src={underlyingPairToken.logoURI} size={12} />
                        <div className="pinto-body-light">+</div>
                        <IconImage src={mainToken.logoURI} size={12} />
                      </div>
                      <div className="flex flex-col gap-1 items-start flex-1 min-w-0">
                        <div className="pinto-body text-pinto-secondary">
                          {underlyingPairToken.symbol} + DEP.{mainToken.symbol}
                        </div>
                        <div className="pinto-sm-light text-pinto-light">
                          Withdraw half your LP as {underlyingPairToken.symbol} and keep the remaining Pinto deposited
                          in the Silo
                        </div>
                      </div>
                    </div>
                  </div>
                </VerticalAccordion>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
