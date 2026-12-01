import type { HistoryDb } from "../history-db.ts";

export const PAGE_SIZE = 50;
export const SAMPLE_LIMIT = 20000;

export interface FlightFilter {
	droneId: string | null;
	from: number | null;
	to: number | null;
	before: number | null;
}

export interface FlightRow {
	id: string;
	drone_id: string;
	started_at: number;
	ended_at: number | null;
	end_observed: number | null;
	duration_s: number | null;
	sample_count: number | null;
	max_height_m: number | null;
	max_ground_speed_ms: number | null;
	distance_m: number | null;
	batt_pct_start: number | null;
	batt_pct_end: number | null;
	mah_used: number | null;
	min_batt_v: number | null;
	gps_worst_quality: string | null;
	command_id: string | null;
	start_lat: number | null;
	start_lon: number | null;
	end_lat: number | null;
	end_lon: number | null;
	order_id: string | null;
}

export interface FlightSample {
	ts: number;
	link: number;
	lat: number | null;
	lon: number | null;
	height_m: number | null;
	vn_ms: number | null;
	ve_ms: number | null;
	batt_pct: number | null;
	batt_v: number | null;
	batt_a: number | null;
	gps_quality: string | null;
	gps_hacc_m: number | null;
	mode: string | null;
	trip_state: string | null;
	radio_gnd_db: number | null;
	radio_gnd_noise_dbm: number | null;
	radio_air_db: number | null;
	radio_air_noise_dbm: number | null;
}

export interface FlightMessage {
	ts: number;
	severity: number;
	text: string;
}

export const SELECT_FLIGHTS = `SELECT f.*, (SELECT o.id FROM orders o WHERE o.command_id = f.command_id) AS order_id
FROM flights f`;

export const SQL = {
	getFlight: `${SELECT_FLIGHTS} WHERE f.id = ?1`,
	latestFlightOf: `${SELECT_FLIGHTS} WHERE f.drone_id = ?1 ORDER BY f.started_at DESC LIMIT 1`,
	flightSamples: `SELECT ts, link, lat, lon, height_m, vn_ms, ve_ms, batt_pct, batt_v, batt_a, gps_quality, gps_hacc_m, mode,
  trip_state, radio_gnd_db, radio_gnd_noise_dbm, radio_air_db, radio_air_noise_dbm
FROM samples WHERE flight_id = ?1 ORDER BY ts LIMIT ${SAMPLE_LIMIT + 1}`,
	flightMessages: "SELECT ts, severity, text FROM messages WHERE drone_id = ?1 AND ts >= ?2 AND ts <= ?3 ORDER BY ts",
} as const;

export async function listFlights(db: HistoryDb, f: FlightFilter): Promise<{ rows: FlightRow[]; nextBefore: number | null }> {
	const clauses: string[] = [];
	const values: (string | number)[] = [];
	if (f.droneId !== null) {
		clauses.push("f.drone_id = ?");
		values.push(f.droneId);
	}
	if (f.from !== null) {
		clauses.push("f.started_at >= ?");
		values.push(f.from);
	}
	if (f.to !== null) {
		clauses.push("f.started_at < ?");
		values.push(f.to);
	}
	if (f.before !== null) {
		clauses.push("f.started_at < ?");
		values.push(f.before);
	}
	const where = clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
	const sql = `${SELECT_FLIGHTS}${where} ORDER BY f.started_at DESC LIMIT ${PAGE_SIZE + 1}`;
	const { results } = await db.prepare(sql).bind(...values).all<FlightRow>();
	const rows = results.slice(0, PAGE_SIZE);
	const last = rows[rows.length - 1];
	const nextBefore = results.length > PAGE_SIZE && last !== undefined ? last.started_at : null;
	return { rows, nextBefore };
}

export async function getFlight(db: HistoryDb, id: string): Promise<FlightRow | null> {
	const { results } = await db.prepare(SQL.getFlight).bind(id).all<FlightRow>();
	return results[0] ?? null;
}

export async function latestFlightOf(db: HistoryDb, droneId: string): Promise<FlightRow | null> {
	const { results } = await db.prepare(SQL.latestFlightOf).bind(droneId).all<FlightRow>();
	return results[0] ?? null;
}

export async function flightSamples(db: HistoryDb, flightId: string): Promise<{ rows: FlightSample[]; isTruncated: boolean }> {
	const { results } = await db.prepare(SQL.flightSamples).bind(flightId).all<FlightSample>();
	return { rows: results.slice(0, SAMPLE_LIMIT), isTruncated: results.length > SAMPLE_LIMIT };
}

export async function flightMessages(db: HistoryDb, droneId: string, from: number, to: number): Promise<FlightMessage[]> {
	const { results } = await db.prepare(SQL.flightMessages).bind(droneId, from, to).all<FlightMessage>();
	return results;
}
