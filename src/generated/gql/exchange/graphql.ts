/* eslint-disable */
import { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  BigDecimal: { input: any; output: any; }
  BigInt: { input: any; output: any; }
  Bytes: { input: any; output: any; }
  /** 8 bytes signed integer */
  Int8: { input: any; output: any; }
  /** A string representation of microseconds UNIX timestamp (16 digits) */
  Timestamp: { input: any; output: any; }
};

/** Indicates whether the current, partially filled bucket should be included in the response. Defaults to `exclude` */
export enum AggregationCurrent {
  /** Exclude the current, partially filled bucket from the response */
  exclude = 'exclude',
  /** Include the current, partially filled bucket in the response */
  include = 'include'
}

export enum AggregationInterval {
  day = 'day',
  hour = 'hour'
}

export type Aquifer = {
  __typename?: 'Aquifer';
  /** Smart contract address of the aquifer */
  id: Scalars['Bytes']['output'];
  /** Wells deployed by this aquifer */
  wells: Array<Well>;
};


export type AquiferWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type AquiferFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<AquiferFilter>>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  or?: InputMaybe<Array<InputMaybe<AquiferFilter>>>;
  wells_?: InputMaybe<WellFilter>;
};

export enum AquiferOrderBy {
  id = 'id',
  wells = 'wells'
}

export type Beanstalk = {
  __typename?: 'Beanstalk';
  /** Timestamp of entity creation */
  createdTimestamp: Scalars['BigInt']['output'];
  /** All bean buying volume, including converts. Subset of cumulativeTradeVolumeUSD. */
  cumulativeBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** All downconvert convert trading volume, in USD. Subset of cumulativeConvertVolumeUSD. */
  cumulativeConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** All LP->LP convert trading volume, in USD. Counts values from both Well interactions. A LP->LP convert is defined as a remove liquidity in one Well and add liquidity in another Well. Does not include L2L or AL2L converts which have no Well trading activity. Subset of cumulativeConvertVolumeUSD. */
  cumulativeConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All LP->LP convert transfer volume, in USD. Does NOT double count values from both well interactions. A LP->LP convert is defined as a remove liquidity in one Well and add liquidity in another Well. Does not include L2L or AL2L converts which have no Well trading activity. Subset of cumulativeConvertVolumeUSD. */
  cumulativeConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** All upconvert convert trading volume, in USD. Subset of cumulativeConvertVolumeUSD. */
  cumulativeConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** All bidirectional convert trading volume, in USD. Includes LP->LP converts which are neither up nor down. */
  cumulativeConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** All bean selling volume, including converts. Subset of cumulativeTradeVolumeUSD. */
  cumulativeSellVolumeUSD: Scalars['BigDecimal']['output'];
  /** All trade volume occurred, in USD. This includes any net trading activity as a result of add/remove liquidity. */
  cumulativeTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All transfer volume occurred, in USD. This includes the full value of tokens transferred in add/remove liquidity. */
  cumulativeTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** = 'beanstalk' */
  id: Scalars['ID']['output'];
  /** Day of when the previous daily snapshot was taken/updated */
  lastDailySnapshotDay?: Maybe<Scalars['Int']['output']>;
  /** Season when the previous hourly snapshot was taken/updated */
  lastHourlySnapshotSeason?: Maybe<Scalars['Int']['output']>;
  /** Last season seen from Beanstalk */
  lastSeason: Season;
  /** Block number of the last time this entity was updated */
  lastUpdateBlockNumber: Scalars['BigInt']['output'];
  /** Timestamp of the last time this entity was updated */
  lastUpdateTimestamp: Scalars['BigInt']['output'];
  /** Rolling 24h of cumulativeBuyVolumeUSD */
  rollingDailyBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeConvertDownVolumeUSD */
  rollingDailyConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeConvertNeutralTradeVolumeUSD */
  rollingDailyConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeConvertNeutralTransferVolumeUSD */
  rollingDailyConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeConvertUpVolumeUSD */
  rollingDailyConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeConvertVolumeUSD */
  rollingDailyConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeSellVolumeUSD */
  rollingDailySellVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeTradeVolumeUSD */
  rollingDailyTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeTransferVolumeUSD */
  rollingDailyTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeBuyVolumeUSD */
  rollingWeeklyBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeConvertDownVolumeUSD */
  rollingWeeklyConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeConvertNeutralTradeVolumeUSD */
  rollingWeeklyConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeConvertNeutralTransferVolumeUSD */
  rollingWeeklyConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeConvertUpVolumeUSD */
  rollingWeeklyConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeConvertVolumeUSD */
  rollingWeeklyConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeSellVolumeUSD */
  rollingWeeklySellVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeTradeVolumeUSD */
  rollingWeeklyTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeTransferVolumeUSD */
  rollingWeeklyTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** The sum of all liquidity in USD all wells. */
  totalLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Beanstalk Wells */
  wells: Array<Well>;
};


export type BeanstalkWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type BeanstalkDailySnapshot = {
  __typename?: 'BeanstalkDailySnapshot';
  /** Timestamp of entity creation */
  createdTimestamp: Scalars['BigInt']['output'];
  /** All bean buying volume, including converts. */
  cumulativeBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** All downconvert convert trading volume, in USD. */
  cumulativeConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** All LP->LP convert trading volume, in USD. Counts values from both Well interactions. A LP->LP convert is defined as a remove liquidity in one Well and add liquidity in another Well. Does not include L2L or AL2L converts which have no Well trading activity. */
  cumulativeConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All LP->LP convert transfer volume, in USD. Does NOT double count values from both well interactions. A LP->LP convert is defined as a remove liquidity in one Well and add liquidity in another Well. Does not include L2L or AL2L converts which have no Well trading activity. */
  cumulativeConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** All upconvert convert trading volume, in USD. */
  cumulativeConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** All bidirectional convert trading volume, in USD. Includes LP->LP converts which are neither up nor down. */
  cumulativeConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** All bean selling volume, including converts. */
  cumulativeSellVolumeUSD: Scalars['BigDecimal']['output'];
  /** All trade volume occurred, in USD. This includes any net trading activity as a result of add/remove liquidity. */
  cumulativeTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All transfer volume occurred, in USD. This includes the full value of tokens transferred in add/remove liquidity. */
  cumulativeTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Unix day (int) */
  day: Scalars['Int']['output'];
  /** Delta of cumulativeBuyVolumeUSD */
  deltaBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertDownVolumeUSD */
  deltaConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertNeutralTradeVolumeUSD */
  deltaConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertNeutralTransferVolumeUSD */
  deltaConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertUpVolumeUSD */
  deltaConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertVolumeUSD */
  deltaConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of totalLiquidityUSD */
  deltaLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeSellVolumeUSD */
  deltaSellVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeTradeVolumeUSD */
  deltaTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeTransferVolumeUSD */
  deltaTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** {Beanstalk ID}-{Unix day} */
  id: Scalars['ID']['output'];
  /** Block number of the last time this entity was updated */
  lastUpdateBlockNumber: Scalars['BigInt']['output'];
  /** Timestamp of the last time this entity was updated */
  lastUpdateTimestamp: Scalars['BigInt']['output'];
  /** Season */
  season: Season;
  /** The sum of all liquidity in USD all wells. */
  totalLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Beanstalk Wells */
  wells: Array<Well>;
};


export type BeanstalkDailySnapshotWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type BeanstalkDailySnapshotFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<BeanstalkDailySnapshotFilter>>>;
  createdTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  createdTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeSellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeSellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  day?: InputMaybe<Scalars['Int']['input']>;
  day_gt?: InputMaybe<Scalars['Int']['input']>;
  day_gte?: InputMaybe<Scalars['Int']['input']>;
  day_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  day_lt?: InputMaybe<Scalars['Int']['input']>;
  day_lte?: InputMaybe<Scalars['Int']['input']>;
  day_not?: InputMaybe<Scalars['Int']['input']>;
  day_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  deltaBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaSellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaSellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  lastUpdateBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<BeanstalkDailySnapshotFilter>>>;
  season?: InputMaybe<Scalars['String']['input']>;
  season_?: InputMaybe<SeasonFilter>;
  season_contains?: InputMaybe<Scalars['String']['input']>;
  season_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_gt?: InputMaybe<Scalars['String']['input']>;
  season_gte?: InputMaybe<Scalars['String']['input']>;
  season_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_lt?: InputMaybe<Scalars['String']['input']>;
  season_lte?: InputMaybe<Scalars['String']['input']>;
  season_not?: InputMaybe<Scalars['String']['input']>;
  season_not_contains?: InputMaybe<Scalars['String']['input']>;
  season_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  totalLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  wells?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_?: InputMaybe<WellFilter>;
  wells_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_not?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_not_contains?: InputMaybe<Array<Scalars['String']['input']>>;
};

export enum BeanstalkDailySnapshotOrderBy {
  createdTimestamp = 'createdTimestamp',
  cumulativeBuyVolumeUSD = 'cumulativeBuyVolumeUSD',
  cumulativeConvertDownVolumeUSD = 'cumulativeConvertDownVolumeUSD',
  cumulativeConvertNeutralTradeVolumeUSD = 'cumulativeConvertNeutralTradeVolumeUSD',
  cumulativeConvertNeutralTransferVolumeUSD = 'cumulativeConvertNeutralTransferVolumeUSD',
  cumulativeConvertUpVolumeUSD = 'cumulativeConvertUpVolumeUSD',
  cumulativeConvertVolumeUSD = 'cumulativeConvertVolumeUSD',
  cumulativeSellVolumeUSD = 'cumulativeSellVolumeUSD',
  cumulativeTradeVolumeUSD = 'cumulativeTradeVolumeUSD',
  cumulativeTransferVolumeUSD = 'cumulativeTransferVolumeUSD',
  day = 'day',
  deltaBuyVolumeUSD = 'deltaBuyVolumeUSD',
  deltaConvertDownVolumeUSD = 'deltaConvertDownVolumeUSD',
  deltaConvertNeutralTradeVolumeUSD = 'deltaConvertNeutralTradeVolumeUSD',
  deltaConvertNeutralTransferVolumeUSD = 'deltaConvertNeutralTransferVolumeUSD',
  deltaConvertUpVolumeUSD = 'deltaConvertUpVolumeUSD',
  deltaConvertVolumeUSD = 'deltaConvertVolumeUSD',
  deltaLiquidityUSD = 'deltaLiquidityUSD',
  deltaSellVolumeUSD = 'deltaSellVolumeUSD',
  deltaTradeVolumeUSD = 'deltaTradeVolumeUSD',
  deltaTransferVolumeUSD = 'deltaTransferVolumeUSD',
  id = 'id',
  lastUpdateBlockNumber = 'lastUpdateBlockNumber',
  lastUpdateTimestamp = 'lastUpdateTimestamp',
  season = 'season',
  season__id = 'season__id',
  season__season = 'season__season',
  season__timestamp = 'season__timestamp',
  totalLiquidityUSD = 'totalLiquidityUSD',
  wells = 'wells'
}

export type BeanstalkHourlySnapshot = {
  __typename?: 'BeanstalkHourlySnapshot';
  /** Timestamp of entity creation */
  createdTimestamp: Scalars['BigInt']['output'];
  /** All bean buying volume, including converts. */
  cumulativeBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** All downconvert convert trading volume, in USD. */
  cumulativeConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** All LP->LP convert trading volume, in USD. Counts values from both Well interactions. A LP->LP convert is defined as a remove liquidity in one Well and add liquidity in another Well. Does not include L2L or AL2L converts which have no Well trading activity. */
  cumulativeConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All LP->LP convert transfer volume, in USD. Does NOT double count values from both well interactions. A LP->LP convert is defined as a remove liquidity in one Well and add liquidity in another Well. Does not include L2L or AL2L converts which have no Well trading activity. */
  cumulativeConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** All upconvert convert trading volume, in USD. */
  cumulativeConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** All bidirectional convert trading volume, in USD. Includes LP->LP converts which are neither up nor down. */
  cumulativeConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** All bean selling volume, including converts. */
  cumulativeSellVolumeUSD: Scalars['BigDecimal']['output'];
  /** All trade volume occurred, in USD. This includes any net trading activity as a result of add/remove liquidity. */
  cumulativeTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All transfer volume occurred, in USD. This includes the full value of tokens transferred in add/remove liquidity. */
  cumulativeTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeBuyVolumeUSD */
  deltaBuyVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertDownVolumeUSD */
  deltaConvertDownVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertNeutralTradeVolumeUSD */
  deltaConvertNeutralTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertNeutralTransferVolumeUSD */
  deltaConvertNeutralTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertUpVolumeUSD */
  deltaConvertUpVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeConvertVolumeUSD */
  deltaConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of totalLiquidityUSD */
  deltaLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeSellVolumeUSD */
  deltaSellVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeTradeVolumeUSD */
  deltaTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeTransferVolumeUSD */
  deltaTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** {Beanstalk ID}-{Season number} */
  id: Scalars['ID']['output'];
  /** Block number of the last time this entity was updated */
  lastUpdateBlockNumber: Scalars['BigInt']['output'];
  /** Timestamp of the last time this entity was updated */
  lastUpdateTimestamp: Scalars['BigInt']['output'];
  /** Season */
  season: Season;
  /** The sum of all liquidity in USD all wells. */
  totalLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Beanstalk Wells */
  wells: Array<Well>;
};


export type BeanstalkHourlySnapshotWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type BeanstalkHourlySnapshotFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<BeanstalkHourlySnapshotFilter>>>;
  createdTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  createdTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeSellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeSellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaSellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaSellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaSellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  lastUpdateBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<BeanstalkHourlySnapshotFilter>>>;
  season?: InputMaybe<Scalars['String']['input']>;
  season_?: InputMaybe<SeasonFilter>;
  season_contains?: InputMaybe<Scalars['String']['input']>;
  season_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_gt?: InputMaybe<Scalars['String']['input']>;
  season_gte?: InputMaybe<Scalars['String']['input']>;
  season_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_lt?: InputMaybe<Scalars['String']['input']>;
  season_lte?: InputMaybe<Scalars['String']['input']>;
  season_not?: InputMaybe<Scalars['String']['input']>;
  season_not_contains?: InputMaybe<Scalars['String']['input']>;
  season_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  totalLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  wells?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_?: InputMaybe<WellFilter>;
  wells_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_not?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_not_contains?: InputMaybe<Array<Scalars['String']['input']>>;
};

