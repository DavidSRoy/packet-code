import type { ReactNode } from "react";
import { StateBox } from "@/components/states/StateBox";
import type { Loadable } from "@/lib/loadable";

export interface Column<Row> {
	label: string;
	/** Right-aligned with tabular figures. */
	isNumeric?: boolean;
	/** Running text, such as a message, that wraps; other cells keep one line and the table scrolls. */
	isWrapping?: boolean;
	render: (row: Row) => ReactNode;
}

function cellClass(column: { isNumeric?: boolean; isWrapping?: boolean }): string | undefined {
	const classes = [column.isNumeric === true ? "is-numeric" : "", column.isWrapping === true ? "wraps" : ""].filter((c) => c !== "");
	return classes.length > 0 ? classes.join(" ") : undefined;
}

interface Props<Row> {
	/** The table's accessible name, for example `Flights`. */
	label: string;
	columns: readonly Column<Row>[];
	state: Loadable<readonly Row[]>;
	rowKey: (row: Row) => string;
	/** The state strings, for example `Loading flights…`, `No flights yet.`, `Could not load the flights.`. */
	messages: { loading: string; empty: string; error: string };
}

/** A list table with caps column labels over hairline rows. Scrolls inside itself on narrow screens. */
export function DataTable<Row>(props: Props<Row>) {
	if (props.state.status === "loading") return <StateBox variant="loading" text={props.messages.loading} />;
	if (props.state.status === "error") return <StateBox variant="error" text={props.messages.error} />;
	if (props.state.data.length === 0) return <StateBox variant="empty" text={props.messages.empty} />;
	return (
		<div className="table-wrap">
			<table className="data-table" aria-label={props.label}>
				<thead>
					<tr>
						{props.columns.map((column) => (
							<th key={column.label} scope="col" className={column.isNumeric === true ? "lbl is-numeric" : "lbl"}>
								{column.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{props.state.data.map((row) => (
						<tr key={props.rowKey(row)}>
							{props.columns.map((column) => (
								<td key={column.label} className={cellClass(column)}>
									{column.render(row)}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
