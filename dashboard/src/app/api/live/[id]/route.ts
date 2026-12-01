import { getCloudflareContext } from "@opennextjs/cloudflare";
import { fetchLiveState } from "@/server/live";

// The browser never sees READ_TOKEN: this route asks the telemetry Worker over the service binding.
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
	const { id } = await ctx.params;
	const env = getCloudflareContext().env;
	const live = await fetchLiveState(env.TELEMETRY, env.READ_TOKEN, id);
	return new Response(live.body, {
		status: live.status,
		headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
	});
}
