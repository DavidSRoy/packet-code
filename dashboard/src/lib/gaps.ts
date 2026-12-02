export const INTERNET_GAP_MS = 3000;

export interface Gap {
	kind: "radio" | "internet";
	from: number;
	to: number;
}

/** radio: a run of samples with link 0, from the first to the last of the run.
 *  internet: two neighbouring samples more than INTERNET_GAP_MS apart. Input is in ts order.
 *  Gaps are ordered by from; a radio gap comes before an internet gap that starts at the same ts. */
export function findGaps(samples: { ts: number; link: number }[]): Gap[] {
	const radio: Gap[] = [];
	const internet: Gap[] = [];
	let runStart: number | null = null;
	let runEnd = 0;
	for (let i = 0; i < samples.length; i++) {
		const sample = samples[i];
		if (sample.link === 0) {
			if (runStart === null) runStart = sample.ts;
			runEnd = sample.ts;
		} else if (runStart !== null) {
			radio.push({ kind: "radio", from: runStart, to: runEnd });
			runStart = null;
		}
		const previous = samples[i - 1];
		if (previous !== undefined && sample.ts - previous.ts > INTERNET_GAP_MS) {
			internet.push({ kind: "internet", from: previous.ts, to: sample.ts });
		}
	}
	if (runStart !== null) radio.push({ kind: "radio", from: runStart, to: runEnd });

	const gaps = [...radio, ...internet];
	gaps.sort((a, b) => a.from - b.from || (a.kind === b.kind ? 0 : a.kind === "radio" ? -1 : 1));
	return gaps;
}