export enum BeanstalkHourlySnapshotOrderBy {
  createdTimestamp = 'createdTimestamp',
  cumulativeBuyVolumeUSD = 'cumulativeBuyVolumeUSD',
  cumulativeConvertDownVolumeUSD = 'cumulativeConvertDownVolumeUSD',
  cumulativeConvertNeutralTradeVolumeUSD = 'cumulativeConvertNeutralTradeVolumeUSD',
  cumulativeConvertNeutralTransferVolumeUSD = 'cumulativeConvertNeutralTransferVolumeUSD',
  cumulativeConvertUpVolumeUSD = 'cumulativeConvertUpVolumeUSD',
  cumulativeConvertVolumeUSD = 'cumulativeConvertVolumeUSD',
  cumulativeSellVolumeUSD = 'cumulativeSellVolumeUSD',
  cumulativeTradeVolumeUSD = 'cumulativeTradeVolumeUSD',
  cumulativeTransferVolumeUSD = 'cumulativeTransferVolumeUSD',
  deltaBuyVolumeUSD = 'deltaBuyVolumeUSD',
  deltaConvertDownVolumeUSD = 'deltaConvertDownVolumeUSD',
  deltaConvertNeutralTradeVolumeUSD = 'deltaConvertNeutralTradeVolumeUSD',
  deltaConvertNeutralTransferVolumeUSD = 'deltaConvertNeutralTransferVolumeUSD',
  deltaConvertUpVolumeUSD = 'deltaConvertUpVolumeUSD',
  deltaConvertVolumeUSD = 'deltaConvertVolumeUSD',
  deltaLiquidityUSD = 'deltaLiquidityUSD',
  deltaSellVolumeUSD = 'deltaSellVolumeUSD',
  deltaTradeVolumeUSD = 'deltaTradeVolumeUSD',
  deltaTransferVolumeUSD = 'deltaTransferVolumeUSD',
  id = 'id',
  lastUpdateBlockNumber = 'lastUpdateBlockNumber',
  lastUpdateTimestamp = 'lastUpdateTimestamp',
  season = 'season',
  season__id = 'season__id',
  season__season = 'season__season',
  season__timestamp = 'season__timestamp',
  totalLiquidityUSD = 'totalLiquidityUSD',
  wells = 'wells'
}

export type BeanstalkFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<BeanstalkFilter>>>;
  createdTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  createdTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeSellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeSellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeSellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  lastDailySnapshotDay?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_gt?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_gte?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastDailySnapshotDay_lt?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_lte?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_not?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastHourlySnapshotSeason?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotSeason_gt?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotSeason_gte?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotSeason_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastHourlySnapshotSeason_lt?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotSeason_lte?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotSeason_not?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotSeason_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastSeason?: InputMaybe<Scalars['String']['input']>;
  lastSeason_?: InputMaybe<SeasonFilter>;
  lastSeason_contains?: InputMaybe<Scalars['String']['input']>;
  lastSeason_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  lastSeason_ends_with?: InputMaybe<Scalars['String']['input']>;
  lastSeason_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  lastSeason_gt?: InputMaybe<Scalars['String']['input']>;
  lastSeason_gte?: InputMaybe<Scalars['String']['input']>;
  lastSeason_in?: InputMaybe<Array<Scalars['String']['input']>>;
  lastSeason_lt?: InputMaybe<Scalars['String']['input']>;
  lastSeason_lte?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not_contains?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  lastSeason_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  lastSeason_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  lastSeason_starts_with?: InputMaybe<Scalars['String']['input']>;
  lastSeason_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  lastUpdateBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<BeanstalkFilter>>>;
  rollingDailyBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailySellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailySellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailySellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailySellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailySellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailySellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailySellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailySellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyBuyVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyBuyVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyBuyVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyBuyVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyBuyVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyBuyVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyBuyVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyBuyVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertDownVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertDownVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertDownVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertDownVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertDownVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertDownVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertDownVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertDownVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertNeutralTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertNeutralTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertNeutralTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertUpVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertUpVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertUpVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertUpVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertUpVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertUpVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertUpVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertUpVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklySellVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklySellVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklySellVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklySellVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklySellVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklySellVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklySellVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklySellVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  wells?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_?: InputMaybe<WellFilter>;
  wells_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_not?: InputMaybe<Array<Scalars['String']['input']>>;
  wells_not_contains?: InputMaybe<Array<Scalars['String']['input']>>;
};

export enum BeanstalkOrderBy {
  createdTimestamp = 'createdTimestamp',
  cumulativeBuyVolumeUSD = 'cumulativeBuyVolumeUSD',
  cumulativeConvertDownVolumeUSD = 'cumulativeConvertDownVolumeUSD',
  cumulativeConvertNeutralTradeVolumeUSD = 'cumulativeConvertNeutralTradeVolumeUSD',
  cumulativeConvertNeutralTransferVolumeUSD = 'cumulativeConvertNeutralTransferVolumeUSD',
  cumulativeConvertUpVolumeUSD = 'cumulativeConvertUpVolumeUSD',
  cumulativeConvertVolumeUSD = 'cumulativeConvertVolumeUSD',
  cumulativeSellVolumeUSD = 'cumulativeSellVolumeUSD',
  cumulativeTradeVolumeUSD = 'cumulativeTradeVolumeUSD',
  cumulativeTransferVolumeUSD = 'cumulativeTransferVolumeUSD',
  id = 'id',
  lastDailySnapshotDay = 'lastDailySnapshotDay',
  lastHourlySnapshotSeason = 'lastHourlySnapshotSeason',
  lastSeason = 'lastSeason',
  lastSeason__id = 'lastSeason__id',
  lastSeason__season = 'lastSeason__season',
  lastSeason__timestamp = 'lastSeason__timestamp',
  lastUpdateBlockNumber = 'lastUpdateBlockNumber',
  lastUpdateTimestamp = 'lastUpdateTimestamp',
  rollingDailyBuyVolumeUSD = 'rollingDailyBuyVolumeUSD',
  rollingDailyConvertDownVolumeUSD = 'rollingDailyConvertDownVolumeUSD',
  rollingDailyConvertNeutralTradeVolumeUSD = 'rollingDailyConvertNeutralTradeVolumeUSD',
  rollingDailyConvertNeutralTransferVolumeUSD = 'rollingDailyConvertNeutralTransferVolumeUSD',
  rollingDailyConvertUpVolumeUSD = 'rollingDailyConvertUpVolumeUSD',
  rollingDailyConvertVolumeUSD = 'rollingDailyConvertVolumeUSD',
  rollingDailySellVolumeUSD = 'rollingDailySellVolumeUSD',
  rollingDailyTradeVolumeUSD = 'rollingDailyTradeVolumeUSD',
  rollingDailyTransferVolumeUSD = 'rollingDailyTransferVolumeUSD',
  rollingWeeklyBuyVolumeUSD = 'rollingWeeklyBuyVolumeUSD',
  rollingWeeklyConvertDownVolumeUSD = 'rollingWeeklyConvertDownVolumeUSD',
  rollingWeeklyConvertNeutralTradeVolumeUSD = 'rollingWeeklyConvertNeutralTradeVolumeUSD',
  rollingWeeklyConvertNeutralTransferVolumeUSD = 'rollingWeeklyConvertNeutralTransferVolumeUSD',
  rollingWeeklyConvertUpVolumeUSD = 'rollingWeeklyConvertUpVolumeUSD',
  rollingWeeklyConvertVolumeUSD = 'rollingWeeklyConvertVolumeUSD',
  rollingWeeklySellVolumeUSD = 'rollingWeeklySellVolumeUSD',
  rollingWeeklyTradeVolumeUSD = 'rollingWeeklyTradeVolumeUSD',
  rollingWeeklyTransferVolumeUSD = 'rollingWeeklyTransferVolumeUSD',
  totalLiquidityUSD = 'totalLiquidityUSD',
  wells = 'wells'
}

export type BlockChangedFilter = {
  number_gte: Scalars['Int']['input'];
};

export type BlockHeight = {
  hash?: InputMaybe<Scalars['Bytes']['input']>;
  number?: InputMaybe<Scalars['Int']['input']>;
  number_gte?: InputMaybe<Scalars['Int']['input']>;
};

export type ConvertCandidate = {
  __typename?: 'ConvertCandidate';
  /** The most recent add liquidity Trade */
  addLiquidityTrade?: Maybe<Trade>;
  /** internal */
  id: Scalars['ID']['output'];
  /** The most recent remove liquidity Trade */
  removeLiquidityTrade?: Maybe<Trade>;
};

export type ConvertCandidateFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  addLiquidityTrade?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_?: InputMaybe<TradeFilter>;
  addLiquidityTrade_contains?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_ends_with?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_gt?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_gte?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_in?: InputMaybe<Array<Scalars['String']['input']>>;
  addLiquidityTrade_lt?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_lte?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not_contains?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  addLiquidityTrade_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_starts_with?: InputMaybe<Scalars['String']['input']>;
  addLiquidityTrade_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  and?: InputMaybe<Array<InputMaybe<ConvertCandidateFilter>>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  or?: InputMaybe<Array<InputMaybe<ConvertCandidateFilter>>>;
  removeLiquidityTrade?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_?: InputMaybe<TradeFilter>;
  removeLiquidityTrade_contains?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_ends_with?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_gt?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_gte?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_in?: InputMaybe<Array<Scalars['String']['input']>>;
  removeLiquidityTrade_lt?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_lte?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not_contains?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  removeLiquidityTrade_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_starts_with?: InputMaybe<Scalars['String']['input']>;
  removeLiquidityTrade_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum ConvertCandidateOrderBy {
  addLiquidityTrade = 'addLiquidityTrade',
  addLiquidityTrade__account = 'addLiquidityTrade__account',
  addLiquidityTrade__blockNumber = 'addLiquidityTrade__blockNumber',
  addLiquidityTrade__hash = 'addLiquidityTrade__hash',
  addLiquidityTrade__id = 'addLiquidityTrade__id',
  addLiquidityTrade__isConvert = 'addLiquidityTrade__isConvert',
  addLiquidityTrade__liqLpTokenAmount = 'addLiquidityTrade__liqLpTokenAmount',
  addLiquidityTrade__logIndex = 'addLiquidityTrade__logIndex',
  addLiquidityTrade__swapAmountIn = 'addLiquidityTrade__swapAmountIn',
  addLiquidityTrade__swapAmountOut = 'addLiquidityTrade__swapAmountOut',
  addLiquidityTrade__timestamp = 'addLiquidityTrade__timestamp',
  addLiquidityTrade__tradeType = 'addLiquidityTrade__tradeType',
  addLiquidityTrade__tradeVolumeUSD = 'addLiquidityTrade__tradeVolumeUSD',
  addLiquidityTrade__transferVolumeUSD = 'addLiquidityTrade__transferVolumeUSD',
  id = 'id',
  removeLiquidityTrade = 'removeLiquidityTrade',
  removeLiquidityTrade__account = 'removeLiquidityTrade__account',
  removeLiquidityTrade__blockNumber = 'removeLiquidityTrade__blockNumber',
  removeLiquidityTrade__hash = 'removeLiquidityTrade__hash',
  removeLiquidityTrade__id = 'removeLiquidityTrade__id',
  removeLiquidityTrade__isConvert = 'removeLiquidityTrade__isConvert',
  removeLiquidityTrade__liqLpTokenAmount = 'removeLiquidityTrade__liqLpTokenAmount',
  removeLiquidityTrade__logIndex = 'removeLiquidityTrade__logIndex',
  removeLiquidityTrade__swapAmountIn = 'removeLiquidityTrade__swapAmountIn',
  removeLiquidityTrade__swapAmountOut = 'removeLiquidityTrade__swapAmountOut',
  removeLiquidityTrade__timestamp = 'removeLiquidityTrade__timestamp',
  removeLiquidityTrade__tradeType = 'removeLiquidityTrade__tradeType',
  removeLiquidityTrade__tradeVolumeUSD = 'removeLiquidityTrade__tradeVolumeUSD',
  removeLiquidityTrade__transferVolumeUSD = 'removeLiquidityTrade__transferVolumeUSD'
}

export type Implementation = {
  __typename?: 'Implementation';
  /** Implementation address */
  id: Scalars['Bytes']['output'];
  /** Wells deployed with this implementation */
  wells: Array<Well>;
};


export type ImplementationWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type ImplementationFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<ImplementationFilter>>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  or?: InputMaybe<Array<InputMaybe<ImplementationFilter>>>;
  wells_?: InputMaybe<WellFilter>;
};

export enum ImplementationOrderBy {
  id = 'id',
  wells = 'wells'
}

/**
 * The severity level of a log entry.
 * Log levels are ordered from most to least severe: CRITICAL > ERROR > WARNING > INFO > DEBUG
 */
export enum LogLevel {
  /** Critical errors that require immediate attention */
  CRITICAL = 'CRITICAL',
  /** Detailed diagnostic information for debugging */
  DEBUG = 'DEBUG',
  /** Error conditions that indicate a failure */
  ERROR = 'ERROR',
  /** Informational messages about normal operations */
  INFO = 'INFO',
  /** Warning conditions that may require attention */
  WARNING = 'WARNING'
}

/** Defines the order direction, either ascending or descending */
export enum OrderDirection {
  asc = 'asc',
  desc = 'desc'
}

export type PintoCanonicalFeeWell = {
  __typename?: 'PintoCanonicalFeeWell';
  boundFeeBps: Scalars['BigInt']['output'];
  boundFeeVersion: Scalars['BigInt']['output'];
  id: Scalars['Bytes']['output'];
  settings: Scalars['Bytes']['output'];
};

export type PintoCanonicalFeeWellFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<PintoCanonicalFeeWellFilter>>>;
  boundFeeBps?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeBps_gt?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeBps_gte?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeBps_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  boundFeeBps_lt?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeBps_lte?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeBps_not?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeBps_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  boundFeeVersion?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeVersion_gt?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeVersion_gte?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeVersion_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  boundFeeVersion_lt?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeVersion_lte?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeVersion_not?: InputMaybe<Scalars['BigInt']['input']>;
  boundFeeVersion_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PintoCanonicalFeeWellFilter>>>;
  settings?: InputMaybe<Scalars['Bytes']['input']>;
  settings_contains?: InputMaybe<Scalars['Bytes']['input']>;
  settings_gt?: InputMaybe<Scalars['Bytes']['input']>;
  settings_gte?: InputMaybe<Scalars['Bytes']['input']>;
  settings_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  settings_lt?: InputMaybe<Scalars['Bytes']['input']>;
  settings_lte?: InputMaybe<Scalars['Bytes']['input']>;
  settings_not?: InputMaybe<Scalars['Bytes']['input']>;
  settings_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  settings_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
};

