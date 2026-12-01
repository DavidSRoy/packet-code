import Link from "next/link";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { orderStatusLabel } from "@/lib/labels";
import type { Loadable } from "@/lib/loadable";
import type { Delivery } from "@/server/queries/deliveries";

interface Props {
	/** The delivery linked to the flight, or null when none is. */
	state: Loadable<Delivery | null>;
}

/** The flight's delivery: a link to it, its status and items, and its pads. */
export function DeliveryLink(props: Props) {
	if (props.state.status === "loading") {
		return (
			<Panel label="Delivery">
				<StateBox variant="loading" text="Loading the delivery…" />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label="Delivery">
				<StateBox variant="error" text="Could not load the delivery." />
			</Panel>
		);
	}
	const delivery = props.state.data;
	if (delivery === null) {
		return (
			<Panel label="Delivery">
				<StateBox variant="empty" text="No delivery linked to this flight." />
			</Panel>
		);
	}
	const items = delivery.items.map((item) => `${item.qty} × ${item.name}`).join(", ");
	return (
		<Panel label="Delivery">
			<div className="deliv">
				<p>
					<Link href={`/deliveries/${encodeURIComponent(delivery.id)}`}>Delivery {delivery.id}</Link>
				</p>
				<p className="small">{items === "" ? orderStatusLabel(delivery.status) : `${orderStatusLabel(delivery.status)} · ${items}`}</p>
				<p className="small muted">
					{delivery.pickup} → {delivery.dropoff}
				</p>
			</div>
		</Panel>
	);
}
