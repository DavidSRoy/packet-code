import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { commandStepText } from "@/lib/command-step";
import { formatClockUtc } from "@/lib/format";
import type { Loadable } from "@/lib/loadable";
import type { CommandStep } from "@/server/queries/deliveries";

interface Props {
	state: Loadable<readonly CommandStep[]>;
}

/** The steps of the order's command, in order: the time, then what the step says. */
export function CommandStepsPanel(props: Props) {
	if (props.state.status === "loading") {
		return (
			<Panel label="Command steps">
				<StateBox variant="loading" text="Loading the delivery…" />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label="Command steps">
				<StateBox variant="error" text="Could not load the delivery." />
			</Panel>
		);
	}
	const steps = props.state.data;
	if (steps.length === 0) {
		return (
			<Panel label="Command steps">
				<StateBox variant="empty" text="No command was sent for this delivery." />
			</Panel>
		);
	}
	return (
		<Panel label="Command steps">
			<ul className="msgs is-steps">
				{steps.map((step) => (
					<li key={step.seq}>
						<span className="t">{formatClockUtc(step.ts)} UTC</span>
						<span>{commandStepText(step)}</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}