export enum PintoCanonicalFeeWellOrderBy {
  boundFeeBps = 'boundFeeBps',
  boundFeeVersion = 'boundFeeVersion',
  id = 'id',
  settings = 'settings'
}

export type PintoFeeBurnDailySnapshot = {
  __typename?: 'PintoFeeBurnDailySnapshot';
  burnCount: Scalars['Int']['output'];
  cumulativeBurned: Scalars['BigInt']['output'];
  day: Scalars['Int']['output'];
  deltaBurned: Scalars['BigInt']['output'];
  id: Scalars['ID']['output'];
  timestamp: Scalars['BigInt']['output'];
  well: Well;
};

export type PintoFeeBurnDailySnapshotFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<PintoFeeBurnDailySnapshotFilter>>>;
  burnCount?: InputMaybe<Scalars['Int']['input']>;
  burnCount_gt?: InputMaybe<Scalars['Int']['input']>;
  burnCount_gte?: InputMaybe<Scalars['Int']['input']>;
  burnCount_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  burnCount_lt?: InputMaybe<Scalars['Int']['input']>;
  burnCount_lte?: InputMaybe<Scalars['Int']['input']>;
  burnCount_not?: InputMaybe<Scalars['Int']['input']>;
  burnCount_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  cumulativeBurned?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_gt?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_gte?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBurned_lt?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_lte?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_not?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  day?: InputMaybe<Scalars['Int']['input']>;
  day_gt?: InputMaybe<Scalars['Int']['input']>;
  day_gte?: InputMaybe<Scalars['Int']['input']>;
  day_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  day_lt?: InputMaybe<Scalars['Int']['input']>;
  day_lte?: InputMaybe<Scalars['Int']['input']>;
  day_not?: InputMaybe<Scalars['Int']['input']>;
  day_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  deltaBurned?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_gt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_gte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBurned_lt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_lte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_not?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PintoFeeBurnDailySnapshotFilter>>>;
  timestamp?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum PintoFeeBurnDailySnapshotOrderBy {
  burnCount = 'burnCount',
  cumulativeBurned = 'cumulativeBurned',
  day = 'day',
  deltaBurned = 'deltaBurned',
  id = 'id',
  timestamp = 'timestamp',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type PintoFeeBurnHourlySnapshot = {
  __typename?: 'PintoFeeBurnHourlySnapshot';
  burnCount: Scalars['Int']['output'];
  cumulativeBurned: Scalars['BigInt']['output'];
  deltaBurned: Scalars['BigInt']['output'];
  hour: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  timestamp: Scalars['BigInt']['output'];
  well: Well;
};

export type PintoFeeBurnHourlySnapshotFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<PintoFeeBurnHourlySnapshotFilter>>>;
  burnCount?: InputMaybe<Scalars['Int']['input']>;
  burnCount_gt?: InputMaybe<Scalars['Int']['input']>;
  burnCount_gte?: InputMaybe<Scalars['Int']['input']>;
  burnCount_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  burnCount_lt?: InputMaybe<Scalars['Int']['input']>;
  burnCount_lte?: InputMaybe<Scalars['Int']['input']>;
  burnCount_not?: InputMaybe<Scalars['Int']['input']>;
  burnCount_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  cumulativeBurned?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_gt?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_gte?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBurned_lt?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_lte?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_not?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBurned?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_gt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_gte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBurned_lt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_lte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_not?: InputMaybe<Scalars['BigInt']['input']>;
  deltaBurned_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  hour?: InputMaybe<Scalars['Int']['input']>;
  hour_gt?: InputMaybe<Scalars['Int']['input']>;
  hour_gte?: InputMaybe<Scalars['Int']['input']>;
  hour_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  hour_lt?: InputMaybe<Scalars['Int']['input']>;
  hour_lte?: InputMaybe<Scalars['Int']['input']>;
  hour_not?: InputMaybe<Scalars['Int']['input']>;
  hour_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PintoFeeBurnHourlySnapshotFilter>>>;
  timestamp?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum PintoFeeBurnHourlySnapshotOrderBy {
  burnCount = 'burnCount',
  cumulativeBurned = 'cumulativeBurned',
  deltaBurned = 'deltaBurned',
  hour = 'hour',
  id = 'id',
  timestamp = 'timestamp',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type PintoFeeBurnRecord = {
  __typename?: 'PintoFeeBurnRecord';
  amount: Scalars['BigInt']['output'];
  blockNumber: Scalars['BigInt']['output'];
  id: Scalars['ID']['output'];
  timestamp: Scalars['BigInt']['output'];
  transactionHash: Scalars['Bytes']['output'];
  well: Well;
};

export type PintoFeeBurnRecordFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  amount?: InputMaybe<Scalars['BigInt']['input']>;
  amount_gt?: InputMaybe<Scalars['BigInt']['input']>;
  amount_gte?: InputMaybe<Scalars['BigInt']['input']>;
  amount_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  amount_lt?: InputMaybe<Scalars['BigInt']['input']>;
  amount_lte?: InputMaybe<Scalars['BigInt']['input']>;
  amount_not?: InputMaybe<Scalars['BigInt']['input']>;
  amount_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  and?: InputMaybe<Array<InputMaybe<PintoFeeBurnRecordFilter>>>;
  blockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  blockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PintoFeeBurnRecordFilter>>>;
  timestamp?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  transactionHash?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_contains?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_gt?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_gte?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  transactionHash_lt?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_lte?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_not?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum PintoFeeBurnRecordOrderBy {
  amount = 'amount',
  blockNumber = 'blockNumber',
  id = 'id',
  timestamp = 'timestamp',
  transactionHash = 'transactionHash',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type PintoFeeBurnWellTotal = {
  __typename?: 'PintoFeeBurnWellTotal';
  burnCount: Scalars['Int']['output'];
  cumulativeBurned: Scalars['BigInt']['output'];
  id: Scalars['Bytes']['output'];
  lastUpdatedBlock: Scalars['BigInt']['output'];
  lastUpdatedTimestamp: Scalars['BigInt']['output'];
  well: Well;
};

export type PintoFeeBurnWellTotalFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<PintoFeeBurnWellTotalFilter>>>;
  burnCount?: InputMaybe<Scalars['Int']['input']>;
  burnCount_gt?: InputMaybe<Scalars['Int']['input']>;
  burnCount_gte?: InputMaybe<Scalars['Int']['input']>;
  burnCount_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  burnCount_lt?: InputMaybe<Scalars['Int']['input']>;
  burnCount_lte?: InputMaybe<Scalars['Int']['input']>;
  burnCount_not?: InputMaybe<Scalars['Int']['input']>;
  burnCount_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  cumulativeBurned?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_gt?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_gte?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBurned_lt?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_lte?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_not?: InputMaybe<Scalars['BigInt']['input']>;
  cumulativeBurned_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  lastUpdatedBlock?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedBlock_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedBlock_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedBlock_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdatedBlock_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedBlock_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedBlock_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedBlock_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdatedTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdatedTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdatedTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PintoFeeBurnWellTotalFilter>>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum PintoFeeBurnWellTotalOrderBy {
  burnCount = 'burnCount',
  cumulativeBurned = 'cumulativeBurned',
  id = 'id',
  lastUpdatedBlock = 'lastUpdatedBlock',
  lastUpdatedTimestamp = 'lastUpdatedTimestamp',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type PintoTradingFlowInvalidationRecord = {
  __typename?: 'PintoTradingFlowInvalidationRecord';
  blockNumber: Scalars['BigInt']['output'];
  id: Scalars['ID']['output'];
  invalidity: Scalars['BigInt']['output'];
  logIndex: Scalars['BigInt']['output'];
  reason: Scalars['BigInt']['output'];
  timestamp: Scalars['BigInt']['output'];
  transactionHash: Scalars['Bytes']['output'];
  well: Scalars['Bytes']['output'];
};

export type PintoTradingFlowInvalidationRecordFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<PintoTradingFlowInvalidationRecordFilter>>>;
  blockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  blockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  invalidity?: InputMaybe<Scalars['BigInt']['input']>;
  invalidity_gt?: InputMaybe<Scalars['BigInt']['input']>;
  invalidity_gte?: InputMaybe<Scalars['BigInt']['input']>;
  invalidity_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  invalidity_lt?: InputMaybe<Scalars['BigInt']['input']>;
  invalidity_lte?: InputMaybe<Scalars['BigInt']['input']>;
  invalidity_not?: InputMaybe<Scalars['BigInt']['input']>;
  invalidity_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  logIndex?: InputMaybe<Scalars['BigInt']['input']>;
  logIndex_gt?: InputMaybe<Scalars['BigInt']['input']>;
  logIndex_gte?: InputMaybe<Scalars['BigInt']['input']>;
  logIndex_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  logIndex_lt?: InputMaybe<Scalars['BigInt']['input']>;
  logIndex_lte?: InputMaybe<Scalars['BigInt']['input']>;
  logIndex_not?: InputMaybe<Scalars['BigInt']['input']>;
  logIndex_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PintoTradingFlowInvalidationRecordFilter>>>;
  reason?: InputMaybe<Scalars['BigInt']['input']>;
  reason_gt?: InputMaybe<Scalars['BigInt']['input']>;
  reason_gte?: InputMaybe<Scalars['BigInt']['input']>;
  reason_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  reason_lt?: InputMaybe<Scalars['BigInt']['input']>;
  reason_lte?: InputMaybe<Scalars['BigInt']['input']>;
  reason_not?: InputMaybe<Scalars['BigInt']['input']>;
  reason_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  transactionHash?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_contains?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_gt?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_gte?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  transactionHash_lt?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_lte?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_not?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  transactionHash_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  well?: InputMaybe<Scalars['Bytes']['input']>;
  well_contains?: InputMaybe<Scalars['Bytes']['input']>;
  well_gt?: InputMaybe<Scalars['Bytes']['input']>;
  well_gte?: InputMaybe<Scalars['Bytes']['input']>;
  well_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  well_lt?: InputMaybe<Scalars['Bytes']['input']>;
  well_lte?: InputMaybe<Scalars['Bytes']['input']>;
  well_not?: InputMaybe<Scalars['Bytes']['input']>;
  well_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
};

export enum PintoTradingFlowInvalidationRecordOrderBy {
  blockNumber = 'blockNumber',
  id = 'id',
  invalidity = 'invalidity',
  logIndex = 'logIndex',
  reason = 'reason',
  timestamp = 'timestamp',
  transactionHash = 'transactionHash',
  well = 'well'
}

export type Pump = {
  __typename?: 'Pump';
  /** Pump address */
  id: Scalars['Bytes']['output'];
  /** Wells associated with this pump */
  wells: Array<Well>;
};


export type PumpWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type PumpFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<PumpFilter>>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  or?: InputMaybe<Array<InputMaybe<PumpFilter>>>;
  wells_?: InputMaybe<WellFilter>;
};

export enum PumpOrderBy {
  id = 'id',
  wells = 'wells'
}

export type Query = {
  __typename?: 'Query';
  /** Query execution logs emitted by the subgraph during indexing. Results are sorted by timestamp in descending order (newest first). */
  _logs: Array<Log>;
  /** Access to subgraph metadata */
  _meta?: Maybe<Meta>;
  aquifer?: Maybe<Aquifer>;
  aquifers: Array<Aquifer>;
  beanstalk?: Maybe<Beanstalk>;
  beanstalkDailySnapshot?: Maybe<BeanstalkDailySnapshot>;
  beanstalkDailySnapshots: Array<BeanstalkDailySnapshot>;
  beanstalkHourlySnapshot?: Maybe<BeanstalkHourlySnapshot>;
  beanstalkHourlySnapshots: Array<BeanstalkHourlySnapshot>;
  beanstalks: Array<Beanstalk>;
  convertCandidate?: Maybe<ConvertCandidate>;
  convertCandidates: Array<ConvertCandidate>;
  implementation?: Maybe<Implementation>;
  implementations: Array<Implementation>;
  pintoCanonicalFeeWell?: Maybe<PintoCanonicalFeeWell>;
  pintoCanonicalFeeWells: Array<PintoCanonicalFeeWell>;
  pintoFeeBurnDailySnapshot?: Maybe<PintoFeeBurnDailySnapshot>;
  pintoFeeBurnDailySnapshots: Array<PintoFeeBurnDailySnapshot>;
  pintoFeeBurnHourlySnapshot?: Maybe<PintoFeeBurnHourlySnapshot>;
  pintoFeeBurnHourlySnapshots: Array<PintoFeeBurnHourlySnapshot>;
  pintoFeeBurnRecord?: Maybe<PintoFeeBurnRecord>;
  pintoFeeBurnRecords: Array<PintoFeeBurnRecord>;
  pintoFeeBurnWellTotal?: Maybe<PintoFeeBurnWellTotal>;
  pintoFeeBurnWellTotals: Array<PintoFeeBurnWellTotal>;
  pintoTradingFlowInvalidationRecord?: Maybe<PintoTradingFlowInvalidationRecord>;
  pintoTradingFlowInvalidationRecords: Array<PintoTradingFlowInvalidationRecord>;
  pump?: Maybe<Pump>;
  pumps: Array<Pump>;
  season?: Maybe<Season>;
  seasons: Array<Season>;
  token?: Maybe<Token>;
  tokens: Array<Token>;
  trade?: Maybe<Trade>;
  trades: Array<Trade>;
  version?: Maybe<Version>;
  versions: Array<Version>;
  well?: Maybe<Well>;
  wellDailySnapshot?: Maybe<WellDailySnapshot>;
  wellDailySnapshots: Array<WellDailySnapshot>;
  wellFunction?: Maybe<WellFunction>;
  wellFunctions: Array<WellFunction>;
  wellHourlySnapshot?: Maybe<WellHourlySnapshot>;
  wellHourlySnapshots: Array<WellHourlySnapshot>;
  wellUpgradeHistories: Array<WellUpgradeHistory>;
  wellUpgradeHistory?: Maybe<WellUpgradeHistory>;
  wells: Array<Well>;
};


export type QueryLogsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  from?: InputMaybe<Scalars['String']['input']>;
  level?: InputMaybe<LogLevel>;
  orderDirection?: InputMaybe<OrderDirection>;
  search?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryMetaArgs = {
  block?: InputMaybe<BlockHeight>;
};


export type QueryAquiferArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryAquifersArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<AquiferOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<AquiferFilter>;
};


export type QueryBeanstalkArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryBeanstalkDailySnapshotArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryBeanstalkDailySnapshotsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<BeanstalkDailySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<BeanstalkDailySnapshotFilter>;
};


export type QueryBeanstalkHourlySnapshotArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryBeanstalkHourlySnapshotsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<BeanstalkHourlySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<BeanstalkHourlySnapshotFilter>;
};


export type QueryBeanstalksArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<BeanstalkOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<BeanstalkFilter>;
};


export type QueryConvertCandidateArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryConvertCandidatesArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<ConvertCandidateOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<ConvertCandidateFilter>;
};


export type QueryImplementationArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryImplementationsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<ImplementationOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<ImplementationFilter>;
};


export type QueryPintoCanonicalFeeWellArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPintoCanonicalFeeWellsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PintoCanonicalFeeWellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PintoCanonicalFeeWellFilter>;
};


export type QueryPintoFeeBurnDailySnapshotArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPintoFeeBurnDailySnapshotsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PintoFeeBurnDailySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PintoFeeBurnDailySnapshotFilter>;
};


export type QueryPintoFeeBurnHourlySnapshotArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPintoFeeBurnHourlySnapshotsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PintoFeeBurnHourlySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PintoFeeBurnHourlySnapshotFilter>;
};


export type QueryPintoFeeBurnRecordArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPintoFeeBurnRecordsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PintoFeeBurnRecordOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PintoFeeBurnRecordFilter>;
};


export type QueryPintoFeeBurnWellTotalArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPintoFeeBurnWellTotalsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PintoFeeBurnWellTotalOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PintoFeeBurnWellTotalFilter>;
};


export type QueryPintoTradingFlowInvalidationRecordArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPintoTradingFlowInvalidationRecordsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PintoTradingFlowInvalidationRecordOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PintoTradingFlowInvalidationRecordFilter>;
};


export type QueryPumpArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryPumpsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PumpOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<PumpFilter>;
};


export type QuerySeasonArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QuerySeasonsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<SeasonOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<SeasonFilter>;
};


export type QueryTokenArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryTokensArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<TokenOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<TokenFilter>;
};


export type QueryTradeArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryTradesArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<TradeOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<TradeFilter>;
};


export type QueryVersionArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryVersionsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VersionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<VersionFilter>;
};


export type QueryWellArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryWellDailySnapshotArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryWellDailySnapshotsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellDailySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<WellDailySnapshotFilter>;
};


export type QueryWellFunctionArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryWellFunctionsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellFunctionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<WellFunctionFilter>;
};


export type QueryWellHourlySnapshotArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryWellHourlySnapshotsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellHourlySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<WellHourlySnapshotFilter>;
};


export type QueryWellUpgradeHistoriesArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellUpgradeHistoryOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<WellUpgradeHistoryFilter>;
};


export type QueryWellUpgradeHistoryArgs = {
  block?: InputMaybe<BlockHeight>;
  id: Scalars['ID']['input'];
  subgraphError?: SubgraphErrorPolicy;
};


export type QueryWellsArgs = {
  block?: InputMaybe<BlockHeight>;
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  subgraphError?: SubgraphErrorPolicy;
  where?: InputMaybe<WellFilter>;
};

export type Season = {
  __typename?: 'Season';
  beanstalkDailySnapshots: Array<BeanstalkDailySnapshot>;
  beanstalkHourlySnapshots: Array<BeanstalkHourlySnapshot>;
  /** Season number (string) */
  id: Scalars['ID']['output'];
  /** Season number (int)  */
  season: Scalars['Int']['output'];
  /** Timestamp of the start of this season */
  timestamp: Scalars['BigInt']['output'];
  wellDailySnapshots: Array<WellDailySnapshot>;
  wellHourlySnapshots: Array<WellHourlySnapshot>;
};


export type SeasonBeanstalkDailySnapshotsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<BeanstalkDailySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<BeanstalkDailySnapshotFilter>;
};


export type SeasonBeanstalkHourlySnapshotsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<BeanstalkHourlySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<BeanstalkHourlySnapshotFilter>;
};


export type SeasonWellDailySnapshotsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellDailySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellDailySnapshotFilter>;
};


export type SeasonWellHourlySnapshotsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellHourlySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellHourlySnapshotFilter>;
};

export type SeasonFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<SeasonFilter>>>;
  beanstalkDailySnapshots_?: InputMaybe<BeanstalkDailySnapshotFilter>;
  beanstalkHourlySnapshots_?: InputMaybe<BeanstalkHourlySnapshotFilter>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  or?: InputMaybe<Array<InputMaybe<SeasonFilter>>>;
  season?: InputMaybe<Scalars['Int']['input']>;
  season_gt?: InputMaybe<Scalars['Int']['input']>;
  season_gte?: InputMaybe<Scalars['Int']['input']>;
  season_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  season_lt?: InputMaybe<Scalars['Int']['input']>;
  season_lte?: InputMaybe<Scalars['Int']['input']>;
  season_not?: InputMaybe<Scalars['Int']['input']>;
  season_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  timestamp?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  wellDailySnapshots_?: InputMaybe<WellDailySnapshotFilter>;
  wellHourlySnapshots_?: InputMaybe<WellHourlySnapshotFilter>;
};

export enum SeasonOrderBy {
  beanstalkDailySnapshots = 'beanstalkDailySnapshots',
  beanstalkHourlySnapshots = 'beanstalkHourlySnapshots',
  id = 'id',
  season = 'season',
  timestamp = 'timestamp',
  wellDailySnapshots = 'wellDailySnapshots',
  wellHourlySnapshots = 'wellHourlySnapshots'
}

export type Token = {
  __typename?: 'Token';
  /** The number of decimal places this token uses, default to 18 */
  decimals: Scalars['Int']['output'];
  /** Smart contract address of the token */
  id: Scalars['Bytes']['output'];
  /** Optional field to track the block number of the last token price */
  lastPriceBlockNumber: Scalars['BigInt']['output'];
  /** Optional field to track the price of a token, mostly for caching purposes */
  lastPriceUSD: Scalars['BigDecimal']['output'];
  /** Name of the token, mirrored from the smart contract */
  name: Scalars['String']['output'];
  /** Symbol of the token, mirrored from the smart contract */
  symbol: Scalars['String']['output'];
};

export type TokenFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<TokenFilter>>>;
  decimals?: InputMaybe<Scalars['Int']['input']>;
  decimals_gt?: InputMaybe<Scalars['Int']['input']>;
  decimals_gte?: InputMaybe<Scalars['Int']['input']>;
  decimals_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  decimals_lt?: InputMaybe<Scalars['Int']['input']>;
  decimals_lte?: InputMaybe<Scalars['Int']['input']>;
  decimals_not?: InputMaybe<Scalars['Int']['input']>;
  decimals_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  lastPriceBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastPriceBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastPriceBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastPriceBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastPriceBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastPriceBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastPriceBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastPriceBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastPriceUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  lastPriceUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  lastPriceUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  lastPriceUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  lastPriceUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  lastPriceUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  lastPriceUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  lastPriceUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  name?: InputMaybe<Scalars['String']['input']>;
  name_contains?: InputMaybe<Scalars['String']['input']>;
  name_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  name_ends_with?: InputMaybe<Scalars['String']['input']>;
  name_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  name_gt?: InputMaybe<Scalars['String']['input']>;
  name_gte?: InputMaybe<Scalars['String']['input']>;
  name_in?: InputMaybe<Array<Scalars['String']['input']>>;
  name_lt?: InputMaybe<Scalars['String']['input']>;
  name_lte?: InputMaybe<Scalars['String']['input']>;
  name_not?: InputMaybe<Scalars['String']['input']>;
  name_not_contains?: InputMaybe<Scalars['String']['input']>;
  name_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  name_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  name_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  name_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  name_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  name_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  name_starts_with?: InputMaybe<Scalars['String']['input']>;
  name_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  or?: InputMaybe<Array<InputMaybe<TokenFilter>>>;
  symbol?: InputMaybe<Scalars['String']['input']>;
  symbol_contains?: InputMaybe<Scalars['String']['input']>;
  symbol_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_ends_with?: InputMaybe<Scalars['String']['input']>;
  symbol_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_gt?: InputMaybe<Scalars['String']['input']>;
  symbol_gte?: InputMaybe<Scalars['String']['input']>;
  symbol_in?: InputMaybe<Array<Scalars['String']['input']>>;
  symbol_lt?: InputMaybe<Scalars['String']['input']>;
  symbol_lte?: InputMaybe<Scalars['String']['input']>;
  symbol_not?: InputMaybe<Scalars['String']['input']>;
  symbol_not_contains?: InputMaybe<Scalars['String']['input']>;
  symbol_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  symbol_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  symbol_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  symbol_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_starts_with?: InputMaybe<Scalars['String']['input']>;
  symbol_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum TokenOrderBy {
  decimals = 'decimals',
  id = 'id',
  lastPriceBlockNumber = 'lastPriceBlockNumber',
  lastPriceUSD = 'lastPriceUSD',
  name = 'name',
  symbol = 'symbol'
}

export type Trade = {
  __typename?: 'Trade';
  /** Account that sent this transaction */
  account: Scalars['Bytes']['output'];
  /** Well.reserves after this event */
  afterReserves: Array<Scalars['BigInt']['output']>;
  /** Well.tokenRates before this event */
  afterTokenRates: Array<Scalars['BigDecimal']['output']>;
  /** Well.reserves before this event */
  beforeReserves: Array<Scalars['BigInt']['output']>;
  /** Well.tokenRates before this event */
  beforeTokenRates: Array<Scalars['BigDecimal']['output']>;
  /** Same as tradeVolumeReserves, but further includes absolute tokens on both sides of the effective trade. */
  biTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Block number of this event */
  blockNumber: Scalars['BigInt']['output'];
  /** Transaction hash of the transaction that emitted this event */
  hash: Scalars['Bytes']['output'];
  /** {TradeType}-{Transaction hash}-{Well}-{LP token amount}(-{log index})? | The ID is constructed in this fashion to allow any subsequent event in the same transaction to identify this entity. (Adds log index if necessary to prevent collision) */
  id: Scalars['ID']['output'];
  /** [Add/Remove Liquidity] Boolean indicating whether this liquidity addition is a Beanstalk convert */
  isConvert: Scalars['Boolean']['output'];
  /** [Add/Remove Liquidity] Amount of liquidity tokens minted/burned */
  liqLpTokenAmount?: Maybe<Scalars['BigInt']['output']>;
  /** [Add/Remove Liquidity] Amount of input/output tokens */
  liqReservesAmount?: Maybe<Array<Scalars['BigInt']['output']>>;
  /** Event log index. */
  logIndex: Scalars['Int']['output'];
  /** [Swap] Amount of token sold into the well */
  swapAmountIn?: Maybe<Scalars['BigInt']['output']>;
  /** [Swap] Amount of the token bought from the well */
  swapAmountOut?: Maybe<Scalars['BigInt']['output']>;
  /** [Swap] Token sold into the well */
  swapFromToken?: Maybe<Token>;
  /** [Swap] Token bought from the well */
  swapToToken?: Maybe<Token>;
  /** Timestamp of this event */
  timestamp: Scalars['BigInt']['output'];
  /** Trade type discriminator */
  tradeType: TradeType;
  /** Trade volume for each token, in native amount, as a result of this event. The ordering should be the same as the well's `tokens` field. */
  tradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Trade volume for each token, in USD, as a result of this event. The ordering should be the same as the well's `tokens` field. */
  tradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Trade volume in USD as a result of this event. */
  tradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Transfer volume for each token, in native amount. The ordering should be the same as the well's `tokens` field. */
  transferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Transfer volume for each token, in USD. The ordering should be the same as the well's `tokens` field. */
  transferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Transfer volume in USD as a result of this event. */
  transferVolumeUSD: Scalars['BigDecimal']['output'];
  /** The well this trade occurred in */
  well: Well;
};

export enum TradeType {
  ADD_LIQUIDITY = 'ADD_LIQUIDITY',
  REMOVE_LIQUIDITY = 'REMOVE_LIQUIDITY',
  SWAP = 'SWAP'
}

