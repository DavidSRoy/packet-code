import type { Loadable } from "../lib/loadable.ts";
import { type FlightTrack, flightTrack } from "./flight-page.ts";
import type { HistoryDb } from "./history-db.ts";
import { loadable } from "./loadable-query.ts";
import { type Delivery, getDelivery } from "./queries/deliveries.ts";
import { type FlightMessage, type FlightRow, flightMessages, flightSamples } from "./queries/flights.ts";

export interface FlightPanels {
	/** Read once and shared by the path, the timeline and the charts. */
	samples: Promise<Loadable<{ track: FlightTrack; isTruncated: boolean }>>;
	/** The linked delivery, or null when the flight carried none. */
	delivery: Promise<Loadable<Delivery | null>>;
	messages: Promise<Loadable<FlightMessage[]>>;
}

/** Starts the flight page's queries without waiting for them. None of the promises rejects. An open flight's
 *  messages run to the time `now` gives. */
export function flightPanels(db: HistoryDb, flight: FlightRow, now: () => number = Date.now): FlightPanels {
	const context = { flightId: flight.id };
	const orderId = flight.order_id;
	return {
		samples: loadable("FlightPage:flightSamples", context, async () => {
			const { rows, isTruncated } = await flightSamples(db, flight.id);
			return { track: flightTrack(rows), isTruncated };
		}),
		delivery:
			orderId === null
				? Promise.resolve({ status: "ready", data: null })
				: loadable("FlightPage:getDelivery", { ...context, orderId }, () => getDelivery(db, orderId)),
		messages: loadable("FlightPage:flightMessages", context, () =>
			flightMessages(db, flight.drone_id, flight.started_at, flight.ended_at ?? now()),
		),
	};
}
