import { test } from "node:test";
import assert from "node:assert/strict";
import { findGaps, INTERNET_GAP_MS } from "../src/lib/gaps.ts";

test("a radio gap and an internet gap", () => {
	const s = [{ ts: 10000, link: 1 }, { ts: 11000, link: 1 }, { ts: 12000, link: 0 }, { ts: 13000, link: 0 }, { ts: 20000, link: 1 }];
	assert.deepEqual(findGaps(s), [{ kind: "radio", from: 12000, to: 13000 }, { kind: "internet", from: 13000, to: 20000 }]);
	assert.deepEqual(findGaps([]), []);
	assert.deepEqual(findGaps([{ ts: 1, link: 0 }]), [{ kind: "radio", from: 1, to: 1 }]);
});

test("a spacing of exactly the threshold is not an internet gap", () => {
	assert.equal(INTERNET_GAP_MS, 3000);
	assert.deepEqual(findGaps([{ ts: 0, link: 1 }, { ts: 3000, link: 1 }]), []);
	assert.deepEqual(findGaps([{ ts: 0, link: 1 }, { ts: 3001, link: 1 }]), [{ kind: "internet", from: 0, to: 3001 }]);
});

test("separate radio runs are separate gaps, ordered by from", () => {
	const s = [{ ts: 1, link: 0 }, { ts: 2, link: 1 }, { ts: 3, link: 0 }, { ts: 4, link: 0 }];
	assert.deepEqual(findGaps(s), [{ kind: "radio", from: 1, to: 1 }, { kind: "radio", from: 3, to: 4 }]);
});

test("an internet gap is reported whatever the link values", () => {
	const s = [{ ts: 0, link: 0 }, { ts: 10000, link: 0 }];
	assert.deepEqual(findGaps(s), [
		{ kind: "radio", from: 0, to: 10000 },
		{ kind: "internet", from: 0, to: 10000 },
	]);
	assert.deepEqual(findGaps([{ ts: 0, link: 1 }, { ts: 10000, link: 1 }]), [{ kind: "internet", from: 0, to: 10000 }]);
});