export type TradeFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  account?: InputMaybe<Scalars['Bytes']['input']>;
  account_contains?: InputMaybe<Scalars['Bytes']['input']>;
  account_gt?: InputMaybe<Scalars['Bytes']['input']>;
  account_gte?: InputMaybe<Scalars['Bytes']['input']>;
  account_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  account_lt?: InputMaybe<Scalars['Bytes']['input']>;
  account_lte?: InputMaybe<Scalars['Bytes']['input']>;
  account_not?: InputMaybe<Scalars['Bytes']['input']>;
  account_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  account_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  afterReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  afterReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  afterReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  afterReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  afterTokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  afterTokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  afterTokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  afterTokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  and?: InputMaybe<Array<InputMaybe<TradeFilter>>>;
  beforeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  beforeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  beforeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  beforeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  beforeTokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  beforeTokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  beforeTokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  beforeTokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  biTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  biTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  biTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  biTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  blockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  blockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  blockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  hash?: InputMaybe<Scalars['Bytes']['input']>;
  hash_contains?: InputMaybe<Scalars['Bytes']['input']>;
  hash_gt?: InputMaybe<Scalars['Bytes']['input']>;
  hash_gte?: InputMaybe<Scalars['Bytes']['input']>;
  hash_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  hash_lt?: InputMaybe<Scalars['Bytes']['input']>;
  hash_lte?: InputMaybe<Scalars['Bytes']['input']>;
  hash_not?: InputMaybe<Scalars['Bytes']['input']>;
  hash_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  hash_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  isConvert?: InputMaybe<Scalars['Boolean']['input']>;
  isConvert_in?: InputMaybe<Array<Scalars['Boolean']['input']>>;
  isConvert_not?: InputMaybe<Scalars['Boolean']['input']>;
  isConvert_not_in?: InputMaybe<Array<Scalars['Boolean']['input']>>;
  liqLpTokenAmount?: InputMaybe<Scalars['BigInt']['input']>;
  liqLpTokenAmount_gt?: InputMaybe<Scalars['BigInt']['input']>;
  liqLpTokenAmount_gte?: InputMaybe<Scalars['BigInt']['input']>;
  liqLpTokenAmount_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  liqLpTokenAmount_lt?: InputMaybe<Scalars['BigInt']['input']>;
  liqLpTokenAmount_lte?: InputMaybe<Scalars['BigInt']['input']>;
  liqLpTokenAmount_not?: InputMaybe<Scalars['BigInt']['input']>;
  liqLpTokenAmount_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  liqReservesAmount?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  liqReservesAmount_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  liqReservesAmount_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  liqReservesAmount_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  logIndex?: InputMaybe<Scalars['Int']['input']>;
  logIndex_gt?: InputMaybe<Scalars['Int']['input']>;
  logIndex_gte?: InputMaybe<Scalars['Int']['input']>;
  logIndex_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  logIndex_lt?: InputMaybe<Scalars['Int']['input']>;
  logIndex_lte?: InputMaybe<Scalars['Int']['input']>;
  logIndex_not?: InputMaybe<Scalars['Int']['input']>;
  logIndex_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  or?: InputMaybe<Array<InputMaybe<TradeFilter>>>;
  swapAmountIn?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountIn_gt?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountIn_gte?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountIn_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  swapAmountIn_lt?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountIn_lte?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountIn_not?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountIn_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  swapAmountOut?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountOut_gt?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountOut_gte?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountOut_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  swapAmountOut_lt?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountOut_lte?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountOut_not?: InputMaybe<Scalars['BigInt']['input']>;
  swapAmountOut_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  swapFromToken?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_?: InputMaybe<TokenFilter>;
  swapFromToken_contains?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_ends_with?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_gt?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_gte?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_in?: InputMaybe<Array<Scalars['String']['input']>>;
  swapFromToken_lt?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_lte?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not_contains?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  swapFromToken_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_starts_with?: InputMaybe<Scalars['String']['input']>;
  swapFromToken_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapToToken?: InputMaybe<Scalars['String']['input']>;
  swapToToken_?: InputMaybe<TokenFilter>;
  swapToToken_contains?: InputMaybe<Scalars['String']['input']>;
  swapToToken_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  swapToToken_ends_with?: InputMaybe<Scalars['String']['input']>;
  swapToToken_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapToToken_gt?: InputMaybe<Scalars['String']['input']>;
  swapToToken_gte?: InputMaybe<Scalars['String']['input']>;
  swapToToken_in?: InputMaybe<Array<Scalars['String']['input']>>;
  swapToToken_lt?: InputMaybe<Scalars['String']['input']>;
  swapToToken_lte?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not_contains?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  swapToToken_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  swapToToken_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  swapToToken_starts_with?: InputMaybe<Scalars['String']['input']>;
  swapToToken_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  timestamp?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  timestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  timestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  tradeType?: InputMaybe<TradeType>;
  tradeType_in?: InputMaybe<Array<TradeType>>;
  tradeType_not?: InputMaybe<TradeType>;
  tradeType_not_in?: InputMaybe<Array<TradeType>>;
  tradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  tradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  tradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  tradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  tradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  tradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  tradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  tradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  tradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  tradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  tradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  transferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  transferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  transferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  transferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  transferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  transferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  transferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  transferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  transferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  transferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  transferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  transferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  transferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  transferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  transferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  transferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum TradeOrderBy {
  account = 'account',
  afterReserves = 'afterReserves',
  afterTokenRates = 'afterTokenRates',
  beforeReserves = 'beforeReserves',
  beforeTokenRates = 'beforeTokenRates',
  biTradeVolumeReserves = 'biTradeVolumeReserves',
  blockNumber = 'blockNumber',
  hash = 'hash',
  id = 'id',
  isConvert = 'isConvert',
  liqLpTokenAmount = 'liqLpTokenAmount',
  liqReservesAmount = 'liqReservesAmount',
  logIndex = 'logIndex',
  swapAmountIn = 'swapAmountIn',
  swapAmountOut = 'swapAmountOut',
  swapFromToken = 'swapFromToken',
  swapFromToken__decimals = 'swapFromToken__decimals',
  swapFromToken__id = 'swapFromToken__id',
  swapFromToken__lastPriceBlockNumber = 'swapFromToken__lastPriceBlockNumber',
  swapFromToken__lastPriceUSD = 'swapFromToken__lastPriceUSD',
  swapFromToken__name = 'swapFromToken__name',
  swapFromToken__symbol = 'swapFromToken__symbol',
  swapToToken = 'swapToToken',
  swapToToken__decimals = 'swapToToken__decimals',
  swapToToken__id = 'swapToToken__id',
  swapToToken__lastPriceBlockNumber = 'swapToToken__lastPriceBlockNumber',
  swapToToken__lastPriceUSD = 'swapToToken__lastPriceUSD',
  swapToToken__name = 'swapToToken__name',
  swapToToken__symbol = 'swapToToken__symbol',
  timestamp = 'timestamp',
  tradeType = 'tradeType',
  tradeVolumeReserves = 'tradeVolumeReserves',
  tradeVolumeReservesUSD = 'tradeVolumeReservesUSD',
  tradeVolumeUSD = 'tradeVolumeUSD',
  transferVolumeReserves = 'transferVolumeReserves',
  transferVolumeReservesUSD = 'transferVolumeReservesUSD',
  transferVolumeUSD = 'transferVolumeUSD',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type Version = {
  __typename?: 'Version';
  /** Which blockchain is being indexed, i.e. 'ethereum', 'arbitrum', etc. */
  chain: Scalars['String']['output'];
  /** = 'subgraph' */
  id: Scalars['ID']['output'];
  /** Address of Beanstalk protocol */
  protocolAddress: Scalars['Bytes']['output'];
  /** = 'beanstalk' */
  subgraphName: Scalars['String']['output'];
  /** Verison number of the subgraph */
  versionNumber: Scalars['String']['output'];
};

export type VersionFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<VersionFilter>>>;
  chain?: InputMaybe<Scalars['String']['input']>;
  chain_contains?: InputMaybe<Scalars['String']['input']>;
  chain_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  chain_ends_with?: InputMaybe<Scalars['String']['input']>;
  chain_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  chain_gt?: InputMaybe<Scalars['String']['input']>;
  chain_gte?: InputMaybe<Scalars['String']['input']>;
  chain_in?: InputMaybe<Array<Scalars['String']['input']>>;
  chain_lt?: InputMaybe<Scalars['String']['input']>;
  chain_lte?: InputMaybe<Scalars['String']['input']>;
  chain_not?: InputMaybe<Scalars['String']['input']>;
  chain_not_contains?: InputMaybe<Scalars['String']['input']>;
  chain_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  chain_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  chain_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  chain_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  chain_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  chain_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  chain_starts_with?: InputMaybe<Scalars['String']['input']>;
  chain_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  or?: InputMaybe<Array<InputMaybe<VersionFilter>>>;
  protocolAddress?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_contains?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_gt?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_gte?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  protocolAddress_lt?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_lte?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_not?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  protocolAddress_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  subgraphName?: InputMaybe<Scalars['String']['input']>;
  subgraphName_contains?: InputMaybe<Scalars['String']['input']>;
  subgraphName_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  subgraphName_ends_with?: InputMaybe<Scalars['String']['input']>;
  subgraphName_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  subgraphName_gt?: InputMaybe<Scalars['String']['input']>;
  subgraphName_gte?: InputMaybe<Scalars['String']['input']>;
  subgraphName_in?: InputMaybe<Array<Scalars['String']['input']>>;
  subgraphName_lt?: InputMaybe<Scalars['String']['input']>;
  subgraphName_lte?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not_contains?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  subgraphName_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  subgraphName_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  subgraphName_starts_with?: InputMaybe<Scalars['String']['input']>;
  subgraphName_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  versionNumber?: InputMaybe<Scalars['String']['input']>;
  versionNumber_contains?: InputMaybe<Scalars['String']['input']>;
  versionNumber_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  versionNumber_ends_with?: InputMaybe<Scalars['String']['input']>;
  versionNumber_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  versionNumber_gt?: InputMaybe<Scalars['String']['input']>;
  versionNumber_gte?: InputMaybe<Scalars['String']['input']>;
  versionNumber_in?: InputMaybe<Array<Scalars['String']['input']>>;
  versionNumber_lt?: InputMaybe<Scalars['String']['input']>;
  versionNumber_lte?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not_contains?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  versionNumber_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  versionNumber_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  versionNumber_starts_with?: InputMaybe<Scalars['String']['input']>;
  versionNumber_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum VersionOrderBy {
  chain = 'chain',
  id = 'id',
  protocolAddress = 'protocolAddress',
  subgraphName = 'subgraphName',
  versionNumber = 'versionNumber'
}

export type Well = {
  __typename?: 'Well';
  /** The aquifer used to bore this well */
  aquifer: Aquifer;
  /** The bored well address. Differs from `id` in the case of an Upgradeable well. */
  boredWell: Scalars['Bytes']['output'];
  /** All Beanstalk convert trading volume occurring in this Well, by each token, in native amount. A subset of cumulativeTradeVolumeReserves */
  convertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All Beanstalk convert trading volume occurring in this Well, by each token, in USD.  A subset of cumulativeTradeVolumeReservesUSD */
  convertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All Beanstalk convert trading volume occurring in this Well. A subset of cumulativeTradeVolumeUSD */
  convertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Timestamp of entity creation */
  createdTimestamp: Scalars['BigInt']['output'];
  /** All trade volume occurred for a specific token, in native amount. This includes absolute tokens on both sides of the trade unlike cumulativeTradeVolumeReserves. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All trade volume occurred for a specific token, in native amount. Volume for an individual token is defined as a purchase of that token. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All trade volume occurred for a specific token, in USD. Volume for an individual token is defined as a purchase of that token. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All trade volume occurred in this well, in USD. This includes any net trading activity as a result of add/remove liquidity. Should be equal to the sum of all entries in cumulativeTradeVolumeReservesUSD */
  cumulativeTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All transfer volume occurred for a specific token, in native amount. This includes the full amount of tokens transferred in add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All transfer volume occurred for a specific token, in USD. This includes the full value of tokens transferred in add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All transfer volume occurred in this well, in USD. This includes the full value of tokens transferred in add/remove liquidity. Should be equal to the sum of all entries in cumulativeTransferVolumeReservesUSD */
  cumulativeTransferVolumeUSD: Scalars['BigDecimal']['output'];
  dailySnapshots: Array<WellDailySnapshot>;
  hourlySnapshots: Array<WellHourlySnapshot>;
  /** Well address. For upgradeable wells, this is the proxy address. */
  id: Scalars['Bytes']['output'];
  /** The well implementation used to deploy this well */
  implementation: Implementation;
  /** True if this is a Beanstalk well */
  isBeanstalk: Scalars['Boolean']['output'];
  /** Day of when the previous daily snapshot was taken/updated */
  lastDailySnapshotDay?: Maybe<Scalars['Int']['output']>;
  /** Hour when the previous hourly snapshot was taken/updated */
  lastHourlySnapshotHour?: Maybe<Scalars['Int']['output']>;
  /** Block number of the last time this entity was updated */
  lastUpdateBlockNumber: Scalars['BigInt']['output'];
  /** Timestamp of the last time this entity was updated */
  lastUpdateTimestamp: Scalars['BigInt']['output'];
  /** Total liquidity token supply for the well. */
  lpTokenSupply: Scalars['BigInt']['output'];
  /** Name of liquidity well (e.g. Curve.fi DAI/USDC/USDT)  */
  name?: Maybe<Scalars['String']['output']>;
  /** Data to be passed to each pump */
  pumpData: Array<Scalars['Bytes']['output']>;
  /** Pumps associated with this well */
  pumps: Array<Pump>;
  /** Amount of each token in the well. The ordering should be the same as the well's `tokens` field. */
  reserves: Array<Scalars['BigInt']['output']>;
  /** USD value of each token in the well. The ordering should be the same as the well's `tokens` field. */
  reservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 24h of cumulativeBiTradeVolumeReserves */
  rollingDailyBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 24h of convertVolumeReserves */
  rollingDailyConvertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 24h of convertVolumeReservesUSD */
  rollingDailyConvertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 24h of convertVolumeUSD */
  rollingDailyConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeTradeVolumeReserves */
  rollingDailyTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 24h of cumulativeTradeVolumeReservesUSD */
  rollingDailyTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 24h of cumulativeTradeVolumeUSD */
  rollingDailyTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 24h of cumulativeTransferVolumeReserves */
  rollingDailyTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 24h of cumulativeTransferVolumeReservesUSD */
  rollingDailyTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 24h of cumulativeTransferVolumeUSD */
  rollingDailyTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeBiTradeVolumeReserves */
  rollingWeeklyBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 7d of convertVolumeReserves */
  rollingWeeklyConvertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 7d of convertVolumeReservesUSD */
  rollingWeeklyConvertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 7d of convertVolumeUSD */
  rollingWeeklyConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeTradeVolumeReserves */
  rollingWeeklyTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 7d of cumulativeTradeVolumeReservesUSD */
  rollingWeeklyTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 7d of cumulativeTradeVolumeUSD */
  rollingWeeklyTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Rolling 7d of cumulativeTransferVolumeReserves */
  rollingWeeklyTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Rolling 7d of cumulativeTransferVolumeReservesUSD */
  rollingWeeklyTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Rolling 7d of cumulativeTransferVolumeUSD */
  rollingWeeklyTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Symbol of liquidity well (e.g. 3CRV)  */
  symbol?: Maybe<Scalars['String']['output']>;
  /** The order of the tokens in the Well. The above `tokens` association will be sorted by id on any retrieval. */
  tokenOrder: Array<Scalars['Bytes']['output']>;
  /** The current amount of each token needed to exchange for one of the other token, with token decimal precision applied. Resulting decimal value may have more digits than is possible to represent tokens on chain. This is necessary to calculate proper prices for highly expensive tokens like btc. */
  tokenRates: Array<Scalars['BigDecimal']['output']>;
  /** Tokens that need to be deposited to take a position in protocol. e.g. WETH and USDC to deposit into the WETH-USDC well. Array to account for multi-asset wells like Curve and Balancer */
  tokens: Array<Token>;
  /** The sum of all active and non-active liquidity in USD for this well. */
  totalLiquidityUSD: Scalars['BigDecimal']['output'];
  /** All trade (add/remove liquidity, swaps) events occurred in this well */
  trades: Array<Trade>;
  /** History of upgrades (for upgradeable wells). All wells will have at least one entry here. */
  upgradeHistory: Array<WellUpgradeHistory>;
  /** Pricing function contract used with this well */
  wellFunction: WellFunction;
  /** Data to be passed to the well function */
  wellFunctionData: Scalars['Bytes']['output'];
};


export type WellDailySnapshotsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellDailySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellDailySnapshotFilter>;
};


