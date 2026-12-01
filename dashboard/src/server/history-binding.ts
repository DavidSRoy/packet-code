import { getCloudflareContext } from "@opennextjs/cloudflare";
import { connection } from "next/server";
import type { HistoryDb } from "./history-db.ts";

/** The D1 history database for this request. Waits for a request first, so a page never reads D1 at build time. */
export async function historyDb(): Promise<HistoryDb> {
	await connection();
	return getCloudflareContext().env.HISTORY;
}
