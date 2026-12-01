export const DRONE_ID = /^[a-z0-9-]{1,32}$/;

export interface LiveFetcher {
	fetch(url: string, init: { headers: Record<string, string> }): Promise<{ status: number; text(): Promise<string> }>;
}

export interface LiveResult {
	status: 200 | 400 | 502;
	body: string;
}

const BAD_ID: LiveResult = { status: 400, body: '{"error":"bad drone id"}' };
const UNAVAILABLE: LiveResult = { status: 502, body: '{"error":"live state unavailable"}' };

/**
 * 400 for a bad id; the telemetry body with 200; 502 when the telemetry Worker throws or answers anything but 200.
 * On a failure nothing from the telemetry Worker (status, body, error) or the token is passed on.
 */
export async function fetchLiveState(telemetry: LiveFetcher, readToken: string, droneId: string): Promise<LiveResult> {
	if (!DRONE_ID.test(droneId)) return BAD_ID;
	try {
		const res = await telemetry.fetch(`https://telemetry/v1/drones/${droneId}/state`, {
			headers: { Authorization: `Bearer ${readToken}` },
		});
		if (res.status !== 200) return UNAVAILABLE;
		return { status: 200, body: await res.text() };
	} catch {
		return UNAVAILABLE;
	}
}
