import { timeTicks, toPercent } from "@/lib/chart";
import { formatSinceStart } from "@/lib/format";

interface Props {
	/** The axis span in ms. Labels are the time since `domain.from`. */
	domain: { from: number; to: number };
}

/** The time-since-start axis under time-aligned rows. Every other label hides on narrow screens. */
export function TimeAxis(props: Props) {
	return (
		<div className="trow">
			<div />
			<div className="xaxis" aria-hidden="true">
				{timeTicks(props.domain.to - props.domain.from).map((tick) => (
					<span
						key={tick.ms}
						className={tick.isMinor ? "minor" : undefined}
						style={{ left: `${toPercent(props.domain.from + tick.ms, props.domain)}%` }}
					>
						{formatSinceStart(props.domain.from + tick.ms, props.domain.from)}
					</span>
				))}
			</div>
			<div />
		</div>
	);
}
