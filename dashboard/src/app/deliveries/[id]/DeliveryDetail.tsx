import { Suspense } from "react";
import { CommandStepsPanel } from "@/components/delivery/CommandStepsPanel";
import { DeliveryHeader } from "@/components/delivery/DeliveryHeader";
import { DeliveryLayout } from "@/components/delivery/DeliveryLayout";
import { PlanFlightPanel } from "@/components/delivery/PlanFlightPanel";
import { StepsPanel } from "@/components/delivery/StepsPanel";
import { FlightPathMap } from "@/components/flight/FlightPathMap";
import { Resolved } from "@/components/shell/Resolved";
import { mapLoadable } from "@/lib/loadable";
import { planFlightFacts, stepRows } from "@/server/delivery-page";
import { deliveryPanels } from "@/server/delivery-panels";
import { historyDb } from "@/server/history-binding";
import type { Delivery } from "@/server/queries/deliveries";

interface Props {
	delivery: Delivery;
}

const LOADING = { status: "loading" } as const;

/** Every panel of one delivery. The flown path is read once; each panel waits in its own Suspense, so one failed
 *  query leaves the rest of the page. */
export async function DeliveryDetail(props: Props) {
	const delivery = props.delivery;
	// Not awaited: each panel streams in when its query resolves.
	const { events, flight, path, commands } = deliveryPanels(await historyDb(), delivery);
	const routePoints = delivery.plan?.route_path ?? null;
	const route = routePoints === null ? null : { orderId: delivery.id, points: routePoints };

	return (
		<DeliveryLayout
			header={<DeliveryHeader delivery={delivery} />}
			steps={
				<Suspense fallback={<StepsPanel state={LOADING} />}>
					<Resolved value={events}>{(state) => <StepsPanel state={mapLoadable(state, stepRows)} />}</Resolved>
				</Suspense>
			}
			plan={
				<Suspense fallback={<PlanFlightPanel state={LOADING} />}>
					<Resolved value={flight}>
						{(state) => <PlanFlightPanel state={mapLoadable(state, (found) => planFlightFacts(delivery, found))} />}
					</Resolved>
				</Suspense>
			}
			route={
				<Suspense fallback={<FlightPathMap variant="delivery" state={LOADING} startedAt={0} isInFlight={false} />}>
					<Resolved value={path}>
						{(state) => (
							// The delivery map draws no time labels, so it needs no flight start.
							<FlightPathMap variant="delivery" state={mapLoadable(state, (points) => ({ path: points, route }))} fallbackRoute={route} startedAt={0} isInFlight={false} />
						)}
					</Resolved>
				</Suspense>
			}
			commands={
				<Suspense fallback={<CommandStepsPanel state={LOADING} />}>
					<Resolved value={commands}>{(state) => <CommandStepsPanel state={state} />}</Resolved>
				</Suspense>
			}
		/>
	);
}
