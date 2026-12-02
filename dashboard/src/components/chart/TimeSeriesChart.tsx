"use client";

import { useMemo, useRef } from "react";
import type { PointerEvent } from "react";
import { chartRuns, placeLabels, toPercent } from "@/lib/chart";
import type { ChartPoint } from "@/lib/chart";
import { formatClockUtc, formatDecimal, formatSinceStart } from "@/lib/format";
import type { Gap } from "@/lib/gaps";

export interface ChartSeries {
	/** Shown in the tooltip and, with `endLabel`, at the line's end. */
	name: string;
	/** ink for a single series; ground (red, solid) and air (dark mustard, dashed) for the radio pair. */
	tone: "ink" | "ground" | "air";
	points: readonly ChartPoint[];
	unit: string;
	/** Most decimals shown in the tooltip. */
	decimals: number;
	/** A direct label at the right of the last value, or null for none. */
	endLabel: string | null;
}

interface Props {
	/** `title` is an h3 with its unit; `sub` is the caption of a second plot under one title. */
	heading: { level: "title" | "sub"; text: string; unit: string | null };
	/** The chart's accessible name, for example `Height, m, over the flight`. */
	ariaLabel: string;
	/** Pass a stable array (memoized by the owner): the lines are rebuilt only when it changes. */
	series: readonly ChartSeries[];
	/** Round y ticks; the first is the baseline, the last the top. */
	yTicks: readonly number[];
	/** The time span, ms. Tooltip times are since `domain.from`. Pass a stable object. */
	domain: { from: number; to: number };
	gaps: readonly Gap[];
	/** The time under the pointer, shared by every chart on the same axis. */
	cursorT: number | null;
	onCursorChange: (t: number | null) => void;
}

const VIEW_W = 1000;
const VIEW_H = 100;
const PLOT_H_PX = 120;
const END_LABEL_MIN_GAP = (16 / PLOT_H_PX) * 100;
// A label is 16 px tall and centred on its value, so its centre stays half a label from either edge.
const END_LABEL_EDGE = (8 / PLOT_H_PX) * 100;

const STROKE = { ink: "stroke-ink", ground: "stroke-red", air: "stroke-air" } as const;

