import Link from "next/link";
import { type Column, DataTable } from "@/components/table/DataTable";
import { orderStatusLabel } from "@/lib/labels";
import { listHref } from "@/lib/list-filters";
import { type Loadable, mapLoadable } from "@/lib/loadable";
import { type DeliveryListParams, deliveryCells } from "@/server/delivery-list";
import type { DeliveryListRow } from "@/server/queries/deliveries";

interface Props {
	state: Loadable<{ rows: readonly DeliveryListRow[]; nextBefore: number | null }>;
	form: DeliveryListParams["form"];
	isFiltered: boolean;
}

/** A list row with its cell text, computed once. */
interface Row {
	delivery: DeliveryListRow;
	cells: ReturnType<typeof deliveryCells>;
}

const COLUMNS: readonly Column<Row>[] = [
	{
		label: "Created",
		render: (row) => <Link href={`/deliveries/${encodeURIComponent(row.delivery.id)}`}>{row.cells.created}</Link>,
	},
	{ label: "Items", render: (row) => row.cells.items },
	{ label: "Route", render: (row) => row.cells.route },
	{
		label: "Status",
		render: (row) => (
			<span className="inline-flex items-center gap-2">
				{orderStatusLabel(row.delivery.status)}
				{row.delivery.deleted_at === null ? null : <span className="tag">Deleted</span>}
			</span>
		),
	},
	{
		label: "Drone",
		render: (row) =>
			row.delivery.drone_id === null ? "—" : <Link href={`/drones/${encodeURIComponent(row.delivery.drone_id)}`}>{row.delivery.drone_id}</Link>,
	},
	{ label: "Total time", isNumeric: true, render: (row) => row.cells.totalTime },
];

/** The delivery log, newest first, with `Older deliveries` when there is another page. The link keeps the filter. */
export function DeliveryTable(props: Props) {
	const nextBefore = props.state.status === "ready" ? props.state.data.nextBefore : null;
	return (
		<>
			<DataTable
				label="Deliveries"
				columns={COLUMNS}
				state={mapLoadable(props.state, (data) => data.rows.map((delivery) => ({ delivery, cells: deliveryCells(delivery) })))}
				rowKey={(row) => row.delivery.id}
				messages={{
					loading: "Loading deliveries…",
					empty: props.isFiltered ? "No deliveries match this status." : "No deliveries yet.",
					error: "Could not load the deliveries.",
				}}
			/>
			{nextBefore === null ? null : (
				<p className="mt-6">
					<Link className="font-bold" href={listHref("/deliveries", { ...props.form, before: String(nextBefore) })}>
						Older deliveries
					</Link>
				</p>
			)}
		</>
	);
}
