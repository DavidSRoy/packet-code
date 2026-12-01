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

const r = await page("/api/spike");
const j = JSON.parse(r.text);
check("dashboard reads the shared D1", r.status === 200 && j.flights >= 1 && j.orders >= 1);
check("dashboard reaches the telemetry Worker", j.live.drone_id === "mock-v0" && typeof j.live.online === "boolean");

const denied = await withHost("dash.example", "/");
check("a non-local host without a token gets 403 Forbidden", denied.status === 403 && denied.text === "Forbidden" && denied.cache === "no-store");
const deniedRoute = await withHost("dash.example", "/api/spike");
check("a route handler is checked too", deniedRoute.status === 403 && deniedRoute.text === "Forbidden");
const spoof = await fetch(BASE + "/api/spike", { headers: { "x-spike-deny": "1" } });
check("no header switches the check", spoof.status === 200);

process.exit(failed);
