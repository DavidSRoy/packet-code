import type { ReactNode } from "react";

interface Props {
	title: string;
	/** A count or meta line after the title, for example `2 drones`. */
	meta?: string;
	/** Mustard tags after the title, for example a delivery's status and `Deleted`. */
	tags?: readonly string[];
	/** Anything else that sits beside the title, such as a live status. */
	aside?: ReactNode;
}

/** The page title row: h1, then optional tags, meta line and aside on the same baseline. */
export function PageHeader(props: Props) {
	return (
		<div className="page-head">
			<h1>{props.title}</h1>
			{props.tags?.map((tag) => (
				<span key={tag} className="tag self-center">
					{tag}
				</span>
			))}
			{props.meta === undefined ? null : <span className="small muted num">{props.meta}</span>}
			{props.aside}
		</div>
	);
}
