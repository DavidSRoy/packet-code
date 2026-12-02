import Link from "next/link";
import { type Column, DataTable } from "@/components/table/DataTable";
import { listHref } from "@/lib/list-filters";
import { type Loadable, mapLoadable } from "@/lib/loadable";
import { type FlightListParams, flightCells } from "@/server/flight-list";
import type { FlightRow } from "@/server/queries/flights";

interface Props {
	state: Loadable<{ rows: readonly FlightRow[]; nextBefore: number | null }>;
	form: FlightListParams["form"];
	isFiltered: boolean;
}

const COLUMNS: readonly Column<FlightRow>[] = [
	{
		label: "Start",
		render: (flight) => <Link href={`/flights/${encodeURIComponent(flight.id)}`}>{flightCells(flight).start}</Link>,
	},
	{
		label: "Drone",
		render: (flight) => <Link href={`/drones/${encodeURIComponent(flight.drone_id)}`}>{flight.drone_id}</Link>,
	},
	{ label: "Duration", isNumeric: true, render: (flight) => flightCells(flight).duration },
	{ label: "Max height", isNumeric: true, render: (flight) => flightCells(flight).maxHeight },
	{ label: "Distance", isNumeric: true, render: (flight) => flightCells(flight).distance },
	{ label: "Battery used", isNumeric: true, render: (flight) => flightCells(flight).batteryUsed },
	{
		label: "Delivery",
		render: (flight) =>
			flight.order_id === null ? "—" : <Link href={`/deliveries/${encodeURIComponent(flight.order_id)}`}>{flight.order_id}</Link>,
	},
	{ label: "End", render: (flight) => flightCells(flight).end },
];

/** The flight log, newest first, with `Older flights` when there is another page. The link keeps the filters. */
export function FlightTable(props: Props) {
	const nextBefore = props.state.status === "ready" ? props.state.data.nextBefore : null;
	return (
		<>
			<DataTable
				label="Flights"
				columns={COLUMNS}
				state={mapLoadable(props.state, (data) => data.rows)}
				rowKey={(flight) => flight.id}
				messages={{
					loading: "Loading flights…",
					empty: props.isFiltered ? "No flights match these filters." : "No flights yet.",
					error: "Could not load the flights.",
				}}
			/>
			{nextBefore === null ? null : (
				<p className="mt-6">
					<Link className="font-bold" href={listHref("/flights", { ...props.form, before: String(nextBefore) })}>
						Older flights
					</Link>
				</p>
			)}
		</>
	);
}
