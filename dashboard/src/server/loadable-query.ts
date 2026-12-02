import type { Loadable } from "../lib/loadable.ts";

/** Runs one history query for a page: its result as a ready value, or an error value when it throws.
 *  The failure is logged as `[where] Query failed — {context, reason}`; context must hold no secret and no row data. */
export async function loadable<T>(
	where: string,
	context: Readonly<Record<string, string | number>>,
	query: () => Promise<T>,
): Promise<Loadable<T>> {
	try {
		return { status: "ready", data: await query() };
	} catch (error: unknown) {
		const reason = error instanceof Error ? error.message : "unknown";
		console.error(`[${where}] Query failed — ${JSON.stringify({ ...context, reason })}`);
		return { status: "error" };
	}
}
