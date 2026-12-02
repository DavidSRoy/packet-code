import { INTERNET_GAP_MS } from "./gaps.ts";

export interface ChartPoint {
	t: number;
	v: number | null;
}

export interface PlotPoint {
	t: number;
	v: number;
}

/** The runs of a line: consecutive points with a value. A missing value ends a run. */
export function chartRuns(points: readonly ChartPoint[]): PlotPoint[][] {
	const runs: PlotPoint[][] = [];
	let current: PlotPoint[] = [];
	for (const point of points) {
		if (point.v === null) {
			if (current.length > 0) runs.push(current);
			current = [];
			continue;
		}
		current.push({ t: point.t, v: point.v });
	}
	if (current.length > 0) runs.push(current);
	return runs;
}

/** One value per sample, in ts order. Where two neighbouring samples are further apart than an internet gap,
 *  a missing value is added at the earlier one, so the line breaks there even when both sides have values. */
export function seriesPoints<S extends { ts: number }>(samples: readonly S[], pick: (sample: S) => number | null): ChartPoint[] {
	const points: ChartPoint[] = [];
	for (let i = 0; i < samples.length; i++) {
		const sample = samples[i];
		const previous = samples[i - 1];
		if (previous !== undefined && sample.ts - previous.ts > INTERNET_GAP_MS) points.push({ t: previous.ts, v: null });
		const value = pick(sample);
		points.push({ t: sample.ts, v: value !== null && Number.isFinite(value) ? value : null });
	}
	return points;
}

/** The smallest and largest value across several series, or null when none has a value. A loop, not a spread
 *  into Math.min, so a long flight cannot overflow the call stack. */
export function pointsExtent(pointSets: readonly (readonly ChartPoint[])[]): { min: number; max: number } | null {
	let min = Infinity;
	let max = -Infinity;
	for (const points of pointSets) {
		for (const point of points) {
			if (point.v === null) continue;
			if (point.v < min) min = point.v;
			if (point.v > max) max = point.v;
		}
	}
	return min === Infinity ? null : { min, max };
}

/** Positions (0 to 100, top down) for labels centred on `tops`, at least `minGap` apart and at least `edge`
 *  from either end: pushed down past each other, then up from the bottom when the last one would leave the plot. */
export function placeLabels(tops: readonly number[], minGap: number, edge: number): number[] {
	const placed = [...tops].sort((a, b) => a - b).map((top) => Math.min(100 - edge, Math.max(edge, top)));
	for (let i = 1; i < placed.length; i++) placed[i] = Math.max(placed[i], placed[i - 1] + minGap);
	const last = placed.length - 1;
	if (last >= 0) placed[last] = Math.min(placed[last], 100 - edge);
	for (let i = last - 1; i >= 0; i--) placed[i] = Math.min(placed[i], placed[i + 1] - minGap);
	return placed;
}

/** The time span a flight's panels share: its start to its end, or to its last sample while it is open. */
export function flightDomain(startedAt: number, endedAt: number | null, samples: readonly { ts: number }[]): { from: number; to: number } {
	const lastTs = samples.length > 0 ? samples[samples.length - 1].ts : startedAt;
	return { from: startedAt, to: Math.max(startedAt, endedAt ?? lastTs) };
}

/** Where `t` sits in the domain, 0 to 100. */
export function toPercent(t: number, domain: { from: number; to: number }): number {
	const span = domain.to - domain.from;
	if (span <= 0) return 0;
	return Math.min(100, Math.max(0, ((t - domain.from) / span) * 100));
}

const NICE_FACTORS = [1, 2, 2.5, 5, 10] as const;

function niceStep(raw: number): number {
	const magnitude = 10 ** Math.floor(Math.log10(raw));
	for (const factor of NICE_FACTORS) {
		if (factor * magnitude >= raw) return factor * magnitude;
	}
	return 10 * magnitude;
}

/** Round y ticks, at most about `maxTicks`, from at or below `lo` to at or above `hi`. */
export function niceTicks(lo: number, hi: number, maxTicks = 4): number[] {
	let low = Math.min(lo, hi);
	let high = Math.max(lo, hi);
	if (low === high) {
		if (low === 0) return [0, 1];
		low -= 1;
		high += 1;
	}
	const step = niceStep((high - low) / (maxTicks - 1));
	const start = Math.floor(low / step) * step;
	const end = Math.ceil(high / step) * step;
	const ticks: number[] = [];
	for (let i = 0; start + i * step <= end + step / 1e6; i++) {
		ticks.push(Number((start + i * step).toFixed(10)));
	}
	return ticks;
}

const TIME_STEPS_S = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400] as const;
const MAX_TIME_INTERVALS = 8;

export interface TimeTick {
	ms: number;
	/** Every other tick; hidden on narrow screens. */
	isMinor: boolean;
}

/** Ticks on a time axis that starts at 0 and runs `durationMs`, at a round step. */
export function timeTicks(durationMs: number): TimeTick[] {
	if (!(durationMs > 0)) return [{ ms: 0, isMinor: false }];
	const seconds = durationMs / 1000;
	const step = TIME_STEPS_S.find((s) => seconds / s <= MAX_TIME_INTERVALS) ?? Math.ceil(seconds / MAX_TIME_INTERVALS);
	const ticks: TimeTick[] = [];
	for (let i = 0; i * step * 1000 <= durationMs; i++) {
		ticks.push({ ms: i * step * 1000, isMinor: i % 2 === 1 });
	}
	return ticks;
}
