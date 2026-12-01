import type { Telemetry } from "../index.ts";
import { orderStatusForCommand } from "../orders-rules.ts";
import { staleFlight, stepFlight, summarizeFlight, flightStatement } from "./flights.ts";
import type { FlightRow, OpenFlight } from "./flights.ts";
import { SAMPLE_COLUMNS, sampleStatement, toSampleRow } from "./sample.ts";
import type { SampleRow } from "./sample.ts";
import { FLUSH_MS, KEEP_MS, RETRY_MS, copyPending, nextAlarmDelay } from "./sink.ts";
import type { FlushResult, HistorySink, HistoryStatement } from "./sink.ts";

export const SAMPLE_BATCH = 200;
const FLIGHT_BATCH = 50, MESSAGE_BATCH = 100, EVENT_BATCH = 100;

/** One step in a command's life: a snapshot of its row at the time its status changed. */
export interface CommandEvent { seq: number; command_id: string; ts: number; action: string; pad: string | null;
  args: string | null; status: string; reason: string | null }
/** The interface as a type, so SQL rows can be read into it. */
type EventRow = { [K in keyof CommandEvent]: CommandEvent[K] };
type LocalMessage = { ts: number; sev: number; text: string };

/** A local flights row: the D1 columns plus how far the copy has got (0 nothing, 1 open row, 2 closed row). */
type LocalFlight = { [K in keyof FlightRow]: FlightRow[K] } & { copied: number };

const FLIGHT_COLUMNS = `id TEXT PRIMARY KEY, started_at INTEGER NOT NULL, ended_at INTEGER, end_observed INTEGER,
  duration_s REAL, sample_count INTEGER, max_height_m REAL, max_ground_speed_ms REAL, distance_m REAL,
  batt_pct_start REAL, batt_pct_end REAL, mah_used REAL, min_batt_v REAL, gps_worst_quality TEXT,
  command_id TEXT, start_lat REAL, start_lon REAL, end_lat REAL, end_lon REAL,
  copied INTEGER NOT NULL DEFAULT 0`;

/** Local tables of one drone object: meta, samples (the D1 columns) and flights. */
export function ensureDroneHistory(sql: SqlStorage): void {
  sql.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
  const columns = SAMPLE_COLUMNS.map((c) => (c.name === "ts" ? "ts INTEGER PRIMARY KEY" : `${c.name} ${c.type}`));
  sql.exec(`CREATE TABLE IF NOT EXISTS samples (${columns.join(", ")})`);
  sql.exec(`CREATE TABLE IF NOT EXISTS flights (${FLIGHT_COLUMNS})`);
  sql.exec(`CREATE TABLE IF NOT EXISTS command_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, command_id TEXT NOT NULL,
    ts INTEGER NOT NULL, action TEXT NOT NULL, pad TEXT, args TEXT, status TEXT NOT NULL, reason TEXT,
    synced INTEGER NOT NULL DEFAULT 0, forwarded INTEGER NOT NULL DEFAULT 0)`);
}

