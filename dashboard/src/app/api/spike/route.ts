import { getCloudflareContext } from "@opennextjs/cloudflare";

// Spike only: proves the shared D1 and the service binding. Task 3 and later replace it.
export async function GET(request: Request): Promise<Response> {
	const env = getCloudflareContext().env;
	const flights = await env.HISTORY.prepare("SELECT count(*) AS n FROM flights").first<{ n: number }>("n");
	const orders = await env.HISTORY.prepare("SELECT count(*) AS n FROM orders").first<{ n: number }>("n");
	const state = await env.TELEMETRY.fetch("http://telemetry/v1/drones/mock-v0/state", {
		headers: { Authorization: `Bearer ${env.READ_TOKEN}` },
	});
	const live: unknown = await state.json();
	return Response.json({ flights, orders, live, host: new URL(request.url).host });
}
