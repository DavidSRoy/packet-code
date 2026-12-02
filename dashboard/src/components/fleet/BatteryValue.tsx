interface Props {
	percent: number | null;
}

/** Battery percent with a thin ink meter, or `Not reported`. */
export function BatteryValue(props: Props) {
	if (props.percent === null) return <span className="muted">Not reported</span>;
	const percent = Math.round(props.percent);
	const width = Math.min(100, Math.max(0, percent));
	return (
		<>
			<span className="num">{percent}%</span>
			<span className="meter" aria-hidden="true">
				<i style={{ width: `${width}%` }} />
			</span>
		</>
	);
}