/** Adds the copy flag to the messages table, which index.ts creates. */
export function ensureMessageSync(sql: SqlStorage): void {
  try { sql.exec("ALTER TABLE messages ADD COLUMN synced INTEGER NOT NULL DEFAULT 0"); } catch { /* already there */ }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Runs history work that sits on a command or telemetry POST: a failure is logged and returns `fallback`, so the
 * POST keeps its normal reply. */
function contained<T>(fn: string, what: string, context: Record<string, string>, fallback: T, work: () => T): T {
  try {
    return work();
  } catch (e) {
    console.error(`[History:${fn}] ${what} — ${JSON.stringify({ ...context, error: errorText(e) })}`);
    return fallback;
  }
}

/** Records the current state of a command row as one step. A step that can move an order waits to be forwarded.
 * Never throws. */
export function recordCommandEvent(sql: SqlStorage, commandId: string, now: number): void {
  contained("recordCommandEvent", "step not recorded", { command: commandId }, undefined, () => {
    const status = sql.exec<{ status: string }>("SELECT status FROM commands WHERE id = ?", commandId).toArray()[0]?.status;
    if (status === undefined) return;
    sql.exec(`INSERT INTO command_events (command_id, ts, action, pad, args, status, reason, synced, forwarded)
      SELECT id, ?, action, pad, args, status, reason, 0, ? FROM commands WHERE id = ?`,
      now, orderStatusForCommand(status) === null ? 1 : 0, commandId);
  });
}

/** The newest command step number, or 0. A change of this number means a status changed. Never throws. */
export function lastCommandEventSeq(sql: SqlStorage, droneId: string): number {
  return contained("lastCommandEventSeq", "step number not read", { drone: droneId }, 0,
    () => sql.exec<{ n: number | null }>("SELECT max(seq) AS n FROM command_events").one().n ?? 0);
}

/** Never throws. */
export function rememberDroneId(sql: SqlStorage, id: string): void {
  contained("rememberDroneId", "drone id not stored", { drone: id }, undefined, () => {
    sql.exec("INSERT INTO meta (k, v) VALUES ('drone_id', ?) ON CONFLICT (k) DO NOTHING", id);
  });
}

function metaValue(sql: SqlStorage, key: string): string | null {
  return sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = ?", key).toArray()[0]?.v ?? null;
}

export function droneIdOf(sql: SqlStorage): string | null {
  return metaValue(sql, "drone_id");
}

function cursorOf(sql: SqlStorage): number {
  return Number(metaValue(sql, "samples_cursor") ?? 0);
}

function newFlightId(): string {
  return `flt_${Date.now().toString(36)}${crypto.randomUUID().slice(0, 6)}`;
}

/** The open flight and the time of its newest sample with a drone link, read from storage. */
function openFlightOf(sql: SqlStorage): OpenFlight | null {
  const open = sql.exec<{ id: string; started_at: number }>(
    "SELECT id, started_at FROM flights WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1").toArray()[0];
  if (!open) return null;
  const last = sql.exec<{ ts: number }>("SELECT ts FROM samples WHERE link = 1 ORDER BY ts DESC LIMIT 1").toArray()[0];
  return { id: open.id, lastLinkAt: last?.ts ?? open.started_at };
}

export function hasOpenFlight(sql: SqlStorage): boolean {
  return sql.exec("SELECT 1 FROM flights WHERE ended_at IS NULL LIMIT 1").toArray().length > 0;
}

function closeFlight(sql: SqlStorage, id: string, endedAt: number, observed: boolean): void {
  // ts >= the flight's start keeps this a primary-key range scan, not a scan of the whole table
  const rows = sql.exec<SampleRow>(`SELECT * FROM samples WHERE ts >= (SELECT started_at FROM flights WHERE id = ?)
    AND flight_id = ? AND link = 1 ORDER BY ts`, id, id).toArray();
  const { id: _id, ...summary } = summarizeFlight(id, rows, endedAt, observed);
  const names = Object.keys(summary);
  sql.exec(`UPDATE flights SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE id = ?`, ...Object.values(summary), id);
}

/** Closes the open flight when the drone link has been silent for too long. */
export function closeStaleFlight(sql: SqlStorage, now: number): void {
  const stale = staleFlight(openFlightOf(sql), now);
  if (stale) closeFlight(sql, stale.id, stale.endedAt, false);
}

/** Writes one telemetry POST to the local tables and opens or closes the flight. Synchronous on purpose. Never throws. */
export function recordSample(sql: SqlStorage, droneId: string, t: Telemetry, now: number): void {
  contained("recordSample", "sample not recorded", { drone: droneId }, undefined, () => writeSample(sql, t, now));
}

function writeSample(sql: SqlStorage, t: Telemetry, now: number): void {
  const step = stepFlight(openFlightOf(sql), { ts: now, link: t.link !== false, armed: t.armed === true }, newFlightId);
  if (step.stale) closeFlight(sql, step.stale.id, step.stale.endedAt, false);
  if (step.opened) sql.exec("INSERT INTO flights (id, started_at) VALUES (?, ?)", step.opened, now);
  if (step.store) {
    const row = toSampleRow(t, now, step.flightId);
    sql.exec(
      `INSERT OR REPLACE INTO samples (${SAMPLE_COLUMNS.map((c) => c.name).join(", ")}) VALUES (${SAMPLE_COLUMNS.map(() => "?").join(", ")})`,
      ...SAMPLE_COLUMNS.map((c) => row[c.name]));
  }
  if (step.closed) closeFlight(sql, step.closed, now, true);
}

/** Arms the alarm after a telemetry POST: at once when a command status changed, else in FLUSH_MS unless one is set.
 * Never throws. */
export async function armHistoryAlarm(storage: DurableObjectStorage, droneId: string, isStatusChanged: boolean,
  now: number): Promise<void> {
  try {
    if (isStatusChanged) await storage.setAlarm(Date.now());
    else if ((await storage.getAlarm()) === null) await storage.setAlarm(now + FLUSH_MS);
  } catch (e) {
    console.error(`[History:armHistoryAlarm] alarm not set — ${JSON.stringify({ drone: droneId, error: errorText(e) })}`);
  }
}

async function copySamples(sql: SqlStorage, droneId: string, sink: HistorySink): Promise<number> {
  return copyPending(
    () => sql.exec<SampleRow>("SELECT * FROM samples WHERE ts > ? ORDER BY ts LIMIT ?", cursorOf(sql), SAMPLE_BATCH).toArray(),
    (rows): HistoryStatement[] => [
      { sql: "INSERT OR IGNORE INTO drones (id, first_seen_at) VALUES (?, ?)", params: [droneId, Number(rows[0].ts)] },
      ...rows.map((r) => sampleStatement(droneId, r)),
    ],
    sink,
    (rows) => {
      sql.exec("INSERT OR REPLACE INTO meta (k, v) VALUES ('samples_cursor', ?)", String(rows[rows.length - 1].ts));
    },
  );
}

/** A flight is pending while its copied state (0, 1, 2) is below its current state (open 1, closed 2). */
function stateOf(f: LocalFlight): number {
  return f.ended_at === null ? 1 : 2;
}

async function copyFlights(sql: SqlStorage, droneId: string, sink: HistorySink): Promise<number> {
  return copyPending(
    () => sql.exec<LocalFlight>(
      "SELECT * FROM flights WHERE copied < CASE WHEN ended_at IS NULL THEN 1 ELSE 2 END ORDER BY started_at LIMIT ?",
      FLIGHT_BATCH).toArray(),
    (rows) => rows.map((f) => flightStatement(droneId, f)),
    sink,
    // The flight can change while D1 answers: record the state that was copied, not the state now.
    (rows) => { for (const f of rows) sql.exec("UPDATE flights SET copied = MAX(copied, ?) WHERE id = ?", stateOf(f), f.id); },
  );
}

async function copyMessages(sql: SqlStorage, droneId: string, sink: HistorySink): Promise<number> {
  return copyPending(
    () => sql.exec<LocalMessage>("SELECT ts, sev, text FROM messages WHERE synced = 0 ORDER BY ts LIMIT ?", MESSAGE_BATCH).toArray(),
    (rows): HistoryStatement[] => rows.map((m) => ({
      sql: "INSERT OR IGNORE INTO messages (drone_id, ts, text, severity) VALUES (?, ?, ?, ?)",
      params: [droneId, m.ts, m.text, m.sev] })),
    sink,
    (rows) => { for (const m of rows) sql.exec("UPDATE messages SET synced = 1 WHERE ts = ? AND text = ?", m.ts, m.text); },
  );
}

async function copyCommandEvents(sql: SqlStorage, droneId: string, sink: HistorySink): Promise<number> {
  return copyPending(
    () => sql.exec<EventRow>(
      "SELECT seq, command_id, ts, action, pad, args, status, reason FROM command_events WHERE synced = 0 ORDER BY seq LIMIT ?",
      EVENT_BATCH).toArray(),
    (rows): HistoryStatement[] => rows.map((e) => ({
      sql: "INSERT OR IGNORE INTO command_events (drone_id, seq, command_id, ts, action, pad, args, status, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      params: [droneId, e.seq, e.command_id, e.ts, e.action, e.pad, e.args, e.status, e.reason] })),
    sink,
    (rows) => { for (const e of rows) sql.exec("UPDATE command_events SET synced = 1 WHERE seq = ?", e.seq); },
  );
}

/** Hands each step that was not forwarded yet to `forward`, oldest first; a step is marked only after it went through. */
async function forwardCommandEvents(sql: SqlStorage, forward: (e: CommandEvent) => Promise<void>): Promise<number> {
  const rows = sql.exec<EventRow>(
    "SELECT seq, command_id, ts, action, pad, args, status, reason FROM command_events WHERE forwarded = 0 ORDER BY seq LIMIT ?",
    EVENT_BATCH).toArray();
  for (const e of rows) {
    await forward(e);
    sql.exec("UPDATE command_events SET forwarded = 1 WHERE seq = ?", e.seq);
  }
  return rows.length;
}

/** A drone flush also says whether the forward stage failed, so a D1 failure does not hold the forward back. */
export interface DroneFlushResult extends FlushResult { forwardFailed: boolean }

/** Forwards command steps, then copies samples after the cursor, flights, messages and command steps. The stages do not
 * depend on each other. Never throws: a failed stage is logged and reported. */
export async function flushDroneHistory(
  sql: SqlStorage, droneId: string, sink: HistorySink, forward: (e: CommandEvent) => Promise<void>,
): Promise<DroneFlushResult> {
  const result: DroneFlushResult = { failed: false, forwardFailed: false };
  const stages: [string, () => Promise<number>][] = [
    ["forward", () => forwardCommandEvents(sql, forward)],
    ["samples", () => copySamples(sql, droneId, sink)],
    ["flights", () => copyFlights(sql, droneId, sink)],
    ["messages", () => copyMessages(sql, droneId, sink)],
    ["command_events", () => copyCommandEvents(sql, droneId, sink)],
  ];
  for (const [stage, copy] of stages) {
    try {
      await copy();
    } catch (e) {
      result.failed = true;
      if (stage === "forward") result.forwardFailed = true;
      console.error(`[History:flushDroneHistory] copy failed — ${JSON.stringify({ drone: droneId, stage, error: e instanceof Error ? e.message : String(e) })}`);
    }
  }
  return result;
}

/** Deletes local rows that are older than 24 h and already copied. */
export function pruneDroneHistory(sql: SqlStorage, now: number): void {
  sql.exec("DELETE FROM samples WHERE ts < ? AND ts <= ?", now - KEEP_MS, cursorOf(sql));
  sql.exec("DELETE FROM flights WHERE ended_at IS NOT NULL AND ended_at < ? AND copied = 2", now - KEEP_MS);
  sql.exec("DELETE FROM command_events WHERE ts < ? AND synced = 1 AND forwarded = 1", now - KEEP_MS);
}

/** True while a sample, flight, message or command step is not fully copied. Read from storage. */
export function hasPendingHistory(sql: SqlStorage): boolean {
  return sql.exec("SELECT 1 FROM samples WHERE ts > ? LIMIT 1", cursorOf(sql)).toArray().length > 0
    || sql.exec("SELECT 1 FROM flights WHERE copied < CASE WHEN ended_at IS NULL THEN 1 ELSE 2 END LIMIT 1").toArray().length > 0
    || sql.exec("SELECT 1 FROM messages WHERE synced = 0 LIMIT 1").toArray().length > 0
    || sql.exec("SELECT 1 FROM command_events WHERE synced = 0 OR forwarded = 0 LIMIT 1").toArray().length > 0;
}

/** True while a command step has not reached the order object yet. Read from storage. */
function hasUnforwardedSteps(sql: SqlStorage): boolean {
  return sql.exec("SELECT 1 FROM command_events WHERE forwarded = 0 LIMIT 1").toArray().length > 0;
}

/** One alarm run: close a stale flight, copy to D1, prune every 60th run, plan the next run. Always re-arms on an error. */
export async function runHistoryAlarm(
  storage: DurableObjectStorage, sink: HistorySink, forward: (e: CommandEvent) => Promise<void>, run: number,
): Promise<void> {
  const sql = storage.sql;
  try {
    const now = Date.now();
    closeStaleFlight(sql, now);
    const droneId = droneIdOf(sql);
    const flushed = droneId === null ? null : await flushDroneHistory(sql, droneId, sink, forward);
    if (run % 60 === 0) pruneDroneHistory(sql, now);
    // With no drone id the forward did not run, so it counts as failed: the at-once rule needs a forward that worked.
    const delay = nextAlarmDelay({ failed: flushed?.failed ?? false, forwardFailed: flushed?.forwardFailed ?? true,
      unforwarded: hasUnforwardedSteps(sql), pending: droneId !== null && hasPendingHistory(sql), openFlight: hasOpenFlight(sql) });
    if (delay !== null) await storage.setAlarm(Date.now() + delay);
  } catch (e) {
    console.error(`[History:runHistoryAlarm] alarm run failed — ${JSON.stringify({ error: e instanceof Error ? e.message : String(e) })}`);
    await storage.setAlarm(Date.now() + RETRY_MS);
  }
}
