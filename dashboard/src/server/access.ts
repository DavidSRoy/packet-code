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

/** The settings as read from the environment; null unless both are present and the team domain is a plain https origin. */
export function readAccessConfig(teamDomain: string | undefined, audience: string | undefined): AccessConfig | null {
	if (!teamDomain || !audience) return null;
	try {
		const u = new URL(teamDomain);
		if (u.protocol !== "https:" || u.pathname !== "/" || u.search !== "" || u.hash !== "") return null;
		return { teamDomain: u.origin, audience };
	} catch {
		return null;
	}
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
			requiredClaims: ["exp"],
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
 * A local host name is allowed without a token because the public edge, custom
 * domains and workers.dev cannot deliver one to a deployed Worker. A Worker in the
 * same account with a service binding to this one could (fetch("http://localhost/")),
 * and none exists except OpenNext's own self-reference.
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
