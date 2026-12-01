# Packet dashboard

A read-only internal dashboard, the Worker `packet-dashboard`. It reads the `packet-history` D1 database that the telemetry Worker (`backend/cloud/telemetry-api`) owns, and calls that Worker over a service binding. Same stack as `landing/`: Next.js 16 on OpenNext for Cloudflare.

## Local two-Worker setup (spike result: works)

```
bash dashboard/local-e2e.sh
```

It refuses to start if port 8787 or 8788 is busy, and stops only what it started. In order:

1. `CI=1 npm run db:local` in `backend/cloud/telemetry-api` (local D1 migrations).
2. `npx wrangler dev --port 8787` there, then `node mock-drone.mjs` and `bash demo.sh` (one order to `DELIVERED`).
3. `npx opennextjs-cloudflare build` here, then
   `npx opennextjs-cloudflare preview --port 8788 --persist-to ../backend/cloud/telemetry-api/.wrangler/state`.
4. `node test/pages.e2e.mjs`.

Needs `dashboard/.dev.vars` with `READ_TOKEN=dev-read-token` (git-ignored) and `backend/cloud/telemetry-api/.dev.vars`.
The telemetry dev server must run before the dashboard preview: the service binding resolves through wrangler's local dev registry.

What passed:

- Shared D1: both Workers carry the same `database_id`, and `--persist-to` points the dashboard at the telemetry Worker's local state. `/api/spike` counted flights and orders written by the telemetry Worker.
- Service binding: `/api/spike` fetched `/v1/drones/mock-v0/state` through `TELEMETRY` and got the drone's live state.

## Request check

`src/proxy.ts` (exporting `proxy`) runs under OpenNext in the production preview build, for pages and route handlers. With `x-spike-deny: 1`, `/api/spike` and `/` both answered 403, and a plain request answered 200. No custom Worker entry is needed. The build log shows it as "Bundling Node.js middleware", so `proxy.ts` runs on the Node runtime.

Host name: with `curl -H "Host: dash.example" http://127.0.0.1:8788/...`, `new URL(request.url).host` in a route handler is `dash.example`. Without the header it is `localhost:8788`. So an end-to-end check can present a non-local host name.
This was measured in a route handler, not inside `proxy.ts` itself.

## Notes

- `next build` inside OpenNext stops about every other run with a one-time `SecurityFatalError` that says the pinned Next 16.4.1 has a known advisory and asks for an upgrade. Retrying the same command continues. The version is pinned to match `landing/`.
- `package-lock.json` was seeded from `landing/package-lock.json` so the resolved versions match. A fresh resolve fails on a peer conflict between `next@16.4.1` and the newest `@opennextjs/cloudflare`.
