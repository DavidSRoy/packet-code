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

export interface Segment {
	value: string;
	from: number;
	to: number;
}

/** Runs of equal values of one field. Samples with a null value are skipped. A run ends at the ts of the next sample
 *  with a different value, or at its own last ts when it is the last run. */
export function segments(samples: { ts: number; value: string | null }[]): Segment[] {
	const runs: Segment[] = [];
	for (const sample of samples) {
		if (sample.value === null) continue;
		const current = runs[runs.length - 1];
		if (current !== undefined && current.value === sample.value) {
			current.to = sample.ts;
			continue;
		}
		if (current !== undefined) current.to = sample.ts;
		runs.push({ value: sample.value, from: sample.ts, to: sample.ts });
	}
	return runs;
}
