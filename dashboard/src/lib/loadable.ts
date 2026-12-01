/** What a panel is given: its data, or that the data is still loading or failed to load.
 *  A page passes `loading` as its Suspense fallback and `error` when the query throws. */
export type Loadable<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };
