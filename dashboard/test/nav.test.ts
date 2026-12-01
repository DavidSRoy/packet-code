import { test } from "node:test";
import assert from "node:assert/strict";
import { navSection } from "../src/lib/nav.ts";

test("each page marks the nav link of its section", () => {
	assert.deepEqual(
		["/", "/drones/alpha", "/flights", "/flights/flt_1", "/deliveries", "/deliveries/ord_1", "/log", "/elsewhere"].map(navSection),
		["/", "/", "/flights", "/flights", "/deliveries", "/deliveries", "/log", null],
	);
});
