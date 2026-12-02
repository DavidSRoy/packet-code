import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FlightDetail } from "@/app/flights/[id]/FlightDetail";
import { FlightUnavailable } from "@/app/flights/[id]/FlightUnavailable";
import { FLIGHT_ID } from "@/server/flight-page";
import { historyDb } from "@/server/history-binding";
import { loadable } from "@/server/loadable-query";
import { getFlight } from "@/server/queries/flights";

interface Props {
	params: Promise<{ id: string }>;
}

/** The flight's row, shared by the title and the page in one request. A malformed id is never queried. */
const findFlight = cache(async (id: string) => {
	if (!FLIGHT_ID.test(id)) return { status: "ready", data: null } as const;
	const db = await historyDb();
	return loadable("FlightPage:getFlight", { flightId: id }, () => getFlight(db, id));
});

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { id } = await props.params;
	const flight = await findFlight(id);
	return { title: flight.status === "ready" && flight.data === null ? "Flight not found" : `Flight ${id}` };
}

/** `/flights/[id]`: one flight. The flight is read before anything streams, so an unknown id is a real 404. */
export default async function FlightPage(props: Props) {
	const { id } = await props.params;
	const flight = await findFlight(id);
	// A failed read is not a 404: the page renders and every panel shows its error.
	if (flight.status !== "ready") return <FlightUnavailable id={id} />;
	if (flight.data === null) notFound();
	return <FlightDetail flight={flight.data} />;
}
