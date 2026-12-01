import type { Metadata } from "next";
import { Suspense } from "react";
import { FleetDrones } from "@/app/FleetDrones";
import { FleetGrid } from "@/components/fleet/FleetGrid";

export const metadata: Metadata = { title: "Fleet" };

/** `/`: one card per drone. The grid shows its loading state while D1 answers. */
export default function FleetPage() {
	return (
		<Suspense fallback={<FleetGrid state={{ status: "loading" }} />}>
			<FleetDrones />
		</Suspense>
	);
}
