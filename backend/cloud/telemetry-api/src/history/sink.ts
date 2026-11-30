export const RETRY_MS = 10_000, KEEP_MS = 24 * 3600_000;

export interface FlushResult { pending: boolean; failed: boolean }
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
