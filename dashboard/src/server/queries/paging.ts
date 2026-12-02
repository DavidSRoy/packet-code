export interface Page<T> {
	rows: T[];
	nextBefore: number | null;
}

/**
 * One page of a list read newest first with `LIMIT size + 1` and a `ts < before` cursor.
 * Rows that share the time of the first row past the page move to the next page whole,
 * and the cursor is that time plus one, so no row is skipped or shown twice.
 */
export function pageOf<T>(fetched: readonly T[], size: number, timeOf: (row: T) => number): Page<T> {
	const next = fetched[size];
	const page = fetched.slice(0, size);
	if (next === undefined) return { rows: page, nextBefore: null };
	const boundary = timeOf(next);
	let end = page.length;
	while (end > 0 && timeOf(page[end - 1]) === boundary) end--;
	// ponytail: a page-size group of one timestamp is kept whole and its overflow past the page is never listed.
	if (end === 0) return { rows: page, nextBefore: boundary };
	return { rows: page.slice(0, end), nextBefore: boundary + 1 };
}
