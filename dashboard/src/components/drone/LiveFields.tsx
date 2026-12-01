"use client";

import type { ReactNode } from "react";
import { BatteryValue } from "@/components/fleet/BatteryValue";
import { GpsQuality } from "@/components/fleet/GpsQuality";
import type { LiveState } from "@/components/live/useLiveState";
import { StateBox } from "@/components/states/StateBox";
import type { FieldValue, LiveField } from "@/lib/drone-fields";

interface Props {
	live: LiveState;
	fields: readonly LiveField[];
	/** A line under the fields once they show. */
	note?: string | null;
}

const NOT_REPORTED = <span className="muted">Not reported</span>;

function valueNode(value: FieldValue): ReactNode {
	switch (value.kind) {
		case "battery":
			return <BatteryValue percent={value.percent} />;
		case "gps":
			return <GpsQuality quality={value.quality} />;
		case "lines":
			if (value.lines.length === 0) return NOT_REPORTED;
			return value.lines.map((line) => (
				<span key={line} className="block num">
					{line}
				</span>
			));
		case "text":
			// Mode names, pad names and reasons come from the drone: React text only.
			return value.text === null ? NOT_REPORTED : <span className="num">{value.text}</span>;
	}
}

/** A list of live fields with the fleet card's live states: skeleton values while loading, the retrying error box,
 *  greyed values while the drone is offline, and `Not reported` for a field the drone did not send. */
export function LiveFields(props: Props) {
	if (props.live.phase === "error") {
		return (
			<StateBox
				variant="error"
				text="Live data unavailable."
				detail="The telemetry service did not respond. Trying again every second."
				isRetrying
			/>
		);
	}
	if (props.live.phase === "loading") {
		return (
			<dl className="fields" aria-busy="true">
				{props.fields
					.filter((field) => field.isOptional !== true)
					.map((field) => (
						<div key={field.label}>
							<dt className="lbl muted">{field.label}</dt>
							<dd>
								<div className="sk line mt-1.5" style={{ width: "60%" }} />
							</dd>
						</div>
					))}
			</dl>
		);
	}
	const state = props.live.state;
	const shown = props.fields.flatMap((field) => {
		const value = field.read(state);
		return value === null ? [] : [{ label: field.label, value }];
	});
	return (
		<>
			<dl className={state.online ? "fields" : "fields stale"}>
				{shown.map((field) => (
					<div key={field.label}>
						<dt className="lbl muted">{field.label}</dt>
						<dd>{valueNode(field.value)}</dd>
					</div>
				))}
			</dl>
			{props.note === undefined || props.note === null ? null : <p className="cap mt-4">{props.note}</p>}
		</>
	);
}
