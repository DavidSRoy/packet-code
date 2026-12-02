import { FleetGrid } from "@/components/fleet/FleetGrid";
import { historyDb } from "@/server/history-binding";
import { loadable } from "@/server/loadable-query";
import { listDrones } from "@/server/queries/drones";

/** The fleet grid with the drones from D1, read at request time. A failed query shows the grid's error state. */
export async function FleetDrones() {
	const db = await historyDb();
	const drones = await loadable("FleetPage:listDrones", {}, () => listDrones(db));
	return <FleetGrid state={drones} />;
}
