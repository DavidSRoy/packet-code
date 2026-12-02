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

const flights = await page("/flights");
const flightLink = flights.text.match(/href="\/flights\/(flt_[^"]+)"/);
check("the flight log is 200 and links a flight", flights.status === 200 && flightLink !== null);
check("the flight log has its columns", flights.text.includes("<title>Flights</title>") && flights.text.includes("Battery used"));
if (flightLink !== null) {
	const flight = await page(`/flights/${flightLink[1]}`);
	// The summary sets the unit in its own span (`343<span class="u"> m</span>`), so the check reads the text without tags.
	const flightText = flight.text.replace(/<[^>]*>/g, "");
	check("the mock delivery's flight page is 200 and shows its distance", flight.status === 200 && flightText.includes("343 m"));
	check(
		"the flight page has its panels",
		flight.text.includes("Flown path") && flight.text.includes("Mode and trip") && flight.text.includes("Over time"),
	);
}
const filtered = await page("/flights?drone=no-such-drone");
check("a filter that matches nothing says so", filtered.status === 200 && filtered.text.includes("No flights match these filters."));
// The sentence of a not-found page is rendered in the browser (see the drone 404 above); the visual check reads it.
const noFlight = await page("/flights/flt_nope");
check(
	"an unknown flight is the flights segment's 404, titled Flight not found",
	noFlight.status === 404 &&
		noFlight.text.includes("Flight not found") &&
		noFlight.text.includes('<meta name="robots" content="noindex"/>') &&
		noFlight.text.includes('\\"FlightNotFound\\"'),
);
const badFlight = await page("/flights/NOT_AN_ID");
check("a malformed flight id is 404", badFlight.status === 404 && badFlight.text.includes("Flight not found"));

const deliveries = await page("/deliveries");
const deliveryLink = deliveries.text.match(/href="\/deliveries\/(ord_[^"]+)"/);
check("the delivery log is 200 and links a delivery", deliveries.status === 200 && deliveryLink !== null);
check(
	"the delivery log has its title and columns",
	deliveries.text.includes("<title>Deliveries</title>") && deliveries.text.includes("Total time") && deliveries.text.includes("Status"),
);
if (deliveryLink !== null) {
	const delivery = await page(`/deliveries/${deliveryLink[1]}`);
	check("the demo delivery's page is 200", delivery.status === 200 && delivery.text.includes(`Delivery ${deliveryLink[1]}`));
	// The page streams its panels; the Steps panel is the one that holds the table.
	const stepsPanel = (delivery.text.match(/<section class="panel" aria-label="Steps">[\s\S]*?<\/section>/g) ?? []).find((s) => s.includes("<table"));
	const stepsText = (stepsPanel ?? "").replace(/<[^>]*>/g, " ");
	const names = ["Placed", "Accepted", "Picked up", "Loaded", "In flight", "Delivered"];
	const at = names.map((name) => stepsText.indexOf(name));
	check(
		"the Steps panel names the six steps in order, with Delivered last",
		stepsPanel !== undefined && at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1])) && stepsText.lastIndexOf("Delivered") === at[5],
	);
	check(
		"the delivery page has its panels",
		["Plan and flight", "Route", "Command steps"].every((label) => delivery.text.includes(`aria-label="${label}"`)),
	);
}
if (deliveryLink !== null) {
	// The row of the delivery linked first: a delivered order shows how long it took, as a duration.
	const row = (deliveries.text.match(/<tr>(?:(?!<\/tr>)[\s\S])*<\/tr>/g) ?? []).find((r) => r.includes(`href="/deliveries/${deliveryLink[1]}"`));
	const cells = (row ?? "").match(/<td[^>]*>[\s\S]*?<\/td>/g) ?? [];
	const cellText = cells.map((c) => c.replace(/<[^>]*>/g, "").trim());
	check(
		"a delivered order's row shows its total time as a duration",
		cellText.length === 6 && cellText[3].startsWith("Delivered") && /^\d+ (s|min|h)( \d+ (s|min))?$/.test(cellText[5]),
	);
}
// A filter is set and nothing is older than 1 ms, so the list is empty by construction.
const noneOlder = await page("/deliveries?status=delivered&before=1");
check("a filter with no rows says so", noneOlder.status === 200 && noneOlder.text.includes("No deliveries match this status."));
const cancelled = await page("/deliveries?status=cancelled");
check("the cancelled filter is 200 and keeps the status chosen", cancelled.status === 200 && /<option value="cancelled"[^>]*selected/.test(cancelled.text));
const unknownStatus = await page("/deliveries?status=constructor");
check("an unreadable status is ignored", unknownStatus.status === 200 && !unknownStatus.text.includes("No deliveries match this status."));
const noDelivery = await page("/deliveries/ord_nope");
check(
	"an unknown delivery is the deliveries segment's 404, titled Delivery not found",
	noDelivery.status === 404 &&
		noDelivery.text.includes("Delivery not found") &&
		noDelivery.text.includes('<meta name="robots" content="noindex"/>') &&
		noDelivery.text.includes('\\"DeliveryNotFound\\"'),
);
const badDelivery = await page("/deliveries/NOT_AN_ID");
check("a malformed delivery id is 404", badDelivery.status === 404 && badDelivery.text.includes("Delivery not found"));

process.exit(failed);
