import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { HistoryDb } from "../src/server/history-db.ts";

const MIGRATIONS = "../../backend/cloud/telemetry-api/migrations/";
const MIGRATION_FILES = ["0001_history.sql", "0002_dashboard_indexes.sql"];

function readLocal(path: string): string {
	return readFileSync(new URL(path, import.meta.url), "utf8");
}

function openMigrated(): DatabaseSync {
	const sqlite = new DatabaseSync(":memory:");
	for (const file of MIGRATION_FILES) sqlite.exec(readLocal(MIGRATIONS + file));
	return sqlite;
}

function openSeeded(): DatabaseSync {
	const sqlite = openMigrated();
	sqlite.exec(readLocal("./seed.sql"));
	return sqlite;
}

// The query functions state the row shape they select; the database only returns objects.
function isRows<T>(rows: unknown[]): rows is T[] {
	return rows.every((row) => typeof row === "object" && row !== null);
}

// node:sqlite rows have a null prototype; D1 rows are plain objects.
function toPlain(row: Record<string, unknown>): Record<string, unknown> {
	return { ...row };
}

function wrap(sqlite: DatabaseSync): HistoryDb {
	return {
		prepare: (sql) => ({
			bind: (...values) => ({
				all: <T>() => {
					const rows = sqlite.prepare(sql).all(...values).map(toPlain);
					if (!isRows<T>(rows)) return Promise.reject(new TypeError("[sqlite-db:all] A row is not an object — {}"));
					return Promise.resolve({ results: rows });
				},
			}),
		}),
	};
}

export function openEmptyDb(): HistoryDb {
	return wrap(openMigrated());
}

/** A migrated database holding only the rows the given SQL inserts. */
export function openDbWith(sql: string): HistoryDb {
	const sqlite = openMigrated();
	sqlite.exec(sql);
	return wrap(sqlite);
}

export function openSeededDb(): HistoryDb {
	return wrap(openSeeded());
}

// The EXPLAIN QUERY PLAN detail lines of a statement on the seeded schema, joined by newlines.
export function plan(sql: string): string {
	const rows = openSeeded().prepare(`EXPLAIN QUERY PLAN ${sql}`).all();
	return rows.map((row) => String(row.detail)).join("\n");
}
