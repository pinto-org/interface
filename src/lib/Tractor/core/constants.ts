// ────────────────────────────────────────────────────────────────────────────────
// TRACTOR SHARED CONSTANTS
// ────────────────────────────────────────────────────────────────────────────────

import { LowStalkDepositsMode } from "./shared-tractor-types";

// Block number at which Tractor was deployed - use this as starting point for event queries
export const TRACTOR_DEPLOYMENT_BLOCK = 28930876n;
export const TRACTOR_DEPLOYMENT_BLOCK_CONVERT_UP = 37073327n;

/** LOWEST_PRICE_STRATEGY() and LOWEST_SEED_STRATEGY() of the SiloHelpers contract that all order types use. */
export const TRACTOR_TOKEN_STRATEGY_INDICIES = {
  LOWEST_PRICE: 255,
  LOWEST_SEEDS: 254,
};

export const TRACTOR_DEPLOYMENT_BLOCKS_BY_TYPE = {
  sowBlueprintv0: TRACTOR_DEPLOYMENT_BLOCK,
  convertUpBlueprint: TRACTOR_DEPLOYMENT_BLOCK_CONVERT_UP,
} as const;

export const LOW_STALK_DEPOSIT_MODES_TO_LABELS = {
  [LowStalkDepositsMode.USE]: "Use First",
  [LowStalkDepositsMode.OMIT]: "Do Not Use",
  [LowStalkDepositsMode.USE_LAST]: "Use Last",
} as const;
