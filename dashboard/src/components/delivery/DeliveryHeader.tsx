import Link from "next/link";
import { PageHeader } from "@/components/shell/PageHeader";
import { orderStatusLabel } from "@/lib/labels";
import { deliveryMeta } from "@/server/delivery-page";
import type { Delivery } from "@/server/queries/deliveries";

interface Props {
	delivery: Delivery;
}

/** `Delivery <id>` with its status tag (and `Deleted`), the items, route, creation time and drone, and the
 *  reason when the order failed or was cancelled. Every value here is untrusted text. */
export function DeliveryHeader(props: Props) {
	const delivery = props.delivery;
	const tags = delivery.deleted_at === null ? [orderStatusLabel(delivery.status)] : [orderStatusLabel(delivery.status), "Deleted"];
	const hasReason = (delivery.status === "failed" || delivery.status === "cancelled") && delivery.reason !== null && delivery.reason !== "";
	return (
		<PageHeader
			title={`Delivery ${delivery.id}`}
			tags={tags}
			below={
				<>
					<p className="small muted num break-words">
						{deliveryMeta(delivery)}
						{delivery.drone_id === null ? null : (
							<>
								{" · Drone "}
								<Link href={`/drones/${encodeURIComponent(delivery.drone_id)}`}>{delivery.drone_id}</Link>
							</>
						)}
					</p>
					{hasReason ? (
						<p className="small mt-3 max-w-[62ch] break-words">
							<span className="lbl muted">Reason</span>
							<br />
							{delivery.reason}
						</p>
					) : null}
				</>
			}
		/>
	);
}
