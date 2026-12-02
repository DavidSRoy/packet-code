// The slice of D1 the dashboard reads through. D1Database satisfies it structurally.
export interface HistoryDb {
	prepare(sql: string): {
		bind(...values: (string | number | null)[]): {
			all<T>(): Promise<{ results: T[] }>;
		};
	};
}
