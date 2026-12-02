import type { LiveState } from "@/components/live/useLiveState";
import { formatLiveAge } from "@/lib/format";

interface Props {
	live: LiveState;
}

/** Online with a filled dot, or offline with a hollow one, and the age of the last update.
 *  Shows nothing on error: the owner of the live data shows the error box. */
export function LiveStatus(props: Props) {
	if (props.live.phase === "loading") {
		return (
			<div className="live">
				<span className="small muted">Loading live data…</span>
			</div>
		);
	}
	if (props.live.phase === "error") return <div className="live" />;
	const state = props.live.state;
	return (
		<div className="live">
			<span className="small">
				<span className={state.online ? "dot" : "dot off"} aria-hidden="true" />
				<b className="font-bold">{state.online ? "Online" : "Offline"}</b>
			</span>
			{state.age_s === null ? null : <span className="cap num">{formatLiveAge(state.age_s, state.online)}</span>}
		</div>
	);
}
