"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/shell/PageHeader";
import { pathId } from "@/lib/nav";

/** The deliveries segment's not-found page. Next passes a not-found page no params, so the id is read from the path. */
export function DeliveryNotFound() {
	const id = pathId(usePathname(), "/deliveries/");
	return (
		<>
			<PageHeader title="Delivery not found" />
			{/* The id comes from the URL: React text only, one text node. */}
			{id === null ? null : <p className="break-words">{`No delivery has the id ${id}.`}</p>}
			<p className="mt-4">
				<Link className="font-bold" href="/deliveries">
					See all deliveries
				</Link>
			</p>
		</>
	);
}
