import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { JWTVerifyGetKey } from "jose";
import { accessDecision, accessKeys } from "@/server/access";
import type { AccessConfig } from "@/server/access";

// OpenNext copies every string Worker variable into process.env before the first request.
function readConfig(): AccessConfig | null {
	const teamDomain = process.env.ACCESS_TEAM_DOMAIN;
	const audience = process.env.ACCESS_AUD;
	if (!teamDomain || !audience) return null;
	return { teamDomain, audience };
}

// Used when no settings exist: the decision never reaches the keys then, and any use fails closed.
const noKeys: JWTVerifyGetKey = async () => {
	throw new Error("[Proxy:noKeys] Access settings are missing — {}");
};

// Every page and route handler passes through here. Anything not allowed gets a bare 403.
export async function proxy(request: NextRequest): Promise<NextResponse> {
	const config = readConfig();
	const keys = config ? accessKeys(config.teamDomain) : noKeys;
	const decision = await accessDecision(request.url, request.headers.get("Cf-Access-Jwt-Assertion"), config, keys);
	if (decision === "deny") {
		return new NextResponse("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
	}
	return NextResponse.next();
}
