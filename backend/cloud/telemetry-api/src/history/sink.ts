export const RETRY_MS = 10_000, KEEP_MS = 24 * 3600_000, FLUSH_MS = 5_000;

export interface FlushResult { failed: boolean }

/** What one alarm run left behind. `forwardFailed` and `unforwarded` are for the drone object's command steps. */
export interface AlarmOutcome {
  failed: boolean; forwardFailed: boolean; unforwarded: boolean; pending: boolean; openFlight: boolean;
}

/** Milliseconds until the next alarm, or null for none. A command step that still has to reach its order goes at once
 * unless the forward itself failed: the forward does not wait on D1. */
export function nextAlarmDelay(o: AlarmOutcome): number | null {
  if (o.unforwarded && !o.forwardFailed) return 0;
  if (o.failed) return RETRY_MS;
  if (o.pending) return 0;
  return o.openFlight ? FLUSH_MS : null;
}

export interface HistoryStatement { sql: string; params: (string | number | null)[] }
export interface HistorySink { write(statements: HistoryStatement[]): Promise<void> }

/** One db.batch() per write; D1 runs a batch as a single transaction. */
export function d1Sink(db: D1Database): HistorySink {
  return {
    async write(statements) {
      await db.batch(statements.map((s) => db.prepare(s.sql).bind(...s.params)));
    },
  };
}

/** Copies one batch. Returns the number of rows copied; 0 means nothing was pending. */
export async function copyPending<T>(
  read: () => T[],
  toStatements: (rows: T[]) => HistoryStatement[],
  sink: HistorySink,
  done: (rows: T[]) => void,
): Promise<number> {
  const rows = read();
  if (rows.length === 0) return 0;
  await sink.write(toStatements(rows));
  done(rows);
  return rows.length;
}
