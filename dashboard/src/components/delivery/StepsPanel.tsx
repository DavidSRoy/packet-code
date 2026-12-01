import { Panel } from "@/components/shell/Panel";
import { type Column, DataTable } from "@/components/table/DataTable";
import type { Loadable } from "@/lib/loadable";
import type { StepRow } from "@/server/delivery-page";

interface Props {
	state: Loadable<readonly StepRow[]>;
}

const COLUMNS: readonly Column<StepRow>[] = [
	{ label: "Step", render: (row) => row.step },
	{ label: "Time", render: (row) => row.time },
	{ label: "After the step before", isNumeric: true, render: (row) => row.after },
];

/** The order's steps, each once, with the time of the step and the time since the step before. */
export function StepsPanel(props: Props) {
	return (
		<Panel label="Steps">
			<DataTable
				label="Steps"
				columns={COLUMNS}
				state={props.state}
				rowKey={(row) => `${row.position}`}
				messages={{ loading: "Loading the delivery…", empty: "No steps recorded.", error: "Could not load the delivery." }}
			/>
		</Panel>
	);
}
