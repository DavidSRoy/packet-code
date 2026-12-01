import type { ReactNode } from "react";

interface Props {
	header: ReactNode;
	steps: ReactNode;
	plan: ReactNode;
	route: ReactNode;
	commands: ReactNode;
}

/** The delivery page's layout: the steps and the plan beside the route map, then the command steps across the
 *  full width. One column on narrow screens. */
export function DeliveryLayout(props: Props) {
	return (
		<>
			{props.header}
			<div className="flight-top is-delivery">
				<div className="flight-side">
					{props.steps}
					{props.plan}
				</div>
				{props.route}
			</div>
			<div className="flight-sect">{props.commands}</div>
		</>
	);
}
