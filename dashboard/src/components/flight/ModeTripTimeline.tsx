import { TimeAxis } from "@/components/flight/TimeAxis";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { flightDomain, toPercent } from "@/lib/chart";
import { changeList, laneSegments } from "@/lib/flight-timeline";
import { formatSinceStart } from "@/lib/format";
import type { Gap } from "@/lib/gaps";
import { severityTone, tripStateLabel } from "@/lib/labels";
import type { Loadable } from "@/lib/loadable";
import type { FlightMessage, FlightSample } from "@/server/queries/flights";

export interface TimelineData {
	startedAt: number;
	endedAt: number | null;
	/** The flight's samples in ts order. */
	samples: readonly Pick<FlightSample, "ts" | "mode" | "trip_state">[];
	gaps: readonly Gap[];
	messages: readonly FlightMessage[];
}

interface Props {
	state: Loadable<TimelineData>;
}

interface LaneBar {
	key: string;
	kind: "value" | "nodata" | "radio" | "net";
	label: string;
	left: number;
	width: number;
}

// Rough label widths, so a segment shows its label only where the label fits:
// at desktop width the plot is about 1000 px wide, at phone width about 240 px.
// Between those widths the estimate can be off, so a label is also clipped to its segment with an ellipsis.
const DESKTOP_PLOT_PX = 1000;
const PHONE_PLOT_PX = 240;

function labelWidthPx(label: string): number {
	return label.length * 7 + 12;
}

const BAR_CLASS = { value: "seg", nodata: "seg nodata", radio: "seg radio", net: "seg net" } as const;

/** One lane: segments with a label where it fits and a title always. */
function laneBars(bars: readonly LaneBar[]) {
	return bars.map((bar) => {
		const isShown = (bar.width / 100) * DESKTOP_PLOT_PX >= labelWidthPx(bar.label);
		const isNarrow = (bar.width / 100) * PHONE_PLOT_PX < labelWidthPx(bar.label);
		return (
			<div
				key={bar.key}
				className={isNarrow ? `${BAR_CLASS[bar.kind]} narrow` : BAR_CLASS[bar.kind]}
				style={{ left: `calc(${bar.left}% + 1px)`, width: `calc(${bar.width}% - 2px)` }}
				title={bar.label}
			>
				{isShown ? <span className="seg-label">{bar.label}</span> : null}
			</div>
		);
	});
}

/** Mode, trip, gaps and messages as lanes on the flight's time axis, a key for the gap kinds,
 *  and every change as text: the list is the text view of the lanes. */
export function ModeTripTimeline(props: Props) {
	if (props.state.status === "loading") {
		return (
			<Panel label="Mode and trip">
				<StateBox variant="loading" text="Loading the timeline…" />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label="Mode and trip">
				<StateBox variant="error" text="Could not load the timeline." />
			</Panel>
		);
	}
	const data = props.state.data;
	const hasChanges = data.samples.some((s) => s.mode !== null || s.trip_state !== null);
	if (!hasChanges) {
		return (
			<Panel label="Mode and trip">
				<StateBox variant="empty" text="No mode or trip changes recorded." />
			</Panel>
		);
	}

	const domain = flightDomain(data.startedAt, data.endedAt, data.samples);
	const bar = (key: string, kind: LaneBar["kind"], label: string, from: number, to: number): LaneBar => {
		const left = toPercent(from, domain);
		return { key, kind, label, left, width: toPercent(to, domain) - left };
	};
	const valueBars = (pick: (s: TimelineData["samples"][number]) => string | null, name: (v: string) => string) =>
		laneSegments(
			data.samples.map((s) => ({ ts: s.ts, value: pick(s) })),
			domain.to,
		).map((seg, i) =>
			seg.value === null ? bar(`${i}`, "nodata", "No data", seg.from, seg.to) : bar(`${i}`, "value", name(seg.value), seg.from, seg.to),
		);
	const lanes = [
		{ label: "Mode", bars: valueBars((s) => s.mode, (v) => v) },
		{ label: "Trip", bars: valueBars((s) => s.trip_state, tripStateLabel) },
		{
			label: "Gaps",
			bars: data.gaps.map((gap, i) =>
				bar(`${i}`, gap.kind === "radio" ? "radio" : "net", gap.kind === "radio" ? "Radio gap" : "Internet gap", gap.from, gap.to),
			),
		},
	];
	const changes = changeList({ samples: data.samples, gaps: data.gaps, messages: data.messages, endedAt: data.endedAt });

	return (
		<Panel label="Mode and trip" aside={<span className="cap">Time since the flight started</span>}>
			<div className="lanes">
				{lanes.map((lane) => (
					<div key={lane.label} className="trow lane">
						<div className="ylab">
							<span>{lane.label}</span>
						</div>
						<div className="plot">{laneBars(lane.bars)}</div>
						<div />
					</div>
				))}
				<div className="trow lane">
					<div className="ylab">
						<span>Msgs</span>
					</div>
					<div className="plot">
						{data.messages.map((message, i) => (
							<div
								key={`${message.ts}-${i}`}
								className={severityTone(message.severity) === "critical" ? "pin crit" : "pin"}
								style={{ left: `${toPercent(message.ts, domain)}%` }}
								title={`${formatSinceStart(message.ts, data.startedAt)} ${message.text}`}
							/>
						))}
					</div>
					<div />
				</div>
			</div>
			<TimeAxis domain={domain} />
			<div className="legend">
				<span className="key">
					<i className="swatch radio" />
					Radio gap: the laptop had no link to the drone.
				</span>
				<span className="key">
					<i className="swatch net" />
					Internet gap: no updates reached the server.
				</span>
			</div>
			<ul className="changes" aria-label="Changes during the flight">
				{changes.map((change, i) => (
					<li key={`${change.ts}-${i}`}>
						<span className="t">{formatSinceStart(change.ts, data.startedAt)}</span>
						<span>{change.text}</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}
