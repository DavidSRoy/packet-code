import { wordFor } from "./labels.ts";

const COMMAND_STATUS_WORDS: Readonly<Record<string, string>> = {
	queued: "queued",
	delivered: "sent to the laptop",
	accepted: "accepted",
	rejected: "rejected",
	in_progress: "in progress",
	holding: "holding",
	returning: "returning",
	done: "done",
	failed: "failed",
	stopped_by_pilot: "stopped by the pilot",
	expired: "expired",
	superseded: "replaced by a newer command",
};

/** One command step as a sentence, shared by the log and the delivery page: the action, the pad when there is one,
 *  a colon, the status word, and the reason in brackets when there is one. A status without a word is shown as sent. */
export function commandStepText(step: { action: string; pad: string | null; status: string; reason: string | null }): string {
	const what = step.pad === null ? step.action : `${step.action} ${step.pad}`;
	const reason = step.reason === null || step.reason === "" ? "" : ` (${step.reason})`;
	return `${what}: ${wordFor(COMMAND_STATUS_WORDS, step.status)}${reason}`;
}
