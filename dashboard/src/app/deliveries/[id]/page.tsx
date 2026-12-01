import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DeliveryDetail } from "@/app/deliveries/[id]/DeliveryDetail";
import { DeliveryUnavailable } from "@/app/deliveries/[id]/DeliveryUnavailable";
import { DELIVERY_ID } from "@/server/delivery-page";
import { historyDb } from "@/server/history-binding";
import { loadable } from "@/server/loadable-query";
import { getDelivery } from "@/server/queries/deliveries";

interface Props {
	params: Promise<{ id: string }>;
}

/** The order's row, shared by the title and the page in one request. A malformed id is never queried. */
const findDelivery = cache(async (id: string) => {
	if (!DELIVERY_ID.test(id)) return { status: "ready", data: null } as const;
	const db = await historyDb();
	return loadable("DeliveryPage:getDelivery", { orderId: id }, () => getDelivery(db, id));
});

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { id } = await props.params;
	const delivery = await findDelivery(id);
	return { title: delivery.status === "ready" && delivery.data === null ? "Delivery not found" : `Delivery ${id}` };
}

/** `/deliveries/[id]`: one delivery. The order is read before anything streams, so an unknown id is a real 404. */
export default async function DeliveryPage(props: Props) {
	const { id } = await props.params;
	const delivery = await findDelivery(id);
	// A failed read is not a 404: the page renders and every panel shows its error.
	if (delivery.status !== "ready") return <DeliveryUnavailable id={id} />;
	if (delivery.data === null) notFound();
	return <DeliveryDetail delivery={delivery.data} />;
}
