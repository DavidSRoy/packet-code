"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/shell/PageHeader";
import { pathId } from "@/lib/nav";

/** The drones segment's not-found page. Next passes a not-found page no params, so the id is read from the path. */
export function DroneNotFound() {
	const id = pathId(usePathname(), "/drones/");
	return (
		<>
			<PageHeader title="Drone not found" />
			{/* The id comes from the URL: React text only. */}
			{/* One text node, so the server HTML carries the sentence whole. */}
			{id === null ? null : <p className="break-words">{`No drone has the id ${id}.`}</p>}
			<p className="mt-4">
				<Link className="font-bold" href="/">
					See the fleet
				</Link>
			</p>
		</>
	);
}
