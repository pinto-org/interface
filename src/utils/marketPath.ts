/**
 * Path to the form that fills a Pod Listing or Pod Order.
 * Keeps the Beanstalk Pod Market selected when the entry belongs to it.
 */
export function fillMarketPath(type: "LISTING" | "ORDER", id: string, isBeanstalkMarketplace: boolean) {
  const params = new URLSearchParams(type === "LISTING" ? { listingId: id } : { orderId: id });
  if (isBeanstalkMarketplace) params.set("beanstalk", "true");
  return `/market/pods/${type === "LISTING" ? "buy" : "sell"}/fill?${params}`;
}
