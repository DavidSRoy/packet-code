import { AlertIcon } from "@/components/icons/AlertIcon";

export const RETRY_LINE = "Reload the page to try again.";

interface Props {
	variant: "loading" | "empty" | "error";
	/** Loading: the label. Empty: the one sentence. Error: the bold title. */
	text: string;
	/** Error only: the line under the title. Defaults to the reload line. */
	detail?: string;
}

/** The one box for a panel's loading, empty and error state, shown in place of its content. */
export function StateBox(props: Props) {
	if (props.variant === "loading") {
		return (
			<div className="state" aria-busy="true" role="status">
				<p className="small muted">{props.text}</p>
				<div className="sk line" style={{ width: "72%" }} />
				<div className="sk line" style={{ width: "48%" }} />
			</div>
		);
	}
	if (props.variant === "error") {
		return (
			<div className="state err" role="alert">
				<p className="small">
					<span className="text-red">
						<AlertIcon />
					</span>{" "}
					<b className="font-bold">{props.text}</b>
				</p>
				<p className="small">{props.detail ?? RETRY_LINE}</p>
			</div>
		);
	}
	return (
		<div className="state">
			<p className="small">{props.text}</p>
		</div>
	);
}
