import { test } from "node:test";
import assert from "node:assert/strict";
import { commandStepText } from "../src/lib/command-step.ts";

function step(action: string, pad: string | null, status: string, reason: string | null = null) {
	return { action, pad, status, reason };
}

test("a command step is the action, the pad, a colon and the status word", () => {
	assert.equal(commandStepText(step("goto", "uplace", "done")), "goto uplace: done");
	assert.equal(commandStepText(step("hold", null, "accepted")), "hold: accepted");
});

test("a reason follows in brackets", () => {
	assert.equal(commandStepText(step("goto", "uplace", "failed", "battery under 60%")), "goto uplace: failed (battery under 60%)");
	assert.equal(commandStepText(step("hold", null, "failed", "")), "hold: failed");
});

test("every status reads as its approved word", () => {
	const statuses = ["queued", "delivered", "accepted", "rejected", "in_progress", "holding", "returning", "done", "failed", "stopped_by_pilot", "expired", "superseded"];
	assert.deepEqual(
		statuses.map((status) => commandStepText(step("goto", "qfc", status))),
		[
			"goto qfc: queued",
			"goto qfc: sent to the laptop",
			"goto qfc: accepted",
			"goto qfc: rejected",
			"goto qfc: in progress",
			"goto qfc: holding",
			"goto qfc: returning",
			"goto qfc: done",
			"goto qfc: failed",
			"goto qfc: stopped by the pilot",
			"goto qfc: expired",
			"goto qfc: replaced by a newer command",
		],
	);
});

test("a status that is not in the table, or names an object member, is shown as sent", () => {
	assert.equal(commandStepText(step("goto", "qfc", "warp")), "goto qfc: warp");
	for (const status of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
		assert.equal(commandStepText(step("hold", null, status)), `hold: ${status}`);
	}
});
