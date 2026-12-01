"use client";

import { useEffect, useState } from "react";
import { parseDroneState } from "@/lib/live-state";
import type { DroneState } from "@/lib/live-state";

export type LiveState =
	| { phase: "loading" }
	| { phase: "error" }
	| { phase: "ready"; state: DroneState; receivedAt: number };

const POLL_MS = 1000;

/** Polls /api/live/<id> once a second while the tab is visible. Never two requests at once. */
export function useLiveState(droneId: string): LiveState {
	// The result is kept with its id, so a new id reads as loading until its first answer.
	const [stored, setStored] = useState<{ droneId: string; live: LiveState } | null>(null);

	useEffect(() => {
		const setLive = (live: LiveState): void => setStored({ droneId, live });
		let timer: ReturnType<typeof setTimeout> | undefined;
		let controller: AbortController | undefined;
		let isStopped = false;

		async function poll(): Promise<void> {
			timer = undefined;
			const own = new AbortController();
			controller = own;
			try {
				const res = await fetch(`/api/live/${encodeURIComponent(droneId)}`, { cache: "no-store", signal: own.signal });
				const state = res.status === 200 ? parseDroneState(await res.text()) : null;
				if (isStopped || own.signal.aborted) return;
				setLive(state ? { phase: "ready", state, receivedAt: Date.now() } : { phase: "error" });
			} catch {
				if (isStopped || own.signal.aborted) return;
				setLive({ phase: "error" });
			}
			controller = undefined;
			schedule();
		}

		function schedule(): void {
			if (isStopped || document.hidden || timer !== undefined || controller !== undefined) return;
			timer = setTimeout(() => void poll(), POLL_MS);
		}

		function onVisibilityChange(): void {
			if (document.hidden) {
				if (timer !== undefined) clearTimeout(timer);
				timer = undefined;
				controller?.abort();
				controller = undefined;
				return;
			}
			// A request still in flight keeps polling by itself; otherwise fetch now.
			if (timer === undefined && controller === undefined) void poll();
		}

		document.addEventListener("visibilitychange", onVisibilityChange);
		if (!document.hidden) void poll();

		return () => {
			isStopped = true;
			document.removeEventListener("visibilitychange", onVisibilityChange);
			if (timer !== undefined) clearTimeout(timer);
			controller?.abort();
		};
	}, [droneId]);

	return stored !== null && stored.droneId === droneId ? stored.live : { phase: "loading" };
}
