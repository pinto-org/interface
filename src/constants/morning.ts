import { BASE_BLOCK_TIME_MS } from "@/constants/blocks";

/// ------------------------------ CONSTANTS ------------------------------ ///

/**
 * Duration of morning auction in seconds (10 minutes)
 */
export const MORNING_AUCTION_DURATION = 600;

export { BASE_BLOCK_TIME_MS };

/**
 * Duration of morning auction in blocks on Base (600s / 0.2s per block post-Denim)
 */
export const MORNING_AUCTION_BLOCKS = (MORNING_AUCTION_DURATION * 1000) / BASE_BLOCK_TIME_MS;
