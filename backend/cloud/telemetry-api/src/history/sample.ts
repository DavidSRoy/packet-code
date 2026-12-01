import type { Telemetry } from "../index.ts";
import type { HistoryStatement } from "./sink.ts";

/** Radio link quality from the laptop (ground and air radio, dB over noise). */
export interface Radio {
  gnd_db: number | null; gnd_noise: number | null; air_db: number | null;
  air_noise: number | null; rxerrors: number | null; age_s: number | null;
}

const RADIO_KEYS = ["gnd_db", "gnd_noise", "air_db", "air_noise", "rxerrors", "age_s"] as const;

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}
function flag(v: unknown): number | null {
  return typeof v === "boolean" ? (v ? 1 : 0) : null;
}

export function cleanRadio(v: unknown): Radio | null {
  if (!v || typeof v !== "object") return null;
  const get = (k: string): unknown => Object.entries(v).find(([name]) => name === k)?.[1];
  const [gnd_db, gnd_noise, air_db, air_noise, rxerrors, age_s] = RADIO_KEYS.map((k) => num(get(k)));
  return { gnd_db, gnd_noise, air_db, air_noise, rxerrors, age_s };
}

/** The samples table columns after drone_id, in table order. */
export const SAMPLE_COLUMNS = [
  { name: "ts", type: "INTEGER" }, { name: "laptop_ts", type: "INTEGER" }, { name: "flight_id", type: "TEXT" },
  { name: "link", type: "INTEGER" }, { name: "lat", type: "REAL" }, { name: "lon", type: "REAL" },
  { name: "lat_fc", type: "REAL" }, { name: "lon_fc", type: "REAL" }, { name: "alt_msl_m", type: "REAL" },
  { name: "height_m", type: "REAL" }, { name: "vn_ms", type: "REAL" }, { name: "ve_ms", type: "REAL" },
  { name: "vd_ms", type: "REAL" }, { name: "hdg_deg", type: "REAL" }, { name: "yaw_deg", type: "REAL" },
  { name: "roll_deg", type: "REAL" }, { name: "pitch_deg", type: "REAL" }, { name: "mode", type: "TEXT" },
  { name: "armed", type: "INTEGER" }, { name: "batt_v", type: "REAL" }, { name: "batt_a", type: "REAL" },
  { name: "batt_pct", type: "REAL" }, { name: "batt_mah", type: "REAL" }, { name: "gps_fix", type: "INTEGER" },
  { name: "sats", type: "INTEGER" }, { name: "gps_quality", type: "TEXT" }, { name: "gps_hacc_m", type: "REAL" },
  { name: "gps_hdop", type: "REAL" }, { name: "pos_filtered", type: "INTEGER" }, { name: "rc_ok", type: "INTEGER" },
  { name: "rc_rssi", type: "INTEGER" }, { name: "kill_switch_on", type: "INTEGER" },
  { name: "backend_switch_on", type: "INTEGER" }, { name: "trip_state", type: "TEXT" },
  { name: "trip_command_id", type: "TEXT" }, { name: "trip_item", type: "INTEGER" },
  { name: "trip_items", type: "INTEGER" }, { name: "flyto_state", type: "TEXT" },
  { name: "flyto_command_id", type: "TEXT" }, { name: "radio_gnd_db", type: "REAL" },
  { name: "radio_gnd_noise_dbm", type: "REAL" }, { name: "radio_air_db", type: "REAL" },
  { name: "radio_air_noise_dbm", type: "REAL" }, { name: "radio_rxerrors", type: "INTEGER" },
  { name: "box_id", type: "INTEGER" }, { name: "box_tags", type: "INTEGER" }, { name: "box_x_m", type: "REAL" },
  { name: "box_y_m", type: "REAL" }, { name: "box_z_m", type: "REAL" }, { name: "box_yaw_deg", type: "REAL" },
] as const;

export type SampleColumn = typeof SAMPLE_COLUMNS[number]["name"];
export type SampleRow = Record<SampleColumn, string | number | null>;

/** One telemetry POST as a samples row. Without a drone link only ts, laptop_ts, flight_id and link are set. */
export function toSampleRow(t: Telemetry, receivedAt: number, flightId: string | null): SampleRow {
  const linked = t.link !== false;
  const s: Telemetry = linked ? t : { ts: t.ts };
  const mission = s.autonomy?.mission;
  const box = s.box_camera?.box;
  const noFix = s.lat === 0 && s.lon === 0;
  return {
    ts: receivedAt, laptop_ts: t.ts, flight_id: flightId, link: linked ? 1 : 0,
    lat: noFix ? null : num(s.lat), lon: noFix ? null : num(s.lon),
    lat_fc: num(s.lat_fc), lon_fc: num(s.lon_fc), alt_msl_m: num(s.alt_msl), height_m: num(s.height),
    vn_ms: num(s.vn), ve_ms: num(s.ve), vd_ms: num(s.vd), hdg_deg: num(s.hdg), yaw_deg: num(s.yaw),
    roll_deg: num(s.roll), pitch_deg: num(s.pitch),
    mode: str(s.mode), armed: flag(s.armed),
    batt_v: num(s.batt_v), batt_a: num(s.batt_a), batt_pct: num(s.batt_pct), batt_mah: num(s.batt_mah),
    gps_fix: num(s.gps_fix), sats: num(s.sats), gps_quality: str(s.gps_q),
    gps_hacc_m: num(s.gps_hacc), gps_hdop: num(s.gps_hdop), pos_filtered: flag(s.pos_filtered),
    rc_ok: flag(s.rc_ok), rc_rssi: num(s.rssi), kill_switch_on: flag(s.sd_stop), backend_switch_on: flag(s.sa_on),
    trip_state: str(mission?.state), trip_command_id: str(mission?.cmd_id),
    trip_item: num(mission?.item), trip_items: num(mission?.items),
    flyto_state: str(s.flyto?.state), flyto_command_id: str(s.flyto?.cmd_id),
    radio_gnd_db: num(s.radio?.gnd_db), radio_gnd_noise_dbm: num(s.radio?.gnd_noise),
    radio_air_db: num(s.radio?.air_db), radio_air_noise_dbm: num(s.radio?.air_noise),
    radio_rxerrors: num(s.radio?.rxerrors),
    box_id: num(box?.id), box_tags: num(box?.ntags),
    box_x_m: num(box?.drone_m?.[0]), box_y_m: num(box?.drone_m?.[1]), box_z_m: num(box?.drone_m?.[2]),
    box_yaw_deg: num(box?.yaw_deg),
  };
}

const COLUMN_LIST = ["drone_id", ...SAMPLE_COLUMNS.map((c) => c.name)].join(", ");
const PLACEHOLDERS = Array.from({ length: SAMPLE_COLUMNS.length + 1 }, () => "?").join(", ");

/** Inserting the same (drone_id, ts) twice is a no-op, so a copy can run again safely. */
export function sampleStatement(droneId: string, row: SampleRow): HistoryStatement {
  return {
    sql: `INSERT OR IGNORE INTO samples (${COLUMN_LIST}) VALUES (${PLACEHOLDERS})`,
    params: [droneId, ...SAMPLE_COLUMNS.map((c) => row[c.name])],
  };
}