function dot(x: number, y: number, tone: ChartSeries["tone"], key: string) {
	const d = `M${x.toFixed(2)} ${y.toFixed(2)}h0`;
	return (
		<g key={key}>
			<path d={d} className="stroke-white" strokeWidth={12} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
			<path d={d} className={STROKE[tone]} strokeWidth={8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
		</g>
	);
}

/** Maps times and values into the SVG's view box, and values to a top position in percent. */
function makeScale(yTicks: readonly number[], domain: { from: number; to: number }) {
	const low = yTicks[0] ?? 0;
	const high = yTicks[yTicks.length - 1] ?? 1;
	const span = high > low ? high - low : 1;
	const y = (v: number) => VIEW_H - ((Math.min(high, Math.max(low, v)) - low) / span) * VIEW_H;
	return {
		x: (t: number) => (toPercent(t, domain) / 100) * VIEW_W,
		y,
		yPercent: (v: number) => (y(v) / VIEW_H) * 100,
	};
}

function lastValue(points: readonly ChartPoint[]): number | null {
	for (let i = points.length - 1; i >= 0; i--) {
		const v = points[i].v;
		if (v !== null) return v;
	}
	return null;
}

/** One inline-SVG line plot on the flight's time axis: y ticks, hairline grid, gap bands, a 2 px line broken
 *  where values are missing with dots at the break ends, optional end labels, and a crosshair and tooltip.
 *  The lines, bands and labels are built once per data set; a crosshair move redraws only the crosshair. */
export function TimeSeriesChart(props: Props) {
	const plotRef = useRef<HTMLDivElement>(null);

	// Every time with a value, for snapping the pointer, and each series' values by time, for the tooltip.
	const lookup = useMemo(() => {
		const times = new Set<number>();
		const values = props.series.map((s) => {
			const byTime = new Map<number, number>();
			for (const p of s.points) {
				if (p.v === null) continue;
				byTime.set(p.t, p.v);
				times.add(p.t);
			}
			return byTime;
		});
		return { times: [...times].sort((a, b) => a - b), values };
	}, [props.series]);

	const yLabels = useMemo(() => {
		const scale = makeScale(props.yTicks, props.domain);
		return props.yTicks.map((tick) => (
			<span key={tick} style={{ top: `${scale.yPercent(tick)}%` }}>
				{tick}
			</span>
		));
	}, [props.yTicks, props.domain]);

	const bands = useMemo(
		() =>
			props.gaps.map((gap, i) => {
				const left = toPercent(gap.from, props.domain);
				return (
					<div
						key={`${gap.kind}-${i}`}
						className={gap.kind === "radio" ? "gap-band radio" : "gap-band net"}
						style={{ left: `${left}%`, width: `${toPercent(gap.to, props.domain) - left}%` }}
					/>
				);
			}),
		[props.gaps, props.domain],
	);

	const svg = useMemo(() => {
		const scale = makeScale(props.yTicks, props.domain);
		return (
			<svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" role="img" aria-label={props.ariaLabel}>
				{props.yTicks.map((tick, i) => (
					<line
						key={tick}
						x1={0}
						x2={VIEW_W}
						y1={scale.y(tick)}
						y2={scale.y(tick)}
						className={i === 0 ? "stroke-axis" : "stroke-tint-2"}
						strokeWidth={1}
						vectorEffect="non-scaling-stroke"
					/>
				))}
				{props.series.map((s) => {
					const runs = chartRuns(s.points);
					return (
						<g key={s.name}>
							{runs.map((run, r) => (
								<polyline
									key={`line-${r}`}
									points={run.map((p) => `${scale.x(p.t).toFixed(2)},${scale.y(p.v).toFixed(2)}`).join(" ")}
									fill="none"
									className={STROKE[s.tone]}
									strokeWidth={2}
									strokeDasharray={s.tone === "air" ? "6 4" : undefined}
									strokeLinejoin="round"
									strokeLinecap="round"
									vectorEffect="non-scaling-stroke"
								/>
							))}
							{runs.flatMap((run, r) => {
								const first = run[0];
								const last = run[run.length - 1];
								const ends = [];
								if (r > 0 || run.length === 1) ends.push(dot(scale.x(first.t), scale.y(first.v), s.tone, `start-${r}`));
								if (r < runs.length - 1 && run.length > 1) ends.push(dot(scale.x(last.t), scale.y(last.v), s.tone, `end-${r}`));
								return ends;
							})}
						</g>
					);
				})}
			</svg>
		);
	}, [props.series, props.yTicks, props.domain, props.ariaLabel]);

	const endLabels = useMemo(() => {
		const scale = makeScale(props.yTicks, props.domain);
		const labels = props.series
			.flatMap((s) => {
				const last = lastValue(s.points);
				return s.endLabel === null || last === null ? [] : [{ text: s.endLabel, top: scale.yPercent(last) }];
			})
			.sort((a, b) => a.top - b.top);
		const tops = placeLabels(
			labels.map((label) => label.top),
			END_LABEL_MIN_GAP,
			END_LABEL_EDGE,
		);
		return labels.map((label, i) => (
			<span key={label.text} style={{ top: `${tops[i]}%` }}>
				{label.text}
			</span>
		));
	}, [props.series, props.yTicks, props.domain]);

	function onPointer(event: PointerEvent<HTMLDivElement>): void {
		const rect = plotRef.current?.getBoundingClientRect();
		if (rect === undefined || rect.width === 0 || lookup.times.length === 0) return;
		const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
		const t = props.domain.from + fraction * (props.domain.to - props.domain.from);
		let nearest = lookup.times[0];
		for (const candidate of lookup.times) {
			if (Math.abs(candidate - t) < Math.abs(nearest - t)) nearest = candidate;
		}
		props.onCursorChange(nearest);
	}

	function onPointerLeave(): void {
		props.onCursorChange(null);
	}

	const cursor = props.cursorT;
	const cursorX = cursor === null ? null : toPercent(cursor, props.domain);
	const tooltipRows =
		cursor === null
			? []
			: props.series.flatMap((s, i) => {
					const v = lookup.values[i]?.get(cursor);
					return v === undefined ? [] : [{ name: s.name, value: `${formatDecimal(v, s.decimals)} ${s.unit}` }];
				});

	return (
		<>
			{props.heading.level === "title" ? (
				<h3>
					{props.heading.text}
					{props.heading.unit === null ? null : <span className="u"> {props.heading.unit}</span>}
				</h3>
			) : (
				<p className="cap sub">
					{props.heading.text}
					{props.heading.unit === null ? null : <span className="num"> ({props.heading.unit})</span>}
				</p>
			)}
			<div className="trow">
				<div className="ylab" aria-hidden="true">
					{yLabels}
				</div>
				<div ref={plotRef} className="plot" onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={onPointerLeave}>
					{bands}
					{svg}
					{cursor !== null && cursorX !== null ? (
						<>
							<div className="cross" style={{ left: `${cursorX}%` }} />
							<div
								className="tip"
								style={cursorX > 55 ? { right: `calc(${100 - cursorX}% + 10px)`, top: 4 } : { left: `calc(${cursorX}% + 10px)`, top: 4 }}
							>
								<b>{formatSinceStart(cursor, props.domain.from)}</b> · {formatClockUtc(cursor)} UTC
								{tooltipRows.map((row) => (
									<span key={row.name}>
										<br />
										{row.name} <b>{row.value}</b>
									</span>
								))}
							</div>
						</>
					) : null}
				</div>
				<div className="elab">{endLabels}</div>
			</div>
		</>
	);
}
