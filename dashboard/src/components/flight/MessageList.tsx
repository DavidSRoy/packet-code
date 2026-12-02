import { SeverityLabel } from "@/components/flight/SeverityLabel";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { formatClockUtc, formatCount, formatSinceStart } from "@/lib/format";
import type { Loadable } from "@/lib/loadable";
import type { FlightMessage } from "@/server/queries/flights";

/** `flight`: a flight's messages from history, timed since its start.
 *  `recent`: the drone's recent messages from the live state, timed as UTC clock times. */
export type MessageListVariant = { kind: "flight"; startedAt: number } | { kind: "recent" };

interface Props {
	/** The messages in time order. */
	state: Loadable<readonly FlightMessage[]>;
	variant: MessageListVariant;
	/** Greys the rows: they are the last ones received, not current. */
	isStale?: boolean;
}

const COPY = {
	flight: {
		label: "Messages",
		loading: "Loading messages…",
		error: "Could not load the messages.",
		errorDetail: undefined,
		empty: "No messages during this flight.",
	},
	// Live data: the fleet card's loading and error strings, and the error says it retries by itself.
	recent: {
		label: "Recent messages",
		loading: "Loading live data…",
		error: "Live data unavailable.",
		errorDetail: "The telemetry service did not respond. Trying again every second.",
		empty: "No recent messages.",
	},
} as const;

function timeText(variant: MessageListVariant, ts: number): string {
	return variant.kind === "flight" ? formatSinceStart(ts, variant.startedAt) : `${formatClockUtc(ts)} UTC`;
}

/** Flight controller messages: time, severity and text, in the order given (a flight's oldest first, the drone's
 *  recent ones newest first). */
export function MessageList(props: Props) {
	const copy = COPY[props.variant.kind];
	if (props.state.status === "loading") {
		return (
			<Panel label={copy.label}>
				<StateBox variant="loading" text={copy.loading} />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label={copy.label}>
				<StateBox variant="error" text={copy.error} detail={copy.errorDetail} isRetrying={props.variant.kind === "recent"} />
			</Panel>
		);
	}
	const messages = props.state.data;
	if (messages.length === 0) {
		return (
			<Panel label={copy.label}>
				<StateBox variant="empty" text={copy.empty} />
			</Panel>
		);
	}
	return (
		<Panel label={copy.label} aside={<span className="cap num">{formatCount(messages.length, "message", "messages")}</span>}>
			<ul className={["msgs", props.variant.kind === "recent" ? "is-clock" : "", props.isStale === true ? "stale" : ""].join(" ").trim()}>
				{messages.map((message, i) => (
					<li key={`${message.ts}-${i}`}>
						<span className="t">{timeText(props.variant, message.ts)}</span>
						<SeverityLabel severity={message.severity} />
						{/* Text from the drone: rendered only as React text. */}
						<span>{message.text}</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}
