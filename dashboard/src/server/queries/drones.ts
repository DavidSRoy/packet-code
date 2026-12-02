import type { HistoryDb } from "../history-db.ts";

export interface DroneSummary {
	id: string;
	first_seen_at: number;
	open_flight_id: string | null;
	open_flight_started_at: number | null;
	last_flight_at: number | null;
}

const SELECT_DRONES = `SELECT d.id, d.first_seen_at,
  (SELECT f.id FROM flights f WHERE f.drone_id = d.id AND f.ended_at IS NULL ORDER BY f.started_at DESC LIMIT 1) AS open_flight_id,
  (SELECT f.started_at FROM flights f WHERE f.drone_id = d.id AND f.ended_at IS NULL ORDER BY f.started_at DESC LIMIT 1) AS open_flight_started_at,
  (SELECT max(f.started_at) FROM flights f WHERE f.drone_id = d.id) AS last_flight_at
FROM drones d`;

export async function listDrones(db: HistoryDb): Promise<DroneSummary[]> {
	const { results } = await db.prepare(`${SELECT_DRONES} ORDER BY d.id`).bind().all<DroneSummary>();
	return results;
}

export async function getDrone(db: HistoryDb, id: string): Promise<DroneSummary | null> {
	const { results } = await db.prepare(`${SELECT_DRONES} WHERE d.id = ?1`).bind(id).all<DroneSummary>();
	return results[0] ?? null;
}
