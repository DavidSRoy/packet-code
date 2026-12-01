import type { ReactNode } from "react";

interface Props {
	/** The caps label, also the section's accessible name. */
	label: string;
	/** Shown at the right of the label row: a count, a caption or a key. */
	aside?: ReactNode;
	className?: string;
	children: ReactNode;
}

/** A panel: an ink rule with a caps label under it, no box. */
export function Panel(props: Props) {
	return (
		<section className={props.className === undefined ? "panel" : `panel ${props.className}`} aria-label={props.label}>
			<div className={props.aside === undefined ? "panel-head" : "panel-head mb-4"}>
				<h2 className="lbl">{props.label}</h2>
				{props.aside}
			</div>
			{props.children}
		</section>
	);
}
