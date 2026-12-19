/// ------------------------------ CONSTANTS ------------------------------ ///

/**
 * Duration of morning auction in seconds (10 minutes)
 */
export const MORNING_AUCTION_DURATION = 600;

/**
 * Base block time in milliseconds (200ms post-Denim upgrade)
 */
export const BASE_BLOCK_TIME_MS = 200;

/**
 * Duration of morning auction in blocks on Base (600s / 0.2s per block)
 */
export const MORNING_AUCTION_BLOCKS = (MORNING_AUCTION_DURATION * 1000) / BASE_BLOCK_TIME_MS;
