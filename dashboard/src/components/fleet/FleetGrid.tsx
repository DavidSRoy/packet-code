import { DroneCard } from "@/components/fleet/DroneCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { StateBox } from "@/components/states/StateBox";
import { formatCount } from "@/lib/format";
import type { Loadable } from "@/lib/loadable";
import type { DroneSummary } from "@/server/queries/drones";

interface Props {
	state: Loadable<readonly DroneSummary[]>;
}

const SKELETON_WIDTHS = ["70%", "55%", "80%", "45%"] as const;

/** The fleet page's title and its grid of drone cards, with the page's loading, empty and error states. */
export function FleetGrid(props: Props) {
	if (props.state.status === "loading") {
		return (
			<>
				<PageHeader title="Fleet" />
				<div className="cards" aria-busy="true">
					{[0, 1].map((n) => (
						<div key={n} className="sk-card">
							<div className="sk" style={{ height: 24, width: "40%" }} />
							{SKELETON_WIDTHS.map((width) => (
								<div key={width} className="sk line" style={{ width }} />
							))}
						</div>
					))}
				</div>
			</>
		);
	}
	if (props.state.status === "error") {
		return (
			<>
				<PageHeader title="Fleet" />
				<StateBox variant="error" text="Could not load the drones." />
			</>
		);
	}
	const drones = props.state.data;
	return (
		<>
			<PageHeader title="Fleet" meta={formatCount(drones.length, "drone", "drones")} />
			{drones.length === 0 ? (
				<StateBox variant="empty" text="No drones yet. A drone shows up here after it sends its first update." />
			) : (
				<section className="cards" aria-label="Drones">
					{drones.map((drone) => (
						<DroneCard key={drone.id} drone={drone} />
					))}
				</section>
			)}
		</>
	);
}
