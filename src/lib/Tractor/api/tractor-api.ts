import { API_SERVICES } from "@/constants/endpoints";
import { HashString, Prettify } from "@/utils/types.generic";
import { safeJSONStringify } from "@/utils/utils";
import { getAddress, isAddress } from "viem";
import {
  BaseTractorAPIResponse,
  TractorAPIExecutionConvertUpOrderItem,
  TractorAPIExecutionResponse,
  TractorAPIExecutionSegregatedResponse,
  TractorAPIExecutionSowOrderItem,
  TractorAPIOrderType,
  TractorAPIOrdersResponse,
  TractorAPIResponseExecution,
  TractorAPIUntypedOrder,
} from "./tractor-api.types";

const normalizePublisherAddress = (publisher?: `0x${string}`): `0x${string}` | undefined => {
  if (!publisher) return undefined;
  return isAddress(publisher, { strict: false }) ? getAddress(publisher.toLowerCase()) : publisher;
};

const isValidLastUpdatedBlock = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

// ================================================================================
// TRACTOR API ORDER ENDPOINT
// ================================================================================

export interface TractorAPIOrderOptions<OrderType extends TractorAPIOrderType = TractorAPIOrderType> {
  orderType?: OrderType;
  cancelled?: boolean;
  publisher?: `0x${string}`;
}
const getOrders = async <OrderType extends TractorAPIOrderType>(_options?: TractorAPIOrderOptions<OrderType>) => {
  console.debug("[Tractor/tractorAPIFetchOrders] Fetching orders...");

  const publisher = normalizePublisherAddress(_options?.publisher);
  const options: TractorAPIOrderOptions<OrderType> = {
    ..._options,
    ...(publisher ? { publisher } : {}),
  };

  const baseURL = getTractorBaseURL();

  try {
    // Fetch the results from the API
    const result = await paginateTractorApiRequest(
      async (reqBody) => {
        const res = await fetch(`${baseURL}/tractor/orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: safeJSONStringify(reqBody, undefined),
        });
        if (!res.ok) {
          throw new Error(`Tractor orders API request failed with status ${res.status}`);
        }
        return (await res.json()) as TractorAPIOrdersResponse<OrderType>;
      },
      (res) => res.orders.length,
      { ...options, limit: MAX_LIMIT, skip: 0 },
    );

    const seenHashes = new Set<string>();
    let hasInvalidOrder = false;
    // Reduce the results into a single response
    const data = result.reduce<Prettify<TractorAPIOrdersResponse<OrderType>>>(
      (prev, curr) => {
        if (!prev.lastUpdated) prev.lastUpdated = curr.lastUpdated;
        if (!prev.totalRecords) prev.totalRecords = curr.totalRecords;
        for (const order of curr.orders) {
          if (typeof order.blueprintHash !== "string" || !order.blueprintHash) {
            hasInvalidOrder = true;
            continue;
          }
          const key = order.blueprintHash.toLowerCase();
          if (seenHashes.has(key)) continue;
          seenHashes.add(key);
          prev.orders.push(order);
        }
        return prev;
      },
      { lastUpdated: 0, totalRecords: 0, orders: [] },
    );

    // If the response lacks a valid positive integer cursor, contains malformed orders, or the
    // returned order count does not match totalRecords, discard partial API rows so the full
    // on-chain fallback cannot have its events masked by untrusted knownBlueprintHashes.
    if (!isValidLastUpdatedBlock(data.lastUpdated) || hasInvalidOrder || data.orders.length !== data.totalRecords) {
      return {
        lastUpdated: 0,
        totalRecords: 0,
        orders: [],
      };
    }

    console.debug("----- [Tractor/tractorAPIFetchOrders] RESPONSE:", data);

    return data;
  } catch (e) {
    // If there is an error, log to the console and return a default response
    console.error(e);
    return {
      lastUpdated: 0,
      totalRecords: 0,
      orders: [],
    };
  }
};

// ================================================================================
// TRACTOR API EXECUTION ENDPOINT
// ================================================================================

const createEmptySegregatedResponse = (): TractorAPIExecutionSegregatedResponse<string, number, HashString> => ({
  sowBlueprintV0: [],
  convertUpBlueprintV0: [],
  unknown: [],
  lastUpdated: 0,
  totalRecords: 0,
});

const segregateExecutionsByBlueprintType = (
  result: TractorAPIExecutionResponse<unknown>,
): TractorAPIExecutionSegregatedResponse<string, number, HashString> => {
  const segregated = createEmptySegregatedResponse();
  segregated.lastUpdated = result.lastUpdated;
  segregated.totalRecords = result.totalRecords;

  result.executions.forEach((record) => {
    if (isSowV0BlueprintExecution(record)) {
      segregated.sowBlueprintV0.push(record);
    } else if (isConvertUpBlueprintV0Execution(record)) {
      segregated.convertUpBlueprintV0.push(record);
    } else {
      segregated.unknown.push(record);
    }
  });

  return segregated;
};

const isSowV0BlueprintExecution = (
  result: TractorAPIResponseExecution<unknown>,
): result is TractorAPIExecutionSowOrderItem<string> => {
  return result.orderInfo.orderType === "SOW";
};

const isConvertUpBlueprintV0Execution = (
  result: TractorAPIResponseExecution<unknown>,
): result is TractorAPIExecutionConvertUpOrderItem<string, number, HashString> => {
  return result.orderInfo.orderType === "CONVERT_UP";
};

export interface TractorAPIExecutionsOptions {
  publisher?: `0x${string}`;
  isConvert?: boolean;
}

const getExecutionDedupeKey = (execution: TractorAPIResponseExecution<unknown>): string => {
  return `${execution.blueprintHash.toLowerCase()}:${String(execution.nonce)}:${execution.executedTxn.toLowerCase()}`;
};

const fetchTypedExecutions = async (
  baseURL: string,
  orderType: TractorAPIOrderType | "UNKNOWN",
  options: Omit<TractorAPIExecutionsOptions, "isConvert">,
): Promise<TractorAPIExecutionResponse<unknown>> => {
  const results = await paginateTractorApiRequest(
    async (requestBody) => {
      const res = await fetch(`${baseURL}/tractor/executions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: safeJSONStringify(requestBody, undefined),
      });
      if (!res.ok) {
        throw new Error(`Tractor executions API request failed with status ${res.status}`);
      }
      return (await res.json()) as TractorAPIExecutionResponse<unknown>;
    },
    (res) => res.executions.length,
    { ...options, orderType, limit: MAX_LIMIT, skip: 0 },
  );

  const seenExecutionKeys = new Set<string>();
  let hasInvalidExecution = false;
  const data = results.reduce<TractorAPIExecutionResponse<unknown>>(
    (prev, curr) => {
      if (!prev.lastUpdated) prev.lastUpdated = curr.lastUpdated;
      if (!prev.totalRecords) prev.totalRecords = curr.totalRecords;
      for (const execution of curr.executions) {
        if (
          execution.orderInfo?.orderType !== (orderType === "UNKNOWN" ? null : orderType) ||
          typeof execution.blueprintHash !== "string" ||
          !execution.blueprintHash ||
          typeof execution.executedTxn !== "string" ||
          !execution.executedTxn ||
          execution.nonce === undefined ||
          execution.nonce === null ||
          String(execution.nonce) === ""
        ) {
          hasInvalidExecution = true;
          continue;
        }
        const key = getExecutionDedupeKey(execution);
        if (seenExecutionKeys.has(key)) continue;
        seenExecutionKeys.add(key);
        prev.executions.push(execution);
      }
      return prev;
    },
    { lastUpdated: 0, totalRecords: 0, executions: [] },
  );

  // Never trust lastUpdated if the cursor is invalid, rows are malformed/mismatched, records were omitted, or pages overlapped.
  if (
    !isValidLastUpdatedBlock(data.lastUpdated) ||
    hasInvalidExecution ||
    data.executions.length !== data.totalRecords
  ) {
    data.lastUpdated = 0;
  }

  return data;
};

