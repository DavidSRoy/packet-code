export const ORDER_STATUS = ["placed", "accepted", "picked_up", "loaded", "in_flight",
  "delivered", "failed", "cancelled"] as const;
export type OrderStatus = typeof ORDER_STATUS[number];

/** Legal status moves. Terminal states (delivered, failed, cancelled) have no exits. */
export const ORDER_NEXT: Record<OrderStatus, OrderStatus[]> = {
  placed: ["accepted", "cancelled"],
  accepted: ["picked_up", "failed", "cancelled"],
  picked_up: ["loaded", "failed", "cancelled"],
  loaded: ["in_flight", "failed", "cancelled"],
  in_flight: ["delivered", "failed"],
  delivered: [],
  failed: [],
  cancelled: [],
};

/** Map a trip command status onto the order machine. Null = still with dispatch/operator. */
export function orderStatusForCommand(cmdStatus: string): OrderStatus | null {
  switch (cmdStatus) {
    case "in_progress": case "holding": case "returning": return "in_flight";
    case "done": return "delivered";
    case "failed": case "rejected": case "expired": case "superseded": return "failed";
    case "stopped_by_pilot": return "failed";
    default: return null;   // queued, delivered, accepted: the trip has not started
  }
}

/** The order status a command status moves the order to, or null when there is no legal, different move. */
export function tripMove(current: OrderStatus, cmdStatus: string): OrderStatus | null {
  const target = orderStatusForCommand(cmdStatus);
  if (target === null || target === current || !ORDER_NEXT[current].includes(target)) return null;
  return target;
}
