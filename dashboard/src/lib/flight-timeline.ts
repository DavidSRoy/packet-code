import type { Gap } from "./gaps.ts";
import { tripStateLabel } from "./labels.ts";

export interface LaneSegment {
	/** null where the samples carry no value: drawn as no data. */
	value: string | null;
	from: number;
	to: number;
}

/** Runs of equal values, missing values included as their own runs. A run ends where the next one starts;
 *  the last one ends at `end`, or at its own start when `end` is earlier. Input is in ts order. */
export function laneSegments(samples: readonly { ts: number; value: string | null }[], end: number): LaneSegment[] {
	const runs: LaneSegment[] = [];
	for (const sample of samples) {
		const current = runs[runs.length - 1];
		if (current !== undefined && current.value === sample.value) continue;
		if (current !== undefined) current.to = sample.ts;
		runs.push({ value: sample.value, from: sample.ts, to: sample.ts });
	}
	const last = runs[runs.length - 1];
	if (last !== undefined) last.to = Math.max(last.from, end);
	return runs;
}

export interface Change {
	ts: number;
	text: string;
}

interface ChangeInput {
	samples: readonly { ts: number; mode: string | null; trip_state: string | null }[];
	gaps: readonly Gap[];
	messages: readonly { ts: number; text: string }[];
	endedAt: number | null;
}

const GAP_NAMES: Readonly<Record<Gap["kind"], string>> = { radio: "Radio gap", internet: "Internet gap" };

/** The text view of the timeline lanes: every mode and trip change, message, gap and the end, in time order. */
export function changeList(input: ChangeInput): Change[] {
	const changes: Change[] = [];
	let mode: string | null = null;
	let trip: string | null = null;
	for (const sample of input.samples) {
		const isModeChange = sample.mode !== null && sample.mode !== mode;
		const isTripChange = sample.trip_state !== null && sample.trip_state !== trip;
		const parts: string[] = [];
		if (isModeChange && sample.mode !== null) {
			mode = sample.mode;
			parts.push(`Mode ${sample.mode}.`);
		}
		if (isTripChange && sample.trip_state !== null) {
			trip = sample.trip_state;
			parts.push(`Trip: ${tripStateLabel(sample.trip_state)}.`);
		}
		if (parts.length > 0) changes.push({ ts: sample.ts, text: parts.join(" ") });
	}
	for (const message of input.messages) {
		changes.push({ ts: message.ts, text: `Message: ${message.text.trim().replace(/\.+$/, "")}.` });
	}
	for (const gap of input.gaps) {
		const seconds = Math.round((gap.to - gap.from) / 1000);
		changes.push({ ts: gap.from, text: `${GAP_NAMES[gap.kind]} starts. Lasts ${seconds} s.` });
	}
	if (input.endedAt !== null) changes.push({ ts: input.endedAt, text: "Flight ends." });
	// Array.prototype.sort is stable, so equal times keep the order above.
	return changes.sort((a, b) => a.ts - b.ts);
}
