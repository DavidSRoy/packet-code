import http from "node:http";

// Page and route checks against the local dashboard preview. Run by local-e2e.sh.
const BASE = "http://127.0.0.1:8788";
let failed = 0;

function check(name, ok) {
	console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
	if (!ok) failed = 1;
}

async function page(path) {
	const r = await fetch(BASE + path);
	return { status: r.status, text: await r.text() };
}

// fetch cannot set Host, so a non-local host name is sent with node:http.
function withHost(host, path) {
	return new Promise((resolve, reject) => {
		const req = http.request({ host: "127.0.0.1", port: 8788, path, headers: { Host: host } }, (res) => {
			let text = "";
			res.setEncoding("utf8");
			res.on("data", (c) => (text += c));
			res.on("end", () => resolve({ status: res.statusCode, text, cache: res.headers["cache-control"] }));
		});
		req.on("error", reject);
		req.end();
	});
}

const live = await page("/api/live/mock-v0");
check("the live route answers with the mock drone's state", live.status === 200 && JSON.parse(live.text).drone_id === "mock-v0");
check("the live response does not contain the read token", !live.text.includes("dev-read-token"));
const badLive = await page("/api/live/BAD_ID");
check("a bad drone id gives 400", badLive.status === 400);

const denied = await withHost("dash.example", "/");
check("a non-local host without a token gets 403 Forbidden", denied.status === 403 && denied.text === "Forbidden" && denied.cache === "no-store");
const deniedRoute = await withHost("dash.example", "/api/live/mock-v0");
check("a route handler is checked too", deniedRoute.status === 403 && deniedRoute.text === "Forbidden");
const spoof = await fetch(BASE + "/api/live/mock-v0", { headers: { "x-spike-deny": "1" } });
check("no header switches the check", spoof.status === 200);

const fleet = await page("/");
check("the fleet page is 200 and lists mock-v0", fleet.status === 200 && fleet.text.includes("mock-v0"));
check("the fleet page carries its approved strings", fleet.text.includes("<title>Fleet</title>") && fleet.text.includes("Open flight"));
const drone = await page("/drones/mock-v0");
check("the drone page is 200 and names mock-v0", drone.status === 200 && drone.text.includes("mock-v0"));
check("the drone page has its panels", drone.text.includes("Position") && drone.text.includes("Recent messages"));
const unknown = await page("/drones/no-such-drone");
check("an unknown drone is 404", unknown.status === 404);
// Next answers a notFound() from a page with its error shell (`<html id="__next_error__">`, empty body) and the
// React payload; the browser renders the segment's not-found page from it. So the server HTML carries the title,
// noindex and a reference to the drones segment's own not-found component, not its sentences. The sentences are
// checked in the browser by the visual check.
check(
	"the 404 is the drones segment's not-found page, unindexed, titled Drone not found",
	unknown.text.includes("Drone not found") &&
		unknown.text.includes('<meta name="robots" content="noindex"/>') &&
		unknown.text.includes('\\"DroneNotFound\\"'),
);
const malformed = await page("/drones/NOT_AN_ID");
check("a malformed drone id is 404", malformed.status === 404 && malformed.text.includes("Drone not found"));

process.exit(failed);
