import type { Metadata } from "next";
import { Suspense } from "react";
import { FlightFilters } from "@/components/flights/FlightFilters";
import { FlightTable } from "@/components/flights/FlightTable";
import { PageHeader } from "@/components/shell/PageHeader";
import { Resolved } from "@/components/shell/Resolved";
import type { SearchParams } from "@/lib/list-filters";
import { mapLoadable } from "@/lib/loadable";
import { flightListParams } from "@/server/flight-list";
import { historyDb } from "@/server/history-binding";
import { loadable } from "@/server/loadable-query";
import { listDrones } from "@/server/queries/drones";
import { listFlights } from "@/server/queries/flights";

export const metadata: Metadata = { title: "Flights" };

interface Props {
	searchParams: Promise<SearchParams>;
}

/** `/flights`: the flight log, newest first, filtered by drone and UTC dates from the query string and paged with
 *  `before`. The table shows its loading state while D1 answers. */
export default async function FlightsPage(props: Props) {
	const params = flightListParams(await props.searchParams);
	const db = await historyDb();
	// The filter form needs the drone ids before it renders; the list streams in after it.
	const drones = await loadable("FlightsPage:listDrones", {}, () => listDrones(db));
	const flights = loadable("FlightsPage:listFlights", {}, () => listFlights(db, params.filter));
	return (
		<>
			<PageHeader title="Flights" />
			<FlightFilters droneIds={mapLoadable(drones, (rows) => rows.map((d) => d.id))} form={params.form} isFiltered={params.isFiltered} />
			<Suspense fallback={<FlightTable state={{ status: "loading" }} form={params.form} isFiltered={params.isFiltered} />}>
				<Resolved value={flights}>
					{(state) => <FlightTable state={state} form={params.form} isFiltered={params.isFiltered} />}
				</Resolved>
			</Suspense>
		</>
	);
}
