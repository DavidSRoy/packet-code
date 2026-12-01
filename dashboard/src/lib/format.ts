const MISSING = "—";

export function formatDuration(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds)) return MISSING;
	const total = Math.round(seconds);
	if (total < 60) return `${total} s`;
	if (total < 3600) {
		const minutes = Math.floor(total / 60);
		const rest = total % 60;
		return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
	}
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export function formatDistanceParts(metres: number | null): { value: string; unit: "m" | "km" } | null {
	if (metres === null || !Number.isFinite(metres)) return null;
	if (metres < 1000) return { value: `${Math.round(metres)}`, unit: "m" };
	return { value: (metres / 1000).toFixed(1), unit: "km" };
}

export function formatDistance(metres: number | null): string {
	const parts = formatDistanceParts(metres);
	return parts === null ? MISSING : `${parts.value} ${parts.unit}`;
}

export function formatPercentUsed(start: number | null, end: number | null): string {
	if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end)) return MISSING;
	return `${Math.max(0, Math.round(start - end))}%`;
}

// Times are shown in UTC, built from UTC getters so the output never depends on the machine's locale or zone.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function pad2(n: number): string {
	return n < 10 ? `0${n}` : `${n}`;
}

/** hh:mm:ss in UTC, for example `00:05:00`. */
export function formatClockUtc(ms: number): string {
	const d = new Date(ms);
	return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
}

/** d Mon yyyy in UTC, for example `1 Jan 1970`. */
export function formatDateUtc(ms: number): string {
	const d = new Date(ms);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Whole seconds since `startMs` as m:ss, or h:mm:ss from an hour on. A time before the start reads 0:00. */
export function formatSinceStart(ms: number, startMs: number): string {
	const total = Math.max(0, Math.floor((ms - startMs) / 1000));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = total % 60;
	return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${minutes}:${pad2(seconds)}`;
}

/** `1 drone`, `2 drones`. */
export function formatCount(n: number, singular: string, plural: string): string {
	return `${n} ${n === 1 ? singular : plural}`;
}

/** A number rounded to at most `maxDecimals` places, without trailing zeros. */
export function formatDecimal(value: number, maxDecimals: number): string {
	const factor = 10 ** maxDecimals;
	const rounded = Math.round(value * factor) / factor;
	return `${Object.is(rounded, -0) ? 0 : rounded}`;
}

/** The age line under the live status: seconds while online; once offline, seconds under a minute, minutes under
 *  an hour, hours under two days, then days. Each unit counts whole units passed. */
export function formatLiveAge(ageS: number, isOnline: boolean): string {
	if (isOnline) return `Updated ${ageS < 10 ? formatDecimal(ageS, 1) : Math.round(ageS)} s ago`;
	if (ageS < 60) return `Last update ${Math.floor(ageS)} s ago`;
	if (ageS < 3600) return `Last update ${Math.floor(ageS / 60)} min ago`;
	if (ageS < 48 * 3600) return `Last update ${Math.floor(ageS / 3600)} h ago`;
	return `Last update ${Math.floor(ageS / 86400)} days ago`;
}
