import { TV } from "@/classes/TokenValue";
import { STALK } from "@/constants/internalTokens";

const PDV_DECIMALS = 6;

/** Grown Stalk per PDV has the decimals of a stem: those of Stalk less those of PDV. */
export const GROWN_STALK_PER_PDV_DECIMALS = STALK.decimals - PDV_DECIMALS;

/**
 * The limit of a new order must be below this number, which no Deposit comes close to.
 * Older orders were signed with six extra decimals. Their limit is above it and excludes nothing.
 */
export const GROWN_STALK_LIMIT_CEILING = 100_000;

const excludesDeposits = (limit: TV) => limit.lt(GROWN_STALK_LIMIT_CEILING);

/** Shows what the limit of a signed order does. */
export const formatGrownStalkLimit = (limit: TV) =>
  excludesDeposits(limit) ? `${limit.toHuman()} Stalk/PDV` : "No limit";

/** The number that was entered for a signed order, to fill in the form when the order is modified. */
export const getEnteredGrownStalkLimit = (limit: TV) =>
  excludesDeposits(limit) ? limit : limit.div(10 ** PDV_DECIMALS);
