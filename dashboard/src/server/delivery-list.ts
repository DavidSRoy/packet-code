import { formatClockUtc, formatDateUtc, formatDuration } from "../lib/format.ts";
import { ORDER_STATUS_CODES } from "../lib/labels.ts";
import { type SearchParams, cursorParam, searchParam } from "../lib/list-filters.ts";
import type { DeliveryListRow } from "./queries/deliveries.ts";

export interface DeliveryListParams {
	filter: { status: string | null; before: number | null };
	/** The readable filter values, as the form shows them and the paging link keeps them. */
	form: { status: string | null };
	/** A status is set; the cursor alone is not a filter. */
	isFiltered: boolean;
}

/** `/deliveries` search params: `status` (one of the known statuses) and the `before` cursor.
 *  A value that cannot be read is ignored. */
export function deliveryListParams(params: SearchParams): DeliveryListParams {
	const text = searchParam(params.status);
	const status = text !== null && ORDER_STATUS_CODES.includes(text) ? text : null;
	return {
		filter: { status, before: cursorParam(searchParam(params.before)) },
		form: { status },
		isFiltered: status !== null,
	};
}

const MISSING = "—";
const ENDED_STATUSES: readonly string[] = ["delivered", "failed", "cancelled"];

/** A delivery's list cells as text. `totalTime` is the time from the order being placed to its last step, once the
 *  order is delivered, failed or cancelled. */
export function deliveryCells(row: DeliveryListRow) {
	return {
		created: `${formatDateUtc(row.created_at)}, ${formatClockUtc(row.created_at)} UTC`,
		items: row.items.length === 0 ? MISSING : row.items.map((item) => `${item.qty} × ${item.name}`).join(", "),
		route: `${row.pickup} → ${row.dropoff}`,
		totalTime: totalTime(row),
	};
}

function totalTime(row: DeliveryListRow): string {
	if (!ENDED_STATUSES.includes(row.status) || row.last_step_at === null) return MISSING;
	return formatDuration(Math.max(0, row.last_step_at - row.created_at) / 1000);
}
