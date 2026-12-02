import Link from "next/link";
import { formatClockUtc, formatDateUtc } from "@/lib/format";
import { FLIGHT_PHASE_LABELS, flightPhase } from "@/lib/labels";
import type { FlightRow } from "@/server/queries/flights";

interface Props {
	flight: FlightRow;
}

/** Breadcrumb, `Flight <id>` with its state tag, and the drone and times. An end that was not observed
 *  gets a line explaining what that means for the numbers. */
export function FlightHeader(props: Props) {
	const flight = props.flight;
	const phase = flightPhase(flight);
	const started = `Started ${formatClockUtc(flight.started_at)} UTC, ${formatDateUtc(flight.started_at)}`;
	let end: string | null = null;
	if (flight.ended_at !== null) {
		end = `${phase === "end_not_observed" ? "Last update" : "Ended"} ${formatClockUtc(flight.ended_at)} UTC`;
	}
	return (
		<div>
			<p className="crumb small">
				<Link href="/flights">Flights</Link> <span className="muted">/</span> {flight.id}
			</p>
			<div className="title-row">
				<h1>Flight {flight.id}</h1>
				<span className="tag">{FLIGHT_PHASE_LABELS[phase]}</span>
			</div>
			<p className="small muted num mt-2">
				Drone <Link href={`/drones/${encodeURIComponent(flight.drone_id)}`}>{flight.drone_id}</Link> · {started}
				{end === null ? null : ` · ${end}`}
			</p>
			{phase === "end_not_observed" ? (
				<p className="small mt-3 max-w-[62ch]">
					The data stopped before the drone was seen to land. The end time is the last update received, so the duration
					and the battery used may be short.
				</p>
			) : null}
		</div>
	);
}
