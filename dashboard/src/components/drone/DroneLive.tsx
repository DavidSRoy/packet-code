"use client";

import { Suspense, useMemo } from "react";
import { LiveFields } from "@/components/drone/LiveFields";
import { PositionPanel } from "@/components/drone/PositionPanel";
import { TrackedPosition } from "@/components/drone/TrackedPosition";
import { LiveStatus } from "@/components/fleet/LiveStatus";
import { MessageList } from "@/components/flight/MessageList";
import { useLiveState } from "@/components/live/useLiveState";
import { PageHeader } from "@/components/shell/PageHeader";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { BATTERY_PANEL, GPS_PANEL, PILOT_RADIO_PANEL, TELEMETRY_RADIO_PANEL, TRIP_PANEL, liveMessages } from "@/lib/drone-fields";
import type { LiveMessage, LivePanel } from "@/lib/drone-fields";
import { liveView } from "@/lib/live-state";
import type { LiveView } from "@/lib/live-state";
import type { Loadable } from "@/lib/loadable";
import type { DroneTrack } from "@/server/drone-track";

interface Props {
	droneId: string;
	/** The open or last flight and its path, loaded on the server once per page load. */
	track: Promise<Loadable<DroneTrack>>;
}

/** Stacked beside the map on wide screens. */
const SIDE_PANELS: readonly LivePanel[] = [BATTERY_PANEL, GPS_PANEL];
/** In a row under the map. */
const ROW_PANELS: readonly LivePanel[] = [PILOT_RADIO_PANEL, TELEMETRY_RADIO_PANEL, TRIP_PANEL];

function livePanels(panels: readonly LivePanel[], view: LiveView) {
	return panels.map((panel) => (
		<Panel key={panel.label} label={panel.label}>
			<LiveFields view={view} fields={panel.fields} note={panel.note} />
		</Panel>
	));
}

/** The drone page's content. It owns the one live poll for the drone and hands the state to every panel.
 *  When the telemetry service fails, one retrying error box shows under the title and the panels keep the last
 *  values received, greyed; before any value has arrived, only the box and the map show. */
export function DroneLive(props: Props) {
	const live = useLiveState(props.droneId);
	const view = liveView(live);
	const messages = useMemo((): Loadable<readonly LiveMessage[]> => {
		const current = liveView(live);
		if (current.kind === "loading") return { status: "loading" };
		// Messages the drone did not send read as none.
		return { status: "ready", data: current.kind === "values" ? (liveMessages(current.state.messages) ?? []) : [] };
	}, [live]);
	const hasValues = view.kind !== "none";

	return (
		<>
			<PageHeader title={props.droneId} aside={<LiveStatus live={live} />} />
			{live.phase === "error" ? (
				<div className="-mt-2 mb-6">
					<StateBox
						variant="error"
						text="Live data unavailable."
						detail="The telemetry service did not respond. Trying again every second."
						isRetrying
					/>
				</div>
			) : null}
			{view.kind === "values" && view.isStale ? <p className="cap -mt-4 mb-6">Values from the last update.</p> : null}
			<div className="drone-grid">
				<div className={hasValues ? "drone-position" : "drone-position is-alone"}>
					<Suspense fallback={<PositionPanel track={{ status: "loading" }} view={view} />}>
						<TrackedPosition track={props.track} view={view} />
					</Suspense>
				</div>
				{hasValues ? (
					<>
						<div className="drone-side">{livePanels(SIDE_PANELS, view)}</div>
						{livePanels(ROW_PANELS, view)}
						<div className="drone-messages">
							<MessageList
								state={messages}
								variant={{ kind: "recent" }}
								isStale={view.kind === "values" && view.isStale}
							/>
						</div>
					</>
				) : null}
			</div>
		</>
	);
}
