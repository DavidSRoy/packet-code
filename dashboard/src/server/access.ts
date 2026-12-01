import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";

export interface AccessConfig {
	/** "https://<team>.cloudflareaccess.com" */
	teamDomain: string;
	audience: string;
}

export interface AccessUser {
	email: string;
}

const LOCAL_HOSTS: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];

/** True only for the exact local host names, so "localhost.evil.example" is not local. */
export function isLocalHost(hostname: string): boolean {
	return LOCAL_HOSTS.includes(hostname);
}

/** The Access signing keys of a team domain. Created on first use and reused for the same domain. */
const keySets = new Map<string, JWTVerifyGetKey>();
export function accessKeys(teamDomain: string): JWTVerifyGetKey {
	const known = keySets.get(teamDomain);
	if (known) return known;
	const created = createRemoteJWKSet(new URL(`${teamDomain}/cdn-cgi/access/certs`));
	keySets.set(teamDomain, created);
	return created;
}

/** null when the token is missing, malformed, expired, or for another issuer or audience. Never throws. */
export async function verifyAccess(token: string | null, config: AccessConfig, keys: JWTVerifyGetKey): Promise<AccessUser | null> {
	if (!token) return null;
	try {
		const { payload } = await jwtVerify(token, keys, {
			algorithms: ["RS256"],
			issuer: config.teamDomain,
			audience: config.audience,
		});
		const email = payload["email"];
		if (typeof email !== "string" || email === "") return null;
		return { email };
	} catch {
		return null;
	}
}

/**
 * Local host: allow. No config: deny. Otherwise allow only with a valid token.
 * A local host name is safe to allow without a token because a deployed Worker
 * cannot be reached on one: requests to it always arrive with the public host name.
 */
export async function accessDecision(url: string, token: string | null, config: AccessConfig | null, keys: JWTVerifyGetKey): Promise<"allow" | "deny"> {
	let hostname: string;
	try {
		hostname = new URL(url).hostname;
	} catch {
		return "deny";
	}
	if (isLocalHost(hostname)) return "allow";
	if (!config) return "deny";
	return (await verifyAccess(token, config, keys)) ? "allow" : "deny";
}
