export const NAV_LINKS = [
	{ href: "/", label: "Fleet" },
	{ href: "/flights", label: "Flights" },
	{ href: "/deliveries", label: "Deliveries" },
	{ href: "/log", label: "Log" },
] as const;

export type NavHref = (typeof NAV_LINKS)[number]["href"];

/** The one path segment after `prefix`, decoded (kept as sent when it does not decode), or null.
 *  A not-found page gets no params, so it reads the id it names from the path. The result is untrusted text. */
export function pathId(pathname: string, prefix: string): string | null {
	if (!pathname.startsWith(prefix)) return null;
	const segment = pathname.slice(prefix.length).replace(/\/$/, "");
	if (segment === "" || segment.includes("/")) return null;
	try {
		return decodeURIComponent(segment);
	} catch {
		return segment;
	}
}

/** The nav link a path belongs to. A drone page belongs to the fleet. */
export function navSection(pathname: string): NavHref | null {
	if (pathname === "/" || pathname.startsWith("/drones/")) return "/";
	for (const link of NAV_LINKS) {
		if (link.href !== "/" && (pathname === link.href || pathname.startsWith(`${link.href}/`))) return link.href;
	}
	return null;
}
