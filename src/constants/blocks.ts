/**
 * Base mainnet block timing constants.
 * Base upgraded from 2,000ms blocks to 200ms blocks (5 blocks/s) with the Denim upgrade
 * at block 53,556,127 (2026-11-05T18:00:01Z).
 */
export const BASE_BLOCK_TIME_MS = 200;
export const BASE_PRE_DENIM_BLOCK_TIME_MS = 2_000;
export const BASE_DENIM_ACTIVATION_BLOCK = 53_556_127n;

/**
 * The number of blocks in a given time period for the BASE mainnet (post-Denim 200ms blocks)
 */
const BASE_TIME_TO_BLOCKS = {
  // 30 days (30 * 86,400 * 5)
  month: 12_960_000n,
  // 14 days
  fortnight: 6_048_000n,
  // 7 days
  week: 3_024_000n,
  // 1 day
  day: 432_000n,
  // 2 days
  days2: 864_000n,
  // 1 hour (season)
  hour: 18_000n,
  // 1 minute
  minute: 300n,
  // 1 second
  second: 5n,
} as const;

/**
 * Computes a Base mainnet lookback `fromBlock` for a duration in seconds,
 * accounting for the 2s -> 200ms cadence change at Denim activation.
 */
export function getBaseLookbackFromBlock(latestBlock: bigint, lookbackSeconds: bigint): bigint {
  if (latestBlock <= 0n) return 0n;
  if (lookbackSeconds <= 0n) return latestBlock;

  if (latestBlock <= BASE_DENIM_ACTIVATION_BLOCK) {
    const preDenimBlocks = (lookbackSeconds * 1_000n) / BigInt(BASE_PRE_DENIM_BLOCK_TIME_MS);
    return latestBlock > preDenimBlocks ? latestBlock - preDenimBlocks : 0n;
  }

  const postDenimBlocks = latestBlock - BASE_DENIM_ACTIVATION_BLOCK;
  const lookbackMs = lookbackSeconds * 1_000n;
  const postDenimMs = postDenimBlocks * BigInt(BASE_BLOCK_TIME_MS);

  if (lookbackMs <= postDenimMs) {
    const neededBlocks = lookbackMs / BigInt(BASE_BLOCK_TIME_MS);
    return latestBlock - neededBlocks;
  }

  const remainingPreDenimMs = lookbackMs - postDenimMs;
  const preDenimBlocks = remainingPreDenimMs / BigInt(BASE_PRE_DENIM_BLOCK_TIME_MS);
  return BASE_DENIM_ACTIVATION_BLOCK > preDenimBlocks ? BASE_DENIM_ACTIVATION_BLOCK - preDenimBlocks : 0n;
}

/**
 * Estimates a Base block timestamp in milliseconds relative to `latestBlock`,
 * using 2,000ms pre-Denim blocks before block 53,556,127 and 200ms post-Denim blocks from block 53,556,127 onward.
 */
export function estimateBaseBlockTimestampMs(
  targetBlock: number,
  latestBlock: number,
  latestTimestampMs: number,
): number {
  if (targetBlock === latestBlock) return latestTimestampMs;

  const denimBlock = Number(BASE_DENIM_ACTIVATION_BLOCK);
  if (latestBlock <= denimBlock && targetBlock <= denimBlock) {
    return latestTimestampMs - (latestBlock - targetBlock) * BASE_PRE_DENIM_BLOCK_TIME_MS;
  }
  if (latestBlock >= denimBlock && targetBlock >= denimBlock) {
    return latestTimestampMs - (latestBlock - targetBlock) * BASE_BLOCK_TIME_MS;
  }
  if (latestBlock > denimBlock && targetBlock < denimBlock) {
    const postDenimBlocks = latestBlock - denimBlock;
    const preDenimBlocks = denimBlock - targetBlock;
    const elapsedMs = postDenimBlocks * BASE_BLOCK_TIME_MS + preDenimBlocks * BASE_PRE_DENIM_BLOCK_TIME_MS;
    return latestTimestampMs - elapsedMs;
  }

  // latestBlock < denimBlock && targetBlock > denimBlock
  const preDenimBlocks = denimBlock - latestBlock;
  const postDenimBlocks = targetBlock - denimBlock;
  const elapsedMs = preDenimBlocks * BASE_PRE_DENIM_BLOCK_TIME_MS + postDenimBlocks * BASE_BLOCK_TIME_MS;
  return latestTimestampMs + elapsedMs;
}

/**
 * Reconstructs a Base block's millisecond timestamp from its whole-second timestamp
 * using the 200ms post-Denim cadence (5 blocks per second anchored at block 53,556,127).
 */
export function reconstructBaseBlockTimestampMs(blockNumber: number, timestampSeconds: number): number {
  const denimBlock = Number(BASE_DENIM_ACTIVATION_BLOCK);
  if (blockNumber < denimBlock) {
    return timestampSeconds * 1_000;
  }
  const subSecondOffsetMs = ((blockNumber - denimBlock) % 5) * BASE_BLOCK_TIME_MS;
  return timestampSeconds * 1_000 + subSecondOffsetMs;
}

export { BASE_TIME_TO_BLOCKS as TIME_TO_BLOCKS };
