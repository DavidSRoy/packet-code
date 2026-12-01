import { test } from "node:test";
import assert from "node:assert/strict";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { accessDecision, isLocalHost, verifyAccess } from "../src/server/access.ts";

const CFG = { teamDomain: "https://team.example", audience: "aud-1" };
const pair = await generateKeyPair("RS256");
const otherPair = await generateKeyPair("RS256");
const keys = createLocalJWKSet({ keys: [await exportJWK(pair.publicKey)] });

interface TokenOptions {
	aud?: string;
	iss?: string;
	exp?: string;
	email?: string | null;
	key?: CryptoKey;
}

async function token(o: TokenOptions): Promise<string> {
	const claims = o.email === null ? {} : { email: o.email ?? "a@example.com" };
	return new SignJWT(claims)
		.setProtectedHeader({ alg: "RS256" })
		.setIssuer(o.iss ?? CFG.teamDomain)
		.setAudience(o.aud ?? CFG.audience)
		.setIssuedAt()
		.setExpirationTime(o.exp ?? "5m")
		.sign(o.key ?? pair.privateKey);
}

test("a valid token gives the user", async () => assert.deepEqual(await verifyAccess(await token({}), CFG, keys), { email: "a@example.com" }));

test("wrong audience, wrong issuer, expired, missing and garbage give null", async () => {
	assert.equal(await verifyAccess(await token({ aud: "other" }), CFG, keys), null);
	assert.equal(await verifyAccess(await token({ iss: "https://evil.example" }), CFG, keys), null);
	assert.equal(await verifyAccess(await token({ exp: "-1m" }), CFG, keys), null);
	assert.equal(await verifyAccess(null, CFG, keys), null);
	assert.equal(await verifyAccess("not.a.jwt", CFG, keys), null);
});

test("a missing or empty email claim gives null", async () => {
	assert.equal(await verifyAccess(await token({ email: null }), CFG, keys), null);
	assert.equal(await verifyAccess(await token({ email: "" }), CFG, keys), null);
});

test("a token signed by a different key gives null", async () => {
	assert.equal(await verifyAccess(await token({ key: otherPair.privateKey }), CFG, keys), null);
});

test("a token with algorithm HS256 gives null", async () => {
	const hs = await new SignJWT({ email: "a@example.com" })
		.setProtectedHeader({ alg: "HS256" })
		.setIssuer(CFG.teamDomain)
		.setAudience(CFG.audience)
		.setExpirationTime("5m")
		.sign(new TextEncoder().encode("0123456789abcdef0123456789abcdef"));
	assert.equal(await verifyAccess(hs, CFG, keys), null);
});

test("the decision fails closed", async () => {
	assert.equal(await accessDecision("https://dash.example/flights", null, CFG, keys), "deny");
	assert.equal(await accessDecision("https://dash.example/flights", await token({}), null, keys), "deny");
	assert.equal(await accessDecision("https://dash.example/flights", await token({}), CFG, keys), "allow");
	assert.equal(await accessDecision("http://127.0.0.1:8788/flights", null, null, keys), "allow");
	assert.equal(await accessDecision("http://localhost.evil.example/", null, null, keys), "deny");
});

test("local host names are exactly localhost, 127.0.0.1 and [::1]", () => {
	assert.equal(isLocalHost("localhost"), true);
	assert.equal(isLocalHost("127.0.0.1"), true);
	assert.equal(isLocalHost("[::1]"), true);
	assert.equal(isLocalHost("localhost.evil.example"), false);
	assert.equal(isLocalHost("127.0.0.1.evil.example"), false);
});

test("the host name of a URL with an IPv6 literal is local", async () => {
	assert.equal(await accessDecision("http://[::1]:8788/", null, null, keys), "allow");
});

test("an unparseable URL is denied", async () => {
	assert.equal(await accessDecision("not a url", null, null, keys), "deny");
});