export type WellHourlySnapshotsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellHourlySnapshotOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellHourlySnapshotFilter>;
};


export type WellPumpsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PumpOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<PumpFilter>;
};


export type WellTokensArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<TokenOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<TokenFilter>;
};


export type WellTradesArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<TradeOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<TradeFilter>;
};


export type WellUpgradeHistoryArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellUpgradeHistoryOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellUpgradeHistoryFilter>;
};

export type WellDailySnapshot = {
  __typename?: 'WellDailySnapshot';
  /** All Beanstalk convert trading volume occurring in this Well, by each token, in native amount. A subset of cumulativeTradeVolumeReserves */
  convertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All Beanstalk convert trading volume occurring in this Well, by each token, in USD.  A subset of cumulativeTradeVolumeReservesUSD */
  convertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All Beanstalk convert trading volume occurring in this Well. A subset of cumulativeTradeVolumeUSD */
  convertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Timestamp of entity creation */
  createdTimestamp: Scalars['BigInt']['output'];
  /** All trade volume occurred for a specific token, in native amount. This includes absolute tokens on both sides of the trade unlike cumulativeTradeVolumeReserves. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All trade volume occurred for a specific token, in native amount. Volume for an individual token is defined as a purchase of that token. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All trade volume occurred for a specific token, in USD. Volume for an individual token is defined as a purchase of that token. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All trade volume occurred in this well, in USD. This includes any net trading activity as a result of add/remove liquidity. Should be equal to the sum of all entries in cumulativeTradeVolumeReservesUSD */
  cumulativeTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All transfer volume occurred for a specific token, in native amount. This includes the full amount of tokens transferred in add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All transfer volume occurred for a specific token, in USD. This includes the full value of tokens transferred in add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All transfer volume occurred in this well, in USD. This includes the full value of tokens transferred in add/remove liquidity. Should be equal to the sum of all entries in cumulativeTransferVolumeReservesUSD */
  cumulativeTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Unix day */
  day: Scalars['Int']['output'];
  /** Delta of cumulativeBiTradeVolumeReserves */
  deltaBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of convertVolumeReserves */
  deltaConvertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of convertVolumeReservesUSD */
  deltaConvertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Delta of convertVolumeUSD */
  deltaConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of totalLiquidityUSD */
  deltaLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Delta of lpTokenSupply */
  deltaLpTokenSupply: Scalars['BigInt']['output'];
  /** Delta of tokenRates */
  deltaTokenRates: Array<Scalars['BigDecimal']['output']>;
  /** Delta of cumulativeTradeVolumeReserves */
  deltaTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of cumulativeTradeVolumeReservesUSD */
  deltaTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Delta of cumulativeTradeVolumeUSD */
  deltaTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeTransferVolumeReserves */
  deltaTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of cumulativeTransferVolumeReservesUSD */
  deltaTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Delta of cumulativeTransferVolumeUSD */
  deltaTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** {Smart contract address of the well}-{Unix day} */
  id: Scalars['ID']['output'];
  /** Block number of the last time this entity was updated */
  lastUpdateBlockNumber: Scalars['BigInt']['output'];
  /** Timestamp of the last time this entity was updated */
  lastUpdateTimestamp: Scalars['BigInt']['output'];
  /** Total liquidity token supply for the well. */
  lpTokenSupply: Scalars['BigInt']['output'];
  /** Beanstalk season (if this is a Beanstalk Well) */
  season?: Maybe<Season>;
  /** The current amount of each token needed to exchange for one of the other token, with token decimal precision applied. Resulting decimal value may have more digits than is possible to represent tokens on chain. This is necessary to calculate proper prices for highly expensive tokens like btc. */
  tokenRates: Array<Scalars['BigDecimal']['output']>;
  /** The sum of all active and non-active liquidity in USD for this well. */
  totalLiquidityUSD: Scalars['BigDecimal']['output'];
  /** The well this snapshot belongs to */
  well: Well;
};

export type WellDailySnapshotFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<WellDailySnapshotFilter>>>;
  convertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  createdTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  createdTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  day?: InputMaybe<Scalars['Int']['input']>;
  day_gt?: InputMaybe<Scalars['Int']['input']>;
  day_gte?: InputMaybe<Scalars['Int']['input']>;
  day_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  day_lt?: InputMaybe<Scalars['Int']['input']>;
  day_lte?: InputMaybe<Scalars['Int']['input']>;
  day_not?: InputMaybe<Scalars['Int']['input']>;
  day_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  deltaBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLpTokenSupply?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_gt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaLpTokenSupply_lt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_not?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  lastUpdateBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lpTokenSupply?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lpTokenSupply_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_not?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<WellDailySnapshotFilter>>>;
  season?: InputMaybe<Scalars['String']['input']>;
  season_?: InputMaybe<SeasonFilter>;
  season_contains?: InputMaybe<Scalars['String']['input']>;
  season_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_gt?: InputMaybe<Scalars['String']['input']>;
  season_gte?: InputMaybe<Scalars['String']['input']>;
  season_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_lt?: InputMaybe<Scalars['String']['input']>;
  season_lte?: InputMaybe<Scalars['String']['input']>;
  season_not?: InputMaybe<Scalars['String']['input']>;
  season_not_contains?: InputMaybe<Scalars['String']['input']>;
  season_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  tokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum WellDailySnapshotOrderBy {
  convertVolumeReserves = 'convertVolumeReserves',
  convertVolumeReservesUSD = 'convertVolumeReservesUSD',
  convertVolumeUSD = 'convertVolumeUSD',
  createdTimestamp = 'createdTimestamp',
  cumulativeBiTradeVolumeReserves = 'cumulativeBiTradeVolumeReserves',
  cumulativeTradeVolumeReserves = 'cumulativeTradeVolumeReserves',
  cumulativeTradeVolumeReservesUSD = 'cumulativeTradeVolumeReservesUSD',
  cumulativeTradeVolumeUSD = 'cumulativeTradeVolumeUSD',
  cumulativeTransferVolumeReserves = 'cumulativeTransferVolumeReserves',
  cumulativeTransferVolumeReservesUSD = 'cumulativeTransferVolumeReservesUSD',
  cumulativeTransferVolumeUSD = 'cumulativeTransferVolumeUSD',
  day = 'day',
  deltaBiTradeVolumeReserves = 'deltaBiTradeVolumeReserves',
  deltaConvertVolumeReserves = 'deltaConvertVolumeReserves',
  deltaConvertVolumeReservesUSD = 'deltaConvertVolumeReservesUSD',
  deltaConvertVolumeUSD = 'deltaConvertVolumeUSD',
  deltaLiquidityUSD = 'deltaLiquidityUSD',
  deltaLpTokenSupply = 'deltaLpTokenSupply',
  deltaTokenRates = 'deltaTokenRates',
  deltaTradeVolumeReserves = 'deltaTradeVolumeReserves',
  deltaTradeVolumeReservesUSD = 'deltaTradeVolumeReservesUSD',
  deltaTradeVolumeUSD = 'deltaTradeVolumeUSD',
  deltaTransferVolumeReserves = 'deltaTransferVolumeReserves',
  deltaTransferVolumeReservesUSD = 'deltaTransferVolumeReservesUSD',
  deltaTransferVolumeUSD = 'deltaTransferVolumeUSD',
  id = 'id',
  lastUpdateBlockNumber = 'lastUpdateBlockNumber',
  lastUpdateTimestamp = 'lastUpdateTimestamp',
  lpTokenSupply = 'lpTokenSupply',
  season = 'season',
  season__id = 'season__id',
  season__season = 'season__season',
  season__timestamp = 'season__timestamp',
  tokenRates = 'tokenRates',
  totalLiquidityUSD = 'totalLiquidityUSD',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type WellFunction = {
  __typename?: 'WellFunction';
  /** Well Function address */
  id: Scalars['Bytes']['output'];
  /** Wells associated with this well function */
  wells: Array<Well>;
};


export type WellFunctionWellsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<WellOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<WellFilter>;
};

export type WellFunctionFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<WellFunctionFilter>>>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  or?: InputMaybe<Array<InputMaybe<WellFunctionFilter>>>;
  wells_?: InputMaybe<WellFilter>;
};

export enum WellFunctionOrderBy {
  id = 'id',
  wells = 'wells'
}

export type WellHourlySnapshot = {
  __typename?: 'WellHourlySnapshot';
  /** All Beanstalk convert trading volume occurring in this Well, by each token, in native amount. A subset of cumulativeTradeVolumeReserves */
  convertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All Beanstalk convert trading volume occurring in this Well, by each token, in USD.  A subset of cumulativeTradeVolumeReservesUSD */
  convertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All Beanstalk convert trading volume occurring in this Well. A subset of cumulativeTradeVolumeUSD */
  convertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Timestamp of entity creation */
  createdTimestamp: Scalars['BigInt']['output'];
  /** All trade volume occurred for a specific token, in native amount. This includes absolute tokens on both sides of the trade unlike cumulativeTradeVolumeReserves. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All trade volume occurred for a specific token, in native amount. Volume for an individual token is defined as a purchase of that token. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All trade volume occurred for a specific token, in USD. Volume for an individual token is defined as a purchase of that token. This includes any net trading activity as a result of add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All trade volume occurred in this well, in USD. This includes any net trading activity as a result of add/remove liquidity. Should be equal to the sum of all entries in cumulativeTradeVolumeReservesUSD */
  cumulativeTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** All transfer volume occurred for a specific token, in native amount. This includes the full amount of tokens transferred in add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** All transfer volume occurred for a specific token, in USD. This includes the full value of tokens transferred in add/remove liquidity. The ordering should be the same as the well's `tokens` field. */
  cumulativeTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** All transfer volume occurred in this well, in USD. This includes the full value of tokens transferred in add/remove liquidity. Should be equal to the sum of all entries in cumulativeTransferVolumeReservesUSD */
  cumulativeTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeBiTradeVolumeReserves */
  deltaBiTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of convertVolumeReserves */
  deltaConvertVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of convertVolumeReservesUSD */
  deltaConvertVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Delta of convertVolumeUSD */
  deltaConvertVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of totalLiquidityUSD */
  deltaLiquidityUSD: Scalars['BigDecimal']['output'];
  /** Delta of lpTokenSupply */
  deltaLpTokenSupply: Scalars['BigInt']['output'];
  /** Delta of tokenRates */
  deltaTokenRates: Array<Scalars['BigDecimal']['output']>;
  /** Delta of cumulativeTradeVolumeReserves */
  deltaTradeVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of cumulativeTradeVolumeReservesUSD */
  deltaTradeVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Delta of cumulativeTradeVolumeUSD */
  deltaTradeVolumeUSD: Scalars['BigDecimal']['output'];
  /** Delta of cumulativeTransferVolumeReserves */
  deltaTransferVolumeReserves: Array<Scalars['BigInt']['output']>;
  /** Delta of cumulativeTransferVolumeReservesUSD */
  deltaTransferVolumeReservesUSD: Array<Scalars['BigDecimal']['output']>;
  /** Delta of cumulativeTransferVolumeUSD */
  deltaTransferVolumeUSD: Scalars['BigDecimal']['output'];
  /** Unix hour */
  hour: Scalars['Int']['output'];
  /** {Smart contract address of the well}-{Unix hour}  */
  id: Scalars['ID']['output'];
  /** Block number of the last time this entity was updated */
  lastUpdateBlockNumber: Scalars['BigInt']['output'];
  /** Timestamp of the last time this entity was updated */
  lastUpdateTimestamp: Scalars['BigInt']['output'];
  /** Total liquidity token supply for the well. */
  lpTokenSupply: Scalars['BigInt']['output'];
  /** Beanstalk season (if this is a Beanstalk Well) */
  season?: Maybe<Season>;
  /** The current amount of each token needed to exchange for one of the other token, with token decimal precision applied. Resulting decimal value may have more digits than is possible to represent tokens on chain. This is necessary to calculate proper prices for highly expensive tokens like btc. */
  tokenRates: Array<Scalars['BigDecimal']['output']>;
  /** The sum of all active and non-active liquidity in USD for this well. */
  totalLiquidityUSD: Scalars['BigDecimal']['output'];
  /** The well this snapshot belongs to */
  well: Well;
};

