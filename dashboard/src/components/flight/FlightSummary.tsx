import Link from "next/link";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { formatDecimal, formatDistanceParts, formatDuration } from "@/lib/format";
import { gpsQualityLabel } from "@/lib/labels";
import type { Loadable } from "@/lib/loadable";
import type { FlightRow } from "@/server/queries/flights";

interface Props {
	state: Loadable<FlightRow>;
}

interface Field {
	label: string;
	/** null shows the em dash. */
	value: { text: string; unit: string | null } | null;
}

function withUnit(value: number | null, text: (n: number) => string, unit: string | null): Field["value"] {
	return value === null || !Number.isFinite(value) ? null : { text: text(value), unit };
}

function batteryRange(start: number | null, end: number | null): Field["value"] {
	if (start === null || end === null) return null;
	return { text: `${Math.round(start)} → ${Math.round(end)}`, unit: "%" };
}

function fields(flight: FlightRow): Field[] {
	const distance = formatDistanceParts(flight.distance_m);
	const worstGps = flight.gps_worst_quality === null ? null : (gpsQualityLabel(flight.gps_worst_quality) ?? flight.gps_worst_quality);
	return [
		{ label: "Duration", value: flight.duration_s === null ? null : { text: formatDuration(flight.duration_s), unit: null } },
		{ label: "Max height", value: withUnit(flight.max_height_m, (n) => formatDecimal(n, 1), "m") },
		{ label: "Distance", value: distance === null ? null : { text: distance.value, unit: distance.unit } },
		{ label: "Battery", value: batteryRange(flight.batt_pct_start, flight.batt_pct_end) },
		{ label: "Battery used", value: withUnit(flight.mah_used, (n) => `${Math.round(n)}`, "mAh") },
		{ label: "Samples", value: withUnit(flight.sample_count, (n) => `${n}`, null) },
		{ label: "Max speed", value: withUnit(flight.max_ground_speed_ms, (n) => n.toFixed(1), "m/s") },
		{ label: "Lowest voltage", value: withUnit(flight.min_batt_v, (n) => n.toFixed(1), "V") },
		{ label: "Worst GPS", value: worstGps === null ? null : { text: worstGps, unit: null } },
	];
}

/** The flight's summary values. An open flight has none yet; a missing value shows `—`. */
export function FlightSummary(props: Props) {
	if (props.state.status === "loading") {
		return (
			<Panel label="Summary">
				<StateBox variant="loading" text="Loading the summary…" />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label="Summary">
				<StateBox variant="error" text="Could not load the summary." />
			</Panel>
		);
	}
	const flight = props.state.data;
	if (flight.ended_at === null) {
		return (
			<Panel label="Summary">
				<StateBox variant="empty" text="The summary is filled in when the flight ends." />
				<p className="small mt-3">
					<Link href={`/drones/${encodeURIComponent(flight.drone_id)}`}>See {flight.drone_id} live</Link>
				</p>
			</Panel>
		);
	}
	return (
		<Panel label="Summary">
			<dl className="sum">
				{fields(flight).map((field) => (
					<div key={field.label}>
						<dt className="lbl muted">{field.label}</dt>
						{field.value === null ? (
							<dd className="na">—</dd>
						) : (
							<dd className="num">
								{field.value.text}
								{field.value.unit !== null ? <span className="u"> {field.value.unit}</span> : null}
							</dd>
						)}
					</div>
				))}
			</dl>
		</Panel>
	);
}
