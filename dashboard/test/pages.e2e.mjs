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

const r = await page("/api/spike");
const j = JSON.parse(r.text);
check("dashboard reads the shared D1", r.status === 200 && j.flights >= 1 && j.orders >= 1);
check("dashboard reaches the telemetry Worker", j.live.drone_id === "mock-v0" && typeof j.live.online === "boolean");

process.exit(failed);