export type WellHourlySnapshotFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<WellHourlySnapshotFilter>>>;
  convertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  createdTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  createdTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaLpTokenSupply?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_gt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaLpTokenSupply_lt?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_not?: InputMaybe<Scalars['BigInt']['input']>;
  deltaLpTokenSupply_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  deltaTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  deltaTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  deltaTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  hour?: InputMaybe<Scalars['Int']['input']>;
  hour_gt?: InputMaybe<Scalars['Int']['input']>;
  hour_gte?: InputMaybe<Scalars['Int']['input']>;
  hour_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  hour_lt?: InputMaybe<Scalars['Int']['input']>;
  hour_lte?: InputMaybe<Scalars['Int']['input']>;
  hour_not?: InputMaybe<Scalars['Int']['input']>;
  hour_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  lastUpdateBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lpTokenSupply?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lpTokenSupply_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_not?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  or?: InputMaybe<Array<InputMaybe<WellHourlySnapshotFilter>>>;
  season?: InputMaybe<Scalars['String']['input']>;
  season_?: InputMaybe<SeasonFilter>;
  season_contains?: InputMaybe<Scalars['String']['input']>;
  season_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_gt?: InputMaybe<Scalars['String']['input']>;
  season_gte?: InputMaybe<Scalars['String']['input']>;
  season_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_lt?: InputMaybe<Scalars['String']['input']>;
  season_lte?: InputMaybe<Scalars['String']['input']>;
  season_not?: InputMaybe<Scalars['String']['input']>;
  season_not_contains?: InputMaybe<Scalars['String']['input']>;
  season_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  season_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  season_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  season_starts_with?: InputMaybe<Scalars['String']['input']>;
  season_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  tokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum WellHourlySnapshotOrderBy {
  convertVolumeReserves = 'convertVolumeReserves',
  convertVolumeReservesUSD = 'convertVolumeReservesUSD',
  convertVolumeUSD = 'convertVolumeUSD',
  createdTimestamp = 'createdTimestamp',
  cumulativeBiTradeVolumeReserves = 'cumulativeBiTradeVolumeReserves',
  cumulativeTradeVolumeReserves = 'cumulativeTradeVolumeReserves',
  cumulativeTradeVolumeReservesUSD = 'cumulativeTradeVolumeReservesUSD',
  cumulativeTradeVolumeUSD = 'cumulativeTradeVolumeUSD',
  cumulativeTransferVolumeReserves = 'cumulativeTransferVolumeReserves',
  cumulativeTransferVolumeReservesUSD = 'cumulativeTransferVolumeReservesUSD',
  cumulativeTransferVolumeUSD = 'cumulativeTransferVolumeUSD',
  deltaBiTradeVolumeReserves = 'deltaBiTradeVolumeReserves',
  deltaConvertVolumeReserves = 'deltaConvertVolumeReserves',
  deltaConvertVolumeReservesUSD = 'deltaConvertVolumeReservesUSD',
  deltaConvertVolumeUSD = 'deltaConvertVolumeUSD',
  deltaLiquidityUSD = 'deltaLiquidityUSD',
  deltaLpTokenSupply = 'deltaLpTokenSupply',
  deltaTokenRates = 'deltaTokenRates',
  deltaTradeVolumeReserves = 'deltaTradeVolumeReserves',
  deltaTradeVolumeReservesUSD = 'deltaTradeVolumeReservesUSD',
  deltaTradeVolumeUSD = 'deltaTradeVolumeUSD',
  deltaTransferVolumeReserves = 'deltaTransferVolumeReserves',
  deltaTransferVolumeReservesUSD = 'deltaTransferVolumeReservesUSD',
  deltaTransferVolumeUSD = 'deltaTransferVolumeUSD',
  hour = 'hour',
  id = 'id',
  lastUpdateBlockNumber = 'lastUpdateBlockNumber',
  lastUpdateTimestamp = 'lastUpdateTimestamp',
  lpTokenSupply = 'lpTokenSupply',
  season = 'season',
  season__id = 'season__id',
  season__season = 'season__season',
  season__timestamp = 'season__timestamp',
  tokenRates = 'tokenRates',
  totalLiquidityUSD = 'totalLiquidityUSD',
  well = 'well',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type WellUpgradeHistory = {
  __typename?: 'WellUpgradeHistory';
  aquifer: Aquifer;
  boredWell: Scalars['Bytes']['output'];
  /** The block this upgrade went into effect */
  effectiveBlock: Scalars['BigInt']['output'];
  /** The timestamp this upgrade went into effect */
  effectiveTimestamp: Scalars['BigInt']['output'];
  /** {Well Address}-{Upgrade Index}  */
  id: Scalars['ID']['output'];
  implementation: Implementation;
  pumpData: Array<Scalars['Bytes']['output']>;
  pumps: Array<Pump>;
  /** The well that this upgrade history is for */
  well: Well;
  wellFunction: WellFunction;
  wellFunctionData: Scalars['Bytes']['output'];
};


export type WellUpgradeHistoryPumpsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PumpOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<PumpFilter>;
};

export type WellUpgradeHistoryFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<WellUpgradeHistoryFilter>>>;
  aquifer?: InputMaybe<Scalars['String']['input']>;
  aquifer_?: InputMaybe<AquiferFilter>;
  aquifer_contains?: InputMaybe<Scalars['String']['input']>;
  aquifer_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_ends_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_gt?: InputMaybe<Scalars['String']['input']>;
  aquifer_gte?: InputMaybe<Scalars['String']['input']>;
  aquifer_in?: InputMaybe<Array<Scalars['String']['input']>>;
  aquifer_lt?: InputMaybe<Scalars['String']['input']>;
  aquifer_lte?: InputMaybe<Scalars['String']['input']>;
  aquifer_not?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_contains?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  aquifer_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_starts_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  boredWell?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_contains?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_gt?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_gte?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  boredWell_lt?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_lte?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_not?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  effectiveBlock?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveBlock_gt?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveBlock_gte?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveBlock_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  effectiveBlock_lt?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveBlock_lte?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveBlock_not?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveBlock_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  effectiveTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  effectiveTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  effectiveTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  id?: InputMaybe<Scalars['ID']['input']>;
  id_gt?: InputMaybe<Scalars['ID']['input']>;
  id_gte?: InputMaybe<Scalars['ID']['input']>;
  id_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  id_lt?: InputMaybe<Scalars['ID']['input']>;
  id_lte?: InputMaybe<Scalars['ID']['input']>;
  id_not?: InputMaybe<Scalars['ID']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['ID']['input']>>;
  implementation?: InputMaybe<Scalars['String']['input']>;
  implementation_?: InputMaybe<ImplementationFilter>;
  implementation_contains?: InputMaybe<Scalars['String']['input']>;
  implementation_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_ends_with?: InputMaybe<Scalars['String']['input']>;
  implementation_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_gt?: InputMaybe<Scalars['String']['input']>;
  implementation_gte?: InputMaybe<Scalars['String']['input']>;
  implementation_in?: InputMaybe<Array<Scalars['String']['input']>>;
  implementation_lt?: InputMaybe<Scalars['String']['input']>;
  implementation_lte?: InputMaybe<Scalars['String']['input']>;
  implementation_not?: InputMaybe<Scalars['String']['input']>;
  implementation_not_contains?: InputMaybe<Scalars['String']['input']>;
  implementation_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  implementation_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  implementation_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  implementation_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_starts_with?: InputMaybe<Scalars['String']['input']>;
  implementation_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  or?: InputMaybe<Array<InputMaybe<WellUpgradeHistoryFilter>>>;
  pumpData?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumpData_contains?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumpData_not?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumpData_not_contains?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumps?: InputMaybe<Array<Scalars['String']['input']>>;
  pumps_?: InputMaybe<PumpFilter>;
  pumps_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  pumps_not?: InputMaybe<Array<Scalars['String']['input']>>;
  pumps_not_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  well?: InputMaybe<Scalars['String']['input']>;
  wellFunction?: InputMaybe<Scalars['String']['input']>;
  wellFunctionData?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_contains?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_gt?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_gte?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  wellFunctionData_lt?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_lte?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_not?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  wellFunction_?: InputMaybe<WellFunctionFilter>;
  wellFunction_contains?: InputMaybe<Scalars['String']['input']>;
  wellFunction_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_ends_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_gt?: InputMaybe<Scalars['String']['input']>;
  wellFunction_gte?: InputMaybe<Scalars['String']['input']>;
  wellFunction_in?: InputMaybe<Array<Scalars['String']['input']>>;
  wellFunction_lt?: InputMaybe<Scalars['String']['input']>;
  wellFunction_lte?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_contains?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  wellFunction_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_starts_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_?: InputMaybe<WellFilter>;
  well_contains?: InputMaybe<Scalars['String']['input']>;
  well_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_gt?: InputMaybe<Scalars['String']['input']>;
  well_gte?: InputMaybe<Scalars['String']['input']>;
  well_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_lt?: InputMaybe<Scalars['String']['input']>;
  well_lte?: InputMaybe<Scalars['String']['input']>;
  well_not?: InputMaybe<Scalars['String']['input']>;
  well_not_contains?: InputMaybe<Scalars['String']['input']>;
  well_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  well_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  well_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  well_starts_with?: InputMaybe<Scalars['String']['input']>;
  well_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum WellUpgradeHistoryOrderBy {
  aquifer = 'aquifer',
  aquifer__id = 'aquifer__id',
  boredWell = 'boredWell',
  effectiveBlock = 'effectiveBlock',
  effectiveTimestamp = 'effectiveTimestamp',
  id = 'id',
  implementation = 'implementation',
  implementation__id = 'implementation__id',
  pumpData = 'pumpData',
  pumps = 'pumps',
  well = 'well',
  wellFunction = 'wellFunction',
  wellFunctionData = 'wellFunctionData',
  wellFunction__id = 'wellFunction__id',
  well__boredWell = 'well__boredWell',
  well__convertVolumeUSD = 'well__convertVolumeUSD',
  well__createdTimestamp = 'well__createdTimestamp',
  well__cumulativeTradeVolumeUSD = 'well__cumulativeTradeVolumeUSD',
  well__cumulativeTransferVolumeUSD = 'well__cumulativeTransferVolumeUSD',
  well__id = 'well__id',
  well__isBeanstalk = 'well__isBeanstalk',
  well__lastDailySnapshotDay = 'well__lastDailySnapshotDay',
  well__lastHourlySnapshotHour = 'well__lastHourlySnapshotHour',
  well__lastUpdateBlockNumber = 'well__lastUpdateBlockNumber',
  well__lastUpdateTimestamp = 'well__lastUpdateTimestamp',
  well__lpTokenSupply = 'well__lpTokenSupply',
  well__name = 'well__name',
  well__rollingDailyConvertVolumeUSD = 'well__rollingDailyConvertVolumeUSD',
  well__rollingDailyTradeVolumeUSD = 'well__rollingDailyTradeVolumeUSD',
  well__rollingDailyTransferVolumeUSD = 'well__rollingDailyTransferVolumeUSD',
  well__rollingWeeklyConvertVolumeUSD = 'well__rollingWeeklyConvertVolumeUSD',
  well__rollingWeeklyTradeVolumeUSD = 'well__rollingWeeklyTradeVolumeUSD',
  well__rollingWeeklyTransferVolumeUSD = 'well__rollingWeeklyTransferVolumeUSD',
  well__symbol = 'well__symbol',
  well__totalLiquidityUSD = 'well__totalLiquidityUSD',
  well__wellFunctionData = 'well__wellFunctionData'
}

export type WellFilter = {
  /** Filter for the block changed event. */
  _change_block?: InputMaybe<BlockChangedFilter>;
  and?: InputMaybe<Array<InputMaybe<WellFilter>>>;
  aquifer?: InputMaybe<Scalars['String']['input']>;
  aquifer_?: InputMaybe<AquiferFilter>;
  aquifer_contains?: InputMaybe<Scalars['String']['input']>;
  aquifer_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_ends_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_gt?: InputMaybe<Scalars['String']['input']>;
  aquifer_gte?: InputMaybe<Scalars['String']['input']>;
  aquifer_in?: InputMaybe<Array<Scalars['String']['input']>>;
  aquifer_lt?: InputMaybe<Scalars['String']['input']>;
  aquifer_lte?: InputMaybe<Scalars['String']['input']>;
  aquifer_not?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_contains?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  aquifer_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  aquifer_starts_with?: InputMaybe<Scalars['String']['input']>;
  aquifer_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  boredWell?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_contains?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_gt?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_gte?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  boredWell_lt?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_lte?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_not?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  boredWell_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  convertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  convertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  convertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  convertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  createdTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  createdTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  createdTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  cumulativeTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  cumulativeTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  cumulativeTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  dailySnapshots_?: InputMaybe<WellDailySnapshotFilter>;
  hourlySnapshots_?: InputMaybe<WellHourlySnapshotFilter>;
  id?: InputMaybe<Scalars['Bytes']['input']>;
  id_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_gt?: InputMaybe<Scalars['Bytes']['input']>;
  id_gte?: InputMaybe<Scalars['Bytes']['input']>;
  id_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  id_lt?: InputMaybe<Scalars['Bytes']['input']>;
  id_lte?: InputMaybe<Scalars['Bytes']['input']>;
  id_not?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  id_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  implementation?: InputMaybe<Scalars['String']['input']>;
  implementation_?: InputMaybe<ImplementationFilter>;
  implementation_contains?: InputMaybe<Scalars['String']['input']>;
  implementation_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_ends_with?: InputMaybe<Scalars['String']['input']>;
  implementation_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_gt?: InputMaybe<Scalars['String']['input']>;
  implementation_gte?: InputMaybe<Scalars['String']['input']>;
  implementation_in?: InputMaybe<Array<Scalars['String']['input']>>;
  implementation_lt?: InputMaybe<Scalars['String']['input']>;
  implementation_lte?: InputMaybe<Scalars['String']['input']>;
  implementation_not?: InputMaybe<Scalars['String']['input']>;
  implementation_not_contains?: InputMaybe<Scalars['String']['input']>;
  implementation_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  implementation_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  implementation_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  implementation_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  implementation_starts_with?: InputMaybe<Scalars['String']['input']>;
  implementation_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  isBeanstalk?: InputMaybe<Scalars['Boolean']['input']>;
  isBeanstalk_in?: InputMaybe<Array<Scalars['Boolean']['input']>>;
  isBeanstalk_not?: InputMaybe<Scalars['Boolean']['input']>;
  isBeanstalk_not_in?: InputMaybe<Array<Scalars['Boolean']['input']>>;
  lastDailySnapshotDay?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_gt?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_gte?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastDailySnapshotDay_lt?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_lte?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_not?: InputMaybe<Scalars['Int']['input']>;
  lastDailySnapshotDay_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastHourlySnapshotHour?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotHour_gt?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotHour_gte?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotHour_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastHourlySnapshotHour_lt?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotHour_lte?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotHour_not?: InputMaybe<Scalars['Int']['input']>;
  lastHourlySnapshotHour_not_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  lastUpdateBlockNumber?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateBlockNumber_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateBlockNumber_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lastUpdateTimestamp_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not?: InputMaybe<Scalars['BigInt']['input']>;
  lastUpdateTimestamp_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lpTokenSupply?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_gt?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  lpTokenSupply_lt?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_not?: InputMaybe<Scalars['BigInt']['input']>;
  lpTokenSupply_not_in?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  name?: InputMaybe<Scalars['String']['input']>;
  name_contains?: InputMaybe<Scalars['String']['input']>;
  name_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  name_ends_with?: InputMaybe<Scalars['String']['input']>;
  name_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  name_gt?: InputMaybe<Scalars['String']['input']>;
  name_gte?: InputMaybe<Scalars['String']['input']>;
  name_in?: InputMaybe<Array<Scalars['String']['input']>>;
  name_lt?: InputMaybe<Scalars['String']['input']>;
  name_lte?: InputMaybe<Scalars['String']['input']>;
  name_not?: InputMaybe<Scalars['String']['input']>;
  name_not_contains?: InputMaybe<Scalars['String']['input']>;
  name_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  name_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  name_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  name_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  name_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  name_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  name_starts_with?: InputMaybe<Scalars['String']['input']>;
  name_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  or?: InputMaybe<Array<InputMaybe<WellFilter>>>;
  pumpData?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumpData_contains?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumpData_not?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumpData_not_contains?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  pumps?: InputMaybe<Array<Scalars['String']['input']>>;
  pumps_?: InputMaybe<PumpFilter>;
  pumps_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  pumps_not?: InputMaybe<Array<Scalars['String']['input']>>;
  pumps_not_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  reserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  reservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  reservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  reservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  reservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  reserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  reserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  reserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyConvertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyConvertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyConvertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyConvertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingDailyTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingDailyTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingDailyTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyBiTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyBiTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyBiTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyBiTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyConvertVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyConvertVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyConvertVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyConvertVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyConvertVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyConvertVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyConvertVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTradeVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTradeVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTradeVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTradeVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTradeVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTradeVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeReserves?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTransferVolumeReservesUSD?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeReservesUSD_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeReservesUSD_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeReservesUSD_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeReserves_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTransferVolumeReserves_not?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTransferVolumeReserves_not_contains?: InputMaybe<Array<Scalars['BigInt']['input']>>;
  rollingWeeklyTransferVolumeUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  rollingWeeklyTransferVolumeUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  rollingWeeklyTransferVolumeUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  symbol?: InputMaybe<Scalars['String']['input']>;
  symbol_contains?: InputMaybe<Scalars['String']['input']>;
  symbol_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_ends_with?: InputMaybe<Scalars['String']['input']>;
  symbol_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_gt?: InputMaybe<Scalars['String']['input']>;
  symbol_gte?: InputMaybe<Scalars['String']['input']>;
  symbol_in?: InputMaybe<Array<Scalars['String']['input']>>;
  symbol_lt?: InputMaybe<Scalars['String']['input']>;
  symbol_lte?: InputMaybe<Scalars['String']['input']>;
  symbol_not?: InputMaybe<Scalars['String']['input']>;
  symbol_not_contains?: InputMaybe<Scalars['String']['input']>;
  symbol_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  symbol_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  symbol_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  symbol_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  symbol_starts_with?: InputMaybe<Scalars['String']['input']>;
  symbol_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  tokenOrder?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  tokenOrder_contains?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  tokenOrder_not?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  tokenOrder_not_contains?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  tokenRates?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_not?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokenRates_not_contains?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  tokens?: InputMaybe<Array<Scalars['String']['input']>>;
  tokens_?: InputMaybe<TokenFilter>;
  tokens_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  tokens_not?: InputMaybe<Array<Scalars['String']['input']>>;
  tokens_not_contains?: InputMaybe<Array<Scalars['String']['input']>>;
  totalLiquidityUSD?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_gte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  totalLiquidityUSD_lt?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_lte?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not?: InputMaybe<Scalars['BigDecimal']['input']>;
  totalLiquidityUSD_not_in?: InputMaybe<Array<Scalars['BigDecimal']['input']>>;
  trades_?: InputMaybe<TradeFilter>;
  upgradeHistory_?: InputMaybe<WellUpgradeHistoryFilter>;
  wellFunction?: InputMaybe<Scalars['String']['input']>;
  wellFunctionData?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_contains?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_gt?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_gte?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  wellFunctionData_lt?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_lte?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_not?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_not_contains?: InputMaybe<Scalars['Bytes']['input']>;
  wellFunctionData_not_in?: InputMaybe<Array<Scalars['Bytes']['input']>>;
  wellFunction_?: InputMaybe<WellFunctionFilter>;
  wellFunction_contains?: InputMaybe<Scalars['String']['input']>;
  wellFunction_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_ends_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_gt?: InputMaybe<Scalars['String']['input']>;
  wellFunction_gte?: InputMaybe<Scalars['String']['input']>;
  wellFunction_in?: InputMaybe<Array<Scalars['String']['input']>>;
  wellFunction_lt?: InputMaybe<Scalars['String']['input']>;
  wellFunction_lte?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_contains?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_contains_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_ends_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_ends_with_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  wellFunction_not_starts_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_not_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
  wellFunction_starts_with?: InputMaybe<Scalars['String']['input']>;
  wellFunction_starts_with_nocase?: InputMaybe<Scalars['String']['input']>;
};

