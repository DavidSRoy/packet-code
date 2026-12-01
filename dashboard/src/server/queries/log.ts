import type { HistoryDb } from "../history-db.ts";

export interface LogRow {
	kind: "message" | "command";
	drone_id: string;
	ts: number;
	severity: number | null;
	text: string;
	command_id: string | null;
	status: string | null;
}

// Severity runs 0 (emergency) to 7 (debug), so "at least warning" is maxSeverity 4.
// A severity filter hides command rows. `from` is inclusive, `to` and `before` are exclusive.
export interface LogFilter {
	droneId: string | null;
	maxSeverity: number | null;
	from: number | null;
	to: number | null;
	before: number | null;
}

export const LOG_PAGE = 100;

// A log row as the database returns it: kind is still a plain string.
interface RawLogRow extends Omit<LogRow, "kind"> {
	kind: string;
}

const MESSAGES = "SELECT 'message' AS kind, drone_id, ts, severity, text, NULL AS command_id, NULL AS status FROM messages";
const COMMANDS = "SELECT 'command', drone_id, ts, NULL, coalesce(reason, ''), command_id, status FROM command_events";

export const SQL = {
	messages: MESSAGES,
	commands: COMMANDS,
} as const;

function isKind(kind: string): kind is LogRow["kind"] {
	return kind === "message" || kind === "command";
}

function toLogRow(row: RawLogRow): LogRow {
	if (!isKind(row.kind)) throw new TypeError(`[queries/log:toLogRow] Unknown row kind — {"kind":"${row.kind}"}`);
	return { ...row, kind: row.kind };
}

// The WHERE clause and bound values for one half of the union. Command rows have no severity.
function half(f: LogFilter, isMessages: boolean): { where: string; values: (string | number)[] } {
	const clauses: string[] = [];
	const values: (string | number)[] = [];
	if (f.droneId !== null) {
		clauses.push("drone_id = ?");
		values.push(f.droneId);
	}
	if (f.maxSeverity !== null) {
		if (isMessages) {
			clauses.push("severity <= ?");
			values.push(f.maxSeverity);
		} else {
			clauses.push("0");
		}
	}
	if (f.from !== null) {
		clauses.push("ts >= ?");
		values.push(f.from);
	}
	if (f.to !== null) {
		clauses.push("ts < ?");
		values.push(f.to);
	}
	if (f.before !== null) {
		clauses.push("ts < ?");
		values.push(f.before);
	}
	return { where: clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "", values };
}

export async function listLog(db: HistoryDb, f: LogFilter): Promise<{ rows: LogRow[]; nextBefore: number | null }> {
	const messages = half(f, true);
	const commands = half(f, false);
	const sql = `${SQL.messages}${messages.where} UNION ALL ${SQL.commands}${commands.where} ORDER BY ts DESC, kind LIMIT ${LOG_PAGE + 1}`;
	const { results } = await db.prepare(sql).bind(...messages.values, ...commands.values).all<RawLogRow>();
	const page = results.slice(0, LOG_PAGE).map(toLogRow);
	const last = page[page.length - 1];
	const nextBefore = results.length > LOG_PAGE && last !== undefined ? last.ts : null;
	return { rows: page, nextBefore };
}
