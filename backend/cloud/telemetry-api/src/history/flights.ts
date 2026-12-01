import type { SampleRow } from "./sample.ts";
import type { HistoryStatement } from "./sink.ts";

/** A flight with no drone link for this long ended unobserved. */
export const STALE_FLIGHT_MS = 600_000;

export interface OpenFlight { id: string; lastLinkAt: number }

export interface FlightStep {
  stale: { id: string; endedAt: number } | null;
  opened: string | null;
  closed: string | null;
  flightId: string | null;
  store: boolean;
}

export function staleFlight(open: OpenFlight | null, now: number): { id: string; endedAt: number } | null {
  if (!open || now - open.lastLinkAt < STALE_FLIGHT_MS) return null;
  return { id: open.id, endedAt: open.lastLinkAt };
}

/** Decides what one incoming sample does to the open flight. */
export function stepFlight(
  open: OpenFlight | null,
  s: { ts: number; link: boolean; armed: boolean },
  newId: () => string,
): FlightStep {
  const stale = staleFlight(open, s.ts);
  const current = stale ? null : open;
  if (current) {
    return { stale, opened: null, closed: s.link && !s.armed ? current.id : null, flightId: current.id, store: true };
  }
  if (!s.link) return { stale, opened: null, closed: null, flightId: null, store: false };
  if (!s.armed) return { stale, opened: null, closed: null, flightId: null, store: true };
  const opened = newId();
  return { stale, opened, closed: null, flightId: opened, store: true };
}

export interface FlightRow {
  id: string; started_at: number; ended_at: number | null; end_observed: number | null;
  duration_s: number | null; sample_count: number | null; max_height_m: number | null;
  max_ground_speed_ms: number | null; distance_m: number | null; batt_pct_start: number | null;
  batt_pct_end: number | null; mah_used: number | null; min_batt_v: number | null;
  gps_worst_quality: string | null; command_id: string | null;
  start_lat: number | null; start_lon: number | null; end_lat: number | null; end_lon: number | null;
}

const EARTH_RADIUS_M = 6_371_000;
const GPS_RANK = ["good", "poor", "bad"];

function num(v: string | number | null | undefined): number | null {
  return typeof v === "number" ? v : null;
}
function text(v: string | number | null | undefined): string | null {
  return typeof v === "string" ? v : null;
}
const TRIP_ACTIVE = ["starting", "uploading", "enroute", "landing", "holding", "returning"];
const FLYTO_ACTIVE = ["starting", "taking_off", "enroute", "landing"];

/** The command id of a row's trip or fly-to, or null unless its state is one of `active`. */
function activeId(state: string | number | null | undefined, id: string | number | null | undefined, active: string[]): string | null {
  const s = text(state);
  return s !== null && active.includes(s) ? text(id) : null;
}
function nums(rows: SampleRow[], col: "height_m" | "batt_v" | "batt_pct" | "batt_mah"): number[] {
  return rows.map((r) => num(r[col])).filter((v) => v !== null);
}

/** The largest (sign 1) or smallest (sign -1) value, or null for none. A loop: a long flight would exceed a spread's argument limit. */
function extreme(values: number[], sign: 1 | -1): number | null {
  let best: number | null = null;
  for (const v of values) if (best === null || v * sign > best * sign) best = v;
  return best;
}

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** rows: the flight's samples with link = 1, oldest first. */
export function summarizeFlight(id: string, rows: SampleRow[], endedAt: number, observed: boolean): FlightRow {
  const startedAt = num(rows[0]?.ts) ?? endedAt;

  const fixes = rows.flatMap((r) => {
    const lat = num(r.lat);
    const lon = num(r.lon);
    return lat !== null && lon !== null ? [{ lat, lon }] : [];
  });
  let distance = 0;
  for (let i = 1; i < fixes.length; i++) {
    distance += haversineM(fixes[i - 1].lat, fixes[i - 1].lon, fixes[i].lat, fixes[i].lon);
  }

  const speeds = rows.flatMap((r) => {
    const vn = num(r.vn_ms);
    const ve = num(r.ve_ms);
    return vn !== null && ve !== null ? [Math.hypot(vn, ve)] : [];
  });
  const heights = nums(rows, "height_m");
  const volts = nums(rows, "batt_v");
  const pcts = nums(rows, "batt_pct");
  const mahs = nums(rows, "batt_mah");

  let worst = -1;
  for (const r of rows) worst = Math.max(worst, GPS_RANK.indexOf(text(r.gps_quality) ?? ""));

  // The laptop keeps a finished trip's or fly-to's id, so an id counts only while its state is active.
  let commandId: string | null = null;
  for (const r of rows) {
    commandId = activeId(r.trip_state, r.trip_command_id, TRIP_ACTIVE) ?? activeId(r.flyto_state, r.flyto_command_id, FLYTO_ACTIVE);
    if (commandId !== null) break;
  }

  return {
    id,
    started_at: startedAt,
    ended_at: endedAt,
    end_observed: observed ? 1 : 0,
    duration_s: (endedAt - startedAt) / 1000,
    sample_count: rows.length,
    max_height_m: extreme(heights, 1),
    max_ground_speed_ms: extreme(speeds, 1),
    distance_m: distance,
    batt_pct_start: pcts[0] ?? null,
    batt_pct_end: pcts[pcts.length - 1] ?? null,
    mah_used: mahs.length ? mahs[mahs.length - 1] - mahs[0] : null,
    min_batt_v: extreme(volts, -1),
    gps_worst_quality: worst >= 0 ? GPS_RANK[worst] : null,
    command_id: commandId,
    start_lat: fixes[0]?.lat ?? null,
    start_lon: fixes[0]?.lon ?? null,
    end_lat: fixes[fixes.length - 1]?.lat ?? null,
    end_lon: fixes[fixes.length - 1]?.lon ?? null,
  };
}

export function flightStatement(droneId: string, f: FlightRow): HistoryStatement {
  return {
    sql: "INSERT OR REPLACE INTO flights (id, drone_id, started_at, ended_at, end_observed, duration_s, sample_count, " +
      "max_height_m, max_ground_speed_ms, distance_m, batt_pct_start, batt_pct_end, mah_used, min_batt_v, " +
      "gps_worst_quality, command_id, start_lat, start_lon, end_lat, end_lon) VALUES (" +
      Array.from({ length: 20 }, () => "?").join(", ") + ")",
    params: [f.id, droneId, f.started_at, f.ended_at, f.end_observed, f.duration_s, f.sample_count,
      f.max_height_m, f.max_ground_speed_ms, f.distance_m, f.batt_pct_start, f.batt_pct_end, f.mah_used, f.min_batt_v,
      f.gps_worst_quality, f.command_id, f.start_lat, f.start_lon, f.end_lat, f.end_lon],
  };
}
