"use client";

import Link from "next/link";
import { BatteryValue } from "@/components/fleet/BatteryValue";
import { GpsQuality } from "@/components/fleet/GpsQuality";
import { LiveStatus } from "@/components/fleet/LiveStatus";
import { useLiveState } from "@/components/live/useLiveState";
import { StateBox } from "@/components/states/StateBox";
import { formatClockUtc } from "@/lib/format";
import { tripStateLabel } from "@/lib/labels";
import type { DroneState } from "@/lib/live-state";
import type { DroneSummary } from "@/server/queries/drones";

interface Props {
	drone: DroneSummary;
}

const FIELD_LABELS = ["Mode", "Armed", "Battery", "GPS", "Trip"] as const;

const NOT_REPORTED = <span className="muted">Not reported</span>;

function armedText(armed: boolean | null) {
	if (armed === null) return NOT_REPORTED;
	return armed ? "Yes" : "No";
}

function liveFields(state: DroneState) {
	const trip = state.autonomy?.trip?.state ?? null;
	return [
		state.mode ?? NOT_REPORTED,
		armedText(state.armed),
		<BatteryValue key="battery" percent={state.battery?.percent ?? null} />,
		<GpsQuality key="gps" quality={state.gps?.quality ?? null} />,
		trip === null ? NOT_REPORTED : tripStateLabel(trip),
	];
}

/** One drone on the fleet page: live status and fields from /state, the open flight from history.
 *  The live part loads and fails on its own; the drone and its open flight always show. */
export function DroneCard(props: Props) {
	const live = useLiveState(props.drone.id);
	const href = `/drones/${encodeURIComponent(props.drone.id)}`;
	const isOffline = live.phase === "ready" && !live.state.online;
	const values = live.phase === "ready" ? liveFields(live.state) : null;

	return (
		<article className="card" aria-label={`Drone ${props.drone.id}`}>
			<div className="card-head">
				<h2>
					<Link href={href}>{props.drone.id}</Link>
				</h2>
				<LiveStatus live={live} />
			</div>

			{live.phase === "error" ? (
				<StateBox
					variant="error"
					text="Live data unavailable."
					detail="The telemetry service did not respond. Trying again every second."
					isRetrying
				/>
			) : (
				<dl className={isOffline ? "fields stale" : "fields"}>
					{FIELD_LABELS.map((label, i) => (
						<div key={label}>
							<dt className="lbl muted">{label}</dt>
							<dd>
								{values === null ? <div className="sk line mt-1.5" style={{ width: "60%" }} /> : values[i]}
							</dd>
						</div>
					))}
				</dl>
			)}
			{isOffline ? <p className="cap -mt-2">Values from the last update.</p> : null}

			<div className="card-foot">
				<span className="lbl muted">Open flight</span>
				{props.drone.open_flight_id !== null ? (
					<>
						<Link href={`/flights/${encodeURIComponent(props.drone.open_flight_id)}`}>{props.drone.open_flight_id}</Link>
						{props.drone.open_flight_started_at === null ? null : (
							<span className="cap num">Started {formatClockUtc(props.drone.open_flight_started_at)} UTC</span>
						)}
					</>
				) : (
					<span className="small muted">{props.drone.last_flight_at === null ? "No flights yet" : "None"}</span>
				)}
			</div>
		</article>
	);
}
