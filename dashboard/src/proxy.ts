import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Spike only: proves where a request check can run. Task 3 replaces it.
export function proxy(request: NextRequest): NextResponse {
	if (request.headers.get("x-spike-deny") === "1") {
		return new NextResponse("denied", { status: 403 });
	}
	return NextResponse.next();
}
