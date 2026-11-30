import type { FlightPlan, OrderRow } from "../index.ts";
import { ORDER_STATUS, tripMove } from "../orders-rules.ts";
import type { OrderStatus } from "../orders-rules.ts";
import { KEEP_MS, RETRY_MS, copyPending, nextAlarmDelay } from "./sink.ts";
import type { FlushResult, HistorySink, HistoryStatement } from "./sink.ts";

const EVENT_BATCH = 50;

export type OrderEventSource = "api" | "dispatch" | "trip";

/** A local order_events row: the whole order as it was after one change. */
type LocalOrderEvent = { seq: number; order_id: string; ts: number; source: string; deleted: number; status: string;
  items: string; pickup: string; dropoff: string; drone_id: string | null; command_id: string | null;
  reason: string | null; flight_plan: string | null; created_at: number };

/** The local trail of order changes. Each row carries the whole order, so a deleted order still copies. */
export function ensureOrderHistory(sql: SqlStorage): void {
  sql.exec(`CREATE TABLE IF NOT EXISTS order_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL,
    ts INTEGER NOT NULL, source TEXT NOT NULL, deleted INTEGER NOT NULL, status TEXT NOT NULL, items TEXT NOT NULL,
    pickup TEXT NOT NULL, dropoff TEXT NOT NULL, drone_id TEXT, command_id TEXT, reason TEXT, flight_plan TEXT,
    created_at INTEGER NOT NULL, synced INTEGER NOT NULL DEFAULT 0)`);
}

