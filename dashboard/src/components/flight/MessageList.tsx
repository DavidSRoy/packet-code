import { SeverityLabel } from "@/components/flight/SeverityLabel";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { formatCount, formatSinceStart } from "@/lib/format";
import type { Loadable } from "@/lib/loadable";
import type { FlightMessage } from "@/server/queries/flights";

interface Props {
	/** The flight's messages in time order. */
	state: Loadable<readonly FlightMessage[]>;
	/** The flight's start, for the time column. */
	startedAt: number;
}

/** Flight controller messages: time since the start, severity and text, newest last. */
export function MessageList(props: Props) {
	if (props.state.status === "loading") {
		return (
			<Panel label="Messages">
				<StateBox variant="loading" text="Loading messages…" />
			</Panel>
		);
	}
	if (props.state.status === "error") {
		return (
			<Panel label="Messages">
				<StateBox variant="error" text="Could not load the messages." />
			</Panel>
		);
	}
	const messages = props.state.data;
	if (messages.length === 0) {
		return (
			<Panel label="Messages">
				<StateBox variant="empty" text="No messages during this flight." />
			</Panel>
		);
	}
	return (
		<Panel label="Messages" aside={<span className="cap num">{formatCount(messages.length, "message", "messages")}</span>}>
			<ul className="msgs">
				{messages.map((message, i) => (
					<li key={`${message.ts}-${i}`}>
						<span className="t">{formatSinceStart(message.ts, props.startedAt)}</span>
						<SeverityLabel severity={message.severity} />
						{/* Text from the drone: rendered only as React text. */}
						<span>{message.text}</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}
