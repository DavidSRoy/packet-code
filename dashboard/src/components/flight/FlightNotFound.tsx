"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/shell/PageHeader";
import { pathId } from "@/lib/nav";

/** The flights segment's not-found page. Next passes a not-found page no params, so the id is read from the path. */
export function FlightNotFound() {
	const id = pathId(usePathname(), "/flights/");
	return (
		<>
			<PageHeader title="Flight not found" />
			{/* The id comes from the URL: React text only, one text node. */}
			{id === null ? null : <p className="break-words">{`No flight has the id ${id}.`}</p>}
			<p className="mt-4">
				<Link className="font-bold" href="/flights">
					See all flights
				</Link>
			</p>
		</>
	);
}
