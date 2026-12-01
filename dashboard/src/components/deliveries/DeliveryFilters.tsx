import Link from "next/link";
import { ORDER_STATUS_CODES, orderStatusLabel } from "@/lib/labels";
import type { DeliveryListParams } from "@/server/delivery-list";

interface Props {
	form: DeliveryListParams["form"];
	isFiltered: boolean;
}

/** The delivery log's filter: a plain form that submits with GET, so it needs no script. */
export function DeliveryFilters(props: Props) {
	return (
		<form className="filters" method="get" action="/deliveries">
			<label className="field">
				<span className="lbl muted">Status</span>
				<select name="status" defaultValue={props.form.status ?? ""}>
					<option value="">All</option>
					{ORDER_STATUS_CODES.map((code) => (
						<option key={code} value={code}>
							{orderStatusLabel(code)}
						</option>
					))}
				</select>
			</label>
			<button type="submit">Apply</button>
			{props.isFiltered ? (
				<Link className="filters-clear" href="/deliveries">
					Clear
				</Link>
			) : null}
		</form>
	);
}
