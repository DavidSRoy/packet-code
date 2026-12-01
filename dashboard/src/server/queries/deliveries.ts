import type { HistoryDb } from "../history-db.ts";
import { type FlightRow, PAGE_SIZE, SELECT_FLIGHTS } from "./flights.ts";
import { pageOf } from "./paging.ts";

export interface DeliveryItem {
	name: string;
	qty: number;
}

export interface DeliveryPlan {
	route_path: number[][] | null;
	length_m: number | null;
	est_time_s: number | null;
}

export interface Delivery {
	id: string;
	status: string;
	items: DeliveryItem[];
	pickup: string;
	dropoff: string;
	drone_id: string | null;
	command_id: string | null;
	reason: string | null;
	plan: DeliveryPlan | null;
	created_at: number;
	updated_at: number;
	deleted_at: number | null;
}

export interface OrderEvent {
	seq: number;
	ts: number;
	status: string;
	source: string;
	reason: string | null;
}

export interface CommandStep {
	seq: number;
	ts: number;
	status: string;
	reason: string | null;
	action: string;
	pad: string | null;
}

// An orders row as D1 returns it: items and flight_plan are still JSON text.
interface OrderRow {
	id: string;
	status: string;
	items: string;
	pickup: string;
	dropoff: string;
	drone_id: string | null;
	command_id: string | null;
	reason: string | null;
	flight_plan: string | null;
	created_at: number;
	updated_at: number;
	deleted_at: number | null;
}

/** A delivery in the list, with the time of its last step. `updated_at` is not that time: a deletion and a
 *  dispatch edit move it without a status step. Null before the order is delivered, failed or cancelled. */
export interface DeliveryListRow extends Delivery {
	last_step_at: number | null;
}

type OrderListRow = OrderRow & { last_step_at: number | null };

// The first step of the order's last run of its current status, as collapseSteps counts steps: the earliest event
// with that status after the last event with another one.
const LAST_STEP_AT = `CASE WHEN o.status IN ('delivered', 'failed', 'cancelled') THEN
  (SELECT MIN(e.ts) FROM order_events e WHERE e.order_id = o.id AND e.status = o.status
     AND e.seq > COALESCE((SELECT MAX(p.seq) FROM order_events p WHERE p.order_id = o.id AND p.status <> o.status), 0))
END`;

export const SQL = {
	getDelivery: "SELECT * FROM orders o WHERE o.id = ?1",
	deliveryEvents: "SELECT seq, ts, status, source, reason FROM order_events WHERE order_id = ?1 ORDER BY seq",
	deliveryFlight: `${SELECT_FLIGHTS} WHERE f.command_id = ?1 ORDER BY f.started_at LIMIT 1`,
	commandSteps: "SELECT seq, ts, status, reason, action, pad FROM command_events WHERE command_id = ?1 ORDER BY seq",
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(text: string | null): unknown {
	if (text === null) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

function isItem(value: unknown): value is DeliveryItem {
	return isRecord(value) && typeof value.name === "string" && typeof value.qty === "number";
}

function isRoutePath(value: unknown): value is number[][] {
	return (
		Array.isArray(value) &&
		value.every((point) => Array.isArray(point) && point.every((coordinate) => typeof coordinate === "number"))
	);
}

function numberOrNull(value: unknown): number | null {
	return typeof value === "number" ? value : null;
}

export function parseItems(text: string): DeliveryItem[] {
	const parsed = parseJson(text);
	return Array.isArray(parsed) && parsed.every(isItem) ? parsed : [];
}

export function parsePlan(text: string | null): DeliveryPlan | null {
	const parsed = parseJson(text);
	if (!isRecord(parsed)) return null;
	return {
		route_path: isRoutePath(parsed.route_path) ? parsed.route_path : null,
		length_m: numberOrNull(parsed.length_m),
		est_time_s: numberOrNull(parsed.est_time_s),
	};
}

function toDelivery(row: OrderRow): Delivery {
	return {
		id: row.id,
		status: row.status,
		items: parseItems(row.items),
		pickup: row.pickup,
		dropoff: row.dropoff,
		drone_id: row.drone_id,
		command_id: row.command_id,
		reason: row.reason,
		plan: parsePlan(row.flight_plan),
		created_at: row.created_at,
		updated_at: row.updated_at,
		deleted_at: row.deleted_at,
	};
}

export async function listDeliveries(
	db: HistoryDb,
	f: { status: string | null; before: number | null },
): Promise<{ rows: DeliveryListRow[]; nextBefore: number | null }> {
	const clauses: string[] = [];
	const values: (string | number)[] = [];
	if (f.status !== null) {
		clauses.push("o.status = ?");
		values.push(f.status);
	}
	if (f.before !== null) {
		clauses.push("o.created_at < ?");
		values.push(f.before);
	}
	const where = clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
	const sql = `SELECT o.*, ${LAST_STEP_AT} AS last_step_at FROM orders o${where} ORDER BY o.created_at DESC LIMIT ${PAGE_SIZE + 1}`;
	const { results } = await db.prepare(sql).bind(...values).all<OrderListRow>();
	const page = pageOf(results, PAGE_SIZE, (row) => row.created_at);
	return { rows: page.rows.map((row) => ({ ...toDelivery(row), last_step_at: row.last_step_at })), nextBefore: page.nextBefore };
}

export async function getDelivery(db: HistoryDb, id: string): Promise<Delivery | null> {
	const { results } = await db.prepare(SQL.getDelivery).bind(id).all<OrderRow>();
	const row = results[0];
	return row === undefined ? null : toDelivery(row);
}

export async function deliveryEvents(db: HistoryDb, orderId: string): Promise<OrderEvent[]> {
	const { results } = await db.prepare(SQL.deliveryEvents).bind(orderId).all<OrderEvent>();
	return results;
}

export async function deliveryFlight(db: HistoryDb, commandId: string): Promise<FlightRow | null> {
	const { results } = await db.prepare(SQL.deliveryFlight).bind(commandId).all<FlightRow>();
	return results[0] ?? null;
}

export async function commandSteps(db: HistoryDb, commandId: string): Promise<CommandStep[]> {
	const { results } = await db.prepare(SQL.commandSteps).bind(commandId).all<CommandStep>();
	return results;
}
