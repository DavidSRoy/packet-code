import type { ReactNode } from "react";

interface Props {
	header: ReactNode;
	/** A line above the path, such as the long-flight notice. */
	notice?: ReactNode;
	path: ReactNode;
	summary: ReactNode;
	delivery: ReactNode;
	timeline: ReactNode;
	charts: ReactNode;
	messages: ReactNode;
}

/** The flight page's layout: the path beside the summary and delivery, then the timeline, the charts and the
 *  messages across the full width. One column on narrow screens. */
export function FlightLayout(props: Props) {
	return (
		<>
			{props.header}
			{props.notice}
			<div className="flight-top">
				{props.path}
				<div className="flight-side">
					{props.summary}
					{props.delivery}
				</div>
			</div>
			<div className="flight-sect">{props.timeline}</div>
			<div className="flight-sect">{props.charts}</div>
			<div className="flight-sect">{props.messages}</div>
		</>
	);
}
