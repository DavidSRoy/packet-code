/** What a panel is given: its data, or that the data is still loading or failed to load.
 *  A page passes `loading` as its Suspense fallback and `error` when the query throws. */
export type Loadable<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

/** A loadable's data turned into another shape; loading and error pass through. */
export function mapLoadable<T, U>(state: Loadable<T>, map: (data: T) => U): Loadable<U> {
	return state.status === "ready" ? { status: "ready", data: map(state.data) } : state;
}
