import type { OrderEvent } from "../server/queries/deliveries.ts";

export interface Step {
	status: string;
	ts: number;
	source: string;
	reason: string | null;
	sincePreviousMs: number | null;
}

/** One step per run of equal status, taking the first event of the run. Input is in seq order. */
export function collapseSteps(events: OrderEvent[]): Step[] {
	const steps: Step[] = [];
	for (const event of events) {
		const previous = steps[steps.length - 1];
		if (previous !== undefined && previous.status === event.status) continue;
		steps.push({
			status: event.status,
			ts: event.ts,
			source: event.source,
			reason: event.reason,
			sincePreviousMs: previous === undefined ? null : event.ts - previous.ts,
		});
	}
	return steps;
}
