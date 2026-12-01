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

const COLUMNS: readonly Column<DeliveryListRow>[] = [
	{
		label: "Created",
		render: (delivery) => <Link href={`/deliveries/${encodeURIComponent(delivery.id)}`}>{deliveryCells(delivery).created}</Link>,
	},
	{ label: "Items", render: (delivery) => deliveryCells(delivery).items },
	{ label: "Route", render: (delivery) => deliveryCells(delivery).route },
	{
		label: "Status",
		render: (delivery) => (
			<span className="inline-flex items-center gap-2">
				{orderStatusLabel(delivery.status)}
				{delivery.deleted_at === null ? null : <span className="tag">Deleted</span>}
			</span>
		),
	},
	{
		label: "Drone",
		render: (delivery) =>
			delivery.drone_id === null ? "—" : <Link href={`/drones/${encodeURIComponent(delivery.drone_id)}`}>{delivery.drone_id}</Link>,
	},
	{ label: "Total time", isNumeric: true, render: (delivery) => deliveryCells(delivery).totalTime },
];

/** The delivery log, newest first, with `Older deliveries` when there is another page. The link keeps the filter. */
export function DeliveryTable(props: Props) {
	const nextBefore = props.state.status === "ready" ? props.state.data.nextBefore : null;
	return (
		<>
			<DataTable
				label="Deliveries"
				columns={COLUMNS}
				state={mapLoadable(props.state, (data) => data.rows)}
				rowKey={(delivery) => delivery.id}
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
