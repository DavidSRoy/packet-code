/** A page's search params as Next gives them. */
export type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WHOLE_MS = /^\d{1,15}$/;

/** The first value of a search param, trimmed; null when it is missing or blank. */
export function searchParam(value: string | string[] | undefined): string | null {
	const first = Array.isArray(value) ? value[0] : value;
	const text = first?.trim() ?? "";
	return text === "" ? null : text;
}

/** A `yyyy-mm-dd` date as the start of that day in UTC, in ms; null when it is not a real date. */
export function utcDayStart(text: string | null): number | null {
	const match = text === null ? null : DATE.exec(text);
	if (match === null) return null;
	const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
	const ms = Date.UTC(year, month - 1, day);
	const date = new Date(ms);
	const isSameDay = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
	return isSameDay ? ms : null;
}

/** The end of a `To` date: the start of the next day, so the list's `< to` includes the whole day. */
export function utcDayEnd(text: string | null): number | null {
	const start = utcDayStart(text);
	return start === null ? null : start + DAY_MS;
}

/** A paging cursor: a whole, non-negative number of ms; null otherwise. */
export function cursorParam(text: string | null): number | null {
	return text !== null && WHOLE_MS.test(text) ? Number(text) : null;
}

/** A list page's link with only the values that are set, in the order given. */
export function listHref(path: string, values: Readonly<Record<string, string | null>>): string {
	const query = new URLSearchParams();
	for (const [key, value] of Object.entries(values)) {
		if (value !== null) query.set(key, value);
	}
	const text = query.toString();
	return text === "" ? path : `${path}?${text}`;
}
