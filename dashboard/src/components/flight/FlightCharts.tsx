"use client";

import { useMemo, useState } from "react";
import { TimeSeriesChart } from "@/components/chart/TimeSeriesChart";
import type { ChartSeries } from "@/components/chart/TimeSeriesChart";
import { TimeAxis } from "@/components/flight/TimeAxis";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import { flightDomain, niceTicks, seriesPoints } from "@/lib/chart";
import type { Gap } from "@/lib/gaps";
import type { Loadable } from "@/lib/loadable";
import type { FlightSample } from "@/server/queries/flights";

export interface FlightChartsData {
	startedAt: number;
	endedAt: number | null;
	/** The flight's samples in ts order. */
	samples: readonly FlightSample[];
	gaps: readonly Gap[];
}

interface Props {
	state: Loadable<FlightChartsData>;
}

type YRange = "from-zero" | "battery" | "fit";

interface PlotSpec {
	heading: { level: "title" | "sub"; text: string; unit: string | null };
	ariaLabel: string;
	series: ChartSeries[];
	yTicks: number[];
}

function speed(s: FlightSample): number | null {
	return s.vn_ms === null || s.ve_ms === null ? null : Math.hypot(s.vn_ms, s.ve_ms);
}

function ticksFor(series: readonly ChartSeries[], range: YRange): number[] {
	const values = series.flatMap((s) => s.points.flatMap((p) => (p.v === null ? [] : [p.v])));
	const min = Math.min(...values);
	const max = Math.max(...values);
	if (range === "battery") return niceTicks(Math.min(90, min), 100);
	if (range === "from-zero") return niceTicks(Math.min(0, min), Math.max(0, max));
	return niceTicks(min, max);
}

function hasValues(series: readonly ChartSeries[]): boolean {
	return series.some((s) => s.points.some((p) => p.v !== null));
}

/** A plot, or null when none of its series has a value: a chart with nothing to draw is left out. */
function plot(heading: PlotSpec["heading"], ariaLabel: string, series: ChartSeries[], range: YRange): PlotSpec | null {
	return hasValues(series) ? { heading, ariaLabel, series, yTicks: ticksFor(series, range) } : null;
}

function single(samples: readonly FlightSample[], name: string, unit: string, decimals: number, pick: (s: FlightSample) => number | null): ChartSeries {
	return { name, tone: "ink", points: seriesPoints(samples, pick), unit, decimals, endLabel: null };
}

function lastValueLabel(series: ChartSeries, suffix: string): ChartSeries {
	const last = [...series.points].reverse().find((p) => p.v !== null);
	return last === undefined || last.v === null ? series : { ...series, endLabel: `${Math.round(last.v)}${suffix}` };
}

function radioPair(samples: readonly FlightSample[], unit: string, ground: (s: FlightSample) => number | null, air: (s: FlightSample) => number | null): ChartSeries[] {
	return [
		{ name: "Ground", tone: "ground", points: seriesPoints(samples, ground), unit, decimals: 0, endLabel: "Ground" },
		{ name: "Air", tone: "air", points: seriesPoints(samples, air), unit, decimals: 0, endLabel: "Air" },
	];
}

function buildPlots(samples: readonly FlightSample[]) {
	const singles = [
		plot({ level: "title", text: "Height", unit: "m above takeoff" }, "Height, m, over the flight", [single(samples, "Height", "m", 1, (s) => s.height_m)], "from-zero"),
		plot({ level: "title", text: "Ground speed", unit: "m/s" }, "Ground speed, m/s, over the flight", [single(samples, "Ground speed", "m/s", 1, speed)], "from-zero"),
		plot(
			{ level: "title", text: "Battery", unit: "%" },
			"Battery, %, over the flight",
			[lastValueLabel(single(samples, "Battery", "%", 0, (s) => s.batt_pct), "%")],
			"battery",
		),
		plot(
			{ level: "title", text: "GPS accuracy", unit: "m, lower is better" },
			"GPS accuracy, m, over the flight",
			[single(samples, "GPS accuracy", "m", 1, (s) => s.gps_hacc_m)],
			"from-zero",
		),
	].flatMap((p) => (p === null ? [] : [p]));
	const radio = [
		plot(
			{ level: "sub", text: "Margin, signal over noise", unit: "dB" },
			"Telemetry radio margin, dB, over the flight",
			radioPair(samples, "dB", (s) => s.radio_gnd_db, (s) => s.radio_air_db),
			"from-zero",
		),
		plot(
			{ level: "sub", text: "Noise floor", unit: "dBm" },
			"Telemetry radio noise, dBm, over the flight",
			radioPair(samples, "dBm", (s) => s.radio_gnd_noise_dbm, (s) => s.radio_air_noise_dbm),
			"fit",
		),
	].flatMap((p) => (p === null ? [] : [p]));
	return { singles, radio };
}

/** Height, ground speed, battery, GPS accuracy and the telemetry radio on one time axis, with one crosshair
 *  shared by every chart. */
export function FlightCharts(props: Props) {
	const [cursorT, setCursorT] = useState<number | null>(null);
	const data = props.state.status === "ready" ? props.state.data : null;
	const plots = useMemo(() => (data === null ? null : buildPlots(data.samples)), [data]);

	if (props.state.status === "loading") {
		return (
			<Panel label="Over time">
				<StateBox variant="loading" text="Loading the samples…" />
			</Panel>
		);
	}
	if (data === null || plots === null) {
		return (
			<Panel label="Over time">
				<StateBox variant="error" text="Could not load the samples." />
			</Panel>
		);
	}
	if (data.samples.length === 0 || (plots.singles.length === 0 && plots.radio.length === 0)) {
		return (
			<Panel label="Over time">
				<StateBox variant="empty" text="No updates for this flight yet." />
			</Panel>
		);
	}

	const domain = flightDomain(data.startedAt, data.endedAt, data.samples);
	const chart = (spec: PlotSpec) => (
		<TimeSeriesChart
			heading={spec.heading}
			ariaLabel={spec.ariaLabel}
			series={spec.series}
			yTicks={spec.yTicks}
			domain={domain}
			gaps={data.gaps}
			cursorT={cursorT}
			onCursorChange={setCursorT}
		/>
	);
	const gapKey = (
		<div className="legend m-0">
			<span className="key">
				<i className="swatch radio" />
				Radio gap
			</span>
			<span className="key">
				<i className="swatch net" />
				Internet gap
			</span>
		</div>
	);

	return (
		<Panel label="Over time" aside={gapKey}>
			{plots.singles.map((spec) => (
				<div key={spec.ariaLabel} className="chart">
					{chart(spec)}
				</div>
			))}
			{plots.radio.length > 0 ? (
				<div className="chart">
					<h3>Telemetry radio</h3>
					<p className="small mb-2">Ground is the laptop&apos;s radio. Air is the drone&apos;s radio. A higher margin is better.</p>
					<div className="legend mt-0 mb-2">
						<span className="key">
							<i className="l-ground" />
							Ground
						</span>
						<span className="key">
							<i className="l-air" />
							Air
						</span>
					</div>
					{plots.radio.map((spec) => (
						<div key={spec.ariaLabel}>{chart(spec)}</div>
					))}
				</div>
			) : null}
			<TimeAxis domain={domain} />
		</Panel>
	);
}
