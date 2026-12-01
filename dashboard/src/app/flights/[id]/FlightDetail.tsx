import { Suspense } from "react";
import { DeliveryLink } from "@/components/flight/DeliveryLink";
import { FlightCharts } from "@/components/flight/FlightCharts";
import { FlightHeader } from "@/components/flight/FlightHeader";
import { FlightLayout } from "@/components/flight/FlightLayout";
import { FlightPathMap } from "@/components/flight/FlightPathMap";
import { FlightSummary } from "@/components/flight/FlightSummary";
import { MessageList } from "@/components/flight/MessageList";
import { ModeTripTimeline } from "@/components/flight/ModeTripTimeline";
import { Resolved } from "@/components/shell/Resolved";
import { mapLoadable } from "@/lib/loadable";
import { flightPanels } from "@/server/flight-panels";
import { historyDb } from "@/server/history-binding";
import type { FlightRow } from "@/server/queries/flights";

interface Props {
	flight: FlightRow;
}

const LOADING = { status: "loading" } as const;

/** Every panel of one flight. The samples are read once and shared by the path, the timeline and the charts;
 *  each panel waits in its own Suspense, so one failed query leaves the rest of the page. */
export async function FlightDetail(props: Props) {
	const flight = props.flight;
	// Not awaited: each panel streams in when its query resolves.
	const { samples, delivery, messages } = flightPanels(await historyDb(), flight);
	const isInFlight = flight.ended_at === null;
	const ready = { status: "ready", data: flight } as const;

	return (
		<FlightLayout
			header={<FlightHeader flight={flight} />}
			notice={
				<Suspense fallback={null}>
					<Resolved value={samples}>
						{(state) =>
							state.status === "ready" && state.data.isTruncated ? (
								<p className="state small mt-6">This flight has more than 20,000 samples. The path and the charts show the first 20,000.</p>
							) : null
						}
					</Resolved>
				</Suspense>
			}
			path={
				<Suspense fallback={<FlightPathMap variant="flight" state={LOADING} startedAt={flight.started_at} isInFlight={isInFlight} />}>
					<Resolved value={Promise.all([samples, delivery])}>
						{([track, linked]) => {
							// The filed route comes from the linked delivery's plan; without it the flown path still draws.
							const order = linked.status === "ready" ? linked.data : null;
							const routePath = order?.plan?.route_path ?? null;
							const route = order === null || routePath === null ? null : { orderId: order.id, points: routePath };
							const state = mapLoadable(track, (data) => ({ path: data.track.path, route }));
							return <FlightPathMap variant="flight" state={state} startedAt={flight.started_at} isInFlight={isInFlight} />;
						}}
					</Resolved>
				</Suspense>
			}
			summary={<FlightSummary state={ready} />}
			delivery={
				<Suspense fallback={<DeliveryLink state={LOADING} />}>
					<Resolved value={delivery}>{(state) => <DeliveryLink state={state} />}</Resolved>
				</Suspense>
			}
			timeline={
				<Suspense fallback={<ModeTripTimeline state={LOADING} />}>
					<Resolved value={Promise.all([samples, messages])}>
						{([track, sent]) => (
							<ModeTripTimeline
								state={mapLoadable(track, (data) => ({
									startedAt: flight.started_at,
									endedAt: flight.ended_at,
									samples: data.track.timeline,
									gaps: data.track.gaps,
									// Failed messages show their error in the Messages panel; the lanes still draw.
									messages: sent.status === "ready" ? sent.data : [],
								}))}
							/>
						)}
					</Resolved>
				</Suspense>
			}
			charts={
				<Suspense fallback={<FlightCharts state={LOADING} />}>
					<Resolved value={samples}>
						{(track) => (
							<FlightCharts
								state={mapLoadable(track, (data) => ({
									startedAt: flight.started_at,
									endedAt: flight.ended_at,
									samples: data.track.charts,
									gaps: data.track.gaps,
								}))}
							/>
						)}
					</Resolved>
				</Suspense>
			}
			messages={
				<Suspense fallback={<MessageList state={LOADING} variant={{ kind: "flight", startedAt: flight.started_at }} />}>
					<Resolved value={messages}>
						{(state) => <MessageList state={state} variant={{ kind: "flight", startedAt: flight.started_at }} />}
					</Resolved>
				</Suspense>
			}
		/>
	);
}