export enum WellOrderBy {
  aquifer = 'aquifer',
  aquifer__id = 'aquifer__id',
  boredWell = 'boredWell',
  convertVolumeReserves = 'convertVolumeReserves',
  convertVolumeReservesUSD = 'convertVolumeReservesUSD',
  convertVolumeUSD = 'convertVolumeUSD',
  createdTimestamp = 'createdTimestamp',
  cumulativeBiTradeVolumeReserves = 'cumulativeBiTradeVolumeReserves',
  cumulativeTradeVolumeReserves = 'cumulativeTradeVolumeReserves',
  cumulativeTradeVolumeReservesUSD = 'cumulativeTradeVolumeReservesUSD',
  cumulativeTradeVolumeUSD = 'cumulativeTradeVolumeUSD',
  cumulativeTransferVolumeReserves = 'cumulativeTransferVolumeReserves',
  cumulativeTransferVolumeReservesUSD = 'cumulativeTransferVolumeReservesUSD',
  cumulativeTransferVolumeUSD = 'cumulativeTransferVolumeUSD',
  dailySnapshots = 'dailySnapshots',
  hourlySnapshots = 'hourlySnapshots',
  id = 'id',
  implementation = 'implementation',
  implementation__id = 'implementation__id',
  isBeanstalk = 'isBeanstalk',
  lastDailySnapshotDay = 'lastDailySnapshotDay',
  lastHourlySnapshotHour = 'lastHourlySnapshotHour',
  lastUpdateBlockNumber = 'lastUpdateBlockNumber',
  lastUpdateTimestamp = 'lastUpdateTimestamp',
  lpTokenSupply = 'lpTokenSupply',
  name = 'name',
  pumpData = 'pumpData',
  pumps = 'pumps',
  reserves = 'reserves',
  reservesUSD = 'reservesUSD',
  rollingDailyBiTradeVolumeReserves = 'rollingDailyBiTradeVolumeReserves',
  rollingDailyConvertVolumeReserves = 'rollingDailyConvertVolumeReserves',
  rollingDailyConvertVolumeReservesUSD = 'rollingDailyConvertVolumeReservesUSD',
  rollingDailyConvertVolumeUSD = 'rollingDailyConvertVolumeUSD',
  rollingDailyTradeVolumeReserves = 'rollingDailyTradeVolumeReserves',
  rollingDailyTradeVolumeReservesUSD = 'rollingDailyTradeVolumeReservesUSD',
  rollingDailyTradeVolumeUSD = 'rollingDailyTradeVolumeUSD',
  rollingDailyTransferVolumeReserves = 'rollingDailyTransferVolumeReserves',
  rollingDailyTransferVolumeReservesUSD = 'rollingDailyTransferVolumeReservesUSD',
  rollingDailyTransferVolumeUSD = 'rollingDailyTransferVolumeUSD',
  rollingWeeklyBiTradeVolumeReserves = 'rollingWeeklyBiTradeVolumeReserves',
  rollingWeeklyConvertVolumeReserves = 'rollingWeeklyConvertVolumeReserves',
  rollingWeeklyConvertVolumeReservesUSD = 'rollingWeeklyConvertVolumeReservesUSD',
  rollingWeeklyConvertVolumeUSD = 'rollingWeeklyConvertVolumeUSD',
  rollingWeeklyTradeVolumeReserves = 'rollingWeeklyTradeVolumeReserves',
  rollingWeeklyTradeVolumeReservesUSD = 'rollingWeeklyTradeVolumeReservesUSD',
  rollingWeeklyTradeVolumeUSD = 'rollingWeeklyTradeVolumeUSD',
  rollingWeeklyTransferVolumeReserves = 'rollingWeeklyTransferVolumeReserves',
  rollingWeeklyTransferVolumeReservesUSD = 'rollingWeeklyTransferVolumeReservesUSD',
  rollingWeeklyTransferVolumeUSD = 'rollingWeeklyTransferVolumeUSD',
  symbol = 'symbol',
  tokenOrder = 'tokenOrder',
  tokenRates = 'tokenRates',
  tokens = 'tokens',
  totalLiquidityUSD = 'totalLiquidityUSD',
  trades = 'trades',
  upgradeHistory = 'upgradeHistory',
  wellFunction = 'wellFunction',
  wellFunctionData = 'wellFunctionData',
  wellFunction__id = 'wellFunction__id'
}

export type Block = {
  __typename?: '_Block_';
  /** The hash of the block */
  hash?: Maybe<Scalars['Bytes']['output']>;
  /** The block number */
  number: Scalars['Int']['output'];
  /** The hash of the parent block */
  parentHash?: Maybe<Scalars['Bytes']['output']>;
  /** Integer representation of the timestamp stored in blocks for the chain */
  timestamp?: Maybe<Scalars['Int']['output']>;
};

/**
 * A key-value pair of additional data associated with a log entry.
 * These correspond to arguments passed to the log function in the subgraph code.
 */
export type LogArgument = {
  __typename?: '_LogArgument_';
  /** The parameter name */
  key: Scalars['String']['output'];
  /** The parameter value, serialized as a string */
  value: Scalars['String']['output'];
};

/**
 * Source code location metadata for a log entry.
 * Indicates where in the subgraph's AssemblyScript code the log statement was executed.
 */
export type LogMeta = {
  __typename?: '_LogMeta_';
  /** The column number in the source file */
  column: Scalars['Int']['output'];
  /** The line number in the source file */
  line: Scalars['Int']['output'];
  /** The module or file path where the log was emitted */
  module: Scalars['String']['output'];
};

/**
 * A log entry emitted by a subgraph during indexing.
 * Logs can be generated by the subgraph's AssemblyScript code using the `log.*` functions.
 */
export type Log = {
  __typename?: '_Log_';
  /** Additional structured data passed to the log function as key-value pairs */
  arguments: Array<LogArgument>;
  /** Unique identifier for this log entry */
  id: Scalars['String']['output'];
  /** The severity level of the log entry */
  level: LogLevel;
  /** Metadata about the source location in the subgraph code where the log was emitted */
  meta: LogMeta;
  /** The deployment hash of the subgraph that emitted this log */
  subgraphId: Scalars['String']['output'];
  /** The log message text */
  text: Scalars['String']['output'];
  /** The timestamp when the log was emitted, in RFC3339 format (e.g., '2024-01-15T10:30:00Z') */
  timestamp: Scalars['String']['output'];
};

/** The type for the top-level _meta field */
export type Meta = {
  __typename?: '_Meta_';
  /**
   * Information about a specific subgraph block. The hash of the block
   * will be null if the _meta field has a block constraint that asks for
   * a block number. It will be filled if the _meta field has no block constraint
   * and therefore asks for the latest  block
   */
  block: Block;
  /** The deployment ID */
  deployment: Scalars['String']['output'];
  /** If `true`, the subgraph encountered indexing errors at some past block */
  hasIndexingErrors: Scalars['Boolean']['output'];
};

export enum SubgraphErrorPolicy {
  /** Data will be returned even if the subgraph has indexing errors */
  allow = 'allow',
  /** If the subgraph has indexing errors, data will be omitted. The default. */
  deny = 'deny'
}

export type BasinAdvancedChartQueryVariables = Exact<{
  from?: InputMaybe<Scalars['Int']['input']>;
  to?: InputMaybe<Scalars['Int']['input']>;
}>;


export type BasinAdvancedChartQuery = { __typename?: 'Query', beanstalkHourlySnapshots: Array<{ __typename?: 'BeanstalkHourlySnapshot', id: string, createdTimestamp: any, cumulativeBuyVolumeUSD: any, cumulativeSellVolumeUSD: any, cumulativeTradeVolumeUSD: any, deltaBuyVolumeUSD: any, deltaSellVolumeUSD: any, deltaTradeVolumeUSD: any, cumulativeConvertUpVolumeUSD: any, cumulativeConvertDownVolumeUSD: any, cumulativeConvertVolumeUSD: any, cumulativeConvertNeutralTransferVolumeUSD: any, deltaConvertDownVolumeUSD: any, deltaConvertUpVolumeUSD: any, deltaConvertVolumeUSD: any, deltaConvertNeutralTransferVolumeUSD: any, totalLiquidityUSD: any, deltaLiquidityUSD: any, season: { __typename?: 'Season', season: number } }> };

export type BasinSeasonalSummaryQueryVariables = Exact<{
  from?: InputMaybe<Scalars['Int']['input']>;
  to?: InputMaybe<Scalars['Int']['input']>;
}>;


export type BasinSeasonalSummaryQuery = { __typename?: 'Query', beanstalkHourlySnapshots: Array<{ __typename?: 'BeanstalkHourlySnapshot', id: string, createdTimestamp: any, cumulativeTradeVolumeUSD: any, cumulativeConvertVolumeUSD: any, totalLiquidityUSD: any, season: { __typename?: 'Season', season: number } }> };


export const BasinAdvancedChartDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"BasinAdvancedChart"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"from"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"to"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"beanstalkHourlySnapshots"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1000"}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"EnumValue","value":"season__season"}},{"kind":"Argument","name":{"kind":"Name","value":"orderDirection"},"value":{"kind":"EnumValue","value":"desc"}},{"kind":"Argument","name":{"kind":"Name","value":"where"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"season_"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"season_gte"},"value":{"kind":"Variable","name":{"kind":"Name","value":"from"}}},{"kind":"ObjectField","name":{"kind":"Name","value":"season_lte"},"value":{"kind":"Variable","name":{"kind":"Name","value":"to"}}}]}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdTimestamp"}},{"kind":"Field","name":{"kind":"Name","value":"season"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"season"}}]}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeBuyVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeSellVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeTradeVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaBuyVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaSellVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaTradeVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeConvertUpVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeConvertDownVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeConvertVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeConvertNeutralTransferVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaConvertDownVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaConvertUpVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaConvertVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaConvertNeutralTransferVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"totalLiquidityUSD"}},{"kind":"Field","name":{"kind":"Name","value":"deltaLiquidityUSD"}}]}}]}}]} as unknown as DocumentNode<BasinAdvancedChartQuery, BasinAdvancedChartQueryVariables>;
export const BasinSeasonalSummaryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"BasinSeasonalSummary"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"from"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"to"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"beanstalkHourlySnapshots"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1000"}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"EnumValue","value":"season__season"}},{"kind":"Argument","name":{"kind":"Name","value":"orderDirection"},"value":{"kind":"EnumValue","value":"asc"}},{"kind":"Argument","name":{"kind":"Name","value":"where"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"season_"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"season_gte"},"value":{"kind":"Variable","name":{"kind":"Name","value":"from"}}},{"kind":"ObjectField","name":{"kind":"Name","value":"season_lte"},"value":{"kind":"Variable","name":{"kind":"Name","value":"to"}}}]}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdTimestamp"}},{"kind":"Field","name":{"kind":"Name","value":"season"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"season"}}]}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeTradeVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"cumulativeConvertVolumeUSD"}},{"kind":"Field","name":{"kind":"Name","value":"totalLiquidityUSD"}}]}}]}}]} as unknown as DocumentNode<BasinSeasonalSummaryQuery, BasinSeasonalSummaryQueryVariables>;