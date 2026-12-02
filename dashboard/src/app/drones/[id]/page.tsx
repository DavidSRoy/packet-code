import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DroneLive } from "@/components/drone/DroneLive";
import { droneTrack } from "@/server/drone-track";
import { historyDb } from "@/server/history-binding";
import { DRONE_ID } from "@/server/live";
import { loadable } from "@/server/loadable-query";
import { getDrone } from "@/server/queries/drones";

interface Props {
	params: Promise<{ id: string }>;
}

/** The drone's row, shared by the title and the page in one request. A malformed id is never queried. */
const findDrone = cache(async (id: string) => {
	if (!DRONE_ID.test(id)) return { status: "ready", data: null } as const;
	const db = await historyDb();
	return loadable("DronePage:getDrone", { droneId: id }, () => getDrone(db, id));
});

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { id } = await props.params;
	const drone = await findDrone(id);
	return { title: drone.status === "ready" && drone.data === null ? "Drone not found" : id };
}

/** `/drones/[id]`: one drone, live. The existence check runs before anything streams, so an unknown id is a 404.
 *  When the check itself fails the page still renders: live data does not depend on D1, and the history panel
 *  shows its own error. */
export default async function DronePage(props: Props) {
	const { id } = await props.params;
	const drone = await findDrone(id);
	if (drone.status === "ready" && drone.data === null) notFound();
	const db = await historyDb();
	// Not awaited: the position panel streams in when it resolves. It never rejects.
	const track = loadable("DronePage:droneTrack", { droneId: id }, () => droneTrack(db, id));
	return <DroneLive droneId={id} track={track} />;
}
