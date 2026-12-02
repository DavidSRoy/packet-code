import { formatClockUtc, formatDateUtc, formatDistance, formatDuration } from "../lib/format.ts";
import { orderStatusLabel } from "../lib/labels.ts";
import { collapseSteps } from "../lib/timeline.ts";
import type { Delivery, OrderEvent } from "./queries/deliveries.ts";
import type { FlightRow } from "./queries/flights.ts";

/** An order id as the telemetry Worker makes it (`ord_`, base-36 time, six hex digits), checked before any query. */
export const DELIVERY_ID = /^ord_[a-z0-9]{1,40}$/;

const MISSING = "—";

export interface StepRow {
	/** The step's place in the trail; two steps can share a time. */
	position: number;
	step: string;
	time: string;
	after: string;
}

/** The trail as one row per step: the status name, the UTC time and the time after the step before. */
export function stepRows(events: OrderEvent[]): StepRow[] {
	return collapseSteps(events).map((step, position) => ({
		position,
		step: orderStatusLabel(step.status),
		time: `${formatClockUtc(step.ts)} UTC`,
		after: step.sincePreviousMs === null ? MISSING : formatDuration(step.sincePreviousMs / 1000),
	}));
}

export interface PlanFlightFacts {
	/** Null when no plan was filed. */
	plan: { length: string; time: string } | null;
	/** Null when no flight is linked yet. */
	flight: { id: string; distance: string; time: string } | null;
}

/** The filed plan against the flight: planned length and time, flown distance and flight time. A flight still in
 *  progress has no summary yet, so its values show `—`. */
export function planFlightFacts(delivery: Delivery, flight: FlightRow | null): PlanFlightFacts {
	const plan = delivery.plan;
	return {
		plan: plan === null ? null : { length: formatDistance(plan.length_m), time: formatDuration(plan.est_time_s) },
		flight: flight === null ? null : { id: flight.id, distance: formatDistance(flight.distance_m), time: formatDuration(flight.duration_s) },
	};
}

/** The line under the title: items, route and when the order was created. */
export function deliveryMeta(delivery: Delivery): string {
	const items = delivery.items.map((item) => `${item.qty} × ${item.name}`).join(", ");
	const route = `${delivery.pickup} → ${delivery.dropoff}`;
	const created = `Created ${formatClockUtc(delivery.created_at)} UTC, ${formatDateUtc(delivery.created_at)}`;
	return [items, route, created].filter((part) => part !== "").join(" · ");
}
