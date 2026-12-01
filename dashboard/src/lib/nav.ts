export const NAV_LINKS = [
	{ href: "/", label: "Fleet" },
	{ href: "/flights", label: "Flights" },
	{ href: "/deliveries", label: "Deliveries" },
	{ href: "/log", label: "Log" },
] as const;

export type NavHref = (typeof NAV_LINKS)[number]["href"];

/** The nav link a path belongs to. A drone page belongs to the fleet. */
export function navSection(pathname: string): NavHref | null {
	if (pathname === "/" || pathname.startsWith("/drones/")) return "/";
	for (const link of NAV_LINKS) {
		if (link.href !== "/" && (pathname === link.href || pathname.startsWith(`${link.href}/`))) return link.href;
	}
	return null;
}
