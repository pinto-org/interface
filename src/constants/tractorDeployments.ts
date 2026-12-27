import type { Address } from "viem";

/**
 * Every Base deployment that orders have been signed for. New orders use the configured addresses in ./address;
 * these lists only read events, so that orders and tips of earlier deployments stay visible.
 */
export const SOW_BLUEPRINT_DEPLOYMENTS: readonly Address[] = [
  "0xbb0a41927895F8ca2b4ECCc659ba158735fCF28B",
  "0xD9DF9C4C0160401702de1771AAAaD886e2375F65",
  "0xEAa2412af3E79Ab1f26D0D633755BA975292D7D9",
  "0x714EdC3051bE4E7533799b1E735F634583dc3C3D",
  // Block 74,696,501
  "0x0d5ce2b3bC4518a3bB1d87bf082Ea2e9Cb836b99",
  "0x7Ce3e74BF8dD4e6ca363fF9dc12318d841be5aD1",
  "0xE82c3291bE858fBE623A76E273d675B9Ae049bbB",
  "0x81Da894078CD9B0b2605872341bA78f1271B034a",
  "0x87fFA775c6c68c452cA6C8baABB381760F0E0845",
];

export const MOW_PLANT_HARVEST_BLUEPRINT = "0x35ac5018678a4b385c7789DfBe1FDfbDA300d293";
export const MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK = 74_696_501n;

/** Contracts that emit OperatorReward: TractorHelpers before block 74,696,501, the blueprints themselves since. */
export const OPERATOR_REWARD_SOURCES: readonly Address[] = [
  "0x2808b14d287F8CA77eb25B16575aF187d5A05119",
  "0xBCa2F299602c2a43850c8b2FD19D5275D0F388b6",
  "0xfCDdC8ec247b966A7c10Fee6ef11954524722F2f",
  "0x0d5ce2b3bC4518a3bB1d87bf082Ea2e9Cb836b99",
  "0x7Ce3e74BF8dD4e6ca363fF9dc12318d841be5aD1",
  "0xE82c3291bE858fBE623A76E273d675B9Ae049bbB",
  "0x81Da894078CD9B0b2605872341bA78f1271B034a",
  "0x87fFA775c6c68c452cA6C8baABB381760F0E0845",
  "0xfb90D736384F4F8CBCD50A272289d530664A6aF7",
  MOW_PLANT_HARVEST_BLUEPRINT,
];
