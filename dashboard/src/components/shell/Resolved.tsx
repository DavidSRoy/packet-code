import type { ReactNode } from "react";

interface Props<T> {
	/** A value still loading, for example a `loadable(...)` query. It must not reject. */
	value: Promise<T>;
	children: (value: T) => ReactNode;
}

/** Waits for a value inside the nearest Suspense, then renders it. Several panels can wait on one promise,
 *  so a query shared by them runs once. Server only: its child is a function. */
export async function Resolved<T>(props: Props<T>) {
	return props.children(await props.value);
}
