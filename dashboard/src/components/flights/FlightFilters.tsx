import Link from "next/link";
import type { Loadable } from "@/lib/loadable";
import type { FlightListParams } from "@/server/flight-list";

interface Props {
	/** The registered drone ids for the `Drone` choice. */
	droneIds: Loadable<readonly string[]>;
	form: FlightListParams["form"];
	isFiltered: boolean;
}

/** The flight log's filters: a plain form that submits with GET, so it needs no script. `From` and `To` are UTC
 *  dates. When the drones cannot be read, the choice still offers `All` and the drone already chosen. */
export function FlightFilters(props: Props) {
	const known = props.droneIds.status === "ready" ? props.droneIds.data : [];
	const chosen = props.form.drone;
	const ids = chosen !== null && !known.includes(chosen) ? [...known, chosen] : known;
	return (
		<form className="filters" method="get" action="/flights">
			<label className="field">
				<span className="lbl muted">Drone</span>
				<select name="drone" defaultValue={chosen ?? ""}>
					<option value="">All</option>
					{ids.map((id) => (
						<option key={id} value={id}>
							{id}
						</option>
					))}
				</select>
			</label>
			<label className="field">
				<span className="lbl muted">From</span>
				<input type="date" name="from" defaultValue={props.form.from ?? ""} />
			</label>
			<label className="field">
				<span className="lbl muted">To</span>
				<input type="date" name="to" defaultValue={props.form.to ?? ""} />
			</label>
			<button type="submit">Apply</button>
			{props.isFiltered ? (
				<Link className="filters-clear" href="/flights">
					Clear
				</Link>
			) : null}
		</form>
	);
}
