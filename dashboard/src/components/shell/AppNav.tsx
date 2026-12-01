"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_LINKS, navSection } from "@/lib/nav";

/** The ink band and the main nav. The link of the current section is underlined. */
export function AppNav() {
	const current = navSection(usePathname());
	return (
		<header>
			<div className="band" />
			<div className="pad">
				<nav className="app-nav" aria-label="Main">
					<Link className="home" href="/">
						Packet
					</Link>
					{NAV_LINKS.map((link) => (
						<Link key={link.href} className="navlink" href={link.href} aria-current={current === link.href ? "page" : undefined}>
							{link.label}
						</Link>
					))}
				</nav>
			</div>
		</header>
	);
}
