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

process.exit(failed);
