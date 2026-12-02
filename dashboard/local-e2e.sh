#!/usr/bin/env bash
# Local end-to-end run of both Workers, from a production build of the dashboard.
#   bash dashboard/local-e2e.sh
# Starts the telemetry Worker (8787), the mock drone and one demo order, then the
# dashboard preview (8788) on the same local D1, runs test/pages.e2e.mjs, and stops
# only the processes it started. Local only: nothing here touches Cloudflare.
set -uo pipefail
DASH="$(cd "$(dirname "$0")" && pwd)"
API="$DASH/../backend/cloud/telemetry-api"
LOG="$(mktemp -d)"
PIDS=()

busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

for port in 8787 8788; do
  if busy "$port"; then echo "port $port is busy; refusing to start"; exit 2; fi
done

descendants() { # every child, grandchild, ... of a pid
  local c
  for c in $(pgrep -P "$1" 2>/dev/null); do descendants "$c"; echo "$c"; done
}

cleanup() {
  local p d
  for p in ${PIDS[@]+"${PIDS[@]}"}; do
    for d in $(descendants "$p"); do kill "$d" 2>/dev/null; done
    kill "$p" 2>/dev/null
  done
  for _ in $(seq 1 20); do busy 8787 || busy 8788 || break; sleep 0.5; done
  echo "logs: $LOG"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

wait_for() { # url, seconds
  for _ in $(seq 1 "$2"); do curl -sf "$1" >/dev/null && return 0; sleep 1; done
  return 1
}

cd "$API" || exit 1
CI=1 npm run db:local >"$LOG/migrate.log" 2>&1 || { cat "$LOG/migrate.log"; exit 1; }

npx wrangler dev --port 8787 >"$LOG/telemetry.log" 2>&1 & PIDS+=($!)
wait_for http://127.0.0.1:8787/v1/health 90 || { echo "telemetry Worker did not start"; tail -20 "$LOG/telemetry.log"; exit 1; }

node mock-drone.mjs >"$LOG/drone.log" 2>&1 & PIDS+=($!)
sleep 5
bash demo.sh >"$LOG/demo.log" 2>&1 || { echo "demo order did not finish"; tail -20 "$LOG/demo.log"; exit 1; }
echo "demo order delivered"

cd "$DASH" || exit 1
npx opennextjs-cloudflare build >"$LOG/build.log" 2>&1 || { echo "dashboard build failed"; tail -30 "$LOG/build.log"; exit 1; }
npx opennextjs-cloudflare preview --port 8788 --persist-to ../backend/cloud/telemetry-api/.wrangler/state >"$LOG/dashboard.log" 2>&1 & PIDS+=($!)
wait_for http://127.0.0.1:8788/ 120 || { echo "dashboard preview did not start"; tail -30 "$LOG/dashboard.log"; exit 1; }

bash -c "${E2E_CMD:-node test/pages.e2e.mjs}"
STATUS=$?
exit "$STATUS"
