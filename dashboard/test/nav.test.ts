import { test } from "node:test";
import assert from "node:assert/strict";
import { navSection, pathId } from "../src/lib/nav.ts";

test("a not-found page reads the id from its own path", () => {
	assert.equal(pathId("/drones/no-such-drone", "/drones/"), "no-such-drone");
	assert.equal(pathId("/drones/a%20b/", "/drones/"), "a b");
	assert.equal(pathId("/drones/%E0%A4%A", "/drones/"), "%E0%A4%A");
	assert.equal(pathId("/drones/", "/drones/"), null);
	assert.equal(pathId("/flights/flt_1", "/drones/"), null);
	assert.equal(pathId("/drones/a/b", "/drones/"), null);
});

test("each page marks the nav link of its section", () => {
	assert.deepEqual(
		["/", "/drones/alpha", "/flights", "/flights/flt_1", "/deliveries", "/deliveries/ord_1", "/log", "/elsewhere"].map(navSection),
		["/", "/", "/flights", "/flights", "/deliveries", "/deliveries", "/log", null],
	);
});