const tractorAPIFetchExecutions = async (
  _options?: TractorAPIExecutionsOptions,
): Promise<TractorAPIExecutionSegregatedResponse<string, number, HashString>> => {
  console.debug("[Tractor/tractorAPIFetchExecutions] Fetching executions...");

  const { isConvert, ...restOptions } = { ..._options };
  const publisher = normalizePublisherAddress(restOptions.publisher);
  const options = {
    ...restOptions,
    ...(publisher ? { publisher } : {}),
  };

  const baseURL = getTractorBaseURL(isConvert);

  try {
    // Query SOW and CONVERT_UP separately because the API filters the outer executions list
    // per blueprint type in succession on a combined KNOWN query, dropping rows when both exist.
    const [sowData, convertUpData] = await Promise.all([
      fetchTypedExecutions(baseURL, "SOW", options),
      fetchTypedExecutions(baseURL, "CONVERT_UP", options),
    ]);

    // If either typed query failed or returned an incomplete/overlapping snapshot, discard the
    // partial API result so the full onchain fallback cannot have events masked by partial rows.
    if (!isValidLastUpdatedBlock(sowData.lastUpdated) || !isValidLastUpdatedBlock(convertUpData.lastUpdated)) {
      return createEmptySegregatedResponse();
    }

    // Reject overlapping execution identities across the two typed responses so duplicates
    // cannot double-count execution progress.
    const combinedExecutions = [...sowData.executions, ...convertUpData.executions];
    const combinedKeys = new Set(combinedExecutions.map(getExecutionDedupeKey));
    if (combinedKeys.size !== combinedExecutions.length) {
      return createEmptySegregatedResponse();
    }

    const combinedLastUpdated = Math.min(sowData.lastUpdated, convertUpData.lastUpdated);

    const data: TractorAPIExecutionResponse<unknown> = {
      lastUpdated: combinedLastUpdated,
      totalRecords: sowData.totalRecords + convertUpData.totalRecords,
      executions: combinedExecutions,
    };

    const segregated = segregateExecutionsByBlueprintType(data);

    console.debug("----- [Tractor/tractorAPIFetchExecutions] RESPONSE:", segregated);
    // Return the data
    return segregated;
  } catch (e) {
    // If there is an error, log to the console and return a default response
    console.error(e);
    return createEmptySegregatedResponse();
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// DEFAULT EXPORT
// ────────────────────────────────────────────────────────────────────────────────

const TractorAPI = {
  getOrders,
  // The API has no filter for Mow, Plant and Harvest orders. It returns them, without decoded data, as UNKNOWN.
  getUntypedOrders: (publisher: HashString) =>
    getOrders({ publisher, orderType: "UNKNOWN" as TractorAPIOrderType }) as Promise<
      BaseTractorAPIResponse<{ orders: TractorAPIUntypedOrder[] }>
    >,
  getExecutions: tractorAPIFetchExecutions,
  // Read-only history uses its own cursor. UNKNOWN includes custom orders as well as Mow, Plant and Harvest.
  getUntypedExecutions: (publisher: HashString) =>
    fetchTypedExecutions(getTractorBaseURL(), "UNKNOWN", { publisher: normalizePublisherAddress(publisher) }),
} as const;

export default TractorAPI;

// ────────────────────────────────────────────────────────────────────────────────
// Shared Functions
// ────────────────────────────────────────────────────────────────────────────────

const MAX_LIMIT = 5_000;
const MAX_PAGINATION_ATTEMPTS = 2;

const getTractorBaseURL = (_isConvert?: boolean) => {
  return API_SERVICES.pinto;
};

/**
 * Handles pagination for Tractor API requests that may return large datasets.
 *
 * The Tractor API has a maximum limit of 5000 records per request. This function
 * automatically fetches all available records by making multiple parallel requests
 * when the total number of records exceeds the limit, and verifies snapshot
 * consistency across pages so offset drift cannot duplicate or omit records.
 */
async function paginateTractorApiRequest<T extends BaseTractorAPIResponse>(
  asyncCallback: (body?: Record<string, unknown>) => Promise<T>,
  getReturnLength: (res: T) => number,
  requestBody: any,
): Promise<T[]> {
  // Create the body with the first limit of n records
  const body = { ...requestBody, limit: MAX_LIMIT };

  try {
    for (let attempt = 0; attempt < MAX_PAGINATION_ATTEMPTS; attempt++) {
      // Make the first request
      const res = await asyncCallback(body);

      // If the response has fewer records than the limit, return the response immediately
      if (getReturnLength(res) < body.limit) {
        return [res];
      }

      // Calculate the number of additional requests needed
      const amountLeft = Math.max(0, Math.ceil((res.totalRecords - body.limit) / body.limit));
      if (amountLeft === 0) {
        return [res];
      }

      // Make the additional requests using row offsets and preserve the first page
      const remainingPages = await Promise.all(
        Array.from({ length: amountLeft }, (_, i) => (i + 1) * body.limit).map((skipOffset) =>
          asyncCallback({ ...body, skip: skipOffset }),
        ),
      );
      const allPages = [res, ...remainingPages];

      const consistentSnapshot =
        allPages.every((page) => page.lastUpdated === res.lastUpdated && page.totalRecords === res.totalRecords) &&
        allPages.reduce((sum, page) => sum + getReturnLength(page), 0) === res.totalRecords;

      if (consistentSnapshot) {
        return allPages;
      }

      console.warn("[Tractor/paginateTractorApiRequest] Snapshot drifted across paginated pages; retrying", {
        attempt: attempt + 1,
      });
    }

    // Snapshot kept shifting across retries; return empty so caller falls back cleanly to on-chain scan.
    return [];
  } catch (e) {
    console.error(e);
    return [];
  }
}
