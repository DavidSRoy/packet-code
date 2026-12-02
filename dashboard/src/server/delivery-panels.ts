import type { Loadable } from "../lib/loadable.ts";
import type { PathPoint } from "../lib/map-scene.ts";
import type { HistoryDb } from "./history-db.ts";
import { loadable } from "./loadable-query.ts";
import {
	type CommandStep,
	type Delivery,
	type OrderEvent,
	commandSteps,
	deliveryEvents,
	deliveryFlight,
} from "./queries/deliveries.ts";
import { type FlightRow, flightSamples } from "./queries/flights.ts";

export interface DeliveryPanels {
	events: Promise<Loadable<OrderEvent[]>>;
	/** The flight that carried the order's command, or null when none is linked yet. */
	flight: Promise<Loadable<FlightRow | null>>;
	/** The flown path of that flight, read once; empty when no flight is linked. It fails when the flight does. */
	path: Promise<Loadable<PathPoint[]>>;
	/** The order's command steps; empty when no command was sent. */
	commands: Promise<Loadable<CommandStep[]>>;
}

const FAILED = { status: "error" } as const;

/** Starts the delivery page's queries without waiting for them. None of the promises rejects. */
export function deliveryPanels(db: HistoryDb, delivery: Delivery): DeliveryPanels {
	const context = { orderId: delivery.id };
	const commandId = delivery.command_id;
	const flight: DeliveryPanels["flight"] =
		commandId === null
			? Promise.resolve({ status: "ready", data: null })
			: loadable("DeliveryPage:deliveryFlight", { ...context, commandId }, () => deliveryFlight(db, commandId));
	return {
		events: loadable("DeliveryPage:deliveryEvents", context, () => deliveryEvents(db, delivery.id)),
		flight,
		path: flight.then(async (found): Promise<Loadable<PathPoint[]>> => {
			if (found.status !== "ready") return FAILED;
			const linked = found.data;
			if (linked === null) return { status: "ready", data: [] };
			return loadable("DeliveryPage:flightSamples", { ...context, flightId: linked.id }, async () => {
				const { rows } = await flightSamples(db, linked.id);
				return rows.map((row) => ({ ts: row.ts, lat: row.lat, lon: row.lon }));
			});
		}),
		commands:
			commandId === null
				? Promise.resolve({ status: "ready", data: [] })
				: loadable("DeliveryPage:commandSteps", { ...context, commandId }, () => commandSteps(db, commandId)),
	};
}
