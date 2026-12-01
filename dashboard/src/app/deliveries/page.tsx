import type { Metadata } from "next";
import { Suspense } from "react";
import { DeliveryFilters } from "@/components/deliveries/DeliveryFilters";
import { DeliveryTable } from "@/components/deliveries/DeliveryTable";
import { PageHeader } from "@/components/shell/PageHeader";
import { Resolved } from "@/components/shell/Resolved";
import type { SearchParams } from "@/lib/list-filters";
import { deliveryListParams } from "@/server/delivery-list";
import { historyDb } from "@/server/history-binding";
import { loadable } from "@/server/loadable-query";
import { listDeliveries } from "@/server/queries/deliveries";

export const metadata: Metadata = { title: "Deliveries" };

interface Props {
	searchParams: Promise<SearchParams>;
}

/** `/deliveries`: the delivery log, newest first, filtered by status from the query string and paged with `before`.
 *  The table shows its loading state while D1 answers. */
export default async function DeliveriesPage(props: Props) {
	const params = deliveryListParams(await props.searchParams);
	const db = await historyDb();
	const deliveries = loadable("DeliveriesPage:listDeliveries", {}, () => listDeliveries(db, params.filter));
	return (
		<>
			<PageHeader title="Deliveries" />
			<DeliveryFilters form={params.form} isFiltered={params.isFiltered} />
			<Suspense fallback={<DeliveryTable state={{ status: "loading" }} form={params.form} isFiltered={params.isFiltered} />}>
				<Resolved value={deliveries}>
					{(state) => <DeliveryTable state={state} form={params.form} isFiltered={params.isFiltered} />}
				</Resolved>
			</Suspense>
		</>
	);
}