/** Records one change: the order as it is now (or as it was when deleted). Synchronous, so it joins the change's step. */
export function logOrderEvent(sql: SqlStorage, row: OrderRow, plan: FlightPlan | null,
  source: OrderEventSource, ts: number, deleted: boolean): void {
  sql.exec(`INSERT INTO order_events (order_id, ts, source, deleted, status, items, pickup, dropoff, drone_id,
    command_id, reason, flight_plan, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    row.id, ts, source, deleted ? 1 : 0, row.status, row.items, row.pickup, row.dropoff, row.drone_id,
    row.command_id, row.reason, plan ? JSON.stringify(plan) : null, row.created_at);
}

/** Asks for an alarm now unless one is already set. */
export async function armOrderAlarm(storage: DurableObjectStorage): Promise<void> {
  if ((await storage.getAlarm()) === null) await storage.setAlarm(Date.now());
}

/** Logs a change, then arms the alarm. The log is written before the first await. */
export async function recordOrderEvent(storage: DurableObjectStorage, row: OrderRow, plan: FlightPlan | null,
  source: OrderEventSource): Promise<void> {
  logOrderEvent(storage.sql, row, plan, source, Date.now(), false);
  await armOrderAlarm(storage);
}

function isNumberOrNull(v: unknown): v is number | null {
  return v === null || typeof v === "number";
}

/** True for an object with every field of a plan, each of the right type. */
function isFlightPlan(v: unknown): v is FlightPlan {
  return typeof v === "object" && v !== null
    && "order_id" in v && typeof v.order_id === "string"
    && "from" in v && typeof v.from === "string"
    && "to" in v && typeof v.to === "string"
    && "issued_at" in v && typeof v.issued_at === "string"
    && "drone_id" in v && (v.drone_id === null || typeof v.drone_id === "string")
    && "route_path" in v && (v.route_path === null || Array.isArray(v.route_path))
    && "length_m" in v && isNumberOrNull(v.length_m)
    && "est_time_s" in v && isNumberOrNull(v.est_time_s);
}

/** The flight plan filed for an order, or null when none is filed or the stored text is not a plan. */
export function filedPlan(sql: SqlStorage, orderId: string): FlightPlan | null {
  const r = sql.exec<{ plan: string }>("SELECT plan FROM flight_plans WHERE order_id = ?", orderId).toArray()[0];
  if (!r) return null;
  const plan: unknown = JSON.parse(r.plan);
  return isFlightPlan(plan) ? plan : null;
}

/** Logs the order as it is now as one event, then arms the alarm. Call straight after the change, with no await between. */
export async function trailOrder(storage: DurableObjectStorage, id: string, source: OrderEventSource): Promise<void> {
  const row = storage.sql.exec<OrderRow>("SELECT * FROM orders WHERE id = ?", id).toArray()[0];
  if (row) await recordOrderEvent(storage, row, filedPlan(storage.sql, id), source);
}

function isOrderStatus(s: string): s is OrderStatus {
  return ORDER_STATUS.some((x) => x === s);
}

/**
 * A command step reached the order that owns the command: moves the order when the move is legal, logs it as a trip
 * event at the step's time and arms the alarm. Returns whether the order moved. Safe to call twice with the same
 * arguments (the second call finds the order already moved), and fine for a command with no order.
 */
export async function applyCommandStatus(storage: DurableObjectStorage, commandId: string, cmdStatus: string,
  reason: string | null, ts: number): Promise<boolean> {
  const sql = storage.sql;
  const row = sql.exec<OrderRow>("SELECT * FROM orders WHERE command_id = ?", commandId).toArray()[0];
  if (!row || !isOrderStatus(row.status)) return false;
  const target = tripMove(row.status, cmdStatus);
  if (target === null) return false;
  const why = target === "failed" ? (reason ?? row.reason ?? "trip failed") : row.reason;
  sql.exec("UPDATE orders SET status = ?, reason = ?, updated_at = ? WHERE id = ?", target, why, ts, row.id);
  logOrderEvent(sql, { ...row, status: target, reason: why, updated_at: ts }, filedPlan(sql, row.id), "trip", ts, false);
  await armOrderAlarm(storage);
  return true;
}

function statementsOf(e: LocalOrderEvent): HistoryStatement[] {
  return [
    { sql: `INSERT OR REPLACE INTO orders (id, status, items, pickup, dropoff, drone_id, command_id, reason, flight_plan,
      created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [e.order_id, e.status, e.items, e.pickup, e.dropoff, e.drone_id, e.command_id, e.reason, e.flight_plan,
        e.created_at, e.ts, e.deleted === 1 ? e.ts : null] },
    { sql: "INSERT OR IGNORE INTO order_events (order_id, seq, ts, status, drone_id, command_id, reason, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      params: [e.order_id, e.seq, e.ts, e.status, e.drone_id, e.command_id, e.reason, e.source] },
  ];
}

/** Copies events in seq order, each as its order row and its step. Never throws: a failure is logged and reported. */
export async function flushOrderHistory(sql: SqlStorage, sink: HistorySink): Promise<FlushResult> {
  const result: FlushResult = { failed: false };
  try {
    await copyPending(
      () => sql.exec<LocalOrderEvent>("SELECT * FROM order_events WHERE synced = 0 ORDER BY seq LIMIT ?", EVENT_BATCH).toArray(),
      (rows) => rows.flatMap(statementsOf),
      sink,
      (rows) => { for (const e of rows) sql.exec("UPDATE order_events SET synced = 1 WHERE seq = ?", e.seq); },
    );
  } catch (e) {
    result.failed = true;
    console.error(`[History:flushOrderHistory] copy failed — ${JSON.stringify({ error: e instanceof Error ? e.message : String(e) })}`);
  }
  return result;
}

/** True while an event is not copied. Read from storage. */
export function hasPendingOrderEvents(sql: SqlStorage): boolean {
  return sql.exec("SELECT 1 FROM order_events WHERE synced = 0 LIMIT 1").toArray().length > 0;
}

const alarmRuns = new WeakMap<DurableObjectStorage, number>();

/** One alarm run: copy to D1, prune every 60th run, re-arm from storage. Always re-arms on an error. */
export async function runOrderAlarm(storage: DurableObjectStorage, sink: HistorySink): Promise<void> {
  const sql = storage.sql;
  const run = alarmRuns.get(storage) ?? 0;
  alarmRuns.set(storage, run + 1);
  try {
    const failed = (await flushOrderHistory(sql, sink)).failed;
    if (run % 60 === 0) sql.exec("DELETE FROM order_events WHERE ts < ? AND synced = 1", Date.now() - KEEP_MS);
    const delay = nextAlarmDelay({ failed, forwardFailed: false, unforwarded: false, pending: hasPendingOrderEvents(sql),
      openFlight: false });
    if (delay !== null) await storage.setAlarm(Date.now() + delay);
  } catch (e) {
    console.error(`[History:runOrderAlarm] alarm run failed — ${JSON.stringify({ error: e instanceof Error ? e.message : String(e) })}`);
    await storage.setAlarm(Date.now() + RETRY_MS);
  }
}
