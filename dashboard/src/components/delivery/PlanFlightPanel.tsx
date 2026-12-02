import Link from "next/link";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import type { Loadable } from "@/lib/loadable";
import type { PlanFlightFacts } from "@/server/delivery-page";

interface Props {
	state: Loadable<PlanFlightFacts>;
}

interface Field {
	label: string;
	value: string;
}

function Fields(props: { fields: readonly Field[] }) {
	return (
		<dl className="sum is-pair">
			{props.fields.map((field) => (
				<div key={field.label}>
					<dt className="lbl muted">{field.label}</dt>
					<dd className="num">{field.value}</dd>
				</div>
			))}
		</dl>
	);
}

/** The filed plan against the flight: length against distance, estimated against actual time. Without a plan or
 *  without a flight, the missing half says so and the other half stays. */
export function PlanFlightPanel(props: Props) {
	if (props.state.status === "loading") {
		return (
			<Panel label="Plan and flight">
				<StateBox variant="loading" text="Loading the delivery…" />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label="Plan and flight">
				<StateBox variant="error" text="Could not load the delivery." />
			</Panel>
		);
	}
	const { plan, flight } = props.state.data;
	const planFields: Field[] | null =
		plan === null ? null : [{ label: "Planned length", value: plan.length }, { label: "Planned time", value: plan.time }];
	const flightFields: Field[] | null =
		flight === null ? null : [{ label: "Flown distance", value: flight.distance }, { label: "Flight time", value: flight.time }];
	return (
		<Panel label="Plan and flight">
			{flight === null ? null : (
				<p className="small mb-3 font-bold">
					<Link href={`/flights/${encodeURIComponent(flight.id)}`}>Flight {flight.id}</Link>
				</p>
			)}
			{planFields !== null && flightFields !== null ? (
				// Length beside distance, and planned time beside flight time.
				<Fields fields={[planFields[0], flightFields[0], planFields[1], flightFields[1]]} />
			) : (
				<div className="flex flex-col gap-4">
					{planFields === null ? <StateBox variant="empty" text="No plan was filed for this delivery." /> : <Fields fields={planFields} />}
					{flightFields === null ? (
						<StateBox variant="empty" text="No flight is linked to this delivery yet." />
					) : (
						<Fields fields={flightFields} />
					)}
				</div>
			)}
		</Panel>
	);
}
